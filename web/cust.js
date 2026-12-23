// Giao diện khách hàng: menu 7 mục và các trang dịch vụ.
const cIc={
 home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
 find:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M9.5 16.5v-9h3.2a2.6 2.6 0 0 1 0 5.2H9.5"/>',
 car:'<path d="M5 16.5V12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12v4.5"/><rect x="3" y="11.5" width="18" height="6" rx="2"/><path d="M6.5 17.5V20M17.5 17.5V20M7 14.5h1.5M15.5 14.5H17"/>',
 ticket:'<path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2.2"/>',
 pay:'<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19M6.5 15h4"/>',
 hist:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7.5V12l3 2"/>',
 help:'<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.5" y="13" width="4.5" height="7" rx="2"/><rect x="17" y="13" width="4.5" height="7" rx="2"/><path d="M19 20a4 4 0 0 1-4 2h-2"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
 more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
 spark:'<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 bolt:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'
}
const ci=(k,s='')=>'<svg class="ci '+s+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+cIc[k]+'</svg>'
const cMenu=[['khach','Trang chủ','home','Tổng quan cá nhân'],['timcho','Tìm chỗ đỗ','find','Sơ đồ bãi và AI đề xuất'],['xecuatoi','Xe của tôi','car','Quản lý phương tiện'],['vethang','Vé tháng','ticket','Đăng ký, gia hạn vé'],['thanhtoan','Thanh toán','pay','Thanh toán và hóa đơn'],['lichsu','Lịch sử','hist','Gửi xe và đặt chỗ'],['hotro','Hỗ trợ','help','Hướng dẫn và liên hệ']]
const cBar=['khach','timcho','vethang','thanhtoan']
let histTab='gui'
function cRoute(){const h=location.hash.slice(1)||'khach';return h=='dangky'?'vethang':cMenu.some(m=>m[0]==h)?h:'khach'}
function client(){
 const p=user(),hash=location.hash,cur=cRoute()
 const nav=cMenu.filter(m=>m[0]!='hotro').map(([k,t,i,d])=>'<button class="'+(cur==k?'current':'')+'" onclick="visit(\''+k+'\')" title="'+d+'">'+ci(i)+'<span>'+t+'</span></button>').join('')
 const pages={khach:()=>homeTiles()+(p?myPass():welcome()),timcho:findPage,xecuatoi:carsPage,vethang:()=>hash=='#dangky'?gateBanner()+registration():passPage(),thanhtoan:()=>pageHead('Thanh toán & hóa đơn','Quét mã QR để thanh toán, xem biên nhận và hóa đơn vé tháng.')+orders(false),lichsu:historyPage,hotro:supportPage}
 main.innerHTML=`<header class="top cTop"><button class="brand" onclick="visit('khach')"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b>SmartParking AI</button>
 <nav class="cNav">${nav}</nav>
 <div class="row"><button class="bell" aria-label="Thông báo" onclick="notices()">${ic(8)}</button><button class="profile" aria-label="Tài khoản" aria-haspopup="menu" aria-expanded="false" onclick="account()"><span class="face"></span><span>${esc(p?customerLabel(p):db.me.email)}</span>⌄</button></div></header>
 <div class="cPage" key="${cur}">${pages[cur]()}</div>
 ${siteFooter()}
 <nav class="cBar">${cBar.map(k=>{const m=cMenu.find(x=>x[0]==k);return '<button class="'+(cur==k?'on':'')+'" onclick="visit(\''+k+'\')">'+ci(m[2])+'<span>'+m[1]+'</span></button>'}).join('')}<button class="${['xecuatoi','lichsu','hotro'].includes(cur)?'on':''}" onclick="moreSheet()" aria-label="Mở menu">${ci('menu')}<span>Menu</span></button></nav>`
 if(hash=='#dangky')quote()
 syncMotion();tick()
}
function pageHead(t,s,r=''){return '<div class="cHead"><div><h1>'+t+'</h1><p class="sub">'+s+'</p></div>'+r+'</div>'}
function moreSheet(){
 if(document.getElementById('cDrawer'))return closeDrawer()
 const cur=cRoute(),p=user(),left=p?daysLeft(p.end):null
 const item=k=>{const m=cMenu.find(x=>x[0]==k);return '<button type="button" class="cdItem'+(cur==k?' on':'')+'" onclick="drawerGo(()=>visit(\''+k+'\'))">'+ci(m[2])+'<span>'+m[1]+'</span></button>'}
 const grp=(t,ks)=>'<p class="cdSec">'+t+'</p>'+ks.map(item).join('')
 const d=document.createElement('div');d.id='cDrawer'
 d.innerHTML='<div class="cdBack" onclick="closeDrawer()"></div><div class="cdPanel" role="dialog" aria-modal="true" aria-label="Menu">'
  +'<div class="cdHead"><span class="cdBrand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b>SmartParking <em>AI</em></span><button type="button" class="cdClose" aria-label="Đóng menu" onclick="closeDrawer()">✕</button></div>'
  +'<button type="button" class="cdUser" onclick="drawerGo(()=>profileModal())"><span class="face"></span><span><b>'+esc(p?customerLabel(p):'Khách hàng')+'</b><small>'+esc(db.me.email)+'</small></span><em class="'+(p?(left<0?'bad':''):'none')+'">'+(p?(left<0?'Hết hạn':'Còn '+left+' ngày'):'Chưa có vé')+'</em></button>'
  +'<nav class="cdNav">'+grp('Gửi xe',['khach','timcho','xecuatoi'])+grp('Vé & thanh toán',['vethang','thanhtoan','lichsu'])+grp('Hỗ trợ',['hotro'])
  +'<button type="button" class="cdItem" onclick="drawerGo(()=>tariffModal())">'+ci('pay')+'<span>Bảng giá</span></button>'
  +'<button type="button" class="cdItem gold" onclick="drawerGo(()=>{visit(\'dangky\');setTimeout(()=>pickTerm(\'flex\',365),350)})"><span class="cdCrown">👑</span><span>Vé năm · tặng 2 tháng</span></button></nav>'
  +'<button type="button" class="cdItem cdOut" onclick="drawerGo(()=>logout())"><svg viewBox="0 0 24 24"><path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4"/><path d="M14 8l4 4-4 4M18 12H9"/></svg><span>Đăng xuất</span></button></div>'
 document.body.appendChild(d);document.body.classList.add('cdOpen')
 requestAnimationFrame(()=>d.classList.add('show'))
 document.addEventListener('keydown',drawerKey)
 setTimeout(()=>d.querySelector('.cdItem.on,.cdItem')?.focus({preventScroll:true}),250)
}
function drawerKey(e){if(e.key=='Escape')closeDrawer()}
function closeDrawer(){const d=document.getElementById('cDrawer');if(!d)return;d.classList.remove('show');document.body.classList.remove('cdOpen');document.removeEventListener('keydown',drawerKey);setTimeout(()=>d.remove(),260)}
function drawerGo(fn){closeDrawer();setTimeout(fn,180)}
function homeTiles(){
 const free=count('free'),s=aiPicks()[0]
 return GEO.trip()+'<div class="tiles">'+[['timcho','find','Tìm chỗ đỗ',free+' ô trống · gợi ý '+(s?s.id:'—')],['vethang','ticket','Vé tháng','Đăng ký hoặc gia hạn'],['thanhtoan','pay','Thanh toán',pending()?pending()+' đơn chờ thanh toán':'Quét QR, xem hóa đơn'],['lichsu','hist','Lịch sử',(db.visits||[]).length+' lượt gửi gần đây']]
  .map(([k,i,t,d],n)=>'<button class="tile" style="--d:'+(n*.06)+'s" onclick="visit(\''+k+'\')"><i>'+ci(i)+'</i><span><b>'+t+'</b><small>'+d+'</small></span></button>').join('')+'</div>'
}
// ---------- AI đề xuất chỗ đỗ ----------

