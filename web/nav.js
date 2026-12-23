/* ============================================================
   SmartParking AI · ParkAI Smart Navigation
   Chặng 1: Google Maps → cổng bãi (geo.js)
   Chặng 2: "Tôi đã đến bãi xe" → ParkAI chọn ô, giữ chỗ trên máy chủ, dẫn đường trong bãi.
   - Ô được chọn theo dữ liệu thật (db.slots); trước khi dẫn đường luôn tải lại trạng thái mới nhất.
   - Giữ chỗ do máy chủ kiểm tra (khóa + rev) → hai khách không thể giữ cùng một ô.
   - Vé cố định: luôn dẫn tới ô đã cấp, không tự đổi ô.
   - Tuyến đường: cổng VÀO → làn đường (đúng chiều) → ô đích. Dijkstra trên sơ đồ theo camera.
   - Không hiển thị số mét / thời gian; chỉ dẫn theo hướng rẽ và số ô đỗ trên mặt bằng đã cấu hình.
   - Animation chỉ minh họa tuyến gợi ý, không phải vị trí thực tế của xe và không làm đổi trạng thái ô.
   ============================================================ */
const NAV=(()=>{
 let st={open:false,kind:'',target:'',skip:[],notice:'',busy:false,phase:'plan',step:-1,anim:null,sig:''}
 const voiceKey='sp.navVoice'
 let voiceOn=(()=>{try{return localStorage.getItem(voiceKey)!=='0'}catch{return true}})()
 let viVoice=null
 function pickVoice(){try{const v=speechSynthesis.getVoices();viVoice=v.find(x=>/^vi/i.test(x.lang))||null}catch{viVoice=null}}
 if('speechSynthesis' in window){pickVoice();speechSynthesis.onvoiceschanged=()=>{pickVoice();if(st.open)paint()}}
 const canSpeak=()=>'speechSynthesis' in window&&!!viVoice

 const ico={
  close:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  spark:'<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  vol:'<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/></svg>',
  mute:'<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>',
  up:'<svg viewBox="0 0 24 24"><path d="M12 20V5M6 11l6-6 6 6"/></svg>',
  left:'<svg viewBox="0 0 24 24"><path d="M18 20v-7a4 4 0 00-4-4H5M10 4L5 9l5 5"/></svg>',
  right:'<svg viewBox="0 0 24 24"><path d="M6 20v-7a4 4 0 014-4h9M14 4l5 5-5 5"/></svg>',
  park:'<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="4"/><path d="M10 16V8h3a2.5 2.5 0 010 5h-3"/></svg>',
  ok:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  phone:'<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/></svg>',
  swap:'<svg viewBox="0 0 24 24"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>'
 }

 /* ---------- Hình học tuyến đường ---------- */
 const pub=()=>{const m=db?.lotmap?.published;return m&&m.z?m:null}
 function routeOf(id){
  const m=pub()
  if(m){if(!m.z[id])return null;const g=DYN.geom(m),r=DYN.route(g,id);if(!r)return null
   const ws=Object.values(g.S).map(s=>Math.min(s.w,s.h)).sort((a,b)=>a-b),unit=ws[Math.floor(ws.length/2)]||40
   return {pts:r,unit,dyn:true}}
  if(!LOT.pos[id]||!isDefaultLot())return null
  return {pts:LOT.routePts(id),unit:LOT.W,dyn:false}
 }
 // gộp điểm trùng và các điểm thẳng hàng
 function simplify(P){
  const a=[P[0]]
  for(let k=1;k<P.length;k++){const p=P[k],q=a[a.length-1];if(Math.hypot(p[0]-q[0],p[1]-q[1])>2)a.push(p)}
  for(let k=a.length-2;k>0;k--){
   const [p,q,r]=[a[k-1],a[k],a[k+1]],u=[q[0]-p[0],q[1]-p[1]],v=[r[0]-q[0],r[1]-q[1]]
   const ang=Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]))
   if(ang<.26)a.splice(k,1)
  }
  return a
 }
 const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
 // Khoảng cách chỉ nói theo số ô đỗ trên mặt bằng đã cấu hình (không tự đặt số mét hay thời gian)
 function dist(px,r){const n=Math.round(px/r.unit);return n<=1?'một đoạn ngắn':'qua khoảng '+n+' ô đỗ'}
 function plan(id){
  const r=routeOf(id);if(!r)return null
  const P=simplify(r.pts),n=P.length,legs=[],steps=[]
  if(n<2)return null
  const total=P.slice(1).reduce((s,p,k)=>s+len(P[k],p),0)
  const drive=n>=3?n-2:0           // đoạn cuối là từ làn vào ô
  let turns=0
  for(let k=0;k<drive;k++){
   const L=len(P[k],P[k+1])
   if(k==0){steps.push({icon:'up',t:'Qua cổng VÀO, đi thẳng theo làn '+dist(L,r)})}
   else{
    const u=[P[k][0]-P[k-1][0],P[k][1]-P[k-1][1]],v=[P[k+1][0]-P[k][0],P[k+1][1]-P[k][1]],cr=u[0]*v[1]-u[1]*v[0]
    const right=cr>0;turns++
    steps.push({icon:right?'right':'left',t:(right?'Rẽ phải':'Rẽ trái')+', đi tiếp '+dist(L,r)})
   }
   legs.push([k,k+1,steps.length-1])
  }
  // phía của ô so với hướng xe chạy ở đoạn cuối
  let side=''
  if(n>=3){const a=P[n-3],b=P[n-2],c=P[n-1],u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]],cr=u[0]*v[1]-u[1]*v[0];side=cr>0?'bên phải':'bên trái'}
  const extra=(aiPicks().find(x=>x.id==id)?.why||[]).includes('Gần lối đi bộ')?' · gần lối đi bộ':''
  const findCar=st.kind=='parked'&&st.target==id
  steps.push({icon:'park',t:findCar?'Xe của bạn nằm '+(side||'phía trước')+', tại ô '+id+' · Khu '+id[0]+extra+'.':'Ô '+id+' ở '+(side||'phía trước')+' · Khu '+id[0]+extra+'. Giảm tốc và đỗ xe vào ô.'})
  legs.push([n-2,n-1,steps.length-1])
  return {r,P,legs,steps,total,turns,side}
 }

 /* ---------- Xác định ô phù hợp cho từng khách ---------- */
 const me=()=>{try{return user()||null}catch{return null}}
 function decide(){
  const p=me(),valid=!!(p&&p.end>=today()),own=mine()
  if(own)return {kind:slot(own).s=='held'?'held':'parked',target:own}
  if(valid&&p.fixed)return {kind:'fixed',target:p.fixed}
  const picks=aiPicks().filter(x=>!st.skip.includes(x.id))
  const list=picks.length?picks:aiPicks()
  if(!list.length)return {kind:'full',target:''}
  return {kind:valid?'flex':'visit',target:list[0].id,pick:list[0]}
 }
 function info(){
  const t=st.target,p=aiPicks().find(x=>x.id==t)
  if(st.kind=='held')return {chip:'Đang giữ cho bạn',why:['Ô bạn đã giữ trước'],score:null}
  if(st.kind=='parked')return {chip:'Xe của bạn đang ở đây',why:['Dẫn đường tới vị trí xe của bạn'],score:null}
  if(st.kind=='fixed')return {chip:'Ô riêng theo vé cố định',why:['Ô đã được cấp cho xe '+esc(me()?.plate||'')],score:null}
  return {chip:st.kind=='flex'?'ParkAI đề xuất · chưa giữ':'ParkAI đề xuất',why:p?p.why:[],score:p?p.score:null}
 }

 /* ---------- Mở / đóng ---------- */
 function el(){let e=document.getElementById('navSheet');if(!e){e=document.createElement('div');e.id='navSheet';e.className='navSheet';e.setAttribute('role','dialog');e.setAttribute('aria-modal','true');e.setAttribute('aria-label','ParkAI dẫn đường');document.body.appendChild(e)}return e}
 async function open(){
  stop();st={...st,open:true,skip:[],notice:'',busy:true,phase:'plan',step:-1}
  document.body.classList.add('navOpen')
  el().innerHTML='<div class="nvPanel"><div class="nvHead"><span class="nvLogo">'+ico.spark+'</span><div><b>ParkAI Smart Navigation</b><small>Đang kiểm tra dữ liệu bãi xe…</small></div>'+closeBtn()+'</div><div class="nvLoading"><i></i><i></i><i></i><span>ParkAI đang kiểm tra loại vé, chỗ đã giữ và ô trống mới nhất</span></div></div>'
  el().hidden=false
  try{await reloadState(true)}catch{}
  st.busy=false
  choose();paint()
 }
 function close(){stop();st.open=false;const e=document.getElementById('navSheet');if(e){e.hidden=true;e.innerHTML=''}document.body.classList.remove('navOpen')}
 const closeBtn=()=>'<button type="button" class="nvX" onclick="NAV.close()" aria-label="Đóng">'+ico.close+'</button>'
 function choose(){const d=decide();st.kind=d.kind;st.target=d.target;st.sig=sig()}
 const sig=()=>st.target?st.kind+'|'+st.target+'|'+(slot(st.target)?.s||'')+'|'+(slot(st.target)?.rev||0):st.kind

 /* ---------- Giữ chỗ trên máy chủ ---------- */
 async function hold(){
  if(st.busy||st.kind!='flex')return
  const id=st.target,p=me();st.busy=true;paint()
  try{
   await api('update/slot',{id,action:'hold',rev:slot(id).rev,plate:p.plate})
   await reloadState(true)
   st.notice='';st.busy=false;choose()
   if(st.kind=='held'){paint();start()}else paint()
  }catch(e){
   st.busy=false
   try{await reloadState(true)}catch{}
   if(/thay đổi|chọn ô khác|409/i.test(e.message)){
    st.skip.push(id);choose()
    st.notice=st.target?'Ô '+id+' vừa được khách khác chọn. ParkAI đã đề xuất ô '+st.target+' thay thế.':'Ô '+id+' vừa được khách khác chọn và bãi đã hết chỗ trống.'
   }else{choose();st.notice=e.message}
   paint()
  }
 }
 function other(){if(!['flex','visit'].includes(st.kind))return;stop();st.skip.push(st.target);if(!aiPicks().some(x=>!st.skip.includes(x.id)))st.skip=[st.target];choose();st.notice='';st.phase='plan';paint()}

 /* ---------- Giao diện ---------- */
 function stats(pl){
  const cells=[['Số lần rẽ',pl.turns?pl.turns+' lần':'Đi thẳng'],['Ô đỗ nằm',pl.side||'phía trước'],['Vị trí','Khu '+st.target[0]]]
  return '<div class="nvStats">'+cells.map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'
 }
 function mapBox(){
  const m=pub()
  return '<div class="nvMap lotMap mode-2d"><div class="nvMapIn">'+(m?DYN.svg(m,st.target):LOT.svg(st.target))+'</div><div class="nvCur" hidden></div><span class="nvTag">Tuyến gợi ý · không phải vị trí thực tế của xe</span></div>'
 }
 function stepsHtml(pl){
  return '<ol class="nvSteps">'+pl.steps.map((s,k)=>'<li class="'+(k==st.step?'on':k<st.step?'done':'')+'" data-k="'+k+'"><i>'+ico[s.icon]+'</i><span>'+esc(s.t)+'</span></li>').join('')+'</ol>'
 }
 function voiceBtn(){
  if(!('speechSynthesis' in window))return ''
  if(!canSpeak())return '<span class="nvVoice off" title="Thiết bị chưa có giọng đọc tiếng Việt">'+ico.mute+'Chỉ hiển thị chữ</span>'
  return '<button type="button" class="nvVoice'+(voiceOn?' on':'')+'" onclick="NAV.voice()" aria-pressed="'+voiceOn+'">'+(voiceOn?ico.vol+'Giọng nói: Bật':ico.mute+'Giọng nói: Tắt')+'</button>'
 }
 function primary(){
  const t=st.target,s=slot(t)
  if(st.phase=='done')return doneHtml()
  if(st.kind=='flex')return ['<button type="button" class="nvGo" '+(st.busy?'disabled':'')+' onclick="NAV.hold()">'+ico.park+(st.busy?'Đang giữ ô '+t+'…':'Giữ ô '+t+' và bắt đầu dẫn đường')+'</button>',
   '<p class="nvSmall">ParkAI giữ ô cho bạn 15 phút. Máy chủ kiểm tra để không khách nào khác giữ trùng ô.</p>']
  const label=st.kind=='parked'?'Dẫn tôi tới xe của tôi':st.phase=='run'?'Phát lại hướng dẫn':'Bắt đầu dẫn đường'
  const note=st.kind=='visit'?'<p class="nvSmall">Vé lượt không giữ trước. Nếu ô '+t+' có xe trước khi bạn tới, ParkAI sẽ báo và chọn ô khác.</p>'
   :st.kind=='fixed'&&s?.s=='busy'?'<p class="nvSmall warn">Ô riêng '+t+' đang ghi nhận có xe. ParkAI không tự đổi ô vé cố định, vui lòng gọi quầy để được hỗ trợ.</p>':''
  return ['<button type="button" class="nvGo" onclick="NAV.start()">'+ico.play+label+'</button>',note]
 }
 function acts(swap){const [main,extra]=primary();return '<div class="nvActs">'+main+'</div><div class="nvMore">'+extra+(swap||'')+'</div>'}
 function doneHtml(){
  const t=st.target,s=slot(t)
  let act='',msg='Khi xe vào ô, trạng thái được ghi nhận qua quầy, cổng hoặc Camera AI.'
  if(st.kind=='held'&&s?.s=='held'){act='<button type="button" class="nvGo" onclick="confirmAct(\''+t+'\',\'arrive\')">'+ico.ok+'Tôi đã đỗ xe vào ô '+t+'</button>';msg='Bấm xác nhận sau khi xe đã nằm trong ô để hệ thống ghi nhận.'}
  else if(st.kind=='fixed'&&s?.s=='lock'){act='<button type="button" class="nvGo" onclick="confirmAct(\''+t+'\',\'enter\')">'+ico.ok+'Xác nhận xe đã vào ô '+t+'</button>';msg='Bấm xác nhận sau khi xe đã nằm trong ô riêng của bạn.'}
  const replay='<button type="button" class="'+(act?'nvGhost':'nvGo')+'" onclick="NAV.start()">'+ico.play+'Phát lại hướng dẫn</button>'
  if(st.kind=='parked')msg='Xe của bạn đang đỗ tại ô '+t+'. Khi rời bãi, quầy hoặc cổng sẽ ghi nhận và tính phí.'
  return [act||replay,'<div class="nvDone"><b>'+ico.ok+(st.kind=='parked'?'Xe của bạn ở ô '+t:'Bạn đã tới ô '+t+' theo tuyến gợi ý')+'</b><small>'+msg+'</small></div>'+(act?replay:'')]
 }
 function paint(){
  if(!st.open)return
  const e=el(),i=st.target?info():null
  const head='<div class="nvHead"><span class="nvLogo">'+ico.spark+'</span><div><b>ParkAI Smart Navigation</b><small>Đã đến bãi xe</small></div>'+closeBtn()+'</div>'
  const notice=st.notice?'<div class="nvNotice" role="status">'+esc(st.notice)+'</div>':''
  if(st.kind=='full'||!st.target){
   e.innerHTML='<div class="nvPanel">'+head+notice+'<div class="nvFull"><b>Bãi xe đã hết chỗ</b><small>ParkAI không tìm thấy ô trống phù hợp lúc này. Hệ thống sẽ cập nhật ngay khi có xe rời bãi.</small>'
    +'<a class="nvGo" href="tel:0818070778">'+ico.phone+'Gọi quầy 0818 070 778</a></div></div>'
   return
  }
  const pl=plan(st.target)
  const until=st.kind=='held'?'<span class="nvTimer">Giữ đến '+new Date(slot(st.target).until).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})+' · còn <b id="nvLeft" data-until="'+slot(st.target).until+'"></b></span>':''
  const best='<div class="nvBest"><img src="assets/cars/car-green.webp" alt="" width="34" height="64"><div><small>'+i.chip+'</small><strong>'+st.target+'</strong><span>'+esc(i.why.join(' · '))+'</span>'+until+'</div>'
   +(i.score!=null?'<em><b>'+i.score+'</b>/100 điểm</em>':'')+'</div>'
  const swap=['flex','visit'].includes(st.kind)&&st.phase=='plan'&&aiPicks().length>1?'<button type="button" class="nvGhost sm" onclick="NAV.other()">'+ico.swap+'Ô khác</button>':''
  if(!pl){
   e.innerHTML='<div class="nvPanel">'+head+notice+best+'<div class="nvFull"><b>Chưa có tuyến đường tới ô '+st.target+'</b><small>Sơ đồ bãi chưa có làn đường đã xác nhận tới ô này. Vui lòng đi theo biển chỉ dẫn Khu '+st.target[0]+' hoặc hỏi nhân viên.</small></div>'+swap+'</div>'
   return
  }
  e.innerHTML='<div class="nvPanel">'+head+notice
   +'<div class="nvBody"><div class="nvLeft">'+best+stats(pl)+mapBox()+'</div>'
   +'<div class="nvRight"><div class="nvBar"><b>Chỉ dẫn từng bước</b>'+voiceBtn()+'</div>'+stepsHtml(pl)
   +acts(swap)+'</div></div></div>'
  fit(pl);tick()
 }
 // phóng sơ đồ vào khu vực tuyến đường để dễ nhìn trên điện thoại
 function fit(pl){
  const svg=document.querySelector('#navSheet .nvMapIn svg');if(!svg)return
  const vb=svg.viewBox.baseVal,xs=pl.P.map(p=>p[0]),ys=pl.P.map(p=>p[1]),pad=pl.r.unit*2.2
  let x0=Math.max(vb.x,Math.min(...xs)-pad),x1=Math.min(vb.x+vb.width,Math.max(...xs)+pad),y0=Math.max(vb.y,Math.min(...ys)-pad),y1=Math.min(vb.y+vb.height,Math.max(...ys)+pad)
  const ar=(svg.clientWidth/svg.clientHeight)||1.6,w=x1-x0,h=y1-y0
  if(w/h<ar){const nw=h*ar,c=(x0+x1)/2;x0=Math.max(vb.x,c-nw/2);x1=Math.min(vb.x+vb.width,x0+nw)}else{const nh=w/ar,c=(y0+y1)/2;y0=Math.max(vb.y,c-nh/2);y1=Math.min(vb.y+vb.height,y0+nh)}
  svg.setAttribute('viewBox',[x0,y0,x1-x0,y1-y0].map(v=>v.toFixed(1)).join(' '))
  // xe dẫn đường riêng của màn hình này (điều khiển theo từng bước)
  const ns='http://www.w3.org/2000/svg',g=document.createElementNS(ns,'g');g.setAttribute('class','nvCar');g.style.opacity=0
  const im=document.createElementNS(ns,'image'),cw=pl.r.unit*.62,ch=cw*1.95
  im.setAttribute('href','assets/cars/car-green.webp');im.setAttribute('x',-cw/2);im.setAttribute('y',-ch/2);im.setAttribute('width',cw);im.setAttribute('height',ch)
  g.appendChild(im);svg.appendChild(g)
  const p0=pl.P[0],a=Math.atan2(pl.P[1][1]-p0[1],pl.P[1][0]-p0[0])*180/Math.PI+90
  g.setAttribute('transform','translate('+p0[0]+' '+p0[1]+') rotate('+a+')')
  if(st.phase=='run'||st.phase=='done'){const q=pl.P[pl.P.length-1],b=pl.P[pl.P.length-2];g.style.opacity=1;g.setAttribute('transform','translate('+q[0]+' '+q[1]+') rotate('+(Math.atan2(q[1]-b[1],q[0]-b[0])*180/Math.PI+90)+')')}
 }
 function tick(){const t=document.getElementById('nvLeft');if(!t)return;const s=Math.max(0,Math.ceil((+t.dataset.until-Date.now())/1000));t.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
 setInterval(tick,1000)

 /* ---------- Dẫn đường: animation + giọng nói ---------- */
 function say(t){
  if(!voiceOn||!canSpeak())return
  try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t.replace(/~/g,'khoảng ').replace(/(\d+) m\b/g,'$1 mét').replace(/·/g,','));u.lang='vi-VN';u.voice=viVoice;u.rate=1;speechSynthesis.speak(u)}catch{}
 }
 function stop(){if(st.anim){cancelAnimationFrame(st.anim.raf);st.anim=null}try{speechSynthesis.cancel()}catch{}}
 function start(){
  if(!st.target)return
  stop()
  const pl=plan(st.target);if(!pl)return
  st.phase='run';st.step=0;paint()
  const svg=document.querySelector('#navSheet .nvMapIn svg'),car=svg?.querySelector('.nvCar');if(!car)return
  car.style.opacity=1
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches
  const speed=pl.r.unit*(reduce?40:3.2)      // đơn vị sơ đồ / giây
  const legs=pl.legs.map(([a,b,s])=>({a:pl.P[a],b:pl.P[b],s,d:Math.max(.9,len(pl.P[a],pl.P[b])/speed)}))
  let li=-1,t0=0
  const setStep=k=>{st.step=k;document.querySelectorAll('#navSheet .nvSteps li').forEach((x,j)=>{x.className=j==k?'on':j<k?'done':''});const list=document.querySelector('#navSheet .nvSteps'),on=list?.querySelector('li.on');if(list&&on&&list.scrollHeight>list.clientHeight+4)list.scrollTo({top:on.offsetTop-list.offsetTop-8,behavior:'smooth'});const cur=document.querySelector('#navSheet .nvCur');if(cur){cur.hidden=false;cur.innerHTML='<i>'+ico[pl.steps[k].icon]+'</i><span>'+esc(pl.steps[k].t)+'</span>'}say(pl.steps[k].t)}
  const frame=now=>{
   if(!st.anim)return
   if(li<0||(now-t0)/1000>=legs[li].d+(legs[li].pause||0)){
    li++;if(li>=legs.length){st.anim=null;st.step=pl.steps.length;st.phase='done';setTimeout(()=>{if(st.open&&st.phase=='done'){const cur=document.querySelector('#navSheet .nvCur');if(cur)cur.hidden=true;const k=document.querySelector('#navSheet .nvActs'),m=document.querySelector('#navSheet .nvMore');const [a,b]=primary();if(k)k.innerHTML=a;if(m)m.innerHTML=b;document.querySelectorAll('#navSheet .nvSteps li').forEach(x=>x.className='done')}},400);return}
    t0=now;legs[li].pause=li<legs.length-1?.7:0
    if(legs[li].s!==st.step||li==0)setStep(legs[li].s)
   }
   const L=legs[li],f=Math.min(1,(now-t0)/1000/L.d),e=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2
   const x=L.a[0]+(L.b[0]-L.a[0])*e,y=L.a[1]+(L.b[1]-L.a[1])*e,ang=Math.atan2(L.b[1]-L.a[1],L.b[0]-L.a[0])*180/Math.PI+90
   car.setAttribute('transform','translate('+x.toFixed(1)+' '+y.toFixed(1)+') rotate('+ang.toFixed(1)+')')
   st.anim.raf=requestAnimationFrame(frame)
  }
  st.anim={raf:requestAnimationFrame(frame)}
 }
 function voice(){voiceOn=!voiceOn;try{localStorage.setItem(voiceKey,voiceOn?'1':'0')}catch{};if(!voiceOn)try{speechSynthesis.cancel()}catch{};const b=document.querySelector('#navSheet .nvVoice');if(b)b.outerHTML=voiceBtn();if(voiceOn&&st.step>=0&&st.step<(plan(st.target)?.steps.length||0))say(plan(st.target).steps[st.step].t)}

 /* ---------- Đồng bộ thời gian thực (WebSocket → render) ---------- */
 function sync(){
  if(!st.open||st.busy||!db)return
  if(sig()===st.sig)return
  const prev={kind:st.kind,target:st.target},s=st.target?slot(st.target):null
  let note=''
  if(prev.kind=='held'&&s&&s.s=='busy'&&mine()==prev.target){note='Đã ghi nhận xe của bạn tại ô '+prev.target+'. Chúc bạn một ngày tốt lành!'}
  else if(prev.kind=='held'&&(!s||s.s!='held')){note='Thời gian giữ ô '+prev.target+' đã kết thúc. ParkAI đã kiểm tra lại các ô trống.'}
  else if(prev.kind=='fixed'){st.sig=sig();if(st.phase!='run')paint();return}   // vé cố định: không bao giờ tự đổi ô
  else if(['flex','visit'].includes(prev.kind)&&s&&s.s!='free'){note='Ô '+prev.target+' vừa '+(s.s=='held'?'được khách khác giữ':s.s=='lock'?'tạm khóa':'có xe')+'. '}
  stop();choose()
  if(note&&['flex','visit'].includes(prev.kind)&&st.target&&st.target!=prev.target)note+='ParkAI đã đề xuất ô '+st.target+' thay thế.'
  if(note)st.notice=note
  if(st.target!=prev.target||st.kind!=prev.kind){st.phase='plan';st.step=-1}
  paint()
 }

 return {open,close,hold,start,other,voice,sync,plan}
})()
// Đồng bộ màn hình dẫn đường mỗi khi dữ liệu bãi thay đổi
{const _render=render;render=function(){const r=_render.apply(this,arguments);try{NAV.sync()}catch(e){console.error(e)}return r}}
