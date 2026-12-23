// Keep the source record intact. Use the vehicle identifier for legacy placeholder profiles.
function isGenericName(value){
 const text=String(value||'').normalize('NFC').trim().toLocaleLowerCase('vi').replace(/[_–—-]+/g,' ').replace(/\s+/g,' ')
 return !text||/(?:^|[^\p{L}])(?:mẫu|demo|đem mô|đê mô|đề mô|ví dụ|mô phỏng|thử nghiệm|test)(?=$|[^\p{L}])/u.test(text)||/^(?:khach(?: hang)? )?(?:mau|vi du|de mo|dem mo)(?:\s*\d+)?$/.test(text)
}
function customerLabel(person){
 const id=String(person.plate||'').replace(/\D/g,'').slice(-4)
 return isGenericName(person.name)?'Khách hàng'+(id?' '+id:''):person.name.trim()
}
function holderLabel(who){
 return !who||who==='Khách khác'||isGenericName(who)?'Khách vãng lai':who
}
const $=q=>document.querySelector(q),dlg=$('dialog'),main=$('main'),nav=$('aside')
const paths=['M3 10L12 3l9 7v11h-6v-7H9v7H3Z','M2 6h14v13H2zM16 10l6-4v13l-6-4','M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5','M4 5h16v16H4zM4 10h16M8 3v4M16 3v4','M2 5h20v14H2zM2 10h20M6 15h4','M3 21v-3a7 7 0 0114 0v3M14 7a4 4 0 11-8 0 4 4 0 018 0M17 4q6 3 0 7M19 13q4 2 3 8','M3 21h18M5 17v-5M12 17V4M19 17V8','M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z','M4 16h16l-2-4V9a6 6 0 00-12 0v3Z M10 20h4','M4 13l3-7h10l3 7v6H4zM4 13h16M7 16h1M16 16h1M6 19v2M18 19v2','M5 12l5 5 9-10M22 12a10 10 0 11-10-10','M2 3l20 9-20 9 4-9zM6 12h16','M3 6h18M3 12h18M3 18h18','M12 6v6l4 2M22 12a10 10 0 11-20 0 10 10 0 0120 0']
const ic=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'
const titles=['Tổng quan','Camera AI','Sơ đồ bãi','Giữ chỗ','Vé tháng','Khách hàng','Báo cáo','Trợ lý AI','Khách vé tháng','Xe ra vào']
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(t,fn,c='')=>'<button class="'+c+'" onclick="'+fn+'">'+t+'</button>',go=(t,fn)=>btn(t,fn,'go')
const bar=(n,t,r='')=>'<div class="bar"><b>'+ic(n)+t+'</b>'+r+'</div>'
let ids=['A','B','C'].flatMap(a=>Array.from({length:a=='C'?20:24},(_,i)=>a+String(i+1).padStart(2,'0')))   // cập nhật theo dữ liệu ô từ máy chủ
const DEFAULT_IDS=ids.join(',')
function syncIds(){if(db&&db.slots){const k=Object.keys(db.slots).sort();if(k.length)ids=k}}
const zoneKeys=()=>[...new Set(ids.map(i=>i[0]))]
const isDefaultLot=()=>ids.join(',')===DEFAULT_IDS
const names={free:'Khả dụng',busy:'Có xe',held:'Đã giữ',lock:'Không khả dụng'}


const sections=['quanly','camera','sodo','giucho','don','khachhang','baocao','troly','khach','xeravao']
function sectionIndex(){
 const code=location.hash.slice(1)
 if(['dangky','thanhtoan','timcho','xecuatoi','vethang','lichsu','hotro'].includes(code))return 8
 return Math.max(0,sections.indexOf(code))
}
let db=null,page=sectionIndex(),flat=false,filter='',messages=[],timer,fileURL='',isVideo=false
const slot=i=>db.slots[i],count=s=>ids.filter(i=>slot(i).s==s).length,fix=i=>db.people.find(p=>p.fixed==i),mine=()=>user()?.plate&&ids.find(i=>slot(i).who==user().plate&&['held','busy'].includes(slot(i).s)),best=()=>(typeof aiPicks=='function'&&aiPicks()[0]?.id)||ids.find(i=>slot(i).s=='free'),guest=()=>page==8


