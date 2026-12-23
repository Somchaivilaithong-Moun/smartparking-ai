/* ============================================================
   SmartParking AI · Sơ đồ động theo vùng camera (Dynamic Parking Map)
   - Mỗi ô đặt đúng tọa độ, kích thước tương đối và hướng của vùng đỗ đã lưu
   - Chỉ làn đường đã được quản lý xác nhận mới dùng để dẫn đường
   - Ô chưa có vùng camera được liệt kê riêng, không tự suy đoán vị trí
   ============================================================ */
const DYN=(()=>{
 const VW=1000
 const CARS=['white','gray','silver','blue','red']
 const carImg=key=>{let h=0;for(const ch of String(key))h=(h*31+ch.charCodeAt(0))>>>0;return 'assets/cars/car-'+CARS[h%CARS.length]+'.webp'}
 const esc2=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))

 function geom(m){
  const VH=VW/m.ratio,S={}
  for(const [id,b] of Object.entries(m.z))S[id]={x:b.x*VW,y:b.y*VH,w:b.w*VW,h:b.h*VH,cx:(b.x+b.w/2)*VW,cy:(b.y+b.h/2)*VH}
  const lanes=(m.lanes||[]).map(l=>({...l,P:l.pts.map(([x,y])=>[x*VW,y*VH])}))
  return {VH,S,lanes,obs:(m.obstacles||[]).map(b=>({x:b.x*VW,y:b.y*VH,w:b.w*VW,h:b.h*VH})),walk:(m.walk||[]).map(b=>({x:b.x*VW,y:b.y*VH,w:b.w*VW,h:b.h*VH})),gates:Object.fromEntries(Object.entries(m.gates||{}).map(([k,[x,y]])=>[k,[x*VW,y*VH]]))}
 }

 /* ---------- hình học ---------- */
 function proj(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1;let t=((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L;t=Math.max(0,Math.min(1,t));const q=[a[0]+t*dx,a[1]+t*dy];return {q,t,d:Math.hypot(p[0]-q[0],p[1]-q[1])}}
 function nearestOnLanes(p,lanes){let best=null;lanes.forEach((l,li)=>{for(let k=0;k<l.P.length-1;k++){const r=proj(p,l.P[k],l.P[k+1]);if(!best||r.d<best.d)best={...r,li,k}}});return best}
 function segX(a,b,c,d){const r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],den=r[0]*s[1]-r[1]*s[0];if(Math.abs(den)<1e-9)return null;const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/den,u=((c[0]-a[0])*r[1]-(c[1]-a[1])*r[0])/den;return t>=0&&t<=1&&u>=0&&u<=1?{t,u}:null}

 /* Đồ thị làn đường: tách tại giao điểm và tại đầu mút chạm làn khác */
 function graph(lanes,tol){
  const segs=[]
  lanes.forEach((l,li)=>{for(let k=0;k<l.P.length-1;k++)segs.push({a:l.P[k],b:l.P[k+1],ts:[0,1],fwd:l.dir=='fwd'})})
  for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
   const A=segs[i],B=segs[j],x=segX(A.a,A.b,B.a,B.b)
   if(x){A.ts.push(x.t);B.ts.push(x.u);continue}
   for(const [P,Q,end] of [[A,B,A.a],[A,B,A.b],[B,A,B.a],[B,A,B.b]]){const r=proj(end,Q.a,Q.b);if(r.d<tol){Q.ts.push(r.t);P.ts.push(end===P.a?0:1)}}
  }
  const nodes=[],key=p=>{let i=nodes.findIndex(n=>Math.hypot(n[0]-p[0],n[1]-p[1])<tol*.6);if(i<0){nodes.push(p);i=nodes.length-1}return i}
  const adj=new Map(),add=(u,v,w)=>{if(u==v)return;if(!adj.has(u))adj.set(u,[]);adj.get(u).push([v,w])}
  for(const s of segs){
   const ts=[...new Set(s.ts.map(t=>+t.toFixed(5)))].sort((a,b)=>a-b)
   for(let k=0;k<ts.length-1;k++){
    const p=[s.a[0]+(s.b[0]-s.a[0])*ts[k],s.a[1]+(s.b[1]-s.a[1])*ts[k]],q=[s.a[0]+(s.b[0]-s.a[0])*ts[k+1],s.a[1]+(s.b[1]-s.a[1])*ts[k+1]]
    const u=key(p),v=key(q),w=Math.hypot(p[0]-q[0],p[1]-q[1]);add(u,v,w);if(!s.fwd)add(v,u,w)
   }
  }
  return {nodes,adj,key}
 }
 function shortest(G,s,t){
  const dist=new Map([[s,0]]),prev=new Map(),done=new Set()
  while(true){let u=null,b=Infinity;for(const [n,d] of dist)if(!done.has(n)&&d<b){b=d;u=n}if(u===null||u===t)break;done.add(u)
   for(const [v,w] of G.adj.get(u)||[]){const nd=b+w;if(nd<(dist.get(v)??Infinity)){dist.set(v,nd);prev.set(v,u)}}}
  if(!dist.has(t))return null
  const path=[t];while(path[0]!==s)path.unshift(prev.get(path[0]));return path.map(i=>G.nodes[i])
 }
 /* Điểm vào ô từ làn: gần nhất mà đoạn nối không cắt qua ô đỗ khác hay vật cản */
 function entry(g,id){
  const s=g.S[id],p=[s.cx,s.cy],c=[]
  g.lanes.forEach((l,li)=>{for(let k=0;k<l.P.length-1;k++){const r=proj(p,l.P[k],l.P[k+1]);c.push({...r,li,k})}})
  c.sort((a,b)=>a.d-b.d)
  const box=b=>{const sx=b.w*.12,sy=b.h*.12;return [[b.x+sx,b.y+sy],[b.x+b.w-sx,b.y+sy],[b.x+b.w-sx,b.y+b.h-sy],[b.x+sx,b.y+b.h-sy]]}
  const hits=(a,q,b)=>{const P=box(b);for(let i=0;i<4;i++)if(segX(a,q,P[i],P[(i+1)%4]))return true;const inside=([x,y])=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h;return inside(q)}
  for(const h of c){if(Object.entries(g.S).some(([k,b])=>k!=id&&hits(p,h.q,b))||g.obs.some(b=>hits(p,h.q,b)))continue;return h}
  return null
 }
 function reachable(m,id){try{return !!route(geom(m),id)}catch{return false}}
 /* Đường dẫn: cổng vào → làn đã xác nhận → ô đích */
 function route(g,id){
  const s=g.S[id];if(!s||!g.gates.in||!g.lanes.length)return null
  const tol=Math.max(6,VW*.012)
  // nối thêm điểm vào/ra làn để tìm đường
  const st=nearestOnLanes(g.gates.in,g.lanes),en=entry(g,id)
  if(!st||!en)return null
  const lanes=g.lanes.map(l=>({...l,P:l.P.map(p=>p.slice())}))
  const ins=(hit)=>{const l=lanes[hit.li];l.P.splice(hit.k+1,0,hit.q);return hit.q}
  // chèn điểm theo thứ tự chỉ số giảm dần để không lệch chỉ số
  // hai điểm có thể nằm trên cùng một đoạn làn: chèn theo vị trí dọc đoạn (t) để đường không bị đứt
  const hits=[st,en].sort((a,b)=>a.li-b.li||b.k-a.k||b.t-a.t)
  for(const h of hits){const l=lanes[h.li];l.P.splice(h.k+1,0,h.q)}
  const G=graph(lanes,tol),a=G.key(st.q),b=G.key(en.q)
  const mid=shortest(G,a,b);if(!mid)return null
  return [g.gates.in,...mid,[s.cx,s.cy]]
 }

 /* ---------- hướng đỗ: đầu xe quay ngược phía làn (xe lùi vào) hoặc theo làn ---------- */
 function heading(s,g){
  const hor=s.w>=s.h,near=g.lanes.length?nearestOnLanes([s.cx,s.cy],g.lanes):null
  const ref=near?near.q:[VW/2,g.VH/2]
  // đầu xe hướng vào trong ô (xa làn), giống xe chạy thẳng vào chỗ đỗ
  if(hor)return ref[0]<s.cx?90:-90
  return ref[1]<s.cy?180:0
 }

 function bay(id,s,g,high,admin){
  const o=slot(id),own=typeof mine=='function'&&mine()==id,hor=s.w>=s.h,ang=heading(s,g)
  const L=(hor?s.w:s.h),Wd=(hor?s.h:s.w),fs=Math.max(7,Math.min(13,Wd*.34))
  let inner=''
  if(o.s=='busy'){
   let cl=Math.min(L*.84,L-fs*3.2),cw=cl*.5;if(cw>Wd*.86){cw=Wd*.86;cl=cw*2}
   const sh=Math.max(0,(L-cl)/2-fs*.3)
   const ox=hor?(ang==90?sh:-sh):0,oy=hor?0:(ang==180?sh:-sh)
   inner='<g class="lmCar'+(own?' mine':'')+'" transform="translate('+(s.cx+ox)+' '+(s.cy+oy)+') rotate('+ang+')"><ellipse cx="1.5" cy="3" rx="'+(cw*.48)+'" ry="'+(cl*.48)+'" fill="#0b1f1438" filter="url(#dmBlur)"/><image href="'+carImg(o.who||id)+'" x="'+(-cw/2)+'" y="'+(-cl/2)+'" width="'+cw+'" height="'+cl+'" preserveAspectRatio="xMidYMid meet"/></g>'
  }else if(o.s=='held'){
   inner='<rect class="lmHeld" x="'+(s.x+s.w*.12)+'" y="'+(s.y+s.h*.12)+'" width="'+(s.w*.76)+'" height="'+(s.h*.76)+'" rx="'+(Wd*.15)+'"/>'
    +(o.until?'<text class="lmTimer" style="font-size:'+fs+'px" data-deadline="'+o.until+'" x="'+(hor?s.cx+(ang==90?1:-1)*L*.12:s.cx)+'" y="'+(hor?s.cy+fs*.35:s.cy+(ang==180?1:-1)*L*.12+fs*.35)+'"></text>':'')
  }else if(o.s=='lock'){
   inner='<rect x="'+(s.x+1)+'" y="'+(s.y+1)+'" width="'+(s.w-2)+'" height="'+(s.h-2)+'" fill="url(#dmHatch)"/><circle cx="'+s.cx+'" cy="'+s.cy+'" r="'+(Wd*.18)+'" fill="#fb923c" stroke="#ea580c"/>'
  }
  const codeX=hor?(ang==90?s.x+fs*1.6:s.x+s.w-fs*1.6):s.cx,codeY=hor?s.cy+fs*.35:(ang==180?s.y+fs*1.15:s.y+s.h-fs*.45)
  const tip=id+' · '+names[o.s]+(admin&&o.who?' · '+o.who:own?' · xe của bạn':'')
  return '<g class="lmSlot s-'+o.s+(id==high?' hi':'')+(own?' own':'')+'" data-id="'+id+'" tabindex="0" role="button" aria-label="'+esc2(tip)+'" onclick="detail(\''+id+'\')" onkeydown="if(event.key==\'Enter\'||event.key==\' \'){event.preventDefault();detail(\''+id+'\')}"><title>'+esc2(tip)+'</title>'
   +'<rect class="lmBay" x="'+s.x+'" y="'+s.y+'" width="'+s.w+'" height="'+s.h+'"/>'
   +(hor?'<line class="lmLine" x1="'+s.x+'" y1="'+s.y+'" x2="'+(s.x+s.w)+'" y2="'+s.y+'"/><line class="lmLine" x1="'+s.x+'" y1="'+(s.y+s.h)+'" x2="'+(s.x+s.w)+'" y2="'+(s.y+s.h)+'"/>'
        :'<line class="lmLine" x1="'+s.x+'" y1="'+s.y+'" x2="'+s.x+'" y2="'+(s.y+s.h)+'"/><line class="lmLine" x1="'+(s.x+s.w)+'" y1="'+s.y+'" x2="'+(s.x+s.w)+'" y2="'+(s.y+s.h)+'"/>')
   +(o.s=='free'?'<text class="lmP" style="font-size:'+(Wd*.5)+'px" x="'+s.cx+'" y="'+(s.cy+Wd*.18)+'">P</text>':'')
   +inner
   +'<text class="lmCode" style="font-size:'+fs+'px" x="'+codeX+'" y="'+codeY+'">'+id+'</text>'
   +(id==high?'<rect class="lmGlow" x="'+(s.x+1)+'" y="'+(s.y+1)+'" width="'+(s.w-2)+'" height="'+(s.h-2)+'" rx="4"/>':'')
   +'</g>'
 }

 function laneSvg(l,editing){
  const d='M'+l.P.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join(' L')
  if(editing&&!l.ok)return '<path class="dmLaneDraft" d="'+d+'"/>'
  let arrows=''
  if(l.dir=='fwd')for(let k=0;k<l.P.length-1;k++){const [a,b]=[l.P[k],l.P[k+1]],len=Math.hypot(b[0]-a[0],b[1]-a[1]),ang=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;for(let t=60;t<len-30;t+=120){const x=a[0]+(b[0]-a[0])*t/len,y=a[1]+(b[1]-a[1])*t/len;arrows+='<path class="lmArrow" transform="translate('+x+' '+y+') rotate('+ang+')" d="M-8 -7l9 7-9 7"/>'}}
  return '<path class="dmLaneMid" d="'+d+'"/>'+arrows
 }

 function svg(m,high,opt={}){
  const g=geom(m),admin=!guest()
  const r=high&&g.S[high]?route(g,high):null
  const rd=r?'M'+r.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join(' L'):''
  const gate=(p,label,cls)=>p?'<g class="dmGate '+cls+'" transform="translate('+p[0]+' '+p[1]+')"><circle r="15" fill="#fff" stroke="#16a34a" stroke-width="3"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" fill="#0b7a3b">'+label+'</text><g class="lmArm"><rect x="12" y="-3" width="40" height="6" rx="3" fill="#ef4444" stroke="#fff" stroke-width="1.5" stroke-dasharray="7 5"/></g></g>':''
  return '<svg class="lmSvg dmSvg" viewBox="0 0 '+VW+' '+g.VH.toFixed(1)+'" role="img" aria-label="Mặt bằng bãi xe theo vùng camera">'
   +'<defs><filter id="dmBlur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4"/></filter><pattern id="dmHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#f1f5f9"/><rect width="3" height="8" fill="#cbd5e1"/></pattern></defs>'
   +'<rect x="0" y="0" width="'+VW+'" height="'+g.VH+'" rx="18" class="dmGround"/>'
   +(opt.photo?'<image href="'+opt.photo+'" x="0" y="0" width="'+VW+'" height="'+g.VH+'" preserveAspectRatio="none" opacity="'+(opt.photoOpacity??.35)+'"/>':'')
   +g.walk.map(b=>{const v=b.w>=b.h,n=Math.max(3,Math.round((v?b.w:b.h)/14));let r='<g class="dmWalk"><title>Lối đi bộ</title>';for(let k=0;k<n;k+=2){const t=k/n;r+=v?'<rect x="'+(b.x+t*b.w)+'" y="'+b.y+'" width="'+(b.w/n)+'" height="'+b.h+'"/>':'<rect x="'+b.x+'" y="'+(b.y+t*b.h)+'" width="'+b.w+'" height="'+(b.h/n)+'"/>'}return r+'</g>'}).join('')
   +g.obs.map(b=>'<rect class="dmIsland" x="'+b.x+'" y="'+b.y+'" width="'+b.w+'" height="'+b.h+'" rx="10"/>').join('')
   +g.lanes.map(l=>laneSvg(l,opt.editing)).join('')
   +Object.entries(g.S).map(([id,s])=>bay(id,s,g,high,admin)).join('')
   +(rd?'<path class="lmRoute" d="'+rd+'" style="stroke-width:12"/><path class="lmRouteDot" d="'+rd+'"/>'
     +'<g class="lmGuideCar"><g transform="rotate(90)"><image href="assets/cars/car-green.webp" x="-11" y="-22" width="22" height="44" preserveAspectRatio="xMidYMid meet"/></g><animateMotion dur="6s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1" keyTimes="0;.82;1" calcMode="linear" path="'+rd+'"/></g>':'')
   +gate(g.gates.in,'VÀO','in')+gate(g.gates.out,'RA','out')
   +(opt.extra||'')
   +'</svg>'
 }

 /* Gợi ý làn đường từ khoảng trống giữa các dãy ô (chưa xác nhận) */
 function suggestLanes(z,ratio){
  const VH=VW/ratio,B=Object.values(z).map(b=>({x:b.x*VW,y:b.y*VH,w:b.w*VW,h:b.h*VH}))
  if(B.length<2)return []
  const hor=B.filter(b=>b.w>=b.h).length>=B.length/2
  const A=hor?B:B.map(b=>({x:b.y,y:b.x,w:b.h,h:b.w}))      // quy về trường hợp dãy dọc
  const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]}
  const mw=med(A.map(b=>b.w)),mh=med(A.map(b=>b.h))
  const cols=[]
  for(const b of [...A].sort((p,q)=>(p.x+p.w/2)-(q.x+q.w/2))){const c=cols.find(c=>Math.abs(c.cx-(b.x+b.w/2))<mw*.45);if(c){c.items.push(b);c.cx=(c.cx*(c.items.length-1)+b.x+b.w/2)/c.items.length}else cols.push({cx:b.x+b.w/2,items:[b]})}
  cols.forEach(c=>{c.l=Math.min(...c.items.map(b=>b.x));c.r=Math.max(...c.items.map(b=>b.x+b.w));c.t=Math.min(...c.items.map(b=>b.y));c.b=Math.max(...c.items.map(b=>b.y+b.h))})
  cols.sort((p,q)=>p.l-q.l)
  const lanes=[],xs=[]
  for(let i=0;i<cols.length-1;i++){const gap=cols[i+1].l-cols[i].r;if(gap>mw*.55){const x=(cols[i].r+cols[i+1].l)/2;xs.push(x);lanes.push([[x,Math.min(cols[i].t,cols[i+1].t)-mh*.6],[x,Math.max(cols[i].b,cols[i+1].b)+mh*.6]])}}
  const top=Math.min(...cols.map(c=>c.t)),bot=Math.max(...cols.map(c=>c.b)),SPAN=hor?VH:VW,SX=hor?VW:VH
  // dãy ngoài cùng quay lưng vào dãy khác thì mặt ô hướng ra ngoài: cần làn phía ngoài (sát mép ảnh thì đặt ở lề)
  const backL=cols.length==1||(cols.length>1&&cols[1].l-cols[0].r<=mw*.55),backR=cols.length==1||(cols.length>1&&cols[cols.length-1].l-cols[cols.length-2].r<=mw*.55)
  const ext=(c0,c1)=>[Math.min(c0,c1)-mh*.6,Math.max(c0,c1)]
  if(backL){const c=cols[0],x=c.l>mw*1.2?c.l-mw*.6:Math.max(1,c.l*.5);xs.unshift(x);lanes.push([[x,c.t-mh*.6],[x,c.b+mh*.6]])}
  if(backR){const c=cols[cols.length-1],x=SX-c.r>mw*1.2?c.r+mw*.6:Math.min(SX-1,c.r+(SX-c.r)*.5);xs.push(x);lanes.push([[x,c.t-mh*.6],[x,c.b+mh*.6]])}
  xs.sort((p,q)=>p-q)
  if(xs.length>1){
   const yT=top>mh*1.2?top-mh*.6:Math.max(1,top*.5),yB=SPAN-bot>mh*1.2?bot+mh*.6:Math.min(SPAN-1,bot+(SPAN-bot)*.5)
   for(const l of lanes){l[0][1]=Math.max(l[0][1],yT);l[1][1]=Math.min(l[1][1],yB);if(l[0][1]>yT-1)l[0][1]=yT;if(l[1][1]<yB+1)l[1][1]=yB}
   lanes.push([[xs[0],yT],[xs[xs.length-1],yT]])
   lanes.push([[xs[0],yB],[xs[xs.length-1],yB]])
  }
  const clampN=(v,mx)=>Math.max(0,Math.min(1,v/mx))
  return lanes.map(pts=>({ok:false,dir:'two',pts:pts.map(([x,y])=>hor?[clampN(x,VW),clampN(y,VH)]:[clampN(y,VW),clampN(x,VH)])}))
 }

 function missing(m){return ids.filter(i=>!m.z[i])}
 return {svg,suggestLanes,missing,geom,route,reachable,entry,VW}
})()