// Khoảng cách tới lối đi bộ giữa bãi trên sơ đồ thiết kế mặc định (đơn vị: số ô)
function liftDistance(i){
 const pub=db.lotmap?.published
 if(pub&&pub.z){                       // Sơ đồ theo camera: dùng quãng đường thật từ cổng vào theo làn đã xác nhận
  if(!pub.z[i])return 14
  const g=DYN.geom(pub),r=DYN.route(g,i);if(!r)return 14
  let len=0;for(let k=1;k<r.length;k++)len+=Math.hypot(r[k][0]-r[k-1][0],r[k][1]-r[k-1][1])
  const unit=Math.max(...Object.values(g.S).map(s=>Math.max(s.w,s.h)))||60
  return Math.min(14,len/unit/2.2)
 }
 const p=LOT.pos[i];if(!p)return 14
 const gx=150+6*64+64,doors=[[gx,401],[gx,609]],cx=p.x+32,cy=p.y+50
 return Math.min(...doors.map(([x,y])=>Math.abs(cx-x)/64+Math.abs(cy-y)/100*.8))
}
// Đặc trưng tĩnh của từng ô theo sơ đồ camera (tính một lần cho mỗi phiên bản sơ đồ)
function lotFeatures(pub){
 const key=pub.published_at||JSON.stringify(Object.keys(pub.z).length)
 if(lotFeatures.k===key)return lotFeatures.f
 const g=DYN.geom(pub),f={},len={}
 for(const i of Object.keys(pub.z)){const r=DYN.route(g,i);if(!r)continue;let L=0;for(let k=1;k<r.length;k++)L+=Math.hypot(r[k][0]-r[k-1][0],r[k][1]-r[k-1][1]);len[i]=L}
 const Ls=Object.values(len),mn=Math.min(...Ls),mx=Math.max(...Ls)
 const walk=(pub.walk||[]).map(w=>[(w.x+w.w/2)*DYN.VW,(w.y+w.h/2)*g.VH])
 const wd={};for(const i of Object.keys(len)){const s=g.S[i];wd[i]=walk.length?Math.min(...walk.map(([x,y])=>Math.hypot(s.cx-x,s.cy-y))):0}
 const wmx=Math.max(1,...Object.values(wd)),wmn=Math.min(...Object.values(wd))
 for(const i of Object.keys(len)){
  const s=g.S[i],vert=s.h>=s.w,W=vert?s.w:s.h
  // ô cạnh nhau trong cùng dãy
  const nb=Object.entries(g.S).filter(([k,t])=>k!=i&&(vert?Math.abs(t.cy-s.cy)<s.h*.3&&Math.abs(t.cx-s.cx)<W*1.45:Math.abs(t.cx-s.cx)<s.w*.3&&Math.abs(t.cy-s.cy)<W*1.45)).map(([k])=>k)
  // sát đảo cây / vật cản thì khó vào ô hơn
  const pad=W*.6,tight=g.obs.some(o=>o.x<s.x+s.w+pad&&o.x+o.w>s.x-pad&&o.y<s.y+s.h+pad&&o.y+o.h>s.y-pad)
  f[i]={dist:mx>mn?1-(len[i]-mn)/(mx-mn):1,ease:tight?.6:1,nb,walk:walk.length?1-(wd[i]-wmn)/Math.max(1,wmx-wmn):null}
 }
 lotFeatures.k=key;lotFeatures.f=f;return f
}
function aiPicks(){
 const pub=db.lotmap?.published?.z?db.lotmap.published:null
 const free=ids.filter(i=>slot(i).s=='free')
 if(pub){
  // ParkAI chỉ đề xuất ô trống có đường vào hợp lệ (không xuyên ô đỗ, đảo cây); điểm: quãng đường 40% · dễ vào ô 25% · ô bên cạnh trống 20% · gần lối đi bộ 15%
  const F=lotFeatures(pub)
  return free.filter(i=>F[i]).map(i=>{
   const f=F[i],nbFree=f.nb.length?f.nb.filter(x=>slot(x)?.s=='free').length/f.nb.length:1
   const w=f.walk==null?[.47,.29,.24,0]:[.4,.25,.2,.15]
   const score=Math.round(100*(w[0]*f.dist+w[1]*f.ease+w[2]*nbFree+w[3]*(f.walk||0)))
   const why=[f.dist>=.75?'Gần cổng vào':f.dist>=.45?'Đường đi ngắn':'',f.ease==1?'Dễ vào ô':'',nbFree==1&&f.nb.length?'Hai ô bên cạnh trống':nbFree>0?'Một bên còn trống':'',f.walk!=null&&f.walk>=.7?'Gần lối đi bộ':''].filter(Boolean)
   return {id:i,score,why:why.length?why:['Khu '+i[0]+' còn chỗ']}
  }).sort((x,y)=>y.score-x.score||x.id.localeCompare(y.id))
 }
 // sơ đồ thiết kế mặc định (chưa có sơ đồ camera)
 const zoneFree=z=>ids.filter(i=>i[0]==z&&slot(i).s=='free').length/ids.filter(i=>i[0]==z).length
 const pos=i=>({z:i[0],n:+i.slice(1)})
 return free.filter(i=>LOT.pos[i]).map(i=>{
  const a=pos(i),near=liftDistance(i)
  const nb=[a.n-1,a.n+1].map(n=>a.z+String(n).padStart(2,'0')).filter(x=>ids.includes(x))
  const roomy=nb.filter(x=>slot(x).s=='free').length/Math.max(1,nb.length)
  const score=Math.round(55*Math.max(0,1-near/14)+25*zoneFree(a.z)+20*roomy)
  const why=[near<=2?'Gần lối đi bộ':near<=6?'Đường đi ngắn':'Khu '+a.z+' yên tĩnh',roomy==1?'Hai ô bên cạnh trống, dễ đỗ':roomy>0?'Một bên trống':'',zoneFree(a.z)>.6?'Khu '+a.z+' còn thoáng':''].filter(Boolean)
  return {id:i,score,why}
 }).sort((x,y)=>y.score-x.score)
}
function findPage(){
 const picks=aiPicks().slice(0,3),p=user(),canHold=p&&!p.fixed&&p.end>=today()&&!mine()
 const zones=zoneKeys().map(z=>{const all=ids.filter(i=>i[0]==z),f=all.filter(i=>slot(i).s=='free').length;return '<div class="zoneCard"><b>Khu '+z+'</b><span>'+f+'/'+all.length+' trống</span><i style="--w:'+(f/all.length*100)+'%"></i></div>'}).join('')
 const ai='<article class="aiCard"><div class="aiHead"><i>'+ci('spark')+'</i><div><b>ParkAI đề xuất cho bạn</b><small>Dựa trên quãng đường từ cổng vào, độ dễ vào ô, ô bên cạnh và lối đi bộ</small></div></div>'
  +(picks.length?picks.map((s,n)=>'<div class="pick'+(n?'':' best')+'" style="--d:'+(n*.08)+'s" onclick="'+(canHold?"confirmAct('"+s.id+"','hold')":"detail('"+s.id+"')")+'"><b class="spotCode">'+s.id+'</b><div class="pickInfo"><div class="score"><i style="--w:'+s.score+'%"></i></div><small>'+s.why.join(' · ')+'</small></div><strong>'+s.score+'<small>điểm</small></strong>'+'</div>').join(''):'<div class="blank">Bãi đang kín chỗ. Vui lòng quay lại sau.</div>')
  +(p?'':'<p class="note">Đăng ký vé tháng linh hoạt để giữ chỗ trước 15 phút.</p>')+(p&&p.fixed?'<p class="note">Xe của bạn có ô riêng '+p.fixed+'.</p>':'')+'</article>'
 return pageHead('Tìm chỗ đỗ','Sơ đồ trực tiếp '+ids.length+' ô · cập nhật theo thời gian thực.','<span class="liveTag"><i></i>Trực tiếp</span>')
  +GEO.trip()+'<div class="zoneRow3">'+zones+'</div><div class="findGrid2"><div class="mapCol">'+LOT.view(picks[0]?.id||'','Sơ đồ bãi xe')+'</div>'+ai+'</div>'
}
// ---------- Xe của tôi ----------
function daysLeft(d){return Math.round((new Date(d)-new Date(today()))/864e5)}
function carStatus(v){
 const i=ids.find(x=>slot(x).who==v.plate&&['held','busy'].includes(slot(x).s))
 return i?(slot(i).s=='held'?'Đang giữ ô '+i:'Đang đỗ tại '+i):v.fixed?'Ô riêng '+v.fixed:'Chưa vào bãi'
}
function carsPage(){
 const cars=db.people
 return pageHead('Xe của tôi','Quản lý phương tiện, vé và trạng thái gửi xe.',go(ci('plus')+' Thêm xe',"visit('dangky')"))
  +'<div class="carGrid">'+cars.map((v,n)=>{const left=daysLeft(v.end),cur=user()?.plate==v.plate
   return '<article class="carCard'+(cur?' cur':'')+'" style="--d:'+(n*.06)+'s"><div class="plateBig">'+esc(plateFmt(v.plate))+'</div><div class="carMeta"><b>'+esc(customerLabel(v))+'</b><span>Vé '+esc(v.type.toLowerCase())+(v.fixed?' · ô '+v.fixed:'')+'</span></div>'
   +'<div class="carStats"><div><small>Trạng thái</small><b>'+carStatus(v)+'</b></div><div><small>Hết hạn</small><b>'+dateVN(v.end)+'</b></div></div>'
   +'<div class="lifeBar '+(left<0?'end':left<=7?'warn':'')+'"><i style="--w:'+Math.max(0,Math.min(100,left/30*100))+'%"></i></div><small class="lifeText">'+(left<0?'Đã hết hạn':'Còn '+left+' ngày')+'</small>'
   +'<div class="row wrap">'+(cur?'<span class="tag">Xe đang chọn</span>':btn('Chọn xe này',"selectCar('"+v.plate+"')"))+go('Gia hạn',"renewPass('"+v.plate+"')")+'</div></article>'}).join('')
  +'<button class="carCard addCar addCar2'+(cars.length?'':' solo')+'" onclick="visit(\'dangky\')"><span class="acArt"><span class="acGlow"></span><img src="add-car.webp" alt="" loading="lazy"><span class="acSpark s1"></span><span class="acSpark s2"></span><span class="acSpark s3"></span></span><span class="acText"><b>Thêm phương tiện</b><small>Đăng ký vé tháng cho xe mới</small><span class="acBtn">'+ci('plus')+'Đăng ký ngay</span></span></button></div>'
}
// ---------- Vé tháng ----------
function passPage(){
 const mine=db.people,pend=(db.orders||[]).filter(o=>o.status=='pending')
 const plansHtml=[['flex','Linh hoạt','Chọn ô trống khi đến · giữ chỗ trước 15 phút',800000,['Giữ chỗ 15 phút trên điện thoại','Đỗ ở mọi ô trống','Phù hợp đi làm linh hoạt']],['fixed','Cố định','Dành riêng một ô suốt thời hạn vé',1200000,['Ô riêng không ai chiếm','Vào thẳng ô của bạn','Phù hợp cư dân']]]
  .map(([k,t,d,pr,f],n)=>'<article class="planCard'+(n?' hot':'')+'">'+(n?'<span class="ribbon">Phổ biến</span>':'')+'<h3>Vé '+t+'</h3><p class="sub">'+d+'</p><div class="price">'+money(pr)+'<small>/ 30 ngày</small></div><button type="button" class="yearBar" onclick="visit(\'dangky\');setTimeout(()=>pickTerm(\''+k+'\',365),350)"><span class="ybIc">'+ic(13)+'</span><span><b>Vé năm '+money(termPrice(pr,365))+'</b><small>Tặng 2 tháng · tiết kiệm '+money(pr*2)+'</small></span><em>-17%</em></button><ul>'+f.map(x=>'<li>'+x+'</li>').join('')+'</ul>'+go('Đăng ký vé '+t.toLowerCase(),"visit('dangky')")+'</article>').join('')
 return pageHead('Vé tháng','Đăng ký vé mới hoặc gia hạn vé đang dùng. Thanh toán QR, kích hoạt tức thì.')
  +(mine.length?'<h3 class="secT">Vé của bạn</h3><div class="passList">'+mine.map(v=>{const left=daysLeft(v.end);return '<div class="passRow"><b class="plate">'+esc(plateFmt(v.plate))+'</b><span>Vé '+esc(v.type.toLowerCase())+(v.fixed?' · ô '+v.fixed:'')+'</span><span>Đến '+dateVN(v.end)+'</span><span class="tag '+(left<0?'pending':left<=7?'warnTag':'')+'">'+(left<0?'Hết hạn':'Còn '+left+' ngày')+'</span>'+go(left<0?'Đăng ký lại':'Gia hạn',left<0?"visit('dangky')":"renewPass('"+v.plate+"')")+'</div>'}).join('')+'</div>':'')
  +(pend.length?'<div class="warn">'+btn(pend.length+' đơn đang chờ thanh toán →',"visit('thanhtoan')")+'</div>':'')
  +'<h3 class="secT">Bảng giá</h3><div class="planGrid">'+plansHtml+'</div>'
}
function renewPass(plate){
 const v=db.people.find(x=>x.plate==plate);if(!v)return
 if((db.orders||[]).some(o=>o.plate==plate&&o.status=='pending'))return modal('Đã có đơn chờ','Xe '+esc(plate)+' đang có đơn chờ thanh toán.'+go('Mở thanh toán',"visit('thanhtoan')"))
 const unit=v.fixed?1200000:800000
 modal('Gia hạn vé · '+esc(plateFmt(plate)),'<div class="receiptCard"><div class="line"><span>Loại vé</span><b>'+esc(v.type)+(v.fixed?' · ô '+v.fixed:'')+'</b></div><div class="line"><span>Hạn hiện tại</span><b>'+dateVN(v.end)+'</b></div></div><form id="renewF" onchange="renewQuote('+unit+',\''+v.end+'\')"><div class="renewOpts">'+TERMS.map(([d,l,mo],n)=>'<label class="'+(d==365?'yr':'')+'"><input type=radio name=days value='+d+(n?'':' checked')+'><span>'+(d==365?'<em class="saveTag">Tặng 2 tháng</em>':'')+'<b>'+l+'</b><small>'+money(termPrice(unit,d))+'</small></span></label>').join('')+'</div><label class="payment"><input type=radio name=method value=transfer checked>Chuyển khoản QR<small>Kích hoạt ngay khi thanh toán</small></label><label class="payment"><input type=radio name=method value=cash>Tiền mặt tại quầy</label></form><div class="line total" id="renewSum"></div>'+go('Gia hạn ngay',"doRenew('"+plate+"')"))
 renewQuote(unit,v.end)
}
function renewQuote(unit,end){const f=$('#renewF');if(!f)return;const d=+new FormData(f).get('days'),e=new Date(end);e.setDate(e.getDate()+d);$('#renewSum').innerHTML='<span>Hạn mới đến '+e.toLocaleDateString('vi-VN')+'</span><b>'+money(termPrice(unit,d))+'</b>'+(d==365?'<em class="saveNote">Tiết kiệm '+money(unit*2)+'</em>':'')}
function doRenew(plate){const v=db.people.find(x=>x.plate==plate),f=Object.fromEntries(new FormData($('#renewF')));send('new',{name:v.name,plate,days:+f.days,method:f.method,type:v.type,fixed:v.fixed||''})}
// ---------- Lịch sử ----------
function historyPage(){
 const tabs=[['gui','Gửi xe',(db.visits||[]).length],['datcho','Đặt chỗ & hoạt động',(db.mylog||[]).length],['giaodich','Giao dịch',(db.orders||[]).length]]
 let body=''
 if(histTab=='gui')body=(db.visits||[]).map(r=>'<div class="tl"><i class="dot"></i><div><b>'+esc(plateFmt(r.plate))+' · Ô '+r.slot+'</b><small>'+r.entered+(r.left?' → '+r.left+(r.minutes!=null?' · '+spanText(r.minutes):''):' · đang trong bãi')+'</small></div><strong>'+(!r.left?'—':r.kind=='thang'?'Vé tháng':vnd(r.fee))+'</strong></div>').join('')
 else if(histTab=='datcho')body=(db.mylog||[]).map(([t,m])=>'<div class="tl"><i class="dot blue"></i><div><b>'+esc(m)+'</b><small>'+t+'</small></div></div>').join('')
 else body=(db.orders||[]).map(o=>'<div class="tl"><i class="dot '+(o.status=='paid'?'':'gray')+'"></i><div><b>'+o.id+' · '+esc(plateFmt(o.plate))+'</b><small>Vé '+esc(o.type.toLowerCase())+' '+o.days+' ngày · '+({pending:'Chờ thanh toán',paid:'Đã thanh toán',cancel:'Đã hủy'})[o.status]+'</small></div><strong>'+money(o.total)+'</strong></div>').join('')
 return pageHead('Lịch sử','Lịch sử gửi xe, đặt chỗ và giao dịch của bạn.')+'<div class="segTabs">'+tabs.map(([k,t,n])=>'<button class="'+(histTab==k?'on':'')+'" onclick="histTab=\''+k+'\';render()">'+t+'<em>'+n+'</em></button>').join('')+'</div><article class="box timeline">'+(body||'<div class="blank">'+ci('hist')+'<h3>Chưa có dữ liệu</h3><p>Các lượt gửi xe và giao dịch sẽ hiện tại đây.</p></div>')+'</article>'
}
// ---------- Hỗ trợ ----------
function supportPage(){
 const faq=[['Giữ chỗ trước được bao lâu?','Vé linh hoạt giữ một ô trống trong 15 phút. Quá thời gian, ô tự trả lại để người khác sử dụng.'],['Thanh toán QR bao lâu thì vé kích hoạt?','Ngay khi ngân hàng báo chuyển tiền thành công, vé được kích hoạt tự động, không cần chờ quầy xác nhận.'],['Gia hạn vé tháng thế nào?','Vào Xe của tôi hoặc Vé tháng, chọn Gia hạn. Ngày mới được cộng tiếp từ hạn cũ, không mất ngày nào.'],['Xe vãng lai tính phí ra sao?','Miễn phí 10 phút đầu, 25.000 đ cho 2 giờ đầu, thêm 10.000 đ mỗi giờ, tối đa 200.000 đ mỗi 24 giờ.'],['Tôi quên mật khẩu?','Liên hệ quầy bảo vệ tại cổng vào hoặc hotline 0818 070 778 để xác minh và đặt lại mật khẩu.']]
 return pageHead('Hỗ trợ','Hướng dẫn sử dụng, câu hỏi thường gặp và thông tin liên hệ.')
  +'<div class="supGrid"><button class="supCard" onclick="guideModal()"><i>'+ci('find')+'</i><b>Hướng dẫn gửi xe</b><small>4 bước từ đăng ký đến ra bãi</small></button><button class="supCard" onclick="tariffModal()"><i>'+ci('pay')+'</i><b>Bảng giá</b><small>Vé lượt và vé tháng</small></button><button class="supCard" onclick="policyModal()"><i>'+ci('ticket')+'</i><b>Quy định bãi xe</b><small>An toàn và quyền lợi</small></button><button class="supCard ai" onclick="document.querySelector(\'.botLaunch\')?.click()"><i>'+ci('spark')+'</i><b>Hỏi ParkAI</b><small>Trợ lý trả lời ngay</small></button></div>'
  +'<div class="supTwo"><article class="box"><h3>Câu hỏi thường gặp</h3>'+faq.map(([q,a])=>'<details class="faq"><summary>'+q+'</summary><p>'+a+'</p></details>').join('')+'</article>'
  +'<article class="box contactCard"><h3>Liên hệ</h3><div class="line"><span>Hotline</span><b>'+contact.hotline+'</b></div><div class="line"><span>Email</span><b>'+contact.email+'</b></div><div class="line"><span>Địa chỉ</span><b>'+contact.address+'</b></div><div class="line"><span>Giờ hoạt động</span><b>'+contact.hours+'</b></div><div class="line"><span>Quầy hỗ trợ</span><b>Cạnh barie cổng vào</b></div></article></div>'
}