function toast(t){clearTimeout(timer);$('#toast').textContent=t;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3000)}

function modal(t,h){dlg.innerHTML='<div class="bar"><b>'+t+'</b>'+btn('✕','dlg.close()')+'</div>'+h;if(!dlg.open)dlg.showModal()}
function jump(i){dlg.close();nav.classList.remove('open');page=i;filter='';location.hash=sections[i];render();scrollTo(0,0)}
function stats(){return '<div class="stats">'+[['Tổng số ô',ids.length,2,'#124d33','#e7f7ef'],['Có xe',count('busy'),9,'#df3446','#ffedef'],['Đã giữ',count('held'),3,'#1675e7','#e7f4ff'],['Khả dụng',count('free'),10,'#099831','#e0fae3']].map(([t,v,n,c,b])=>'<article><div class="icon" style="color:'+c+';background:'+b+'">'+ic(n)+'</div><div><span>'+t+'</span><strong style="color:'+c+'">'+v+'</strong></div></article>').join('')+'</div>'}
function grid(high=''){return '<div class="pad"><div class="legend">'+Object.keys(names).map(s=>'<span class="'+s+'">'+names[s]+' · '+count(s)+'</span>').join('')+'</div>'+['A','B','C'].map(a=>'<p style="margin:10px 0">Khu '+a+'</p><div class="grid">'+ids.filter(i=>i[0]==a).map(i=>btn(i,"detail('"+i+"')",'slot '+slot(i).s+(i===high?' focus':''))).join('')+'</div>').join('')+'</div>'}
function zoneSummary(){
 const zones=zoneKeys().map(k=>{
   const group=ids.filter(i=>i[0]===k), free=group.filter(i=>slot(i).s==='free').length
   return '<div><span>Khu '+k+'<small>'+free+'/'+group.length+' trống</small></span><i style="--w:'+100*free/group.length+'%"></i></div>'
 })
 return '<div class="zoneRow">'+zones.join('')+'</div>'
}
// Ảnh camera thực tế của bãi đỗ xe ngoài trời (thay cho ảnh phối cảnh)
function map(){
 const tabs='<div class="tabs">'+btn('2D','flat=true;render()',flat?'active':'')+btn('Ảnh','flat=false;render()',flat?'':'active')+btn('⛶','jump(2)')+'</div>'
 const pk=aiPicks()[0]?.id||'',zb=db.lotmap?.published?.z?.[pk]
 const view='<div class="camView"><img src="ai/park.jpg" width="1672" height="941" alt="Ảnh camera bãi đỗ xe ngoài trời">'+(zb?'<i class="camPick" style="left:'+zb.x*100+'%;top:'+zb.y*100+'%;width:'+zb.w*100+'%;height:'+zb.h*100+'%"><b>'+pk+'</b></i>':'')+'<small>Ảnh camera'+(zb?' · ParkAI đề xuất '+pk:'')+'</small></div>'+zoneSummary()
 return '<article>'+bar(2,'Sơ đồ bãi xe',tabs)+(flat?grid():view)+'</article>'
}
function warning(){return pending()?'<div class="warn">'+btn(pending()+' đơn chờ thu →','jump(4)')+'</div>':''}
function camera(){
 const note=warning()||'<div class="msg">Không có đơn chờ thu.</div>'
 return '<article>'+bar(1,'Camera 01',btn('Phân tích YOLO →','jump(1)','go'))+'<div class="feedPic"><img src="'+cameraPreview+'" width="1100" height="619" alt="Góc nhìn từ trên cao của camera 01"></div><div class="notice">'+note+'</div></article>'
}
function historyBox(n=4){return '<article>'+bar(13,'Hoạt động gần đây',n==4?btn('Xem tất cả','jump(6)','simple'):'')+'<div class="pad">'+db.log.slice(0,n).map(([t,v])=>'<div class="line"><small>'+t+'</small><span class="wide">'+esc(v)+'</span></div>').join('')+'</div></article>'}
function chat(){return '<article>'+bar(7,'ParkAI','<small>Lệnh nhanh</small>')+'<div class="pad"><div class="chatbox"><div class="msg">Còn '+count('free')+' ô khả dụng. '+(best()?'Gợi ý '+best()+'.':'')+'</div>'+messages.map(([a,b])=>'<div class="msg me">'+esc(a)+'</div><div class="msg">'+esc(b)+'</div>').join('')+'</div><form onsubmit="ask(event)"><input required maxlength=160 placeholder="Nhập yêu cầu…" aria-label="Yêu cầu">'+go(ic(11),'')+'</form><small>Không nhập thông tin cá nhân. Tra cứu · Giữ B05 · Hủy B05 · Khóa A13 · Mở A13</small></div></article>'}
async function ask(e){
 e.preventDefault()
 const form=e.target,input=form.querySelector('input'),button=form.querySelector('button')
 if(button.disabled)return
 const q=input.value;button.disabled=true
 try{await parkBot.sendQuestion(q,true);if(input.value===q)input.value=''}
 finally{button.disabled=false}
}
const actions={hold:'Giữ chỗ 15 phút',cancel:'Hủy giữ chỗ',arrive:'Xác nhận đã đỗ',leave:'Xác nhận xe ra',lock:'Khóa ô',open:'Mở khóa',enter:'Ghi nhận xe vào',verify:'Đã kiểm tra xe'}
function allowed(i){const o=slot(i),own=mine()==i;if(guest()&&user().fixed==i&&o.s=='lock'&&user().end>=today())return ['enter'];if(guest())return o.s=='free'&&!mine()&&!user().fixed&&user().end>=today()?['hold']:own?(o.s=='held'?['arrive','cancel']:['leave']):[]
return o.s=='held'?['arrive','cancel']:o.s=='free'?['hold','enter','lock']:o.s=='lock'?(fix(i)?['enter']:['open']):['leave']}
function detail(i){const o=slot(i);modal('Vị trí '+i,'<div class="msg">Khu '+i[0]+' · '+names[o.s]+(fix(i)?' · Vé cố định':'')+(o.s=='held'?'<br>Giữ đến '+new Date(o.until).toLocaleTimeString('vi-VN'):'')+(!guest()&&o.who&&o.s=='held'?'<br>'+esc(holderLabel(o.who)):'')+(db.inside&&db.inside[i]?'<br>Xe <b>'+esc(plateFmt(db.inside[i].plate))+'</b> · '+kindName(db.inside[i].kind)+'<br>Vào lúc '+new Date(db.inside[i].entered).toLocaleString('vi-VN')+' · '+spanText(minutesSince(db.inside[i].entered))+(guest()?'':'<br>Tạm tính <b>'+vnd(estimate(minutesSince(db.inside[i].entered),db.inside[i].kind))+'</b>'):'')+'</div>'+allowed(i).map(a=>go(actions[a],"confirmAct('"+i+"','"+a+"')")).join('')+(guest()&&!allowed(i).length?'Ô này chưa thể giữ thêm.':''))}
function confirmAct(i,a){if(!allowed(i).includes(a))return modal('Không thể thực hiện','Trạng thái hiện tại của '+i+' không cho phép thao tác này.');if(a=='leave'&&!guest()&&db.inside&&db.inside[i]&&!confirmAct.direct)return gateLeave(i);modal(actions[a],'<p>Bạn muốn thực hiện thao tác này tại ô <b>'+i+'</b>?</p>'+(a=='enter'&&!guest()&&!fix(i)?'<label>Biển số xe<input id=owner required maxlength=15 autocomplete=off placeholder="VD: 51A-123.45"></label>':'')+(a=='hold'&&!guest()?'<label>Người nhận<select id=owner><option>Khách vãng lai</option>'+db.people.filter(p=>!p.fixed&&p.end>=today()).map(p=>'<option>'+esc(p.plate)+'</option>').join('')+'</select></label>':'')+go('Xác nhận',"commit('"+i+"','"+a+"',"+(slot(i).rev||0)+")"))}
function commit(id,action,rev){if(action=='enter'&&!guest()&&!fix(id)&&$('#owner')&&!/^\d{2}[A-Z]{1,2}\d{4,5}$/.test(fold($('#owner').value))){$('#owner').focus();return toast('Nhập biển số hợp lệ, ví dụ 51A-123.45')}flat=true;return send('slot',{id,action,rev,plate:guest()?user().plate:($('#owner')?fold($('#owner').value)==fold('Khách vãng lai')?'Khách vãng lai':fold($('#owner').value):undefined)})}





