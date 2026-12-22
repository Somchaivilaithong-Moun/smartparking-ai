/* ============================================================
   SmartParking AI · Sơ đồ mặt bằng tầng B1 (68 ô)
   - Trạng thái ô lấy trực tiếp từ db.slots (MySQL qua WebSocket)
   - Mã ô trùng với mã vùng nhận diện trên Camera AI (db.layout.z)
   - 3 chế độ: Mặt bằng 2D · Góc nhìn phối cảnh · Danh sách nhanh
   ============================================================ */
const LOT=(()=>{
 const W=64,H=100,GAP=128,X0=150          // ô 64×100, khe giữa (cột trụ / thang máy) rộng 128
 const ROWS=[                              // y = mép trên của hàng; dir = hướng đầu xe; lane = làn tiếp cận
  {y:40, ids:r('A',1,12), dir:'up',   lane:0},
  {y:250,ids:r('A',13,24),dir:'down', lane:0},
  {y:350,ids:[...r('B',1,6),...r('B',13,18)], dir:'up', lane:1, lift:true},
  {y:560,ids:[...r('B',7,12),...r('B',19,24)],dir:'down',lane:1, lift:true},
  {y:660,ids:r('C',1,10), dir:'up',   lane:2},
  {y:870,ids:r('C',11,20),dir:'down', lane:2}
 ]
 const LANES=[195,505,815]                 // tâm làn L1 →, L2 ←, L3 →
 const RIGHT=1100,LEFT=95                  // làn dọc nối các làn ngang
 function r(z,a,b){return Array.from({length:b-a+1},(_,k)=>z+String(a+k).padStart(2,'0'))}
 const colX=k=>X0+k*W+(k>=6?GAP:0)
 const pos={}
 ROWS.forEach((row,ri)=>row.ids.forEach((id,k)=>pos[id]={x:colX(k),y:row.y,dir:row.dir,lane:row.lane,ri}))
 const centre=id=>{const p=pos[id];return {x:p.x+W/2,y:p.y+H/2}}

 /* Đường dẫn từ cổng vào tới ô (theo chiều xe chạy một chiều) */
 function route(id){
  const p=pos[id],c=centre(id),pts=[[18,LANES[0]],[LEFT+40,LANES[0]]]
  if(p.lane>=1){pts.push([RIGHT,LANES[0]],[RIGHT,LANES[1]])}
  if(p.lane>=2){pts.push([LEFT,LANES[1]],[LEFT,LANES[2]])}
  const ly=LANES[p.lane]
  pts.push([c.x,ly],[c.x,c.y])
  return 'M'+pts.map(q=>q.join(' ')).join(' L')
 }

 /* Màu xe cố định theo biển số (chỉ để phân biệt, không ảnh hưởng trạng thái) */
 const PAL=['#f8fafc','#1f2937','#2563eb','#dc2626','#9ca3af','#0f766e','#e5e7eb','#475569','#b45309','#16a34a']
 const carColor=key=>{let h=0;for(const ch of String(key))h=(h*31+ch.charCodeAt(0))>>>0;return PAL[h%PAL.length]}

 function car(x,y,dir,color,cls=''){
  // ô tô nhìn từ trên xuống, đầu xe theo hướng dir
  const rot=dir=='up'?0:180,cx=x+W/2,cy=y+H/2-7   // lùi xe về phía vạch dừng để chừa chỗ cho mã ô
  const dark=['#1f2937','#475569','#0f766e','#2563eb','#dc2626','#b45309','#16a34a'].includes(color)
  return '<g class="lmCar '+cls+'" transform="rotate('+rot+' '+(x+W/2)+' '+(y+H/2)+')">'
   +'<rect x="'+(cx-21)+'" y="'+(cy-40)+'" width="42" height="78" rx="13" fill="#0b1f1426" transform="translate(3 4)"/>'
   +'<rect x="'+(cx-21)+'" y="'+(cy-40)+'" width="42" height="78" rx="13" fill="'+color+'" stroke="#00000022"/>'
   +'<rect x="'+(cx-16)+'" y="'+(cy-26)+'" width="32" height="15" rx="5" fill="'+(dark?'#cfe3f5':'#1e293b')+'" opacity=".9"/>'
   +'<rect x="'+(cx-15)+'" y="'+(cy-8)+'" width="30" height="26" rx="5" fill="'+(dark?'#ffffff1f':'#0000000f')+'"/>'
   +'<rect x="'+(cx-15)+'" y="'+(cy+20)+'" width="30" height="11" rx="4" fill="'+(dark?'#cfe3f5':'#1e293b')+'" opacity=".85"/>'
   +'<rect x="'+(cx-19)+'" y="'+(cy-40)+'" width="9" height="4" rx="2" fill="#fde68a"/><rect x="'+(cx+10)+'" y="'+(cy-40)+'" width="9" height="4" rx="2" fill="#fde68a"/>'
   +'<rect x="'+(cx-19)+'" y="'+(cy+36)+'" width="9" height="3" rx="1.5" fill="#ef4444"/><rect x="'+(cx+10)+'" y="'+(cy+36)+'" width="9" height="3" rx="1.5" fill="#ef4444"/>'
   +'<rect x="'+(cx-24)+'" y="'+(cy-17)+'" width="4" height="7" rx="2" fill="'+color+'" stroke="#00000022"/><rect x="'+(cx+20)+'" y="'+(cy-17)+'" width="4" height="7" rx="2" fill="'+color+'" stroke="#00000022"/>'
   +'</g>'
 }

 function slotSvg(id,high,admin){
  const o=slot(id),p=pos[id],own=typeof mine=='function'&&mine()==id
  const zone=admin&&db.layout&&db.layout.z&&db.layout.z[id]
  const fixedPass=admin?fix(id):null
  const lineY=p.dir=='up'?p.y:p.y+H
  let inner=''
  if(o.s=='busy')inner=car(p.x,p.y,p.dir,carColor(o.who||id),own?'mine':'')
  else if(o.s=='held'){
   inner='<rect class="lmHeld" x="'+(p.x+9)+'" y="'+(p.y+12)+'" width="'+(W-18)+'" height="'+(H-24)+'" rx="12"/>'
    +'<text class="lmHeldTx" x="'+(p.x+W/2)+'" y="'+(p.y+H/2+4)+'">ĐÃ GIỮ</text>'
    +(o.until?'<text class="lmTimer" data-deadline="'+o.until+'" x="'+(p.x+W/2)+'" y="'+(p.y+H/2+20)+'"></text>':'')
  }else if(o.s=='lock'){
   inner='<rect x="'+(p.x+3)+'" y="'+(p.y+3)+'" width="'+(W-6)+'" height="'+(H-6)+'" fill="url(#lmHatch)"/>'
    +(fixedPass?'<text class="lmFixed" x="'+(p.x+W/2)+'" y="'+(p.y+H/2+4)+'">Ô RIÊNG</text>'
     :'<path class="lmCone" d="M'+(p.x+W/2-9)+' '+(p.y+H/2+12)+'h18l-6-24h-6z"/><rect x="'+(p.x+W/2-12)+'" y="'+(p.y+H/2+11)+'" width="24" height="4" rx="2" fill="#f97316"/>')
  }else{
   inner='<text class="lmP" x="'+(p.x+W/2)+'" y="'+(p.y+H/2+9)+'">P</text>'
  }
  const codeY=p.dir=='up'?p.y+H-10:p.y+18
  const tip=id+' · '+names[o.s]+(admin&&o.who?' · '+o.who:own?' · xe của bạn':'')
  return '<g class="lmSlot s-'+o.s+(id==high?' hi':'')+(own?' own':'')+'" data-id="'+id+'" tabindex="0" role="button" aria-label="'+esc(tip)+'" onclick="detail(\''+id+'\')" onkeydown="if(event.key==\'Enter\'||event.key==\' \'){event.preventDefault();detail(\''+id+'\')}">'
   +'<title>'+esc(tip)+'</title>'
   +'<rect class="lmBay" x="'+p.x+'" y="'+p.y+'" width="'+W+'" height="'+H+'"/>'
   +'<line class="lmLine" x1="'+p.x+'" y1="'+p.y+'" x2="'+p.x+'" y2="'+(p.y+H)+'"/><line class="lmLine" x1="'+(p.x+W)+'" y1="'+p.y+'" x2="'+(p.x+W)+'" y2="'+(p.y+H)+'"/>'
   +'<line class="lmStop" x1="'+(p.x+8)+'" y1="'+lineY+'" x2="'+(p.x+W-8)+'" y2="'+lineY+'"/>'
   +inner
   +'<text class="lmCode" x="'+(p.x+W/2)+'" y="'+codeY+'">'+id+'</text>'
   +(zone?'<circle class="lmCam" cx="'+(p.x+W-9)+'" cy="'+(p.dir=='up'?p.y+H-14:p.y+14)+'" r="5"><title>Có vùng nhận diện Camera AI</title></circle>':'')
   +(id==high?'<rect class="lmGlow" x="'+(p.x+2)+'" y="'+(p.y+2)+'" width="'+(W-4)+'" height="'+(H-4)+'" rx="6"/>':'')
   +'</g>'
 }

 function arrows(y,dirRight){
  let s=''
  for(let x=230;x<1060;x+=170)s+='<path class="lmArrow" d="'+(dirRight?'M'+x+' '+(y-8)+'l14 8-14 8M'+(x-16)+' '+y+'h28':'M'+(x+14)+' '+(y-8)+'l-14 8 14 8M'+(x-2)+' '+y+'h28')+'"/>'
  return s
 }

 function svg(high){
  const admin=!guest()
  const gapX=X0+6*W
  const pillars=[40,250,660,870].map(y=>'<rect class="lmPillar" x="'+(gapX+GAP/2-14)+'" y="'+(y+(y==40||y==660?62:10))+'" width="28" height="28" rx="4"/>').join('')
   +'<rect class="lmPillar" x="'+(gapX+GAP/2-14)+'" y="300" width="28" height="28" rx="4"/>'
  const planters=[40,870].map(y=>'<rect class="lmPlant" x="'+(gapX+16)+'" y="'+(y+(y==40?8:58))+'" width="'+(GAP-32)+'" height="34" rx="12"/><circle class="lmTree" cx="'+(gapX+44)+'" cy="'+(y+(y==40?25:75))+'" r="11"/><circle class="lmTree" cx="'+(gapX+84)+'" cy="'+(y+(y==40?25:75))+'" r="11"/>').join('')
  const lift='<g class="lmLift"><rect x="'+(gapX+10)+'" y="358" width="'+(GAP-20)+'" height="86" rx="10"/><rect x="'+(gapX+10)+'" y="566" width="'+(GAP-20)+'" height="86" rx="10"/>'
   +'<text x="'+(gapX+GAP/2)+'" y="396">⇅</text><text class="sm" x="'+(gapX+GAP/2)+'" y="420">THANG MÁY</text>'
   +'<text x="'+(gapX+GAP/2)+'" y="604">⇅</text><text class="sm" x="'+(gapX+GAP/2)+'" y="628">THANG MÁY</text></g>'
   +'<g class="lmZebra">'+Array.from({length:6},(_,k)=>'<rect x="'+(gapX+22+k*15)+'" y="452" width="8" height="106"/>').join('')+'</g>'
  const camera=(x,y,rot,label)=>'<g class="lmCamDev" transform="translate('+x+' '+y+') rotate('+rot+')"><path class="lmCone2" d="M0 0 L120 -46 L120 46 Z"/><rect x="-12" y="-8" width="24" height="16" rx="4"/><circle cx="8" cy="0" r="4"/></g>'+(label?'<text class="lmLabel" x="'+(x+(rot>90?-18:18))+'" y="'+(y-14)+'">'+label+'</text>':'')
  const hi=high&&pos[high]?high:''
  const guide=hi?'<path class="lmRoute" d="'+route(hi)+'"/><path class="lmRouteDot" d="'+route(hi)+'"/>'
   +'<g class="lmGuideCar"><g transform="translate(-36 -19)"><rect x="0" y="0" width="72" height="38" rx="12" fill="#16a34a"/><rect x="50" y="5" width="13" height="28" rx="4" fill="#d1fae5"/><rect x="10" y="5" width="9" height="28" rx="3" fill="#d1fae5"/><rect x="67" y="4" width="4" height="8" rx="2" fill="#fde68a"/><rect x="67" y="26" width="4" height="8" rx="2" fill="#fde68a"/></g>'
   +'<animateMotion dur="5.5s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;.8;1" calcMode="linear" path="'+route(hi)+'"/></g>':''
  return '<svg class="lmSvg" viewBox="0 0 1200 1000" role="img" aria-label="Mặt bằng tầng B1, 68 ô đỗ">'
   +'<defs><pattern id="lmHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#f1f5f9"/><rect width="4" height="10" fill="#cbd5e1"/></pattern>'
   +'<linearGradient id="lmFloor" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8faf9"/><stop offset="1" stop-color="#eef3f0"/></linearGradient></defs>'
   +'<rect class="lmWall" x="6" y="22" width="1188" height="972" rx="22"/>'
   +'<rect x="16" y="32" width="1168" height="952" rx="16" fill="url(#lmFloor)"/>'
   +LANES.map(y=>'<rect class="lmLane" x="'+(LEFT-40)+'" y="'+(y-55)+'" width="'+(RIGHT-LEFT+80)+'" height="110"/>').join('')
   +'<rect class="lmLane" x="'+(RIGHT-40)+'" y="'+(LANES[0]-55)+'" width="80" height="'+(LANES[1]-LANES[0]+110)+'" rx="0"/>'
   +'<rect class="lmLane" x="'+(LEFT-40)+'" y="'+(LANES[1]-55)+'" width="80" height="'+(LANES[2]-LANES[1]+110)+'"/>'
   +LANES.map(y=>'<line class="lmMid" x1="'+(LEFT+40)+'" y1="'+y+'" x2="'+(RIGHT-40)+'" y2="'+y+'"/>').join('')
   +arrows(LANES[0],true)+arrows(LANES[1],false)+arrows(LANES[2],true)
   +'<path class="lmArrow" d="M'+RIGHT+' 300 v26 m-8 -8 l8 8 8-8"/><path class="lmArrow" d="M'+LEFT+' 610 v26 m-8 -8 l8 8 8-8"/>'
   +planters+pillars+lift
   +ROWS.map(row=>row.ids.map(id=>slotSvg(id,hi,admin)).join('')).join('')
   +'<rect class="lmZoneTag" x="'+(X0-4)+'" y="8" width="64" height="22" rx="11"/><text class="lmZoneTx" x="'+(X0+28)+'" y="23">KHU A</text>'
   +'<rect class="lmZoneTag" x="'+(X0-4)+'" y="'+(452+4)+'" width="64" height="22" rx="11"/><text class="lmZoneTx" x="'+(X0+28)+'" y="471">KHU B</text>'
   +'<rect class="lmZoneTag" x="'+(X0-4)+'" y="'+(762+4)+'" width="64" height="22" rx="11"/><text class="lmZoneTx" x="'+(X0+28)+'" y="781">KHU C</text>'
   // Cổng vào (trái, làn 1) và cổng ra (phải, làn 3)
   +'<g class="lmGate in"><rect class="lmBooth" x="20" y="'+(LANES[0]-92)+'" width="46" height="34" rx="6"/><text class="lmGateTx" x="43" y="'+(LANES[0]-70)+'">VÀO</text>'
   +'<rect class="lmPost" x="30" y="'+(LANES[0]-58)+'" width="12" height="16" rx="3"/><g class="lmArm"><rect x="36" y="'+(LANES[0]-53)+'" width="10" height="100" rx="4"/></g></g>'
   +'<g class="lmGate out"><rect class="lmBooth" x="1134" y="'+(LANES[2]+58)+'" width="46" height="34" rx="6"/><text class="lmGateTx" x="1157" y="'+(LANES[2]+80)+'">RA</text>'
   +'<rect class="lmPost" x="1158" y="'+(LANES[2]+42)+'" width="12" height="16" rx="3"/><g class="lmArm"><rect x="1154" y="'+(LANES[2]-53)+'" width="10" height="100" rx="4"/></g></g>'
   +camera(70,LANES[0]-80,20,'CAM 01')+camera(1130,LANES[2]+70,200,'CAM 02')+camera(1150,LANES[1]-60,160,'')
   +guide
   +'</svg>'
 }

 function legend(){
  const all={free:'Trống',busy:'Có xe',held:'Đã giữ',lock:'Đã khóa'}
  return '<div class="lmLegend">'+Object.keys(all).map(s=>'<span class="lg-'+s+'"><i></i>'+all[s]+' <b>'+count(s)+'</b></span>').join('')
   +(!guest()&&db.layout&&db.layout.z?'<span class="lg-cam"><i></i>Vùng Camera AI <b>'+Object.keys(db.layout.z).filter(k=>ids.includes(k)).length+'/68</b></span>':'')+'</div>'
 }

 let mode=(()=>{try{return localStorage.getItem('sp.lotMode')||'2d'}catch{return '2d'}})()
 let zoom=1
 function setMode(m){mode=m;try{localStorage.setItem('sp.lotMode',m)}catch{};document.querySelectorAll('.lotMap').forEach(el=>repaint(el))}
 function setZoom(d){zoom=Math.max(1,Math.min(2.2,+(zoom+d).toFixed(2)));document.querySelectorAll('.lmStage').forEach(s=>s.style.setProperty('--z',zoom))}
 function repaint(el){const high=el.dataset.high||'';el.outerHTML=view(high,el.dataset.title||'')}

 function view(high='',title='Sơ đồ tầng B1'){
  const tab=(m,t,icon)=>'<button type="button" class="lmTab'+(mode==m?' on':'')+'" onclick="LOT.setMode(\''+m+'\')" aria-pressed="'+(mode==m)+'">'+icon+'<span>'+t+'</span></button>'
  const ico={map:'<svg viewBox="0 0 24 24"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/></svg>',
   persp:'<svg viewBox="0 0 24 24"><path d="M4 18l4-12h8l4 12z"/><path d="M12 6v12M6 12h12"/></svg>',
   list:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="7" height="7" rx="1.5"/><rect x="14" y="4" width="7" height="7" rx="1.5"/><rect x="3" y="13" width="7" height="7" rx="1.5"/><rect x="14" y="13" width="7" height="7" rx="1.5"/></svg>'}
  const head='<div class="lmHead"><b class="lmTitle"><svg viewBox="0 0 24 24"><path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/></svg>'+esc(title)+'<span class="lmLive"><i></i>Trực tiếp</span></b>'
   +'<div class="lmTabs" role="group" aria-label="Chế độ hiển thị">'+tab('2d','Mặt bằng 2D',ico.map)+tab('3d','Phối cảnh',ico.persp)+tab('list','Danh sách nhanh',ico.list)+'</div></div>'
  if(mode=='list')return '<div class="lotMap mode-list" data-high="'+high+'" data-title="'+esc(title)+'">'+head+grid(high)+'</div>'
  const tools='<div class="lmTools">'+(high?'<span class="lmHint"><i></i>ParkAI dẫn đường tới <b>'+high+'</b></span>':'<span></span>')
   +'<span class="lmZoom"><button type="button" onclick="LOT.setZoom(-.2)" aria-label="Thu nhỏ">−</button><button type="button" onclick="LOT.setZoom(.2)" aria-label="Phóng to">+</button></span></div>'
  setTimeout(tick,30)
  if(high)setTimeout(()=>focusSlot(high),60)
  return '<div class="lotMap mode-'+mode+'" data-high="'+high+'" data-title="'+esc(title)+'">'+head+legend()+tools
   +'<div class="lmScroll"><div class="lmStage" style="--z:'+zoom+'"><div class="lmTilt">'+svg(high)+'</div></div></div>'
   +'<p class="lmNote">Trạng thái ô cập nhật theo dữ liệu hệ thống: xe vào/ra tại cổng, giữ chỗ, khóa ô và đối soát Camera AI. Bấm vào ô để xem chi tiết.</p></div>'
 }

 // Trên màn hình hẹp: tự cuộn sơ đồ tới ô được ParkAI đề xuất
 function focusSlot(id){document.querySelectorAll('.lmScroll').forEach(sc=>{if(sc.scrollWidth<=sc.clientWidth+4)return;const g=sc.querySelector('.lmSlot[data-id="'+id+'"]');if(!g)return;const r=g.getBoundingClientRect(),b=sc.getBoundingClientRect();sc.scrollLeft+=r.left-b.left-(b.width-r.width)/2})}
 // Đồng hồ đếm ngược cho ô đang giữ
 const tick=()=>{document.querySelectorAll('.lmTimer').forEach(t=>{const ms=+t.dataset.deadline-Date.now();if(ms<=0){t.textContent='hết giờ';return}const m=Math.floor(ms/60000),s=Math.floor(ms%60000/1000);t.textContent=m+':'+String(s).padStart(2,'0')})}
 setInterval(tick,1000)
 return {view,setMode,setZoom,pos,route,focusSlot}
})()
