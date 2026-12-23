// Màn hình đăng nhập / đăng ký
const authIcons={
 mail:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>',
 lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 15v2"/></svg>',
 eye:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
 eyeOff:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
 check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.5 17 19 7.5"/></svg>',
 shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4.5 6v6c0 4.5 3.2 7.8 7.5 9 4.3-1.2 7.5-4.5 7.5-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
 clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
 qr:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3M21 14v.01M17 21h4v-4M14 18v3"/></svg>',
 cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h3l2-3h8l2 3h3v12H3z"/><circle cx="12" cy="13" r="4"/></svg>',
 user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'
}
let authTimer=null,authMode=false

function lotScene(){
 // Bãi xe nhìn từ trên cao: 2 dãy x 7 ô, xe ra vào liên tục, camera AI quét.
 const colors=['#f2f5f3','#2b3a47','#c9372c','#3a6fd8','#e8e2d0','#1f2b26','#9aa8b4','#f2c14e']
 let slots=''
 for(let r=0;r<2;r++)for(let c=0;c<7;c++){
  const x=24+c*62,y=r?196:28,id=(r?'B':'A')+String(c+1).padStart(2,'0')
  slots+=`<g class="lotSlot${r?' bot':''}" data-i="${r*7+c}" transform="translate(${x} ${y})"><rect class="bay" width="54" height="92" rx="6"/><text x="27" y="${r?84:14}" text-anchor="middle">${id}</text>
  <g class="car" style="--c:${colors[(r*7+c)%colors.length]}"><rect x="9" y="${r?8:20}" width="36" height="64" rx="11" class="body"/><rect x="13" y="${r?20:32}" width="28" height="14" rx="4" class="glass"/><rect x="13" y="${r?52:52}" width="28" height="10" rx="3" class="glass"/><rect class="det" x="5" y="${r?4:16}" width="44" height="72" rx="6"/></g></g>`
 }
 return `<svg class="lot" viewBox="0 0 480 320" role="img" aria-label="Bãi xe An Phú nhìn từ trên cao">
 <defs><linearGradient id="scanG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5bf08a" stop-opacity="0"/><stop offset=".9" stop-color="#5bf08a" stop-opacity=".35"/><stop offset="1" stop-color="#9dffb8" stop-opacity=".9"/></linearGradient></defs>
 <rect width="480" height="320" rx="22" class="ground"/>
 <path class="lane" d="M10 160H470"/>${slots}
 <g class="mover"><rect x="-70" y="146" width="62" height="30" rx="9" class="body"/><rect x="-34" y="150" width="14" height="22" rx="3" class="glass"/></g>
 <rect class="scan" x="0" y="-60" width="480" height="60"/>
 </svg>`
}
function loginScreen(reg=false){
 try{parkBot.reset()}catch{}
 messages=[];db=null;clearTimeout(retry);socket?.close();if(dlg.open)dlg.close();nav.innerHTML='';document.body.className='client authOn'
 document.getElementById('tabbar')?.replaceChildren()
 authMode=reg
 const saved=(()=>{try{return localStorage.getItem('sp.email')||''}catch{return ''}})()
 main.innerHTML=`<section class="auth">
 <div class="authBg" aria-hidden="true"><i></i><i></i><i></i></div>
 <div class="authHero light">
  <span class="floatPin" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1C6 1 3 5 3 10c0 5 9 13 9 13s9-8 9-13c0-5-4-9-9-9"/><circle fill="white" cx="12" cy="10" r="3.5"/></svg></span>
  <div class="authBrand"><b class="lg"><img src="assets/logo.webp" alt="SmartParking AI"></b><span>SmartParking <em>AI</em></span></div>
  <h1><span class="rise" style="--d:.05s">Chỗ đỗ của bạn</span><span class="rise grad" style="--d:.15s">tại An Phú</span></h1>
  <div class="twinWrap rise" style="--d:.35s">${twinScene()}</div>
 </div>
 <div class="authPanel">
  <article class="authCard pop">
   <div class="authTabs" role="tablist"><button role="tab" aria-selected="${!reg}" class="${reg?'':'on'}" onclick="switchAuth(false)">Đăng nhập</button><button role="tab" aria-selected="${reg}" class="${reg?'on':''}" onclick="switchAuth(true)">Đăng ký</button><span class="tabInk" style="--x:${reg?1:0}"></span></div>
   <div class="authHead"><h2>${reg?'Tạo tài khoản mới':'Chào mừng trở lại'}</h2><p>${reg?'Đăng ký vé tháng, giữ chỗ và thanh toán ngay trên điện thoại.':'Đăng nhập để quản lý bãi xe hoặc xem vé của bạn.'}</p></div>
   <form novalidate onsubmit="authenticate(event,${reg})">
    <div class="fld"><span class="ico">${authIcons.mail}</span><input id="aEmail" type="email" name="email" required autocomplete="username" maxlength="190" placeholder=" " value="${reg?'':esc(saved)}" oninput="clearAuthErr()"><label for="aEmail">Email</label></div>
    <div class="fld"><span class="ico">${authIcons.lock}</span><input id="aPwd" type="password" name="password" required minlength="10" maxlength="128" autocomplete="${reg?'new':'current'}-password" placeholder=" " oninput="clearAuthErr();${reg?'pwdMeter()':''}" onkeyup="capsHint(event)" onkeydown="capsHint(event)"><label for="aPwd">Mật khẩu</label>
     <button type="button" class="eye" aria-label="Hiện mật khẩu" aria-pressed="false" onclick="togglePwd(this,'aPwd')">${authIcons.eye}</button></div>
    <p class="caps" id="capsHint" hidden>Caps Lock đang bật</p>
    ${reg?`<div class="meter" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p class="meterText" id="meterText">Tối thiểu 10 ký tự, nên có chữ hoa, số và ký hiệu.</p>
    <div class="fld"><span class="ico">${authIcons.lock}</span><input id="aPwd2" type="password" required maxlength="128" autocomplete="new-password" placeholder=" " oninput="clearAuthErr()"><label for="aPwd2">Nhập lại mật khẩu</label>
     <button type="button" class="eye" aria-label="Hiện mật khẩu" aria-pressed="false" onclick="togglePwd(this,'aPwd2')">${authIcons.eye}</button></div>
    <label class="tick"><input type="checkbox" id="aTerms"><span class="tickBox">${authIcons.check}</span><span>Tôi đồng ý với <a href="#" onclick="event.preventDefault();policyModal()">quy định bãi xe</a></span></label>`
    :`<div class="rowBetween"><label class="tick"><input type="checkbox" id="aRemember" ${saved?'checked':''}><span class="tickBox">${authIcons.check}</span><span>Ghi nhớ email</span></label><a href="#" class="link" onclick="event.preventDefault();forgotPwd()">Quên mật khẩu?</a></div>`}
    <div class="authErr" role="alert" id="authErr"></div>
    <button class="authBtn"><span class="txt">${reg?'Tạo tài khoản':'Đăng nhập'}</span><span class="spin"></span><span class="done">${authIcons.check}</span><svg class="arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
   </form>
   <p class="authSwitch">${reg?'Đã có tài khoản?':'Chưa có tài khoản?'} <a href="#" onclick="event.preventDefault();switchAuth(${!reg})">${reg?'Đăng nhập':'Đăng ký ngay'}</a></p>
   <div class="authSecure">${authIcons.shield}<span>Kết nối được mã hóa · Mật khẩu lưu dạng băm Argon2</span></div>
  </article>
  <p class="authFoot">© ${new Date().getFullYear()} SmartParking AI · Data Minds · Hotline 0818 070 778</p>
 </div>
 </section>`
 liveFree();twinTilt()
 setTimeout(()=>{const f=reg||!saved?$('#aEmail'):$('#aPwd');f?.focus({preventScroll:true})},450)
}
function twinScene(){
 const stars=[[160,282],[500,172],[742,115],[1077,183],[1127,137]]
 const route='M425 712 Q418 598 520 584 L1000 522 Q1046 514 1034 472'
 return `<div class="twin" id="twin">
 <img src="park-twin.webp" width="1536" height="1024" alt="Bãi xe thông minh: camera AI nhận diện xe và chỉ đường tới ô trống">
 <svg viewBox="0 0 1536 1024" aria-hidden="true">
  <defs>
   <linearGradient id="tScan" x1="0" x2="1"><stop offset="0" stop-color="#22f3ff" stop-opacity="0"/><stop offset=".7" stop-color="#22f3ff" stop-opacity=".35"/><stop offset="1" stop-color="#b9fdff" stop-opacity=".95"/></linearGradient>
   <radialGradient id="tGlow"><stop offset="0" stop-color="#eaffb0"/><stop offset=".45" stop-color="#7dff8f"/><stop offset="1" stop-color="#22c55e" stop-opacity="0"/></radialGradient>
   <clipPath id="tRow"><path d="M285 402 L680 356 L712 528 L318 572Z"/></clipPath>
   <linearGradient id="tArm" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#c9cfd6"/></linearGradient>
  </defs>
  <path class="tCone" d="M312 262 L336 246 L628 372 L428 402Z"/>
  <g clip-path="url(#tRow)"><rect class="tScan" x="-160" y="340" width="160" height="260"/></g>
  <g class="tBox b1"><path d="M300 412v-18h22M498 392h22v18M520 538v18h-22M322 558h-22v-18"/><text x="300" y="384">Ô tô · 0.96</text></g>
  <g class="tBox b2"><path d="M492 392v-18h22M676 370h22v18M698 508v18h-22M514 530h-22v-18"/><text x="492" y="364">Ô tô · 0.93</text></g>
  <circle class="tLed" cx="323" cy="253" r="7"/>
  <ellipse class="tRing" cx="985" cy="432" rx="96" ry="34"/><ellipse class="tRing r2" cx="985" cy="432" rx="96" ry="34"/>
  <path class="tRoute" d="${route}"/>
  <g class="tComet"><circle r="26" fill="url(#tGlow)"/><circle r="9" fill="#fff"/><animateMotion dur="6s" repeatCount="indefinite" keyPoints="0;0;1;1" keyTimes="0;.18;.72;1" calcMode="linear" path="${route}"/></g>
  <g transform="translate(270 690)"><g class="tArm"><rect x="0" y="-11" width="236" height="22" rx="6" fill="url(#tArm)" stroke="#b3bac2"/><path fill="#ef4444" d="M30 -9h30l-12 18h-30zm60 0h30l-12 18h-30zm60 0h30l-12 18h-30z"/><circle r="12" fill="#e5e9ee" stroke="#9aa5ae"/><circle r="5" fill="#667680"/></g></g>
  ${stars.map(([x,y],n)=>`<path class="tStar" style="--d:${n*.7}s" d="M${x} ${y-16}l4 12 12 4-12 4-4 12-4-12-12-4 12-4z"/>`).join('')}
 </svg>
 <div class="tChip c1"><i class="dotLive"></i><span><b>Camera AI</b>Đang nhận diện xe</span></div>
 <div class="tChip c2"><b class="pin">P</b><span><b>Ô trống gần nhất</b>Chỉ đường tới ô</span></div>
 <div class="tChip c3"><span><em>Còn</em><b class="big" id="liveFree2">0</b>ô trống lúc này</span></div>
 <div class="tChip c4">${authIcons.qr}<span><b>Giữ chỗ 15 phút</b>Thanh toán QR</span></div>
 </div>`
}
function twinTilt(){
 const t=$('#twin'),hero=$('.authHero');if(!t||!hero||matchMedia('(prefers-reduced-motion:reduce)').matches||matchMedia('(pointer:coarse)').matches)return
 hero.onpointermove=e=>{const r=t.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;t.style.setProperty('--rx',(-y*7).toFixed(2)+'deg');t.style.setProperty('--ry',(x*9).toFixed(2)+'deg')}
 hero.onpointerleave=()=>{t.style.setProperty('--rx','0deg');t.style.setProperty('--ry','0deg')}
}
function switchAuth(reg){
 const card=$('.authCard');if(!card)return loginScreen(reg)
 card.classList.add('flip');setTimeout(()=>loginScreen(reg),180)
}
function togglePwd(b,id){
 const i=document.getElementById(id),show=i.type==='password'
 i.type=show?'text':'password';b.innerHTML=show?authIcons.eyeOff:authIcons.eye
 b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'Ẩn mật khẩu':'Hiện mật khẩu')
 b.classList.remove('blink');void b.offsetWidth;b.classList.add('blink');i.focus()
}
function capsHint(e){const h=$('#capsHint');if(h&&e.getModifierState)h.hidden=!e.getModifierState('CapsLock')}
function clearAuthErr(){const e=$('#authErr');if(e){e.textContent='';e.classList.remove('show')}for(const f of document.querySelectorAll('.fld.bad'))f.classList.remove('bad')}
function pwdMeter(){
 const v=$('#aPwd').value;let s=0
 if(v.length>=10)s++;if(/[A-Z]/.test(v)&&/[a-z]/.test(v))s++;if(/\d/.test(v))s++;if(/[^A-Za-z0-9]/.test(v)||v.length>=16)s++
 const m=$('.meter');m.dataset.s=v?s:0
 $('#meterText').textContent=!v?'Tối thiểu 10 ký tự, nên có chữ hoa, số và ký hiệu.':v.length<10?'Còn thiếu '+(10-v.length)+' ký tự.':['Yếu','Yếu','Trung bình','Khá mạnh','Rất mạnh'][s]+' · '+v.length+' ký tự'
}
function forgotPwd(){
 modal('Quên mật khẩu','<p>Vì lý do an toàn, mật khẩu chỉ được đặt lại tại quầy bãi xe sau khi xác minh chủ tài khoản.</p><div class="receiptCard"><div class="line"><span>Hotline</span><b>0818 070 778</b></div><div class="line"><span>Quầy hỗ trợ</span><b>Cạnh barie cổng vào · Mở cửa 24/7</b></div><div class="line"><span>Mang theo</span><b>Email đăng ký, biển số xe</b></div></div>'+go('Đã hiểu','dlg.close()'))
}
function authFail(msg,field){
 const e=$('#authErr');e.textContent=msg;e.classList.add('show')
 if(field)document.getElementById(field)?.closest('.fld')?.classList.add('bad')
 const c=$('.authCard');c.classList.remove('shake');void c.offsetWidth;c.classList.add('shake')
}
async function authenticate(e,reg){
 e.preventDefault()
 const f=e.target,btn=f.querySelector('.authBtn'),email=$('#aEmail').value.trim(),pwd=$('#aPwd').value
 clearAuthErr()
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return authFail('Vui lòng nhập email hợp lệ.','aEmail')
 if(pwd.length<10)return authFail('Mật khẩu cần ít nhất 10 ký tự.','aPwd')
 if(reg){
  if($('#aPwd2').value!==pwd)return authFail('Mật khẩu nhập lại chưa khớp.','aPwd2')
  if(!$('#aTerms').checked)return authFail('Vui lòng đồng ý với quy định bãi xe.')
 }
 btn.disabled=true;btn.classList.add('busy')
 try{
  await api('auth/'+(reg?'register':'login'),{email,password:pwd})
  try{if(!reg&&$('#aRemember')?.checked)localStorage.setItem('sp.email',email);else if(!reg)localStorage.removeItem('sp.email')}catch{}
  btn.classList.remove('busy');btn.classList.add('ok')
  $('.auth').classList.add('leaving')
  setTimeout(()=>{history.replaceState(null,'',location.pathname);location.reload()},650)
 }catch(err){btn.disabled=false;btn.classList.remove('busy');authFail(err.message,reg?'aEmail':'aPwd')}
}
function startLot(){
 clearInterval(authTimer)
 const slotsEl=[...document.querySelectorAll('.lotSlot')]
 slotsEl.forEach((s,i)=>s.classList.toggle('full',[0,2,3,5,8,9,11,12].includes(i)))
 const mover=$('.lot .mover')
 authTimer=setInterval(()=>{
  if(!document.querySelector('.lot')){clearInterval(authTimer);return}
  const s=slotsEl[Math.floor(Math.random()*slotsEl.length)]
  s.classList.toggle('full');s.classList.add('ping');setTimeout(()=>s.classList.remove('ping'),900)
  if(mover){mover.classList.remove('go');void mover.getBBox?.();requestAnimationFrame(()=>mover.classList.add('go'))}
  const n=slotsEl.filter(x=>!x.classList.contains('full')).length
  document.documentElement.style.setProperty('--free',n)
 },2400)
}
async function liveFree(){
 const show=n=>{const el=$('#liveFree2');if(!el)return;let k=0;const t=setInterval(()=>{k+=Math.max(1,Math.ceil(n/20));if(k>=n){k=n;clearInterval(t)}el.textContent=k},40)}
 try{const v=await (await fetch('/api/public/summary',{cache:'no-store'})).json();show(v.free)}catch{show(68)}
}