function today(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})}
const desktopNav=matchMedia('(min-width:851px)')
const narrowNav=matchMedia('(max-width:1050px)')
let savedRail=null
try{savedRail=localStorage.getItem('sp.sidebar')}catch{}
function syncRail(){
 const collapsed=desktopNav.matches&&(savedRail===null?narrowNav.matches:savedRail==='closed')
 document.body.classList.toggle('iconsOnly',collapsed)
 const toggle=$('#railButton')
 if(!toggle)return
 const expanded=desktopNav.matches?!collapsed:nav.classList.contains('open')
 const title=expanded?'Thu gọn thanh bên':'Mở rộng thanh bên'
 toggle.setAttribute('aria-label',title)
 toggle.setAttribute('aria-expanded',String(expanded))
 toggle.dataset.tip=title
 for(const item of nav.querySelectorAll('button')){
  if(!item.title)item.title=item.innerText.trim()||item.textContent.trim()
  if(!item.hasAttribute('aria-label'))item.setAttribute('aria-label',item.title)
 }
}
function toggleRail(){
 if(!desktopNav.matches)nav.classList.toggle('open')
 else{
  savedRail=document.body.classList.contains('iconsOnly')?'open':'closed'
  try{localStorage.setItem('sp.sidebar',savedRail)}catch{}
 }
 syncRail()
}
function railButton(){
 return '<button id="railButton" aria-controls="mainNav" aria-keyshortcuts="Control+Shift+S" onclick="toggleRail()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="4"/><path d="M10 4v16"/><path class="railArrow" d="M17 9l-3 3 3 3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>'
}
desktopNav.addEventListener('change',()=>{nav.classList.remove('open');syncRail()})
narrowNav.addEventListener('change',syncRail)
document.addEventListener('keydown',e=>{
 if(document.body.classList.contains('client')||dlg.open||!$('#railButton'))return
 if(e.ctrlKey&&e.shiftKey&&!e.altKey&&e.code==='KeyS'){e.preventDefault();if(!e.repeat)toggleRail()}
 if(e.key==='Escape'&&nav.classList.contains('open'))toggleRail()
})