function gateBanner(){
 return '<div class="gBanner"><img src="gate-banner.webp" alt="Cổng vào bãi xe SmartParking AI An Phú" loading="eager">'
 +'<svg viewBox="0 0 1945 808" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>'
 +'<linearGradient id="gbScan" x1="0" x2="1"><stop offset="0" stop-color="#7df9ff" stop-opacity="0"/><stop offset=".5" stop-color="#7df9ff" stop-opacity=".55"/><stop offset="1" stop-color="#7df9ff" stop-opacity="0"/></linearGradient>'
 +'<clipPath id="gbCone"><path d="M395 75 L760 290 L380 300 Z"/></clipPath></defs>'
 +'<g clip-path="url(#gbCone)"><rect class="gbScan" x="360" y="60" width="90" height="260" fill="url(#gbScan)"/></g>'
 +'<circle class="gbLed" cx="392" cy="70" r="7" fill="#5ff07a"/>'
 +'<path class="gbRoute" d="M965 430 C965 360 1060 330 1180 322 L1365 318" fill="none" stroke="#5ff07a" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 22"/>'
 +'<circle r="9" fill="#b9ff8a"><animateMotion dur="3.2s" repeatCount="indefinite" path="M965 430 C965 360 1060 330 1180 322 L1365 318"/></circle>'
 +'<g class="gbRing"><ellipse cx="1365" cy="318" rx="70" ry="22" fill="none" stroke="#7dff8f" stroke-width="4"/></g>'
 +'<g class="gbRing r2"><ellipse cx="1365" cy="318" rx="70" ry="22" fill="none" stroke="#7dff8f" stroke-width="4"/></g>'
 +'<g class="gbBox"><rect x="828" y="425" width="272" height="240" rx="14" fill="none" stroke="#7df9ff" stroke-width="4" stroke-dasharray="40 16"/><rect x="828" y="390" width="210" height="32" rx="8" fill="#062a1d" opacity=".82"/><text x="842" y="413" fill="#7df9ff" font-size="21" font-weight="700" font-family="Inter,system-ui,sans-serif">Ô tô · 0.97 · gợi ý B05</text></g>'
 +'</svg>'
 +'<div class="gbText"><span class="gbTag"><i></i>Camera AI đang nhận diện</span><b>Vào bãi nhanh, đỗ đúng ô</b><small>Nhận diện biển số tự động · chỉ đường tới ô trống gần nhất</small></div></div>'
}

