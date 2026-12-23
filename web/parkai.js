const botSound=(()=>{
 let ctx=null,on=true
  const tone=(f,t0,d,v=.11,type='sine')=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(f,ctx.currentTime+t0);g.gain.setValueAtTime(0,ctx.currentTime+t0);g.gain.linearRampToValueAtTime(v,ctx.currentTime+t0+.015);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+t0+d);o.connect(g).connect(ctx.destination);o.start(ctx.currentTime+t0);o.stop(ctx.currentTime+t0+d+.02)}
 return{get on(){return on},set on(v){on=v},play(kind){
  if(!on)return
  try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume()
   if(kind==='send'){tone(660,0,.09,.06,'triangle')}
   else if(kind==='notice'){tone(520,0,.16,.08);tone(440,.12,.2,.07)}
   else{tone(784,0,.14);tone(1047,.09,.18);tone(1319,.19,.32,.09)}
  }catch{}
 }}
})()
// Floating assistant. Keep conversations scoped to this tab and the selected user.
const parkBot = (()=>{
 const root=document.createElement('div')
 root.id='parkAI'
 document.body.append(root)
 const icon='<span class="botLogo"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M16 4v4M14 4h4M4 15v5M28 15v5"/><rect x="7" y="8" width="18" height="18" rx="7"/><path class="botEyes" d="M12.5 15v2M19.5 15v2"/><path d="M13 21q3 2 6 0"/></svg></span>'
 let context='',open=false,busy=false,thread=[],generation=0
 const el=s=>root.querySelector(s)
 const current=()=>[db?.me?.id||'local',guest()?'guest':'admin',guest()?user()?.plate:''].join('/')
 function reset(){
  generation++;thread=[];busy=false;open=false;context='';root.innerHTML=''
 }
 function mount(){
  if(!db)return reset()
  if(context!==current()){
   reset();context=current()
   root.innerHTML=`<button class="botLaunch" aria-label="Hỏi ParkAI" aria-expanded="false" aria-controls="parkDialog">${icon}<span><strong>Hỏi ParkAI</strong><small>${guest()?'Trợ lý đỗ xe':'Trợ lý quản lý'}</small></span></button>
   <section id="parkDialog" role="dialog" aria-label="Hỏi ParkAI" hidden>
    <div class="botHead"><span class="botLogo bot2" aria-hidden="true"><img src="parkbot.webp" alt=""></span><div><strong>ParkAI</strong><b class="botBadge">${guest()?'KHÁCH':'QUẢN LÝ'}</b><small>${guest()?'Trợ lý đỗ xe thông minh':'Trợ lý quản lý bãi xe'}</small></div>
     <button data-bot="reset" title="Cuộc trò chuyện mới" aria-label="Cuộc trò chuyện mới">↻</button>
     <button data-bot="close" aria-label="Đóng ParkAI">×</button></div>
    <div class="botLog" role="log" aria-live="polite"></div>
    <div class="botChoices"></div>
    <form class="botEntry"><input autocomplete="off" maxlength="160" aria-label="Tin nhắn ParkAI" placeholder="Hỏi ParkAI về chỗ đỗ, vé tháng…" required><button aria-label="Gửi tin nhắn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 3 10l8 3 3 8zM11 13 21 3"/></svg></button></form>
    <small class="botPrivacy"></small>
   </section>`
   el('.botLaunch').onclick=()=>toggle(true)
   el('[data-bot=close]').onclick=()=>toggle(false)
      el('[data-bot=reset]').onclick=()=>{generation++;busy=false;thread=[];el('input').value='';paint();el('input').focus()}
   el('form').onsubmit=e=>{e.preventDefault();if(!busy){const q=el('input').value;el('input').value='';sendQuestion(q)}}
   el('.botChoices').onclick=e=>{const b=e.target.closest('button');if(b)sendQuestion(b.textContent)}
  }
  paint()
 }
 function toggle(value){
  open=value
  el('section').hidden=!open;el('.botLaunch').hidden=open
  el('.botLaunch').setAttribute('aria-expanded',String(open))
  if(open){paint();el('input').focus({preventScroll:true})}
  else el('.botLaunch').focus({preventScroll:true})
 }
 const snow='<svg viewBox="0 0 24 24"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5M3 10.3l3.4.9-.9 3.4M21 13.7l-3.4-.9.9-3.4M3.9 13.9l3.4-.9.9 3.4M20.1 10.1l-3.4.9-.9-3.4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
 let waitSteps=['Đang suy nghĩ']
 function stepsFor(q){
  const x=normalize(q),i=(q.toUpperCase().match(/\b[ABC]\d\d\b/)||[])[0]
  if(/^(xin )?chao|^hi\b|^hello|^alo|ban la ai|ten (ban|gi)|lam duoc gi|giup duoc gi/.test(x))return ['Đang chào bạn','Đang soạn lời giới thiệu']
  if(/cam on|thank/.test(x))return ['Đang đọc lời nhắn']
  if(/^(giu|huy|khoa|mo)\b/.test(x)&&i)return ['Đang kiểm tra ô '+i,'Đang xem quyền thao tác']
  if(i)return ['Đang tra cứu ô '+i,'Đang xem trạng thái ô']
  if(/gia|phi|bao nhieu tien|bang gia|tinh tien|mat bao nhieu/.test(x))return ['Đang xem bảng giá','Đang tính phí gửi xe']
  if(/thanh toan|chuyen khoan|qr|tien mat|hoa don/.test(x))return ['Đang xem cách thanh toán','Đang kiểm tra đơn của bạn']
  if(/ve thang|dang ky|gia han|het han/.test(x))return ['Đang xem vé tháng','Đang kiểm tra thời hạn vé']
  if(/xe (cua )?(toi|minh)|o cua toi|dau roi|o dau/.test(x))return ['Đang tìm xe của bạn','Đang xem vị trí đã ghi nhận']
  if(/trong|cho do|con cho|khu|goi y|o nao|bai/.test(x))return ['Đang tra sơ đồ bãi','Đang tìm ô phù hợp']
  if(/gio|mo cua|dong cua|dia chi|o dau|hotline|lien he|so dien thoai/.test(x))return ['Đang tìm thông tin liên hệ']
  if(/camera|nhan dien|yolo|bien so/.test(x))return ['Đang xem dữ liệu camera','Đang phân tích nhận diện']
  if(/doanh thu|bao cao|thong ke|luot/.test(x))return ['Đang tổng hợp số liệu','Đang lập báo cáo']
  return ['Đang đọc câu hỏi','Đang soạn câu trả lời']
 }
 function paint(){
  if(!context)return
  const guestView=guest(),online=db.aiProvider
  const chips=guestView?['Tìm chỗ trống','Giá vé tháng','Xe tôi ở đâu?','Cách giữ chỗ']:['Tình trạng bãi','Khu nào trống nhất?','Giá vé tháng',...(best()?['Giữ '+best()]:[])]
  el('.botChoices').innerHTML=chips.map(t=>'<button type="button" '+(busy?'disabled':'')+'>'+esc(t)+'</button>').join('')
  el('.botPrivacy').textContent=online?'ParkAI trả lời tự động theo dữ liệu bãi. Tránh nhập thông tin riêng.':'Tra cứu tại bãi. Vui lòng không gửi thông tin cá nhân.'
  el('.botEntry button').disabled=busy
  const log=el('.botLog')
  log.innerHTML=`<div class="botIntro">Xin chào! Mình là ParkAI. ${guestView?'Bạn cần tìm chỗ đỗ xe? Mình có thể gợi ý ô trống, tra vị trí xe hoặc hướng dẫn đăng ký vé tháng.':'Mình có thể kiểm tra từng khu, tra cứu giá vé và giúp bạn giữ hoặc khóa ô sau khi xác nhận.'}</div>`+
    thread.map((m,n)=>'<div class="botBubble '+(m.self?'botSelf':'')+(m.fresh?' botFresh':'')+'">'+(m.fresh?'':esc(m.text))+'</div>').join('')+
    (busy?'<div class="botBubble botWait"><span class="bwBot"><img src="parkbot.webp" alt=""><span class="bwFx">'+snow+snow+snow+'</span></span><span class="bwRoad"><b></b></span><span class="bwText'+(waitSteps.length<2?' one':'')+'">'+waitSteps.map(t=>'<em>'+esc(t)+'</em>').join('')+'</span><span class="bwDots"><i></i><i></i><i></i></span></div>':'')
  log.scrollTop=log.scrollHeight
  const f=log.querySelector('.botFresh');if(f)typeOut(f,thread.find(m=>m.fresh))
 }
  function typeOut(node,m){
  const t=m.text;delete m.fresh;let i=0;node.classList.add('typing')
  const log=node.parentNode,step=Math.max(1,Math.ceil(t.length/90))
  const tick=()=>{i=Math.min(t.length,i+step);node.textContent=t.slice(0,i);log.scrollTop=log.scrollHeight;if(i<t.length)setTimeout(tick,16);else node.classList.remove('typing')}
  tick()
 }
 function zone(k){return ids.filter(i=>i[0]===k&&slot(i).s==='free').length}
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().trim()
 function lookup(q){
  const x=normalize(q),i=x.match(/\b[abc]\d\d\b/)?.[0].toUpperCase()
  const p=guest()?user():null
  const free=count('free')
  const status='Bãi có '+free+'/'+ids.length+' ô trống, '+count('busy')+' ô có xe, '+count('held')+' ô đang giữ và '+count('lock')+' ô khóa hoặc dành riêng.'
  if(/^((xin )?chao|hello|hi)\b.{0,12}$/.test(x))return ['Chào bạn! '+status]
  if(/^(giu|huy|khoa|mo)( cho| o| khoa)? [abc]\d\d[.!?]?$/.test(x)&&i){
   const a={giu:'hold',huy:'cancel',khoa:'lock',mo:'open'}[x.split(' ')[0]]
   if(!ids.includes(i))return ['Không tìm thấy mã ô '+i+'.']
   if(guest()&&!p)return ['Bạn cần có vé tháng còn hạn. Vào Vé xe để đăng ký.']
   if(!allowed(i).includes(a))return [i+' · '+names[slot(i).s]+'. Bạn chưa thể thực hiện thao tác này.']
   return ['Vui lòng kiểm tra và xác nhận '+actions[a].toLowerCase()+' tại '+i+'.',()=>confirmAct(i,a)]
  }
  if(i&&/^(tra cuu |kiem tra |o )?[abc]\d\d( con trong( khong)?| the nao| co trong khong)?[?.!]*$/.test(x))return [ids.includes(i)?i+' · '+names[slot(i).s]+'.':'Mã ô không có trên sơ đồ.']
  if(/xe (cua )?(toi|minh)|ve (cua )?(toi|minh)/.test(x)&&guest()){
   if(!p)return [pending()?'Vé đang chờ xác nhận thu. Xem mã đơn trong Thanh toán.':'Bạn chưa có vé. Chọn Vé xe để đăng ký.']
   const at=mine()
   return [(at?(slot(at).s==='held'?'Đang giữ ô ':'Đã ghi nhận xe tại ô ')+at:p.fixed?'Ô riêng của bạn là '+p.fixed:'Chưa ghi nhận vị trí xe.')+' Vé '+p.type.toLowerCase()+' '+(p.end<today()?'đã hết hạn':'đến '+dateVN(p.end))+'.']
  }
  if(/^(gia ve|bang gia|gia ve thang|ve thang|ve nam|gia ve nam|phi gui xe)[?.!]*$/.test(x))return ['Vé 30 ngày linh hoạt '+money(plans.flex)+', cố định '+money(plans.fixed)+'. Kỳ hạn 1, 3, 6 tháng hoặc vé năm: linh hoạt '+money(plans.flex*10)+', cố định '+money(plans.fixed*10)+' (tặng 2 tháng).']
  if(/^(tim cho trong|goi y cho do|cho trong|con bao nhieu o trong|tinh trang bai|tra cuu)[?.!]*$/.test(x)){
   const hint=p?.fixed?'Ô riêng của bạn là '+p.fixed+'.':p&&mine()?'Vị trí của bạn là '+mine()+'.':free?'Gợi ý ô '+best()+'.':'Hiện chưa có ô trống.'
   return [status+' '+hint]
  }
  if(/khu nao.*(nhat|nhieu)/.test(x)){
   const ks=zoneKeys(),n=Math.max(...ks.map(zone))
   return [n?'Khu '+ks.filter(k=>zone(k)===n).join(' và ')+' còn nhiều chỗ nhất với '+n+' ô trống.':'Hiện bãi không có ô trống.']
  }
  const k=x.match(/khu ([abc])\b/)?.[1].toUpperCase()
  if(k&&x.includes('trong'))return ['Khu '+k+' còn '+zone(k)+' ô trống. '+ids.filter(i=>i[0]===k&&slot(i).s==='free').join(', ')]
  if(x==='cach giu cho')return ['Với vé linh hoạt, chọn một ô trống trên sơ đồ rồi nhấn Giữ chỗ. Bạn có 15 phút để đến và xác nhận đã đỗ.']
  const local=offline(x,status)
  if(local&&local.always)return [local.text]
  if(!db.aiProvider)return [local?local.text:'Mình chưa hiểu câu này. Bạn có thể hỏi “Còn chỗ trống không”, “Giá vé tháng”, “Xe tôi ở đâu” hoặc nhập mã ô như B05.']
 }
 function offline(x,status){
  const P=money(plans.flex),F=money(plans.fixed)
  const r=(text,always=true)=>({text,always})
  if(/^(xin )?chao|^hi\b|^hello|^alo|^hey/.test(x)&&x.length<25)return r('Chào bạn! Mình là ParkAI, trợ lý của bãi xe An Phú. '+status+' Bạn cần tìm chỗ, xem vé hay thanh toán?')
  if(/ban la ai|ban ten gi|ten ban|ban la gi|parkai la/.test(x))return r('Mình là ParkAI, trợ lý ảo của SmartParking AI tại bãi đỗ xe ngoài trời An Phú. Mình giúp bạn tìm ô trống, tra vị trí xe, xem giá vé và hướng dẫn thanh toán QR.')
  if(/lam (duoc )?gi|giup (duoc )?gi|chuc nang/.test(x))return r('Mình có thể: báo số ô trống và gợi ý ô tốt nhất, tra vị trí xe của bạn, báo giá vé lượt, vé tháng, vé năm, hướng dẫn đăng ký, gia hạn và thanh toán QR.')
  if(/cam on|thank/.test(x))return r('Rất vui được giúp bạn! Chúc bạn đỗ xe thuận lợi 🚗')
  if(/(con|het|co) (cho|o)( trong)?|cho trong|o trong|con trong|het cho|day chua|kin cho/.test(x))return r(status+(count('free')?' Gợi ý ô '+best()+'.':' Hiện bãi đã kín chỗ.'))
  if(/gio mo|mo cua|dong cua|may gio|24\/7|hoat dong/.test(x))return r('Bãi xe An Phú mở cửa 24/7, kể cả ngày lễ.')
  if(/chi duong|duong (den|toi|di)|(den|toi) bai|ban do|google ?map|dan duong|lam sao (den|toi)/.test(x))return r(GEO.mapsUrl()?'Bấm “Chỉ đường đến bãi xe” ở Trang chủ hoặc trang Tìm chỗ đỗ, Google Maps sẽ dẫn bạn tới đúng cổng vào bãi. Tới cổng, bấm “Tôi đã đến bãi xe”: ParkAI kiểm tra vé, giữ ô phù hợp và chỉ đường từng bước tới chỗ đỗ.':'Bãi đang cập nhật vị trí trên bản đồ. Bạn gọi hotline 0818 070 778 để được chỉ đường nhé.')
  if(/hotline|so dien thoai|sdt|goi|lien he/.test(x))return r('Bạn gọi hotline 0818 070 778 hoặc bấm nút Liên hệ ở góc màn hình. Email: hotro@smartparking-ai.vn.')
  if(/dia chi|o dau vay|nam o dau|duong nao/.test(x)&&!/xe (cua )?(toi|minh)/.test(x))return r(db?.lotmap?.geo?.address?'Bãi xe nằm tại '+db.lotmap.geo.address+'. Bấm “Chỉ đường đến bãi xe” để Google Maps dẫn đường.':'Bãi xe nằm tại Khu đô thị An Phú, TP. Thủ Đức, TP. Hồ Chí Minh, tầng B1.')
  if(/ve nam|1 nam|mot nam|365/.test(x))return r('Vé năm 365 ngày: linh hoạt '+money(plans.flex*10)+', cố định '+money(plans.fixed*10)+'. Tặng 2 tháng so với mua lẻ.')
  if(/ve luot|gui (xe )?(theo )?(gio|luot)|phi gui|bao nhieu tien|tinh tien|mat bao nhieu/.test(x))return r('Vé lượt ô tô: miễn phí 10 phút đầu, 25.000 đ cho 2 giờ đầu, thêm 10.000 đ mỗi giờ, tối đa 200.000 đ mỗi 24 giờ. Xe có vé tháng còn hạn không mất phí.')
  if(/gia|ve thang|bang gia/.test(x))return r('Vé tháng linh hoạt '+P+', cố định '+F+' mỗi 30 ngày. Có kỳ 1, 3, 6 tháng và vé năm (tặng 2 tháng).')
  if(/gia han/.test(x))return r('Vào Vé tháng, bấm Gia hạn, chọn 1, 3, 6 tháng hoặc 1 năm rồi thanh toán QR. Ngày mới được cộng tiếp từ hạn cũ.')
  if(/thanh toan|chuyen khoan|qr|tien mat/.test(x))return r('Mở mục Thanh toán để quét mã QR bằng app ngân hàng, vé kích hoạt ngay khi ngân hàng báo có. Bạn cũng có thể trả tiền mặt tại quầy.')
  if(/dang ky/.test(x))return r('Vào Vé tháng, nhập họ tên và biển số, chọn gói, thời hạn rồi thanh toán QR hoặc tiền mặt.')
  if(/giu cho|giu o/.test(x))return r('Vé linh hoạt giữ được một ô trống trong 15 phút. Chọn ô trên sơ đồ, bấm Giữ chỗ rồi xác nhận khi đỗ xe.')
  if(/trong|bao nhieu|con cho/.test(x))return r(status,false)
  return null
 }
 async function sendQuestion(raw,inline=false){
  const q=raw.trim()
  if(!q||busy||!db)return
  if(/sk-[a-z\d_-]{12,}/i.test(q)){toast('Vui lòng không nhập khóa bí mật vào chat.');return}
  const gen=generation
  const history=thread.filter(m=>m.self).slice(-2).map(m=>m.text)
  thread.push({self:true,text:q})
  waitSteps=stepsFor(q);busy=true;botSound.play('send');paint()
  let text,action,by='Tra cứu tại bãi'
  try{
   const quick=lookup(q)
   if(quick)[text,action]=quick
   else{
    const r=await api('chat',{q,history})
    text=r.answer||(offline(normalize(q),'')||{}).text||r.notice||'AI chưa phản hồi. Bạn vẫn có thể tra cứu theo mã ô.'
    by=r.answer?r.provider:'Thông báo'
   }
  }catch(e){
   const loc=offline(normalize(q),'Bãi có '+count('free')+'/'+ids.length+' ô trống, '+count('busy')+' ô có xe.')
   if(loc){text=loc.text;by='Tra cứu tại bãi'}
   else{text=/nhanh/.test(e?.message||'')?e.message:/hết|lượt/.test(e?.message||'')?'Hôm nay bạn đã dùng hết lượt hỏi AI tự do. Mình vẫn trả lời được các câu về chỗ trống, giá vé, giữ chỗ, thanh toán và mã ô như B05.':'Mạng đang chập chờn, mình chưa gửi được câu hỏi. Bạn thử lại sau ít giây nhé.';by='Thông báo'}
  }
  if(gen!==generation||!db||context!==current())return
  busy=false;thread.push({text,by,fresh:true});botSound.play(by==='Thông báo'?'notice':'reply');thread=thread.slice(-36);paint()
  if(!guest()){
   messages.push([q,text]);messages=messages.slice(-18)
   if((page===0||page===7)&&$('.chatbox')){
    const box=$('.chatbox')
    box.insertAdjacentHTML('beforeend','<div class="msg me">'+esc(q)+'</div><div class="msg">'+esc(text)+'</div>')
    box.scrollTop=box.scrollHeight
   }
  }
  if(action){if(open)toggle(false);action()}
  else if(open&&!inline)el('input').focus({preventScroll:true})
 }
 document.addEventListener('keydown',e=>{if(open&&e.key==='Escape'&&!dlg.open)toggle(false)})
 return {mount,reset,sendQuestion}
})()
