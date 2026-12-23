async function api(path,data){
 const r=await fetch('/api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json','X-Parking':'1'},body:JSON.stringify(data)}:{cache:'no-store'})
 if(r.status===401 && !path.startsWith('auth/')) {loginScreen();throw Error('Vui lòng đăng nhập')}
 const v=await r.json()
 if(!r.ok)throw Error(typeof v.detail==='string'?v.detail:'Không thể thực hiện yêu cầu')
 return v
}
let socket, retry, refreshing=false
function loginScreen(reg=false){
 parkBot.reset();messages=[];db=null;clearTimeout(retry);socket?.close();dlg.close();nav.innerHTML='';document.body.className='client'
 main.innerHTML=`<section class="access"><div><div class="brand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b>SmartParking AI</div>
 <h1>Chỗ đỗ của bạn<br>tại An Phú</h1><p>Bãi đỗ xe ngoài trời &nbsp; · &nbsp; Giám sát Camera AI 24/7</p>
 ${road('B05')}</div><article><h2>${reg?'Tạo tài khoản khách hàng':'Đăng nhập'}</h2>
 <p class="muted">${reg?'Đăng ký vé tháng và giữ chỗ ngay trên điện thoại.':'Dành cho khách hàng và ban quản lý bãi xe.'}</p>
 <form onsubmit="authenticate(event,${reg})"><label>Email<input type=email name=email required autocomplete=username maxlength=190></label>
 <label>Mật khẩu<input type=password name=password required minlength=10 maxlength=128 autocomplete="${reg?'new':'current'}-password" placeholder="Tối thiểu 10 ký tự"></label>
 <div role=alert style="color:#af2727"></div><button class="go full">${reg?'Tạo tài khoản':'Đăng nhập →'}</button></form>
 <button class="simple full" onclick="loginScreen(${!reg})">${reg?'Quay lại đăng nhập':'Chưa có tài khoản? Đăng ký'}</button></article></section>`
}
async function authenticate(e,reg){
 e.preventDefault()
 const f=e.target;f.querySelector('button').disabled=true
 try{await api('auth/'+(reg?'register':'login'),Object.fromEntries(new FormData(f)));history.replaceState(null,'',location.pathname);location.reload()}
 catch(err){f.querySelector('[role=alert]').textContent=err.message;f.querySelector('button').disabled=false}
}
async function logout(){
 try{await api('auth/logout',{});sessionStorage.removeItem('vehicle');location.reload()}catch(e){toast(e.message)}
}
function route(){
 if(!db||paintedHash===location.hash)return
 dlg.close();nav.classList.remove('open')
 const requested=sectionIndex()
 page=db.me.manager?(requested===8?0:requested):8
 render()
}
async function reloadState(force=false){
 const fresh=await api('state')
 if(!db||db.me.id!==fresh.me.id)return location.reload()
 if(!force&&fresh.version<=db.version)return
 if(fresh.version<db.version)return
 if(fresh.me.manager && fresh.orders.filter(o=>o.status=='pending').length>pending())toast('Có đăng ký mới chờ xác nhận')
 if(!fresh.me.manager && fresh.orders.filter(o=>o.status=='paid').length>db.orders.filter(o=>o.status=='paid').length)toast('Vé tháng đã kích hoạt')
 db=fresh;syncIds()
 if(page==1&&$('.stats'))$('.stats').outerHTML=stats()
 else if(force||!$('#register')){
   const draft=$('.chatbox + form input')?.value
   render()
   if(draft&&$('.chatbox + form input'))$('.chatbox + form input').value=draft
 }
}
async function send(mode,payload){
 try{
  const v=await api('update/'+mode,payload)
  dlg.close()
  if(guest()&&mode==='new')location.hash='thanhtoan'
  await reloadState(true)
  const code=guest()&&mode==='new'&&(v.message.match(/SP[0-9A-F]{10}/)||[])[0]
  if(code&&(db.orders||[]).some(o=>o.id==code&&o.method=='transfer'&&o.status=='pending'))return payQR({order:code})
  if(v.receipt&&!guest())showReceipt(v.receipt)
  else toast(v.message)
  if(['new','pay','slot'].includes(mode))celebrate()
 }catch(e){if(db)modal('Chưa thể cập nhật',esc(e.message));reloadState().catch(()=>{})}
}
function connect(){
 if(!db)return
 socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')
 socket.onmessage=e=>{
   const [uid,v]=JSON.parse(e.data)
   if(uid!==db?.me.id||v!==db?.version)reloadState().catch(()=>{})
 }
 socket.onclose=e=>{if(e.code===4401)loginScreen();else if(db)retry=setTimeout(connect,4500)}
}
async function startApp(){
 try{db=await api('state');syncIds();route();connect()}
 catch(e){if(!$('.access')&&!$('.auth'))main.innerHTML='<p>Chưa kết nối được máy chủ.</p><button onclick="location.reload()">Thử lại</button>'}
}
setInterval(()=>{if(db&&!refreshing&&socket?.readyState!==WebSocket.OPEN&&!document.hidden){refreshing=true;reloadState().catch(()=>toast('Đang kết nối lại…')).finally(()=>refreshing=false)}},20000)

document.addEventListener('visibilitychange',()=>{
 if(db&&!document.hidden)reloadState().catch(()=>toast('Đang kết nối lại…'))
})
