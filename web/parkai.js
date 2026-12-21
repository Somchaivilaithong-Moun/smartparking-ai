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
    <div class="botHead"><span class="botLogo" aria-hidden="true">✦</span><div><strong>ParkAI</strong><b class="botBadge">${guest()?'B1':'QUẢN LÝ'}</b><small>${guest()?'Trợ lý đỗ xe thông minh':'Trợ lý quản lý bãi xe'}</small></div>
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
 function paint(){
  if(!context)return
  const guestView=guest(),online=db.aiProvider
  const chips=guestView?['Tìm chỗ trống','Giá vé tháng','Xe tôi ở đâu?','Cách giữ chỗ']:['Tình trạng bãi','Khu nào trống nhất?','Giá vé tháng',...(best()?['Giữ '+best()]:[])]
  el('.botChoices').innerHTML=chips.map(t=>'<button type="button" '+(busy?'disabled':'')+'>'+esc(t)+'</button>').join('')
  el('.botPrivacy').textContent=online?'Câu hỏi tự do gửi đến '+online+'. Tránh nhập thông tin riêng.':'Tra cứu tại bãi. Vui lòng không gửi thông tin cá nhân.'
  el('.botEntry button').disabled=busy
  const log=el('.botLog')
  log.innerHTML=`<div class="botIntro">Xin chào! Mình là ParkAI. ${guestView?'Bạn cần tìm chỗ đỗ xe? Mình có thể gợi ý ô trống, tra vị trí xe hoặc hướng dẫn đăng ký vé tháng.':'Mình có thể kiểm tra từng khu, tra cứu giá vé và giúp bạn giữ hoặc khóa ô sau khi xác nhận.'}</div>`+
    thread.map(m=>'<div class="botBubble '+(m.self?'botSelf':'')+'">'+esc(m.text)+(m.by?'<small>'+esc(m.by)+'</small>':'')+'</div>').join('')+
    (busy?'<div class="botBubble botWait">Đang trả lời…</div>':'')
  log.scrollTop=log.scrollHeight
 }
 function zone(k){return ids.filter(i=>i[0]===k&&slot(i).s==='free').length}
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().trim()
 function lookup(q){
  const x=normalize(q),i=x.match(/\b[abc]\d\d\b/)?.[0].toUpperCase()
  const p=guest()?user():null
  const free=count('free')
  const status='Bãi có '+free+'/68 ô trống, '+count('busy')+' ô có xe, '+count('held')+' ô đang giữ và '+count('lock')+' ô khóa hoặc dành riêng.'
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
  if(/^(gia ve|bang gia|gia ve thang|ve thang|phi gui xe)[?.!]*$/.test(x))return ['Vé 30 ngày linh hoạt '+money(plans.flex)+', cố định '+money(plans.fixed)+'. Bạn có thể đăng ký 30, 90 hoặc 180 ngày.']
  if(/^(tim cho trong|goi y cho do|cho trong|con bao nhieu o trong|tinh trang bai|tra cuu)[?.!]*$/.test(x)){
   const hint=p?.fixed?'Ô riêng của bạn là '+p.fixed+'.':p&&mine()?'Vị trí của bạn là '+mine()+'.':free?'Gợi ý ô '+best()+'.':'Hiện chưa có ô trống.'
   return [status+' '+hint]
  }
  if(/khu nao.*(nhat|nhieu)/.test(x)){
   const ks=['A','B','C'],n=Math.max(...ks.map(zone))
   return [n?'Khu '+ks.filter(k=>zone(k)===n).join(' và ')+' còn nhiều chỗ nhất với '+n+' ô trống.':'Hiện bãi không có ô trống.']
  }
  const k=x.match(/khu ([abc])\b/)?.[1].toUpperCase()
  if(k&&x.includes('trong'))return ['Khu '+k+' còn '+zone(k)+' ô trống. '+ids.filter(i=>i[0]===k&&slot(i).s==='free').join(', ')]
  if(x==='cach giu cho')return ['Với vé linh hoạt, chọn một ô trống trên sơ đồ rồi nhấn Giữ chỗ. Bạn có 15 phút để đến và xác nhận đã đỗ.']
  if(!db.aiProvider){
   if(/thanh toan|chuyen khoan/.test(x))return ['Mở Thanh toán để lấy mã đơn. Bạn có thể trả tiền mặt hoặc chuyển khoản tại quầy. Quản lý xác nhận thu để kích hoạt vé.']
   if(/dang ky|gia|ve thang/.test(x))return ['Trong Vé xe, nhập họ tên và biển số, chọn gói, thời hạn và gửi đăng ký. Vé linh hoạt '+money(plans.flex)+' hoặc cố định '+money(plans.fixed)+' mỗi 30 ngày.']
   if(/giu cho|giu o/.test(x))return ['Vé linh hoạt cho phép giữ một ô trống trong 15 phút. Chọn ô, nhấn Giữ chỗ rồi xác nhận khi đỗ xe.']
   if(/trong|bao nhieu|con cho/.test(x))return [status]
   return ['Mình chưa hiểu câu này. Bạn có thể hỏi “Tình trạng bãi”, “Giá vé tháng” hoặc nhập mã ô như B05.']
  }
 }
 async function sendQuestion(raw,inline=false){
  const q=raw.trim()
  if(!q||busy||!db)return
  if(/sk-[a-z\d_-]{12,}/i.test(q)){toast('Vui lòng không nhập khóa bí mật vào chat.');return}
  const gen=generation
  const history=thread.filter(m=>m.self).slice(-2).map(m=>m.text)
  thread.push({self:true,text:q})
  busy=true;paint()
  let text,action,by='Tra cứu tại bãi'
  try{
   const quick=lookup(q)
   if(quick)[text,action]=quick
   else{
    const r=await api('chat',{q,history})
    text=r.answer||r.notice||'AI chưa phản hồi. Bạn vẫn có thể tra cứu theo mã ô.'
    by=r.answer?r.provider:'Thông báo'
   }
  }catch{ text='Chưa thể kết nối trợ lý. Vui lòng thử lại.';by='Thông báo' }
  if(gen!==generation||!db||context!==current())return
  busy=false;thread.push({text,by});thread=thread.slice(-36);paint()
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
