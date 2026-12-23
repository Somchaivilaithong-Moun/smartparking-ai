/* SmartParking AI · Hiệu ứng YOLO Scan trên ảnh camera
   - Tia quét chạy từ trên xuống, ô nào tia đi qua thì "khóa mục tiêu" và hiện trạng thái thật trong hệ thống
   - Chỉ vẽ các ô có trong sơ đồ đã áp dụng (không tự thêm ô), màu theo dữ liệu: trống / có xe / đã giữ / không khả dụng
   - Tôn trọng chế độ giảm chuyển động của hệ điều hành */
const SCAN=(()=>{
 const CYCLE=11000,SWEEP=4200
 const t0=performance.now()
 const reduce=matchMedia('(prefers-reduced-motion: reduce)')
 const label={free:'Trống',busy:'Có xe',held:'Đã giữ',lock:'Không khả dụng'}
 let raf=0
 function html(pick=''){
  const pub=db.lotmap?.published,z=pub?.z
  const img='<img src="ai/park.jpg" width="1672" height="941" alt="Ảnh camera bãi đỗ xe ngoài trời">'
  if(!z||!Object.keys(z).length)return '<div class="camView">'+img+'<small>Ảnh camera</small></div>'
  const list=Object.entries(z).filter(([i])=>db.slots[i]).sort((a,b)=>(a[1].y+a[1].h/2)-(b[1].y+b[1].h/2))
  const n={free:0,busy:0,held:0,lock:0}
  const boxes=list.map(([i,b])=>{const s=db.slots[i].s;n[s]=(n[s]||0)+1
   return '<i class="sx s-'+s+(i==pick?' pick':'')+'" data-y="'+(b.y+b.h/2)+'" style="left:'+b.x*100+'%;top:'+b.y*100+'%;width:'+b.w*100+'%;height:'+b.h*100+'%" title="'+i+' · '+label[s]+'">'
    +'<u></u>'+(s=='free'?'<em>+</em>':'')+'<b>'+i+'</b></i>'}).join('')
  const walk=(pub.walk||[]).map(w=>'<i class="sxWalk" style="left:'+w.x*100+'%;top:'+w.y*100+'%;width:'+w.w*100+'%;height:'+w.h*100+'%"><b>Lối đi bộ</b></i>').join('')
  const hud='<div class="sxHud"><div class="sxTop"><span class="sxCam"><svg viewBox="0 0 24 24"><path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4M8 12h8"/></svg></span><div><strong>YOLO SCAN</strong><small>ParkAI · CAM 01</small></div>'
   +'</div><div class="sxMid"><div class="sxBar"><i></i></div><div class="sxRow"><span class="sxCount"><b>0</b>/'+list.length+' ô đỗ</span>'+(pick&&z[pick]?'<span class="sxPick"><em>ParkAI </em>đề xuất <b>'+pick+'</b></span>':'')+'<span class="sxState"><span class="run">Đang quét</span><span class="fin">Hoàn tất</span><svg class="sxOk" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 10"/></svg></span></div></div></div>'
  queueMicrotask(start)
  return '<div class="scanFx" data-total="'+list.length+'">'+hud+'<div class="camView">'+img+'<div class="sxLayer">'+walk+boxes+'</div><div class="sxGrid"></div><div class="sxBeam"><i></i></div>'
   +'</div></div>'
 }
 function frame(){
  const els=document.querySelectorAll('.scanFx')
  if(!els.length){raf=0;return}
  const ph=reduce.matches?CYCLE-1:(performance.now()-t0)%CYCLE,p=Math.min(1,ph/SWEEP),sweeping=ph<SWEEP
  for(const el of els){
   if(el._p===undefined){el._b=[...el.querySelectorAll('.sx')].map(x=>({x,y:+x.dataset.y,on:false}));el.classList.add('noTr');requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.remove('noTr')))}
   let k=0
   for(const o of el._b){const on=o.y<=p+.005;if(on)k++;if(on!==o.on){o.on=on;o.x.classList.toggle('on',on)}}
   if(el._p!==p){el.style.setProperty('--p',p);el._p=p}
   el.classList.toggle('sweeping',sweeping);el.classList.toggle('done',!sweeping)
   const c=el.querySelector('.sxCount b');if(c&&c.textContent!=String(k))c.textContent=k
  }
  raf=requestAnimationFrame(frame)
 }
 function start(){if(!raf)raf=requestAnimationFrame(frame)}
 return {html,start}
})()