function menuItems(){
 return [0,9,1,2,3,4,5,6,7].map(n=>{
 const t=titles[n],label=({0:'Vận hành',4:'Dịch vụ',6:'Phân tích'})[n]
 return (label?'<span class="sectionLabel">'+label+'</span>':'')+'<button title="'+t+'" aria-label="'+t+'" onclick="jump('+n+')" class="'+(n===page?'active':'')+'">'+ic(n==9?9:n)+'<span>'+t+'</span>'+(n==9&&Object.keys(db.inside||{}).length?'<em class="navCount">'+Object.keys(db.inside).length+'</em>':'')+'</button>'
 }).join('')
}
function searchMembersOld(value){
 const fold=t=>t.normalize('NFD').replace(/[\u0300-\u036f. -]/g,'').toLowerCase().replaceAll('đ','d')
 let total=0
 for(const r of document.querySelectorAll('.memberRow')){
  r.hidden=!fold(r.textContent).includes(fold(value))
  if(!r.hidden)total++
 }
 $('#noMatches').hidden=!!total
}
function peopleOld(){
 const title=page==5?'Khách hàng có vé':'Danh sách vé tháng'
 const items=db.people.map(p=>{
  const name=customerLabel(p),ended=p.end<today()
  return '<div class="memberRow"><strong><i>'+esc(name.slice(0,1).toUpperCase())+'</i>'+esc(name)+'</strong><b>'+esc(p.plate)+'</b><span>'+esc(p.type)+(p.fixed?' · '+esc(p.fixed):'')+'</span><span>'+dateVN(p.end)+'</span><span class="tag '+(ended?'pending':'')+'">'+(ended?'Hết hạn':'Còn hạn')+'</span></div>'
 }).join('')
 return '<article class="directory">'+bar(page==5?5:4,title+' · '+db.people.length,go('+ Tạo vé','addPass()'))+'<div class="pad"><input class="findMember" type="search" placeholder="Tìm theo tên, biển số hoặc loại vé" aria-label="Tìm vé" oninput="searchMembers(this.value)"><div class="memberRowHead"><span>Chủ xe</span><span>Biển số</span><span>Loại vé</span><span>Hết hạn</span><span>Trạng thái</span></div>'+items+'<div class="blank" id="noMatches" '+(items?'hidden':'')+'>'+(items?'Không tìm thấy vé phù hợp.':'Chưa có vé tháng.')+'</div></div></article>'
}
function bookings(){
 const active=ids.filter(i=>slot(i).s==='held')
 const rows=active.map(i=>'<div class="line"><b class="spotCode">'+i+'</b><span class="wide">'+esc(holderLabel(slot(i).who))+'</span><span>Đến '+new Date(slot(i).until).toLocaleTimeString('vi-VN')+'</span>'+btn('Chi tiết',"detail('"+i+"')")+'</div>').join('')
 return '<div class="reserveLayout"><article>'+bar(3,'Đang giữ · '+active.length)+'<div class="pad">'+(rows||'<div class="blank">'+ic(3)+'<h3>Chưa có chỗ đang giữ</h3><p>Chọn một ô trống để giữ trong 15 phút.</p></div>')+'</div></article><article>'+bar(2,'Chọn vị trí')+grid(best())+'</article></div>'
}
function reportView(){
 let pc=Math.round(count('busy')/ids.length*100)
 const tones={free:'#18ba6c',busy:'#f26370',held:'#4c90ee',lock:'#8595a5'}
 let start=0
 const segments=Object.keys(names).map(s=>{
   const from=start
   start+=count(s)
   return tones[s]+' '+(from/ids.length*100)+'% '+(start/ids.length*100)+'%'
 }).join(',')
 const details=Object.keys(names).map(s=>'<div class="line"><i class="keydot" style="background:'+tones[s]+'"></i><span class="wide">'+names[s]+'</span><b>'+count(s)+' ô</b></div>').join('')
 return reportExtra()+'<div class="pair reports"><article>'+bar(6,'Công suất hiện tại')+'<div class="pad"><div class="usage"><div class="ring" style="background:conic-gradient('+segments+')"><div><strong>'+pc+'%</strong><small>Có xe</small></div></div><div>'+details+'</div></div><h3>Chỗ trống theo khu</h3>'+zoneSummary()+'</div></article>'+historyBox(120)+'</div>'
}
function assistantPage(){
 const buttons=['Còn bao nhiêu ô trống?',...(best()?['Giữ '+best()]:[]),'Tra cứu A01','Tra cứu B05'].map(t=>btn(t,'draftQuestion(this)')).join('')
 return '<div class="assistantPage">'+chat()+'<article>'+bar(7,'Câu hỏi nhanh')+'<div class="pad">'+buttons+'<p class="note">Chọn câu hỏi rồi nhấn gửi. Bạn có thể kiểm tra lại trước khi xác nhận thay đổi ô đỗ.</p></div></article></div>'
}
function draftQuestion(el){
 const f=$('.assistantPage form input')
 f.value=el.textContent
 f.focus()
}
function addPass(){modal('Đăng ký vé tháng','<form style="display:block" onsubmit="newPass(event)"><label>Họ tên<input required name=person maxlength=45></label><label>Email tài khoản khách (nếu có)<input type=email name=email></label><label>Biển số xe<input required name=plate maxlength=15 ></label><label>Vị trí<select name=fixed><option value="">Linh hoạt</option>'+ids.filter(i=>slot(i).s=='free').map(i=>'<option value="'+i+'">Cố định · '+i+'</option>').join('')+'</select></label><label>Ngày hết hạn<input type=date name=end min="'+today()+'" required></label>'+go('Xác nhận tạo vé','')+'</form>')}
function newPass(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.target));send('desk',{...d,name:d.person})}
function choose(){modal('Chọn ô để giữ',grid(best()))}

