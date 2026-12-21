importScripts('ai/ort.wasm.min.js','vision.js')
self.onmessage=async({data})=>{
 try{const boxes=await Vision.detect(data);self.postMessage({boxes})}
 catch(e){self.postMessage({error:String(e).slice(0,300)})}
 finally{data.close()}
}
