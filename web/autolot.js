/* ============================================================
   SmartParking AI · AutoLot — tự nhận diện vùng đỗ từ ảnh camera
   YOLOv8n-OBB cho biết vị trí và kích thước xe; AutoLot dùng xử lý ảnh
   (lọc vạch sáng kiểu top-hat + dò đoạn thẳng theo hai hướng, tương tự
   Hough cho đường thẳng ngang/dọc) để tìm vạch phân ô, rồi dùng hình học:
   - Kích thước xe YOLO làm thước đo → loại vạch làn, mũi tên, vạch qua đường.
   - Các vạch song song, cách đều nhau → một dãy ô; vạch dài gấp đôi → hai dãy quay lưng.
   - Ô chỉ được tạo giữa hai vạch thật. Khoảng trống bằng 2–3 ô (vạch bị mờ/che)
     được đánh dấu "cần kiểm tra" để quản lý xác nhận; không tự tạo ô ở đầu dãy khi không có vạch.
   - Dãy kề nhau → một khu; tự đặt mã A01, A02… theo thứ tự đọc.
   Không dùng tọa độ viết cứng cho ảnh mới.
   ============================================================ */
const AutoLot=(()=>{
 const med=a=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)]}

 function lineMask(px,W,H,R,cars){
  const g=new Float32Array(W*H)
  for(let p=0,q=0;p<W*H;p++,q+=4)g[p]=.299*px[q]+.587*px[q+1]+.114*px[q+2]
  // ảnh tích phân → trung bình cục bộ (nền mặt đường)
  const I=new Float64Array((W+1)*(H+1))
  for(let y=0;y<H;y++){let row=0;for(let x=0;x<W;x++){row+=g[y*W+x];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+row}}
  const carM=new Uint8Array(W*H)
  for(const b of cars){const mx=b.w*.03,my=b.h*.03
   for(let y=Math.max(0,Math.round(b.y+my));y<Math.min(H,b.y+b.h-my);y++)for(let x=Math.max(0,Math.round(b.x+mx));x<Math.min(W,b.x+b.w-mx);x++)carM[y*W+x]=1}
  const d=new Float32Array(W*H)
  let n=0,sum=0,sq=0;const hist=new Uint32Array(256)
  for(let y=0;y<H;y++){const y0=Math.max(0,y-R),y1=Math.min(H,y+R+1)
   for(let x=0;x<W;x++){const x0=Math.max(0,x-R),x1=Math.min(W,x+R+1)
    const s=I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0],v=g[y*W+x]-s/((y1-y0)*(x1-x0))
    d[y*W+x]=v
    if(!carM[y*W+x]){n++;sum+=v;sq+=v*v;if(v>0)hist[Math.min(255,v|0)]++}}}
  // ngưỡng thích nghi trên mặt đường (không tính thân xe): nhiễu nền + 2.5 độ lệch chuẩn
  const mean=sum/n,sd=Math.sqrt(Math.max(0,sq/n-mean*mean))
  let acc=0,p997=255;for(let i=255;i>=0;i--){acc+=hist[i];if(acc>n*.003){p997=i;break}}
  const T=Math.max(10,Math.min(mean+2.5*sd,p997*.55))
  const M=new Uint8Array(W*H)
  for(let p=0;p<W*H;p++)if(d[p]>T&&!carM[p])M[p]=1
  return M
 }

 // dò các đoạn vạch nằm ngang (chạy theo trục x) — mỗi đoạn là một vạch phân ô
 function segments(M,W,H,Lmin,Lmax,thickMax){
  const segs=[];let active=[]
  for(let y=0;y<H;y++){
   const runs=[];let x=0
   while(x<W){
    if(!M[y*W+x]){x++;continue}
    let x0=x,gap=0;x++
    while(x<W&&gap<=2){if(M[y*W+x])gap=0;else gap++;x++}
    const x1=x-gap-1,L=x1-x0+1
    if(L>=Lmin&&L<=Lmax)runs.push([x0,x1])
   }
   const next=[]
   for(const [x0,x1] of runs){
    const a=active.find(a=>!a.hit&&y-a.yl<=2&&Math.abs(a.x0-x0)<=4&&Math.abs(a.x1-x1)<=4)
    if(a){a.hit=1;a.yl=y;a.n++;a.sx0+=x0;a.sx1+=x1;a.x0=x0;a.x1=x1}else next.push({y0:y,yl:y,n:1,sx0:x0,sx1:x1,x0,x1,hit:1})
   }
   const keep=[]
   for(const a of active){if(y-a.yl>2){if(a.yl-a.y0+1<=thickMax)segs.push({y:(a.y0+a.yl)/2,x0:a.sx0/a.n,x1:a.sx1/a.n})}else{a.hit=0;keep.push(a)}}
   for(const a of next)a.hit=0
   active=keep.concat(next)
  }
  for(const a of active)if(a.yl-a.y0+1<=thickMax)segs.push({y:(a.y0+a.yl)/2,x0:a.sx0/a.n,x1:a.sx1/a.n})
  return segs.map(s=>({...s,len:s.x1-s.x0}))
 }

 // dãy ô = dải song song với chiều sâu ô; tìm dải từ vạch dài và từ hàng xe đỗ (YOLO)
 function rows(segs,cars,car,span,PM,PW,PH){
  const long=segs.filter(s=>car?s.len>=.6*car.L&&s.len<=4.6*car.L:s.len>=span*.04)
  const bands=[]
  // dải từ vạch luôn được ưu tiên; dải từ hàng xe chỉ dùng khi không trùng dải vạch nào
  const addBand=(b0,b1,src)=>{const o=bands.find(b=>Math.min(b.b1,b1)-Math.max(b.b0,b0)>(src=='car'||b.src=='car'?.3:.5)*Math.min(b.b1-b.b0,b1-b0));if(o){if(src=='line'&&o.src=='car'){o.b0=b0;o.b1=b1;o.src='line'}}else bands.push({b0,b1,src})}
  // 1) dải từ các vạch có cùng điểm đầu/cuối
  const cl=[]
  for(const sg of [...long].sort((a,b)=>a.x0-b.x0)){
   const tol=Math.max(5,.1*sg.len),c=cl.find(c=>Math.abs(c.x0-sg.x0)<=tol&&Math.abs(c.x1-sg.x1)<=tol)
   if(c){c.n++;c.x0=(c.x0*(c.n-1)+sg.x0)/c.n;c.x1=(c.x1*(c.n-1)+sg.x1)/c.n}else cl.push({x0:sg.x0,x1:sg.x1,n:1})
  }
  for(const c of cl)if(c.n>=3)addBand(c.x0,c.x1,'line')
  // 2) dải từ hàng xe đỗ vuông góc với làn (thân xe nằm theo chiều sâu ô)
  if(car){
   const par=cars.filter(c=>(c.b1-c.b0)>(c.a1-c.a0)*1.25)
   const g=[]
   for(const c of par.sort((p,q)=>(p.b0+p.b1)-(q.b0+q.b1))){const m=(c.b0+c.b1)/2,o=g.find(o=>Math.abs(o.m-m)<.3*car.L);if(o){o.items.push(c);o.m=(o.m*(o.items.length-1)+m)/o.items.length}else g.push({m,items:[c]})}
   for(const o of g)if(o.items.length>=3){const b0=med(o.items.map(c=>c.b0)),b1=med(o.items.map(c=>c.b1)),pad=(b1-b0)*.1;addBand(b0-pad,b1+pad,'car')}
  }
  // tách dải gấp đôi (hai dãy quay lưng vào nhau)
  const sub=[]
  for(const b of bands){const D=b.b1-b.b0
   // một dãy hay hai dãy quay lưng: so chiều sâu với bước vạch (ô thường sâu 1,5–2,3 lần bề rộng)
   const yy=segs.filter(sg=>Math.min(sg.x1,b.b1)-Math.max(sg.x0,b.b0)>=.75*D).map(sg=>sg.y).sort((p,q)=>p-q),df=[]
   for(let i=1;i<yy.length;i++){const d=yy[i]-yy[i-1];if(d>=.1*D&&d<=.9*D)df.push(d)}
   const s0=df.length>=3?med(df):0
   const dbl=s0?D/s0>2.4&&(!car||D>1.35*car.L):(car?D>1.6*car.L:false);
   // điểm chia hai dãy: vạch giữa (cột có nhiều điểm vạch nhất trong khoảng 35–65% chiều sâu), không lấy trung điểm
   let mid=(b.b0+b.b1)/2
   if(dbl&&PM){let best=-1;for(let x=Math.round(b.b0+.35*D);x<=Math.round(b.b0+.65*D);x++){if(x<0||x>=PW)continue;let c=0;for(let y=0;y<PH;y++)c+=PM[y*PW+x];if(c>best){best=c;mid=x}}}if(dbl){const m=mid;sub.push({b0:b.b0,b1:m,par:b},{b0:m,b1:b.b1,par:b})}else sub.push({b0:b.b0,b1:b.b1})}
  const out=[]
  for(const B of sub){
   const D=B.b1-B.b0
   if(car&&(D<.6*car.L||D>2.5*car.L))continue
   // vạch phân ô: đoạn nằm trong dải, phủ ít nhất 30% chiều sâu
   const raw=[]
   for(const sg of segs){const o=Math.min(sg.x1,B.b1)-Math.max(sg.x0,B.b0);if(o>=.3*D)raw.push({y:sg.y,w:Math.min(1,o/D)})}
   raw.sort((a,b)=>a.y-b.y)
   const P=[];for(const p of raw){const l=P[P.length-1];if(l&&p.y-l.y<=4){if(p.w>l.w){l.y=p.y;l.w=p.w}}else P.push({...p})}
   const inB=cars.filter(c=>{const m=(c.b0+c.b1)/2;return m>B.b0&&m<B.b1&&(c.b1-c.b0)>(c.a1-c.a0)*1.1}).map(c=>(c.a0+c.a1)/2).sort((a,b)=>a-b)
   const lo=car?.75*car.S:.25*D,hi=car?2.9*car.S:.8*D
   // bước ô: giá trị được nhiều khoảng cách ủng hộ nhất (khoảng = 1, 2 hoặc 3 bước)
   const pitch=list=>{const d=[];for(let i=1;i<list.length;i++)d.push(list[i]-list[i-1]);const ok=d.filter(x=>x>=lo&&x<=hi);if(ok.length<2)return 0
    let best=0,bs=-1;for(const c of ok){let v=0;for(const x of d){const r=x/c,k=Math.round(r);if(k>=1&&k<=3&&Math.abs(r-k)<.12)v+=k==1?1:.5}if(v>bs||(v==bs&&c>best)){bs=v;best=c}}
    const sup=ok.filter(x=>Math.abs(x/best-1)<.12);return sup.length?sup.reduce((a,b)=>a+b)/sup.length:best}
   let s=pitch(P.filter(p=>p.w>=.7).map(p=>p.y))||pitch(P.map(p=>p.y))
   if(B.par){   // hai dãy quay lưng dùng chung bước ô: lấy từ các vạch chạy suốt cả hai dãy
    if(B.par.s===undefined){const PD=B.par.b1-B.par.b0,pp=[];for(const sg of segs){const o=Math.min(sg.x1,B.par.b1)-Math.max(sg.x0,B.par.b0);if(o>=.75*PD)pp.push(sg.y)}pp.sort((a,b)=>a-b);B.par.s=pitch(pp)}
    if(B.par.s)s=B.par.s
   }
   const cp=inB.length>=3?pitch(inB):0
   if(!s)s=cp
   else if(cp&&s/cp>1.7&&s/cp<2.35)s=cp            // vạch bị xe che xen kẽ → dùng bước của hàng xe
   // giữ các vạch mạnh nhất, cách nhau ít nhất 0.6 bước ô (loại mép xe, vết bẩn)
   const ys=[]
   if(s){for(const p of [...P].sort((a,b)=>b.w-a.w))if(ys.every(y=>Math.abs(y-p.y)>=.6*s))ys.push(p.y);ys.sort((a,b)=>a-b)}
   (rows.log??=[]).push({b0:Math.round(B.b0),b1:Math.round(B.b1),ys:ys.map(Math.round),s:Math.round(s),cars:inB.map(Math.round)})
   if(!s||ys.length<2)continue
   if(!car){const r=D/s;if(r<1.3||r>3.4)continue}
   const carsIn=(a0,a1)=>inB.filter(m=>m>a0&&m<a1).length
   let chain=[]
   // dãy hợp lệ: ít nhất 2 ô và phần lớn ô có vạch thật hoặc xe đỗ (loại vạch làn, vạch lề đường)
   const flush=()=>{while(chain.length&&chain[0].inferred)chain.shift();while(chain.length&&chain[chain.length-1].inferred)chain.pop()
    if(chain.length>=3&&chain.filter(b=>b.inferred).length<=chain.length*.4)out.push({b0:B.b0,b1:B.b1,s,bays:chain});chain=[]}
   // ô trước vạch đầu / sau vạch cuối chỉ khi có xe đỗ chứng minh
   {let f=ys[0];const pre=[];while(pre.length<6&&carsIn(f-s*1.1,f)){pre.unshift({a0:f-s,a1:f,inferred:false});f-=s}chain.push(...pre)}
   for(let i=0;i<ys.length-1;i++){
    const d=ys[i+1]-ys[i],r=d/s,k=Math.round(r)
    if(Math.abs(r-1)<.33)chain.push({a0:ys[i],a1:ys[i+1],inferred:false})
    else if(k>=2&&Math.abs(r-k)<.35&&(k<=3||carsIn(ys[i],ys[i+1])>=k-1)&&k<=8){
     for(let j=0;j<k;j++){const a0=ys[i]+d*j/k,a1=ys[i]+d*(j+1)/k;chain.push({a0,a1,inferred:!carsIn(a0,a1)})}
    }else if(r<.67){continue}
    else flush()
   }
   {let l=ys[ys.length-1],n=0;while(n<6&&carsIn(l,l+s*1.1)){chain.push({a0:l,a1:l+s,inferred:false});l+=s;n++}}
   flush()
  }
  return out
 }

 function skew(M,W,H){
  const pts=[];for(let p=0;p<W*H;p+=1)if(M[p])pts.push(p)
  if(pts.length<200)return 0
  const step=Math.max(1,Math.floor(pts.length/60000)),D=Math.ceil(Math.hypot(W,H))+2
  const score=a=>{const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180),hy=new Float32Array(D*2),hx=new Float32Array(D*2)
   for(let i=0;i<pts.length;i+=step){const x=pts[i]%W,y=(pts[i]/W)|0;hy[(D+(-x*s+y*c))|0]++;hx[(D+(x*c+y*s))|0]++}
   let t=0;for(let i=0;i<D*2;i++)t+=hy[i]*hy[i]+hx[i]*hx[i];return t}
  let best=0,bs=score(0)
  for(let a=-8;a<=8;a+=.5){const v=score(a);if(v>bs*1.0005){bs=v;best=a}}
  for(let a=best-.4;a<=best+.4;a+=.1){const v=score(a);if(v>bs){bs=v;best=a}}
  return Math.abs(best)<.3?0:best
 }
 // đảo cây xanh / thảm cỏ → vật cản (làn đường không được đi qua)
 function vegBoxes(px,W,H){
  const c=4,gw=Math.ceil(W/c),gh=Math.ceil(H/c),G=new Uint8Array(gw*gh)
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++){const x=Math.min(W-1,i*c+2),y=Math.min(H-1,j*c+2),q=(y*W+x)*4;if(px[q+1]>px[q+2]+25&&px[q+1]>px[q]-8)G[j*gw+i]=1}
  const out=[],seen=new Uint8Array(gw*gh)
  for(let k=0;k<gw*gh;k++){if(!G[k]||seen[k])continue
   let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0;const st=[k];seen[k]=1
   while(st.length){const p=st.pop(),i=p%gw,j=(p/gw)|0;n++;x0=Math.min(x0,i);x1=Math.max(x1,i);y0=Math.min(y0,j);y1=Math.max(y1,j)
    for(const q of [p-1,p+1,p-gw,p+gw]){if(q<0||q>=gw*gh||seen[q]||!G[q])continue;if((q==p-1&&i==0)||(q==p+1&&i==gw-1))continue;seen[q]=1;st.push(q)}}
   if(n*c*c>=W*H*.0015)out.push({x:x0*c,y:y0*c,w:(x1-x0+1)*c,h:(y1-y0+1)*c,n})}
  return out.sort((a,b)=>b.n-a.n).slice(0,30)
 }

 // vạch kẻ đường cho người đi bộ (vạch sọc trắng dày, đều nhau) — chỉ nhận vùng thật sự có trong ảnh
 function zebraBoxes(px,W,H,thick){
  const c=4,gw=Math.ceil(W/c),gh=Math.ceil(H/c),G=new Uint8Array(gw*gh),wMin=Math.max(3,thick*.35),wMax=thick*2.6
  const white=q=>{const r=px[q],g=px[q+1],b=px[q+2],mn=Math.min(r,g,b);return mn>165&&Math.max(r,g,b)-mn<45}
  const scan=(n,len,at,mark)=>{for(let a=0;a<n;a+=2){const runs=[];let st=-1
    for(let t=0;t<=len;t++){const on=t<len&&white(at(a,t));if(on&&st<0)st=t;if(!on&&st>=0){runs.push([st,t]);st=-1}}
    for(let i=0;i<runs.length;i++){let j=i;while(j+1<runs.length){const [a0,a1]=runs[j],[b0,b1]=runs[j+1],w1=a1-a0,w2=b1-b0,gp=b0-a1
       if(w1<wMin||w1>wMax||w2<wMin||w2>wMax||Math.abs(w1-w2)>Math.max(3,.45*w1)||gp<.4*w1||gp>2.5*w1)break;j++}
     if(j-i+1>=6){mark(a,runs[i][0],runs[j][1]);i=j}}}}
  scan(H,W,(y,x)=>(y*W+x)*4,(y,x0,x1)=>{for(let x=x0;x<x1;x+=c)G[((y/c)|0)*gw+((x/c)|0)]=1})
  scan(W,H,(x,y)=>(y*W+x)*4,(x,y0,y1)=>{for(let y=y0;y<y1;y+=c)G[((y/c)|0)*gw+((x/c)|0)]=1})
  const out=[],seen=new Uint8Array(gw*gh)
  for(let k=0;k<gw*gh;k++){if(!G[k]||seen[k])continue
   let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0;const st=[k];seen[k]=1
   while(st.length){const p=st.pop(),i=p%gw,j=(p/gw)|0;n++;x0=Math.min(x0,i);x1=Math.max(x1,i);y0=Math.min(y0,j);y1=Math.max(y1,j)
    for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=gw||jj>=gh)continue;const q=jj*gw+ii;if(!seen[q]&&G[q]){seen[q]=1;st.push(q)}}}
   const w=(x1-x0+1)*c,h=(y1-y0+1)*c
   if(Math.min(w,h)>=thick*3&&n>=.3*(x1-x0+1)*(y1-y0+1))out.push({x:x0*c,y:y0*c,w,h})}
  return out.slice(0,10)
 }
 function transpose(M,W,H){const T=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)T[x*H+y]=M[y*W+x];return T}
 const ov=(a,b)=>{const ix=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)),iy=Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));return ix*iy/Math.min(a.w*a.h,b.w*b.h)}

 function analyze(frame,boxes,thr){
  const S=Math.min(1,1200/Math.max(frame.width,frame.height)),W=Math.round(frame.width*S),H=Math.round(frame.height*S)
  const cv=document.createElement('canvas');cv.width=W;cv.height=H
  const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(frame,0,0,W,H)
  let px=ctx.getImageData(0,0,W,H).data
  const ctx0px=px
  const cars0=(boxes||[]).filter(b=>b.score>=Math.max(thr||.25,.25)).map(b=>({x:b.x*W,y:b.y*H,w:b.w*W,h:b.h*H,score:b.score}))
  // ước lượng góc nghiêng camera từ vạch sơn (kiểu Hough: góc làm các vạch thẳng hàng nhất) rồi xoay thẳng ảnh
  const car0=cars0.length>=3?{L:med(cars0.map(b=>Math.max(b.w,b.h))),S:med(cars0.map(b=>Math.min(b.w,b.h)))}:null
  const R0=Math.max(5,Math.min(25,Math.round((car0?car0.S:Math.max(W,H)*.022)*.7)))
  const ang=skew(lineMask(px,W,H,R0,cars0),W,H)
  let cars=cars0
  const cx0=W/2,cy0=H/2,rot=(x,y,a)=>{const c=Math.cos(a),s=Math.sin(a),dx=x-cx0,dy=y-cy0;return [cx0+dx*c-dy*s,cy0+dx*s+dy*c]}
  if(Math.abs(ang)>=.5){
   const a=-ang*Math.PI/180
   ctx.save();ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);ctx.translate(cx0,cy0);ctx.rotate(a);ctx.drawImage(frame,-W/2,-H/2,W,H);ctx.restore()
   px=ctx.getImageData(0,0,W,H).data
   cars=cars0.map(b=>{const [x,y]=rot(b.x+b.w/2,b.y+b.h/2,a);return {...b,x:x-b.w/2,y:y-b.h/2}})
  }
  const car=cars.length>=3?{L:med(cars.map(b=>Math.max(b.w,b.h))),S:med(cars.map(b=>Math.min(b.w,b.h)))}:null
  const R=Math.max(5,Math.min(25,Math.round((car?car.S:Math.max(W,H)*.022)*.7)))
  const M=lineMask(px,W,H,R,cars)
  const Lmin=car?Math.max(8,.14*car.L):Math.max(W,H)*.012,Lmax=car?4.6*car.L:Math.max(W,H)*.3,thick=Math.max(6,Math.round((car?car.S:Math.max(W,H)*.02)*.22))
  const cH=cars.map(c=>({a0:c.y,a1:c.y+c.h,b0:c.x,b1:c.x+c.w})),cV=cars.map(c=>({a0:c.x,a1:c.x+c.w,b0:c.y,b1:c.y+c.h}))
  // hai hướng: vạch nằm ngang (dãy ô chạy dọc) và vạch đứng (dãy ô chạy ngang)
  rows.log=[]
  const MT=transpose(M,W,H),sH=segments(M,W,H,Lmin,Lmax,thick),sV=segments(MT,H,W,Lmin,Lmax,thick)
  const rH=rows(sH,cH,car,Math.max(W,H),M,W,H).map(r=>({...r,dir:'y'}))
  const rV=rows(sV,cV,car,Math.max(W,H),MT,H,W).map(r=>({...r,dir:'x'}))
  dbg={M,W,H,sH,sV,car,cars,Lmin,Lmax,thick,log:rows.log}
  // dãy → các ô (ảnh gốc, đơn vị pixel)
  let all=[]
  for(const r of [...rH,...rV]){
   for(const [b0,b1] of [[r.b0,r.b1]]){
    const row={dir:r.dir,b0,b1,bays:[]}
    for(const q of r.bays){
     const rect=r.dir=='y'?{x:b0,y:q.a0,w:b1-b0,h:q.a1-q.a0}:{x:q.a0,y:b0,w:q.a1-q.a0,h:b1-b0}
     row.bays.push({...rect,inferred:q.inferred,row})
    }
    all.push(row)
   }
  }
  // loại ô nằm trên đảo cây xanh / thảm cỏ (phần lớn điểm ảnh màu lá cây) — trừ khi có xe đỗ trong ô
  const greenFrac=b=>{let g=0,n=0;const x0=Math.round(b.x+b.w*.15),x1=Math.round(b.x+b.w*.85),y0=Math.round(b.y+b.h*.15),y1=Math.round(b.y+b.h*.85)
   for(let y=Math.max(0,y0);y<Math.min(H,y1);y+=2)for(let x=Math.max(0,x0);x<Math.min(W,x1);x+=2){const q=(y*W+x)*4;if(px[q+1]>px[q+2]+25&&px[q+1]>px[q]-8)g++;n++}
   return n?g/n:0}
  const hasCar=b=>cars.some(c=>{const cx=c.x+c.w/2,cy=c.y+c.h/2;return cx>b.x&&cx<b.x+b.w&&cy>b.y&&cy<b.y+b.h})
  // ô trống phải là mặt đường trơn: loại vùng gạch chéo cấm đỗ, vạch qua đường (mật độ vạch sơn cao)
  const paint=b=>{let m=0,n=0;const x0=Math.round(b.x+b.w*.18),x1=Math.round(b.x+b.w*.82),y0=Math.round(b.y+b.h*.18),y1=Math.round(b.y+b.h*.82)
   for(let y=Math.max(0,y0);y<Math.min(H,y1);y++)for(let x=Math.max(0,x0);x<Math.min(W,x1);x++){m+=M[y*W+x];n++}
   return n?m/n:0}
  const walkRaw=[]
  for(const r of all)r.bays=r.bays.filter(b=>{if(hasCar(b))return true;const gF=greenFrac(b),pt=paint(b);if(gF<.4&&pt<(b.inferred?.1:.33))return true
   if(gF<.4&&pt>=.33)walkRaw.push({x:b.x,y:b.y,w:b.w,h:b.h});return false})
  // chiều sâu dãy phải tương đương các dãy khác (loại dải hẹp giữa hai dãy, vạch qua đường)
  {const ds=all.filter(r=>r.bays.length>=3).map(r=>r.b1-r.b0).sort((a,b)=>a-b),mD=ds.length?ds[Math.floor(ds.length/2)]:0
   if(mD)for(const r of all)if((r.b1-r.b0)<.56*mD||(r.b1-r.b0)>1.7*mD)r.bays=r.bays.filter(b=>hasCar(b)&&(r.b1-r.b0)>=.45*mD)}
  // tách dãy tại chỗ đứt (đảo, lối đi) — mỗi đoạn liên tục phải có ít nhất 3 ô
  {const parts=[]
   for(const r of all){
    const A=b=>r.dir=='y'?[b.y,b.y+b.h]:[b.x,b.x+b.w],bs=[...r.bays].sort((p,q)=>A(p)[0]-A(q)[0])
    let cur=[]
    for(const b of bs){if(cur.length&&A(b)[0]-A(cur[cur.length-1])[1]>.25*(A(b)[1]-A(b)[0])){parts.push({...r,bays:cur});cur=[]}cur.push(b)}
    if(cur.length)parts.push({...r,bays:cur})
   }
   for(const p of parts){while(p.bays.length&&p.bays[0].inferred)p.bays.shift();while(p.bays.length&&p.bays[p.bays.length-1].inferred)p.bays.pop()}
   all=parts.filter(p=>p.bays.length>=3&&p.bays.filter(b=>b.inferred).length<=p.bays.length*.4);for(const p of all)for(const b of p.bays)b.row=p}
  // loại trùng giữa hai hướng: ưu tiên dãy dài, nhiều vạch thật
  all.sort((a,b)=>b.bays.filter(x=>!x.inferred).length-a.bays.filter(x=>!x.inferred).length)
  const kept=[]
  for(const row of all){
   row.bays=row.bays.filter(b=>!kept.some(k=>ov(k,b)>.3))
   if(row.bays.length>=3)kept.push(...row.bays);else row.bays=[]
  }
  const rws=all.filter(r=>r.bays.length)
  if(Math.abs(ang)>=.5){   // đưa ô về tọa độ ảnh gốc
   const a=ang*Math.PI/180
   for(const r of rws)for(const b of r.bays){const P=[[b.x,b.y],[b.x+b.w,b.y],[b.x,b.y+b.h],[b.x+b.w,b.y+b.h]].map(([x,y])=>rot(x,y,a)),xs=P.map(p=>p[0]),ys=P.map(p=>p[1])
    const nx=Math.max(0,Math.min(...xs)),ny=Math.max(0,Math.min(...ys)),k=Math.sin(Math.abs(a))*.5
    b.x=nx+b.h*k*(b.w>=b.h?0:1);b.y=ny+b.w*k*(b.w>=b.h?1:0);b.w=Math.min(W,Math.max(...xs))-nx-b.h*k*(b.w>=b.h?0:2)*.5;b.h=Math.min(H,Math.max(...ys))-ny-b.w*k*(b.w>=b.h?2:0)*.5}
  }
  const res=finish(rws,W,H,cars0,vegBoxes(ctx0px,W,H),walkRaw.concat(zebraBoxes(ctx0px,W,H,thick)));res.angle=Math.round(ang*10)/10;return res
 }

 // gom dãy thành khu, đặt mã, gợi ý làn đường và cổng
 function finish(rws,W,H,cars,obsPx,walkRaw=[]){
  // gộp các đoạn của cùng một dãy (bị tách bởi chỗ đứt) để đánh mã liên tục
  {const m=[];for(const r of rws){const d=r.b1-r.b0,o=m.find(o=>o.dir==r.dir&&Math.abs(o.b0-r.b0)<.3*d&&Math.abs(o.b1-r.b1)<.3*d);if(o){o.bays.push(...r.bays);o.b0=Math.min(o.b0,r.b0);o.b1=Math.max(o.b1,r.b1)}else m.push({...r,bays:[...r.bays]})}rws=m}
  rws.forEach(r=>{r.a0=Math.min(...r.bays.map(b=>r.dir=='y'?b.y:b.x));r.a1=Math.max(...r.bays.map(b=>r.dir=='y'?b.y+b.h:b.x+b.w));r.depth=r.b1-r.b0})
  const par=rws.map((_,i)=>i),f=i=>par[i]==i?i:(par[i]=f(par[i]))
  for(let i=0;i<rws.length;i++)for(let j=i+1;j<rws.length;j++){
   const a=rws[i],b=rws[j];if(a.dir!=b.dir)continue
   const gap=Math.max(a.b0,b.b0)-Math.min(a.b1,b.b1),over=Math.min(a.a1,b.a1)-Math.max(a.a0,b.a0)
   if(gap<.3*Math.min(a.depth,b.depth)&&over>.3*Math.min(a.a1-a.a0,b.a1-b.a0))par[f(i)]=f(j)
  }
  const groups={};rws.forEach((r,i)=>(groups[f(i)]??=[]).push(r))
  // hai dãy quay lưng trong cùng khu thường dài bằng nhau: ô thiếu ở đầu/cuối dãy ngắn hơn (vạch bị đảo che, góc bo)
  // được bổ sung theo vị trí ô của dãy bên cạnh khi có xe đỗ trong đó; không có xe thì để quản lý kiểm tra
  for(const g of Object.values(groups)){
   if(g.length<2)continue
   for(const r of g){
    const dc=o=>Math.abs((o.b0+o.b1)/2-(r.b0+r.b1)/2),sib=g.filter(o=>o!==r&&o.dir==r.dir&&dc(o)>.6*Math.min(o.depth,r.depth)&&dc(o)<1.6*Math.max(o.depth,r.depth))
    for(const o of sib)for(const b of o.bays){
     const a0=r.dir=='y'?b.y:b.x,a1=r.dir=='y'?b.y+b.h:b.x+b.w
     if(r.bays.some(q=>{const q0=r.dir=='y'?q.y:q.x,q1=r.dir=='y'?q.y+q.h:q.x+q.w;return Math.min(q1,a1)-Math.max(q0,a0)>.3*(a1-a0)}))continue
     if(a1<r.a0-(a1-a0)*1.05||a0>r.a1+(a1-a0)*1.05)continue          // chỉ liền kề đầu/cuối dãy
     const rect=r.dir=='y'?{x:r.b0,y:a0,w:r.b1-r.b0,h:a1-a0}:{x:a0,y:r.b0,w:a1-a0,h:r.b1-r.b0}
     if(rect.x<0||rect.y<0||rect.x+rect.w>W+1||rect.y+rect.h>H+1)continue
     if(g.some(o=>o.bays.some(q=>ov(q,rect)>.3)))continue
     const car=cars.some(c=>{const cx=c.x+c.w/2,cy=c.y+c.h/2;return cx>rect.x&&cx<rect.x+rect.w&&cy>rect.y&&cy<rect.y+rect.h})
     r.bays.push({...rect,inferred:!car,row:r});r.a0=Math.min(r.a0,a0);r.a1=Math.max(r.a1,a1)
    }
   }
  }
  const blocks=Object.values(groups).map(g=>{const xs=g.flatMap(r=>r.bays.flatMap(b=>[b.x,b.x+b.w])),ys=g.flatMap(r=>r.bays.flatMap(b=>[b.y,b.y+b.h]));return {rows:g,dir:g[0].dir,cx:(Math.min(...xs)+Math.max(...xs))/2,cy:(Math.min(...ys)+Math.max(...ys))/2,x0:Math.min(...xs),y0:Math.min(...ys)}})
  const horiz=blocks.filter(b=>b.dir=='x').length>=blocks.length/2
  // thứ tự đọc: dãy chạy ngang → trên xuống dưới; dãy chạy dọc → trái sang phải
  blocks.sort((a,b)=>horiz?(Math.abs(a.cy-b.cy)>H*.05?a.cy-b.cy:a.cx-b.cx):(Math.abs(a.cx-b.cx)>W*.05?a.cx-b.cx:a.cy-b.cy))
  const z={},meta={},summary=[]
  let L=0
  for(const bl of blocks){
   bl.rows.sort((a,b)=>a.b0-b.b0)
   const bays=bl.rows.flatMap(r=>[...r.bays].sort((p,q)=>r.dir=='y'?p.y-q.y:p.x-q.x))
   let n=0,letter=String.fromCharCode(65+L)
   const start=letter
   for(const b of bays){
    if(n==99){L++;n=0;letter=String.fromCharCode(65+L)}
    if(L>25)break
    n++;const id=letter+String(n).padStart(2,'0')
    z[id]={x:b.x/W,y:b.y/H,w:b.w/W,h:b.h/H};meta[id]={inferred:b.inferred}
   }
   summary.push({key:start,count:bays.length});L++
   if(L>25)break
  }
  const ratio=W/H
  const lanes=Object.keys(z).length>=2&&typeof DYN!='undefined'?DYN.suggestLanes(z,ratio).map(l=>({...l,ok:true})):[]
  const obs=(obsPx||[]).map(b=>({x:b.x/W,y:b.y/H,w:b.w/W,h:b.h/H}))
  if(obs.length&&lanes.length){
   const zs=Object.values(z),cx=zs.reduce((a,b)=>a+b.x+b.w/2,0)/zs.length,cy=zs.reduce((a,b)=>a+b.y+b.h/2,0)/zs.length
   const cross=(l,pad)=>obs.some(o=>{const [a,b]=[l.pts[0],l.pts[l.pts.length-1]];const lx0=Math.min(a[0],b[0]),lx1=Math.max(a[0],b[0]),ly0=Math.min(a[1],b[1]),ly1=Math.max(a[1],b[1]);return lx1>=o.x-pad&&lx0<=o.x+o.w+pad&&ly1>=o.y-pad&&ly0<=o.y+o.h+pad})
   for(const l of lanes){
    if(l.pts.length!=2)continue
    const vert=Math.abs(l.pts[0][0]-l.pts[1][0])<Math.abs(l.pts[0][1]-l.pts[1][1]),k=vert?0:1,old=l.pts[0][k]
    if(!cross(l,.004))continue
    const dir=Math.sign(old-(vert?cx:cy))||1;let v=old,ok=false
    for(let t=0;t<60;t++){v=old+dir*.005*(t+1);if(v<.003||v>.997)break;const L={pts:l.pts.map(p=>{const q=[...p];q[k]=v;return q})};if(!cross(L,.012)){ok=true;break}}
    if(!ok)continue
    l.pts.forEach(p=>p[k]=v)
    // nối lại các làn chạm vào làn vừa dời
    for(const o of lanes)if(o!==l)for(const p of o.pts)if(Math.abs(p[k]-old)<.02)p[k]=v
   }
  }
  const ends=lanes.flatMap(l=>[l.pts[0],l.pts[l.pts.length-1]])
  // cổng vào/ra: giữa làn dọc ngoài cùng bên trái / bên phải (thường là vị trí barie), nếu không có thì đầu làn
  const vl=lanes.filter(l=>l.pts.length==2&&Math.abs(l.pts[0][0]-l.pts[1][0])<Math.abs(l.pts[0][1]-l.pts[1][1])).sort((a,b)=>a.pts[0][0]-b.pts[0][0])
  const midOf=l=>[l.pts[0][0],(l.pts[0][1]+l.pts[1][1])/2]
  const gates=vl.length>=2?{in:midOf(vl[0]),out:midOf(vl[vl.length-1])}:ends.length?{in:[...ends].sort((a,b)=>a[0]-b[0]||a[1]-b[1])[0],out:[...ends].sort((a,b)=>b[0]-a[0]||b[1]-a[1])[0]}:{}
  const zs=Object.values(z).map(b=>({x:b.x*W,y:b.y*H,w:b.w*W,h:b.h*H}))
  // lối đi bộ đã xác nhận: chỉ lấy vùng vạch kẻ qua đường thật trong ảnh (mật độ vạch sơn cao, không có xe, không phải đảo cây)
  const walk=[];for(const b of walkRaw){const p=Math.min(b.w,b.h)*.35,o=walk.find(o=>o.x<b.x+b.w+p&&o.x+o.w>b.x-p&&o.y<b.y+b.h+p&&o.y+o.h>b.y-p)
   if(o){const x1=Math.max(o.x+o.w,b.x+b.w),y1=Math.max(o.y+o.h,b.y+b.h);o.x=Math.min(o.x,b.x);o.y=Math.min(o.y,b.y);o.w=x1-o.x;o.h=y1-o.y;o.n++}else walk.push({...b,n:1})}
  const walkN=walk.filter(o=>!zs.some(b=>ov(b,o)>.25)).slice(0,10).map(o=>({x:o.x/W,y:o.y/H,w:o.w/W,h:o.h/H}))
  const onLane=cars.filter(c=>!zs.some(b=>ov(b,c)>.3)).length
  return {z,meta,blocks:summary,lanes,gates,ratio,onLane,walk:walkN,obstacles:obs.filter(o=>o.w*o.h<.25),inferred:Object.values(meta).filter(m=>m.inferred).length}
 }

 // đặt lại mã sau khi quản lý thêm/bỏ ô (giữ nguyên cách đánh mã tự động)
 function rename(rects,ratio,obstacles){
  const W=1000,H=1000/ratio
  const rws=[]
  for(const b0 of rects){
   const b={x:b0.x*W,y:b0.y*H,w:b0.w*W,h:b0.h*H,inferred:b0.inferred},dir=b.h>=b.w?'x':'y'   // ô đứng → dãy chạy ngang
   const b_0=dir=='x'?b.y:b.x,b_1=dir=='x'?b.y+b.h:b.x+b.w
   let r=rws.find(r=>r.dir==dir&&Math.abs(r.b0-b_0)<(b_1-b_0)*.35&&Math.abs(r.b1-b_1)<(b_1-b_0)*.35)
   if(!r){r={dir,b0:b_0,b1:b_1,bays:[]};rws.push(r)}
   r.bays.push(b);r.b0=Math.min(r.b0,b_0);r.b1=Math.max(r.b1,b_1)
  }
  return finish(rws,W,H,[],(obstacles||[]).map(o=>({x:o.x*W,y:o.y*H,w:o.w*W,h:o.h*H})))
 }
 // ---- Trạng thái từng ô: YOLO + đặc trưng ảnh, không kết luận "trống" khi chưa đủ căn cứ ----
 function occupancy(frame,zones,boxes,thr){
  const S=Math.min(1,1200/Math.max(frame.width,frame.height)),W=Math.round(frame.width*S),H=Math.round(frame.height*S)
  const cv=document.createElement('canvas');cv.width=W;cv.height=H
  const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(frame,0,0,W,H)
  const px=ctx.getImageData(0,0,W,H).data,g=new Float32Array(W*H)
  for(let p=0,q=0;p<W*H;p++,q+=4)g[p]=.299*px[q]+.587*px[q+1]+.114*px[q+2]
  const all=(boxes||[]).filter(b=>b.score>=thr)
  const areas=all.map(b=>b.w*b.h*W*H),mA=med(areas)
  const carS=all.length?med(all.map(b=>Math.min(b.w*W,b.h*H))):Math.max(W,H)*.025
  const M=lineMask(px,W,H,Math.max(5,Math.min(25,Math.round(carS*.7))),[])
  const dens=(x0,y0,x1,y1,arr,fn)=>{let s=0,n=0;for(let y=Math.max(1,y0|0);y<Math.min(H-1,y1);y++)for(let x=Math.max(1,x0|0);x<Math.min(W-1,x1);x++){s+=fn(y*W+x);n++}return n?s/n:0}
  // khung YOLO nghi nhận nhầm: nằm trên vạch qua đường/gạch chéo (nhiều vạch sơn), quá nhỏ, hoặc tỉ lệ khác thường
  const bad=new Set()
  all.forEach((b,i)=>{const x0=b.x*W,y0=b.y*H,x1=x0+b.w*W,y1=y0+b.h*H,ar=Math.max(b.w*W,b.h*H)/Math.max(1,Math.min(b.w*W,b.h*H))
   const paint=dens(x0+(x1-x0)*.1,y0+(y1-y0)*.1,x1-(x1-x0)*.1,y1-(y1-y0)*.1,M,p=>M[p])
   // vạch kẻ sọc: nhiều vạch sáng song song cắt ngang khung (thân xe chỉ cho 1–3 lần chuyển)
   let tr=0,rows=0
   if(paint>.18){const hor=(x1-x0)>=(y1-y0)
    for(let k=.2;k<=.8;k+=.1){let t=0,prev=0;const L=hor?x1-x0:y1-y0
     for(let j=0;j<L;j++){const x=Math.round(hor?x0+j:x0+(x1-x0)*k),y=Math.round(hor?y0+(y1-y0)*k:y0+j);if(x<0||y<0||x>=W||y>=H)continue;const v=M[y*W+x];if(v&&!prev)t++;prev=v}
     tr+=t;rows++}}
   const stripes=rows?tr/rows:0
   if((paint>.18&&stripes>=4.5)||(mA&&areas[i]<.55*mA&&b.score<.5)||(paint>.4&&b.score<.5)||ar>3.6)bad.add(i)})
  const good=all.filter((_,i)=>!bad.has(i))
  const base=Vision.classify(zones,good,thr)
  // năng lượng biên bên trong ô (bỏ vạch sơn): ô trống mặt đường trơn, ô có xe nhiều biên
  const E={}
  for(const [id,z] of Object.entries(zones)){const x0=(z.x+z.w*.17)*W,x1=(z.x+z.w*.83)*W,y0=(z.y+z.h*.17)*H,y1=(z.y+z.h*.83)*H
   E[id]=dens(x0,y0,x1,y1,g,p=>M[p]?0:Math.abs(g[p+1]-g[p-1])+Math.abs(g[p+W]-g[p-W]))}
  const freeE=Object.keys(zones).filter(id=>base[id]?.state=='free').map(id=>E[id]).sort((a,b)=>a-b)
  const ref=freeE.length?freeE[Math.floor(freeE.length*.3)]:Math.min(...Object.values(E))
  const out={},suspects=[]
  for(const id of Object.keys(zones)){
   const b=base[id]||{state:'free',score:0},clean=E[id]<=ref*1.6+3
   if(zones[id].inferred&&b.state!='busy'){out[id]={state:'unknown',score:0,src:'vạch mờ'};continue}
   if(b.state=='busy')out[id]={state:'busy',score:b.score,src:'yolo'}
   else if(b.state=='free'&&clean)out[id]={state:'free',score:0,src:'ảnh'}
   else{out[id]={state:'unknown',score:b.score,src:b.state=='check'?'yolo-thấp':'ảnh'};suspects.push(id)}
  }
  return {states:out,suspects,bad:[...bad].map(i=>all[i]),good,E,ref}
 }
 // xác định lại ô nghi vấn sau khi phân tích lại vùng ảnh phóng to
 function resolve(occ,zones,found,thr){
  for(const id of occ.suspects){
   const z=zones[id],hit=(found[id]||[]).filter(b=>b.score>=Math.max(.18,thr-.07)).some(b=>{const ix=Math.max(0,Math.min(z.x+z.w,b.x+b.w)-Math.max(z.x,b.x)),iy=Math.max(0,Math.min(z.y+z.h,b.y+b.h)-Math.max(z.y,b.y));return ix*iy/Math.min(z.w*z.h,b.w*b.h)>.45})
   if(hit)occ.states[id]={state:'busy',score:.5,src:'phân tích lại'}
   else if(occ.E[id]<=occ.ref*1.9+4&&occ.states[id].src=='yolo-thấp')occ.states[id]={state:'free',score:0,src:'phân tích lại'}
  }
  return occ
 }
 let dbg=null
 function debug(){if(!dbg)return null;const {M,W,H,sH,sV}=dbg;const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),im=x.createImageData(W,H);for(let p=0;p<W*H;p++){const v=M[p]?255:0;im.data[p*4]=v*.6;im.data[p*4+1]=v*.6;im.data[p*4+2]=v*.6;im.data[p*4+3]=255}x.putImageData(im,0,0);x.lineWidth=2;x.strokeStyle='#f33';for(const s of sH){x.beginPath();x.moveTo(s.x0,s.y);x.lineTo(s.x1,s.y);x.stroke()}x.strokeStyle='#3f3';for(const s of sV){x.beginPath();x.moveTo(s.y,s.x0);x.lineTo(s.y,s.x1);x.stroke()}for(const b of dbg.cars){x.strokeStyle='#39f';x.strokeRect(b.x,b.y,b.w,b.h)}return {url:c.toDataURL('image/png'),log:dbg.log,car:dbg.car,nH:sH.length,nV:sV.length,Lmin:dbg.Lmin,Lmax:dbg.Lmax,thick:dbg.thick}}
 return {analyze,rename,debug,occupancy,resolve}
})()
