/* ============================================================
   SmartParking AI · Dẫn đường hai chặng
   Chặng 1: Google Maps (Maps URLs, miễn phí, không cần API key) → cổng bãi
   Chặng 2: ParkAI trên sơ đồ động → đúng ô đỗ
   Quản lý chọn cổng bằng cách tìm địa chỉ hoặc chạm trên bản đồ (OpenStreetMap, miễn phí).
   Không có ô nhập vĩ độ / kinh độ.
   ============================================================ */
const GEO=(()=>{
 const geo=()=>db?.lotmap?.geo||null
 function mapsUrl(){
  const g=geo()
  if(g?.in)return 'https://www.google.com/maps/dir/?api=1&destination='+g.in.lat+','+g.in.lng+'&travelmode=driving'
  return null
 }
 function openMaps(){const u=mapsUrl();if(!u)return toast('Bãi xe chưa thiết lập vị trí. Vui lòng gọi hotline 0818 070 778.');window.open(u,'_blank','noopener')}
 function guide(id){
  const run=()=>{try{LOT.setMode('2d')}catch{};setTimeout(()=>{const m=document.querySelector('.lotMap');if(m){m.scrollIntoView({behavior:'smooth',block:'start'});LOT.focusSlot(id)}},120)}
  if(location.hash!='#timcho'){visit('timcho');setTimeout(run,350)}else run()
 }

 /* ---------- Thẻ hành trình cho khách ---------- */
 function trip(){
  const held=typeof mine=='function'?mine():null,pick=held||(aiPicks()[0]?.id||''),free=count('free'),g=geo()
  const why=held?(slot(held).s=='held'?'Ô bạn đang giữ':'Xe của bạn đang đỗ ở đây'):(aiPicks()[0]?.why||[]).slice(0,2).join(' · ')
  const ico={pin:'<svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg>',
   nav:'<svg viewBox="0 0 24 24"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
   park:'<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="4"/><path d="M10 16V8h3a2.5 2.5 0 010 5h-3"/></svg>'}
  return '<article class="tripCard">'
   +'<div class="tcTop"><span class="tcPin">'+ico.pin+'</span><div><b>Bãi đỗ xe An Phú · Ngoài trời</b><small><i class="tcLive"></i>Đang hoạt động · còn <strong>'+free+'</strong>/'+ids.length+' chỗ trống'+(g?.address?' · '+esc(g.address):'')+'</small></div></div>'
   +'<div class="tcSteps">'
   +'<div class="tcStep"><em>1</em><div><b>Đến cổng bãi</b><small>Google Maps chỉ đường từ vị trí của bạn</small></div>'+(g?'<button type="button" class="tcBtn maps" onclick="GEO.go()">'+ico.nav+'Chỉ đường đến bãi xe</button>':'<span class="tcWait">Bãi đang cập nhật vị trí</span>')+'</div>'
   +'<div class="tcStep"><em>2</em><div><b>'+(pick?'ParkAI dẫn tới ô '+pick:'Vào bãi')+'</b><small>'+(pick?esc(why||'ParkAI đề xuất'):'Bãi đang kín chỗ')+'</small></div>'+(pick||held?'<button type="button" class="tcBtn park" onclick="NAV.open()">'+ico.park+(held&&slot(held).s=='busy'?'Dẫn tôi tới xe của tôi':'Tôi đã đến bãi xe')+'</button>':'<a class="tcBtn park" href="tel:0818070778">Bãi đã kín · Gọi quầy</a>')+'</div>'
   +'</div></article>'
 }

 /* ---------- Thiết lập vị trí (quản lý) ---------- */
 let L_ready=null,map=null,markers={},st={pick:'in',in:null,out:null,address:'',results:[],busy:false,view:null,open:false}
 function loadLeaflet(){
  if(window.L)return Promise.resolve()
  if(L_ready)return L_ready
  L_ready=new Promise((ok,no)=>{const c=document.createElement('link');c.rel='stylesheet';c.href='vendor/leaflet/leaflet.css';document.head.appendChild(c);const s=document.createElement('script');s.src='vendor/leaflet/leaflet.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)})
  return L_ready
 }
 function admin(){
  if(guest())return ''
  const g=geo()
  if(!st.open)return '<article class="geoCard" id="geoCard"><div class="gcHead"><div><b>Vị trí bãi xe trên bản đồ</b><small>Khách bấm “Chỉ đường đến bãi xe” để Google Maps dẫn tới đúng cổng này.</small></div>'
   +'<span class="meBadge '+(g?'on':'')+'">'+(g?'Đã thiết lập':'Chưa thiết lập')+'</span></div>'
   +(g?'<p class="gcAddr">📍 '+esc(g.address||'Đã chọn trên bản đồ')+'<small> · cập nhật '+esc(g.updated||'')+'</small></p>':'')
   +'<div class="row" style="gap:8px;flex-wrap:wrap">'+go(g?'Đổi vị trí':'Thiết lập vị trí','GEO.openSetup()')+(g?btn('Kiểm tra trên Google Maps','GEO.go()'):'')+'</div></article>'
  const can=!!st.in
  return '<article class="geoCard open" id="geoCard"><div class="gcHead"><div><b>Chọn vị trí cổng bãi xe</b><small>Tìm địa chỉ hoặc chạm đúng cổng vào trên bản đồ. Hệ thống tự lưu tọa độ.</small></div></div>'
   +'<form class="gcSearch" onsubmit="event.preventDefault();GEO.search(this.q.value)"><input name="q" placeholder="Tìm tên bãi xe hoặc địa chỉ…" value="'+esc(st.q||'')+'" autocomplete="off"><button type="submit" class="go">'+(st.busy?'Đang tìm…':'Tìm')+'</button><button type="button" onclick="GEO.here()">◎ Vị trí của tôi</button></form>'
   +(st.results.length?'<div class="gcResults">'+st.results.map((r,i)=>'<button type="button" onclick="GEO.choose('+i+')">📍 '+esc(r.display_name)+'</button>').join('')+'</div>':'')
   +'<div class="gcPick"><button type="button" class="'+(st.pick=='in'?'on':'')+'" onclick="GEO.mode(\'in\')">Cổng vào '+(st.in?'✓':'')+'</button><button type="button" class="'+(st.pick=='out'?'on':'')+'" onclick="GEO.mode(\'out\')">Cổng ra (không bắt buộc) '+(st.out?'✓':'')+'</button><small>Đang chọn: <b>'+(st.pick=='in'?'cổng vào':'cổng ra')+'</b> · chạm lên bản đồ để đặt ghim</small></div>'
   +'<div id="geoMap" class="geoMap"></div>'
   +'<p class="gcAddr">'+(st.in?'📍 '+esc(st.address||'Đã chọn vị trí trên bản đồ'):'Chưa chọn cổng vào.')+'</p>'
   +'<div class="meFoot">'+btn('Hủy','GEO.closeSetup()')+(can?btn('Xem thử trên Google Maps','GEO.preview()'):'')+'<button type="button" class="go" '+(can?'':'disabled')+' onclick="GEO.save()">Xác nhận vị trí</button></div>'
   +'<p class="gcCredit">Bản đồ © OpenStreetMap contributors · Tìm địa chỉ: Nominatim</p></article>'
 }
 function repaint(){const el=document.getElementById('geoCard');if(el){el.outerHTML=admin();mount()}}
 function openSetup(){const g=geo();st={...st,open:true,in:g?.in?[g.in.lat,g.in.lng]:null,out:g?.out?[g.out.lat,g.out.lng]:null,address:g?.address||'',results:[],pick:'in'};repaint()}
 function closeSetup(){st.open=false;if(map){map.remove();map=null}repaint()}
 function mode(k){st.pick=k;repaint()}
 async function mount(){
  const el=document.getElementById('geoMap');if(!el||el._lmap)return
  try{await loadLeaflet()}catch{el.innerHTML='<p class="note" style="padding:16px">Không tải được bản đồ.</p>';return}
  if(map){st.view=[map.getCenter(),map.getZoom()];map.remove();map=null}
  map=L.map(el,{zoomControl:true,attributionControl:true});el._lmap=true
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map)
  const start=st.view||(st.in?[st.in,18]:[[10.8027,106.7419],15])
  map.setView(start[0],start[1])
  map.on('click',e=>place([e.latlng.lat,e.latlng.lng]))
  map.on('moveend',()=>{st.view=[map.getCenter(),map.getZoom()]})
  drawMarkers()
 }
 function icon(t){return L.divIcon({className:'gcMk '+t,html:'<span><i>'+(t=='in'?'VÀO':'RA')+'</i></span>',iconSize:[44,44],iconAnchor:[22,44]})}
 function drawMarkers(){if(!map)return;Object.values(markers).forEach(m=>m.remove());markers={};for(const k of ['in','out'])if(st[k]){markers[k]=L.marker(st[k],{icon:icon(k),draggable:true}).addTo(map);markers[k].on('dragend',e=>{const p=e.target.getLatLng();place([p.lat,p.lng],k)})}}
 async function place(p,k=st.pick){
  st[k]=p;st.view=map?[map.getCenter(),map.getZoom()]:st.view
  if(k=='in')st.address='Đang xác định địa chỉ…'
  if(map){map.remove();map=null}
  repaint()
  if(k=='in'){const a=await reverse(p);if(st.in===p){st.address=a;const el=document.querySelector('#geoCard .gcAddr');if(el)el.textContent='📍 '+a}}
 }
 async function reverse([lat,lng]){
  const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),5000)
  try{const r=await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=vi&lat='+lat+'&lon='+lng,{signal:ctl.signal});const j=await r.json();return (j.display_name||'').split(',').slice(0,4).join(',').trim()||'Đã chọn vị trí trên bản đồ'}catch{return 'Đã chọn vị trí trên bản đồ'}finally{clearTimeout(t)}
 }
 let lastSearch=0
 async function search(q){
  q=(q||'').trim();st.q=q;if(q.length<3)return toast('Nhập ít nhất 3 ký tự.')
  if(Date.now()-lastSearch<1100)return;lastSearch=Date.now()   // tôn trọng giới hạn 1 yêu cầu/giây của Nominatim
  st.busy=true;repaint()
  try{const r=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=vn&accept-language=vi&q='+encodeURIComponent(q));st.results=await r.json()}catch{st.results=[];toast('Không tìm được địa chỉ, hãy chạm trực tiếp trên bản đồ.')}
  st.busy=false;if(!st.results.length)toast('Không thấy kết quả. Thử tên khác hoặc chạm trên bản đồ.');repaint()
 }
 function choose(i){const r=st.results[i];if(!r)return;st.results=[];st.view=[[+r.lat,+r.lon],18];st.in=[+r.lat,+r.lon];st.address=r.display_name.split(',').slice(0,4).join(',');st.pick='in';if(map){map.remove();map=null}repaint();toast('Kéo ghim “VÀO” tới đúng cổng hầm nếu cần.')}
 function here(){if(!navigator.geolocation)return toast('Trình duyệt không hỗ trợ định vị.');navigator.geolocation.getCurrentPosition(p=>{st.view=[[p.coords.latitude,p.coords.longitude],18];if(map){map.remove();map=null}place([p.coords.latitude,p.coords.longitude])},()=>toast('Chưa được phép dùng vị trí. Hãy tìm địa chỉ hoặc chạm trên bản đồ.'),{enableHighAccuracy:true,timeout:8000})}
 function preview(){if(st.in)window.open('https://www.google.com/maps/search/?api=1&query='+st.in[0]+','+st.in[1],'_blank','noopener')}
 async function save(){if(!st.in)return;const d={in:{lat:st.in[0],lng:st.in[1]},address:st.address};if(st.out)d.out={lat:st.out[0],lng:st.out[1]};await send('geo',d);st.open=false;if(map){map.remove();map=null}}
 return {mapsUrl,go:openMaps,guide,trip,admin,mount,openSetup,closeSetup,mode,search,choose,here,preview,save}
})()
