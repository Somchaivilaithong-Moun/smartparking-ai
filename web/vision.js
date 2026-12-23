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
// Vùng 72 ô của ảnh mặc định (bãi chính A 26 · B 26 · C 20), do AutoLot nhận diện và quản lý xác nhận
const PRESET={"A01":{"x":0.1925,"y":0.0162,"w":0.0471,"h":0.1364},"A02":{"x":0.2396,"y":0.0162,"w":0.0471,"h":0.1364},"A03":{"x":0.2867,"y":0.0162,"w":0.0458,"h":0.1364},"A04":{"x":0.3325,"y":0.0162,"w":0.0462,"h":0.1364},"A05":{"x":0.3787,"y":0.0162,"w":0.045,"h":0.1364},"A06":{"x":0.4238,"y":0.0162,"w":0.0462,"h":0.1364},"A07":{"x":0.47,"y":0.0162,"w":0.0483,"h":0.1364},"A08":{"x":0.5183,"y":0.0162,"w":0.0488,"h":0.1364},"A09":{"x":0.5671,"y":0.0162,"w":0.0483,"h":0.1364},"A10":{"x":0.6154,"y":0.0162,"w":0.0475,"h":0.1364},"A11":{"x":0.6629,"y":0.0162,"w":0.0475,"h":0.1364},"A12":{"x":0.7104,"y":0.0162,"w":0.0471,"h":0.1364},"A13":{"x":0.7575,"y":0.0162,"w":0.0488,"h":0.1364},"A14":{"x":0.1917,"y":0.1526,"w":0.0479,"h":0.1317},"A15":{"x":0.2396,"y":0.1526,"w":0.0471,"h":0.1317},"A16":{"x":0.2867,"y":0.1526,"w":0.0471,"h":0.1317},"A17":{"x":0.3337,"y":0.1526,"w":0.045,"h":0.1317},"A18":{"x":0.3787,"y":0.1526,"w":0.045,"h":0.1317},"A19":{"x":0.4238,"y":0.1526,"w":0.0471,"h":0.1317},"A20":{"x":0.4708,"y":0.1526,"w":0.0488,"h":0.1317},"A21":{"x":0.5196,"y":0.1526,"w":0.0475,"h":0.1317},"A22":{"x":0.5671,"y":0.1526,"w":0.0483,"h":0.1317},"A23":{"x":0.6154,"y":0.1526,"w":0.0475,"h":0.1317},"A24":{"x":0.6629,"y":0.1526,"w":0.0475,"h":0.1317},"A25":{"x":0.7104,"y":0.1526,"w":0.0479,"h":0.1317},"A26":{"x":0.7583,"y":0.1526,"w":0.05,"h":0.1317},"B01":{"x":0.19,"y":0.3852,"w":0.0508,"h":0.1304},"B02":{"x":0.2408,"y":0.3852,"w":0.0471,"h":0.1304},"B03":{"x":0.2879,"y":0.3852,"w":0.0488,"h":0.1304},"B04":{"x":0.3367,"y":0.3852,"w":0.0458,"h":0.1304},"B05":{"x":0.3825,"y":0.3852,"w":0.0488,"h":0.1304},"B06":{"x":0.4313,"y":0.3852,"w":0.0462,"h":0.1304},"B07":{"x":0.4775,"y":0.3852,"w":0.0467,"h":0.1304},"B08":{"x":0.5242,"y":0.3852,"w":0.0458,"h":0.1304},"B09":{"x":0.57,"y":0.3852,"w":0.0467,"h":0.1304},"B10":{"x":0.6167,"y":0.3852,"w":0.0483,"h":0.1304},"B11":{"x":0.665,"y":0.3852,"w":0.0462,"h":0.1304},"B12":{"x":0.7113,"y":0.3852,"w":0.0471,"h":0.1304},"B13":{"x":0.7583,"y":0.3852,"w":0.0483,"h":0.1304},"B14":{"x":0.19,"y":0.5156,"w":0.0508,"h":0.1289},"B15":{"x":0.2408,"y":0.5156,"w":0.0471,"h":0.1289},"B16":{"x":0.2879,"y":0.5156,"w":0.0488,"h":0.1289},"B17":{"x":0.3367,"y":0.5156,"w":0.0458,"h":0.1289},"B18":{"x":0.3825,"y":0.5156,"w":0.0488,"h":0.1289},"B19":{"x":0.4313,"y":0.5156,"w":0.0462,"h":0.1289},"B20":{"x":0.4775,"y":0.5156,"w":0.0467,"h":0.1289},"B21":{"x":0.5242,"y":0.5156,"w":0.0458,"h":0.1289},"B22":{"x":0.57,"y":0.5156,"w":0.0467,"h":0.1289},"B23":{"x":0.6167,"y":0.5156,"w":0.0483,"h":0.1289},"B24":{"x":0.665,"y":0.5156,"w":0.0462,"h":0.1289},"B25":{"x":0.7113,"y":0.5156,"w":0.0479,"h":0.1289},"B26":{"x":0.7592,"y":0.5156,"w":0.0483,"h":0.1289},"C01":{"x":0.2392,"y":0.7424,"w":0.0525,"h":0.1124},"C02":{"x":0.2917,"y":0.7424,"w":0.0525,"h":0.1124},"C03":{"x":0.3442,"y":0.7424,"w":0.0492,"h":0.1124},"C04":{"x":0.3933,"y":0.7424,"w":0.0533,"h":0.1124},"C05":{"x":0.4467,"y":0.7424,"w":0.0517,"h":0.1124},"C06":{"x":0.4983,"y":0.7424,"w":0.055,"h":0.1124},"C07":{"x":0.5533,"y":0.7424,"w":0.0512,"h":0.1124},"C08":{"x":0.6046,"y":0.7424,"w":0.0517,"h":0.1124},"C09":{"x":0.6562,"y":0.7424,"w":0.0542,"h":0.1124},"C10":{"x":0.7104,"y":0.7424,"w":0.0488,"h":0.1124},"C11":{"x":0.2383,"y":0.8548,"w":0.0533,"h":0.1227},"C12":{"x":0.2917,"y":0.8548,"w":0.0525,"h":0.1227},"C13":{"x":0.3442,"y":0.8548,"w":0.0492,"h":0.1227},"C14":{"x":0.3933,"y":0.8548,"w":0.0533,"h":0.1227},"C15":{"x":0.4467,"y":0.8548,"w":0.0517,"h":0.1227},"C16":{"x":0.4983,"y":0.8548,"w":0.055,"h":0.1227},"C17":{"x":0.5533,"y":0.8548,"w":0.0512,"h":0.1227},"C18":{"x":0.6046,"y":0.8548,"w":0.0517,"h":0.1227},"C19":{"x":0.6562,"y":0.8548,"w":0.0542,"h":0.1227},"C20":{"x":0.7104,"y":0.8548,"w":0.0488,"h":0.1227}}
function layout(){return JSON.parse(JSON.stringify(PRESET))}
const ratio=1672/941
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
return {detect,boot,layout,classify,ratio}
})()