const TERMS=[[30,'1 tháng',1],[90,'3 tháng',3],[180,'6 tháng',6],[365,'1 năm',10]]
function termPrice(unit,d){const t=TERMS.find(x=>x[0]==d);return unit*(t?t[2]:Math.round(d/30))}
function termPicker(id){return '<div class="termPick" id="tp_'+id+'">'+TERMS.map(([d,l,mo],n)=>'<label class="term'+(d==365?' yr':'')+'"><input type="radio" name="days" value="'+d+'"'+(n?'':' checked')+'><span>'+(d==365?'<em class="saveTag">Tặng 2 tháng</em>':'')+'<b>'+l+'</b><small>'+d+' ngày</small><i class="tpPrice" data-mo="'+mo+'"></i></span></label>').join('')+'</div>'}
function termSummary(plan,d){
 const unit=plans[plan],tot=termPrice(unit,d)
 document.querySelectorAll('.tpPrice').forEach(e=>e.textContent=money(unit*+e.dataset.mo))
 const save=d==365?unit*12-tot:0,end=new Date();end.setDate(end.getDate()+d-1)
 return '<b>'+typeName(plan)+' · '+(TERMS.find(t=>t[0]==d)||[0,d+' ngày'])[1]+'</b><p class="note">Hiệu lực đến '+end.toLocaleDateString('vi-VN')+'</p><p class="note">Tổng thanh toán</p><h2 class="sumPrice">'+money(tot)+'</h2>'+(save?'<div class="saveNote big">🎉 Tiết kiệm '+money(save)+' so với mua lẻ 12 tháng</div>':'<p class="note">Chọn vé năm để được tặng 2 tháng.</p>')
}
function pickTerm(plan,d){const f=$('#register');if(!f)return;const p=f.querySelector('[name=plan][value='+plan+']');if(p)p.checked=true;const t=f.querySelector('[name=days][value="'+d+'"]');if(t){t.checked=true;t.closest('label').scrollIntoView({block:'center',behavior:'smooth'})}quote()}

