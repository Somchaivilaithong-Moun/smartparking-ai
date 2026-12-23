const Vision=(()=>{
let model
const side=1024,sz=side*side
async function boot(){
 if(!model)model=(async()=>{
 ort.env.wasm.wasmPaths=new URL('./ai/',location.href).href
 ort.env.wasm.numThreads=1
 ort.env.wasm.proxy=false
 const r=await fetch('ai/YOLOv8n-obb.onnx')
 if(!r.ok)throw Error('Không tải được mô hình')
 return ort.InferenceSession.create(await r.arrayBuffer(),{executionProviders:['wasm']})
 })().catch(e=>{model=null;throw e})
 return model
}
function area(a,b){return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))}
function nms(arr){
 const kept=[]
 for(let a of arr.sort((a,b)=>b.score-a.score)){
 if(!kept.some(b=>{let s=area(a,b);return s/(a.w*a.h+b.w*b.h-s)>.43||s/Math.min(a.w*a.h,b.w*b.h)>.8}))kept.push(a)
 }
 return kept
}
async function detect(frame){
 const session=await boot(),W=frame.width,H=frame.height
 const scale=640/Math.max(W,H)
 const cv=new OffscreenCanvas(side,side)
 const ctx=cv.getContext('2d',{willReadFrequently:true})
 ctx.fillStyle='#727272';ctx.fillRect(0,0,side,side)
 ctx.drawImage(frame,0,0,Math.round(W*scale),Math.round(H*scale))
 const pixels=ctx.getImageData(0,0,side,side).data,buf=new Float32Array(sz*3)
 for(let p=0;p<sz;p++){buf[p]=pixels[p*4]/255;buf[p+sz]=pixels[p*4+1]/255;buf[p+2*sz]=pixels[p*4+2]/255}
 const input=new ort.Tensor('float32',buf,[1,3,side,side])
 const output=(await session.run({[session.inputNames[0]]:input}))[session.outputNames[0]]
 const [batch,cols,n]=output.dims, d=output.data,boxes=[]
 if(cols!=20)throw Error('Định dạng mô hình chưa hỗ trợ')
 for(let j=0;j<n;j++){
 const score=Math.max(d[13*n+j],d[14*n+j])
 if(score<.08)continue
 const cx=d[j]/scale/W,cy=d[n+j]/scale/H
 if(cx>1||cy>1||cx<0||cy<0)continue
 const ang=d[19*n+j],cos=Math.abs(Math.cos(ang)),sin=Math.abs(Math.sin(ang))
 const a=d[2*n+j]/scale,b=d[3*n+j]/scale
 const w=(a*cos+b*sin)/W,h=(a*sin+b*cos)/H
 boxes.push({x:cx-w/2,y:cy-h/2,w,h,score})
 }
 output.dispose?.();input.dispose?.()
 return nms(boxes)
}
function layout(){
 let zones=[]
 function column(x,y,w,h,rows){rows.forEach((v,j)=>{if(v)zones.push({x:x/1100,y:v/720,w:w/1100,h:h/720})})}
 let a=[90,143,194,241,290,337,384,431,480,529,578,628],b=[87,139,188,236,284,332,381,430,522,572,621],c=[82,134,185,234,282,330,379,429,478,529,579,628]
 column(46,0,110,47,a);column(161,0,110,47,a);column(400,0,108,46,b);column(511,0,108,46,b);column(751,0,108,47,c);column(906,0,108,47,[142,191,239,288,337,384,431,480,529,578])
 zones.push({x:906/1100,y:623/720,w:108/1100,h:46/720});zones.splice(54,1);zones.splice(24,22,...b.flatMap((_,i)=>[zones[24+i],zones[35+i]]))
 const base=typeof DEFAULT_IDS=='string'?DEFAULT_IDS.split(','):ids;return Object.fromEntries(zones.map((z,j)=>[base[j],z]))
}
function classify(zones,boxes,threshold){
 const matches={},out={}
 for(const [id,z] of Object.entries(zones)){
 const found=boxes.map((b,j)=>({b,j,r:area(z,b)/Math.min(z.w*z.h,b.w*b.h),coverage:area(z,b)/(z.w*z.h)})).filter(m=>m.r>.2&&m.coverage>.09).sort((a,b)=>b.r*b.b.score-a.r*a.b.score)
 let m=found[0],state='free'
 if(m){state=m.r>=.5&&m.coverage>.17&&m.b.score>=threshold?'busy':'check'
 if(state=='busy')(matches[m.j]??=[]).push(id)}
 out[id]={state,score:m?.b.score||0}
 }
 for(let group of Object.values(matches))if(group.length>1)for(let id of group)out[id].state='check'
 return out
}
return {detect,boot,layout,classify}
})()