let paintedHash=null
function render(){paintedHash=location.hash;parkBot.mount();document.body.classList.toggle("client",guest());if(guest())return client();nav.innerHTML='<div class="brand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b><span>SmartParking <em>AI</em></span></div>'+'<button title="Đóng menu" aria-label="Đóng menu" class="closeRail" onclick="toggleRail()"></button>'+menuItems()+'<div class="end"></div>'+btn(ic(5)+'<span>Đăng xuất</span>','logout()')+'<div class="row"><div class="avatar">P</div><span>Quản lý<br><small>Data Minds</small></span></div>'
let content=[()=>'<div class="split">'+map()+camera()+'</div><div class="pair">'+historyBox()+chat()+'</div>',()=>'<camera-panel></camera-panel>',()=>LOT.view(aiPicks()[0]?.id||'','Sơ đồ bãi xe · '+ids.length+' ô')+GEO.admin()+MAPED.panel(),bookings,()=>orders(true)+people(),people,reportView,assistantPage,client,gateView][page]()
main.innerHTML='<header><div class="row">'+railButton()+'<h1>'+(page==0?'Tổng quan bãi xe':guest()?'SmartParking AI':titles[page])+'</h1><span class="tag">An Phú · Ngoài trời</span></div><div class="row">'+(guest()?btn('Về quản lý','jump(0)'):btn('Thu vé ('+pending()+')','jump(4)')+btn(ic(8)+(pending()?'<span class="dot"></span>':''),'alerts()')+btn('＋ Giữ chỗ','choose()')+go(ic(9)+' Xe vào / ra','jump(9)'))+'</div></header>'+(guest()||page==9?'':stats())+content+siteFooter()
syncRail();tabbar();if(page==9)loadHistory();if(page==6)loadReport();if(page==0)main.querySelector('footer').insertAdjacentHTML('beforebegin',road(best()));syncMotion();if(window.GEO)GEO.mount();let c=$('.chatbox');if(c)c.scrollTop=c.scrollHeight}
function tabbar(){
 let t=$('#tabbar');if(!t){document.body.insertAdjacentHTML('beforeend','<nav id="tabbar" class="tabbar" aria-label="Điều hướng nhanh"></nav>');t=$('#tabbar')}
 if(guest()){t.innerHTML='';return}
 const n=Object.keys(db.inside||{}).length
 t.innerHTML=[[0,'Tổng quan'],[9,'Xe ra vào'],[2,'Sơ đồ'],[6,'Báo cáo']].map(([k,label])=>'<button class="'+(page==k?'on':'')+'" onclick="jump('+k+')">'+ic(k)+'<span>'+label+'</span>'+(k==9&&n?'<em>'+n+'</em>':'')+'</button>').join('')+'<button onclick="toggleRail()">'+ic(12)+'<span>Menu</span></button>'
}
function alerts(){modal('Thông báo',(warning()||'Không có đơn chờ thu.')+(count('free')<5?'<p>Sắp đầy · Còn '+count('free')+' ô.</p>':''))}
main.addEventListener('click',e=>{if(!e.target.closest('#railButton')&&nav.classList.contains('open')){nav.classList.remove('open');syncRail()}},true)

window.onhashchange=route
startApp()