/* ---------- Menu tài khoản (dropdown) ---------- */
const accIc={
 user:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>',
 car:'<svg viewBox="0 0 24 24"><path d="M5 16V11l2-5h10l2 5v5M3 16h18v3H3zM7 19v2M17 19v2"/><circle cx="7.5" cy="13.5" r=".6"/><circle cx="16.5" cy="13.5" r=".6"/></svg>',
 crown:'<svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z"/><path d="M5 21h14"/></svg>',
 bill:'<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
 help:'<svg viewBox="0 0 24 24"><path d="M4 14v-2a8 8 0 0116 0v2"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19c0 1.5-2 2.5-5 2.5"/></svg>',
 out:'<svg viewBox="0 0 24 24"><path d="M10 4H6a2 2 0 00-2 2v12a2 2 0 002 2h4"/><path d="M14 8l4 4-4 4M18 12H9"/></svg>',
 check:'<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
}
function closeAcc(){const m=document.getElementById('accMenu');if(!m)return;m.classList.add('bye');document.querySelector('.cTop .profile')?.setAttribute('aria-expanded','false');setTimeout(()=>m.remove(),160);document.removeEventListener('pointerdown',accOutside,true);document.removeEventListener('keydown',accKey,true);removeEventListener('resize',closeAcc);removeEventListener('scroll',closeAcc,true)}
function accOutside(e){if(!e.target.closest('#accMenu,.cTop .profile'))closeAcc()}
function accKey(e){
 const items=[...document.querySelectorAll('#accMenu [role=menuitem]')],i=items.indexOf(document.activeElement)
 if(e.key=='Escape'){e.preventDefault();closeAcc();document.querySelector('.cTop .profile')?.focus()}
 else if(e.key=='ArrowDown'||e.key=='ArrowUp'){e.preventDefault();const n=(i+(e.key=='ArrowDown'?1:-1)+items.length)%items.length;items[n]?.focus()}
}
function accGo(fn){closeAcc();setTimeout(fn,120)}
function account(){
 if(document.getElementById('accMenu'))return closeAcc()
 const btnEl=document.querySelector('.cTop .profile'),p=user(),cars=db.people||[]
 const left=p?daysLeft(p.end):null
 const pass=p?(left<0?'<span class="accPass bad">Vé đã hết hạn</span>':'<span class="accPass">Vé '+esc(p.type.toLowerCase())+' · còn '+left+' ngày</span>'):'<span class="accPass none">Chưa có vé tháng</span>'
 const item=(ic,t,sub,fn,cls='')=>'<button type="button" role="menuitem" class="accItem '+cls+'" onclick="accGo(()=>{'+fn+'})"><i>'+accIc[ic]+'</i><span><b>'+t+'</b>'+(sub?'<small>'+sub+'</small>':'')+'</span></button>'
 const carList=cars.length>1?'<div class="accCars"><p>Xe đang chọn</p>'+cars.map(v=>'<button type="button" role="menuitem" class="accCar'+(p&&v.plate==p.plate?' on':'')+'" onclick="accGo(()=>selectCar(\''+v.plate+'\'))"><b class="plate">'+esc(plateFmt(v.plate))+'</b><small>'+esc(v.type)+'</small>'+(p&&v.plate==p.plate?'<i>'+accIc.check+'</i>':'')+'</button>').join('')+'</div>':''
 const up=p&&p.end?"renewPass('"+p.plate+"');setTimeout(()=>{const r=document.querySelector('#renewF input[value=\\'365\\']');if(r){r.checked=true;r.dispatchEvent(new Event('change',{bubbles:true}))}},80)":"visit('dangky');setTimeout(()=>pickTerm('flex',365),350)"
 const m=document.createElement('div');m.id='accMenu';m.setAttribute('role','menu');m.setAttribute('aria-label','Tài khoản')
 m.innerHTML='<div class="accHead"><span class="face"></span><span><b>'+esc(p?customerLabel(p):'Khách hàng')+'</b><small>'+esc(db.me.email)+'</small>'+pass+'</span></div>'
  +carList
  +'<div class="accList">'
  +item('user','Hồ sơ của tôi','Thông tin tài khoản và xe',"profileModal()")
  +item('car','Xe của tôi',cars.length?cars.length+' xe đã đăng ký':'Thêm xe để đăng ký vé',"visit('xecuatoi')")
  +item('crown','Nâng cấp vé năm','Tặng 2 tháng · tiết kiệm đến 17%',up,'gold')
  +item('bill','Lịch sử & hóa đơn','Lượt gửi, đơn vé, giao dịch',"visit('lichsu')")
  +item('help','Trung tâm hỗ trợ','Câu hỏi thường gặp · hotline '+contact.hotline,"visit('hotro')")
  +'</div><div class="accSep"></div>'
  +item('out','Đăng xuất','',"logout()",'danger')
 document.body.appendChild(m)
 const r=btnEl.getBoundingClientRect(),w=Math.min(320,innerWidth-20)
 m.style.width=w+'px';m.style.top=(r.bottom+10)+'px';m.style.left=Math.max(10,Math.min(innerWidth-w-10,r.right-w))+'px'
 m.style.setProperty('--ax',(r.left+r.width/2-parseFloat(m.style.left))+'px')
 btnEl.setAttribute('aria-expanded','true')
 requestAnimationFrame(()=>m.classList.add('show'))
 setTimeout(()=>{document.addEventListener('pointerdown',accOutside,true);document.addEventListener('keydown',accKey,true);addEventListener('resize',closeAcc);addEventListener('scroll',closeAcc,true);m.querySelector('[role=menuitem]')?.focus({preventScroll:true})},0)
}
function profileModal(){
 const cars=db.people||[],p=user(),paid=(db.orders||[]).filter(o=>o.status=='paid'),spent=paid.reduce((s,o)=>s+(+o.total||0),0)
 modal('Hồ sơ của tôi','<div class="profCard"><span class="face big"></span><div><b>'+esc(p?customerLabel(p):'Khách hàng')+'</b><small>'+esc(db.me.email)+'</small><span class="tag">Khách hàng · An Phú B1</span></div></div>'
  +'<div class="profStats"><div><b>'+cars.length+'</b><small>Xe đăng ký</small></div><div><b>'+paid.length+'</b><small>Đơn đã thanh toán</small></div><div><b>'+money(spent)+'</b><small>Tổng chi tiêu</small></div></div>'
  +'<h3 class="secT">Xe và vé</h3>'+(cars.length?'<div class="receiptCard">'+cars.map(v=>{const l=daysLeft(v.end);return '<div class="line"><span><b class="plate">'+esc(plateFmt(v.plate))+'</b> Vé '+esc(v.type.toLowerCase())+(v.fixed?' · ô '+v.fixed:'')+'</span><b>'+(l<0?'Hết hạn':'Đến '+dateVN(v.end))+'</b></div>'}).join('')+'</div>':'<div class="msg">Bạn chưa đăng ký xe nào.</div>')
  +'<div class="row" style="margin-top:14px;gap:8px">'+go('Xe của tôi',"visit('xecuatoi')")+btn('Đăng xuất','logout()')+'</div>')
}

/* ---------- Nút gọi hotline nổi ---------- */
const HOTLINE='0818070778'
function callFab(){
 if(!document.body.classList.contains('client')){document.getElementById('callFab')?.remove();return}
 if(document.getElementById('callFab'))return
 const a=document.createElement('a');a.id='callFab';a.href='tel:'+HOTLINE;a.setAttribute('aria-label','Gọi hotline 0818 070 778')
 a.innerHTML='<span class="cfIc"><svg viewBox="0 0 24 24"><path d="M5 3.5h3.2l1.6 4-2.1 1.4a11 11 0 005.4 5.4l1.4-2.1 4 1.6V17a2.5 2.5 0 01-2.7 2.5A15.5 15.5 0 012.5 6.2 2.5 2.5 0 015 3.5z"/></svg></span><span class="cfTx"><b>Liên hệ</b><small>0818 070 778</small></span>'
 document.body.appendChild(a)
}
new MutationObserver(callFab).observe(document.body,{attributes:true,attributeFilter:['class']})
setInterval(callFab,1500)
