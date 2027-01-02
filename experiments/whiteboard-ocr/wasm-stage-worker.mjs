// Dedicated single-model WASM realm. Only synthetic tensor parity fixtures.
import * as ort from './ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const load=async(name,kind='arrayBuffer')=>{
 const url=new URL(name,import.meta.url)
 check(url.origin===self.location.origin,'Remote asset forbidden')
 const res=await fetch(url,{cache:'no-store',redirect:'error'})
 check(res.ok,'Local asset missing: '+name)
 return res[kind]()
}
const decode=(data,dims,dict)=>{
 check(dims.length===3&&dims[0]===1&&dims[2]===dict.length,'CTC shape mismatch')
 let text='',previous=-1
 for(let t=0;t<dims[1];t++){
  let best=0
  for(let i=1;i<dict.length;i++)if(data[t*dict.length+i]>data[t*dict.length+best])best=i
  if(best!==0&&best!==previous)text+=dict[best]
  previous=best
 }
 return text
}
let used=false
self.onmessage=async({data:{model,meta,cases,dictionary,round,options}})=>{
 let session
 try{
  check(!used,'Worker may only serve one model stage')
  used=true
  check(['det','rec'].includes(model)&&cases.length===(model==='det'?2:3),'Unexpected fixture set')
  const url=new URL(meta.file,import.meta.url)
  check(url.origin===self.location.origin,'Remote model forbidden')
  session=await ort.InferenceSession.create(url.href,options)
  self.postMessage({type:'initialized'})
  const results=[]
  for(const c of cases){
   check(c.model===model,'Wrong model fixture')
   const input=new ort.Tensor('float32',new Float32Array(await load(c.input)),c.input_shape)
   let outputs
   try{
    const t=performance.now()
    outputs=await session.run({[meta.input]:input})
    const inferenceMs=performance.now()-t,actual=outputs[meta.output]
    const expected=new Float32Array(await load(c.output))
    check(JSON.stringify(actual.dims)===JSON.stringify(c.output_shape),'Output shape mismatch: '+c.name)
    check(expected.length===actual.data.length,'Output size mismatch')
    let maxAbs=0
    for(let i=0;i<expected.length;i++){
     const diff=Math.abs(actual.data[i]-expected[i])
     check(Number.isFinite(diff)&&diff<=.003+.003*Math.abs(expected[i]),'WASM numeric parity failed: '+c.name+' at '+i+' diff '+diff)
     maxAbs=Math.max(maxAbs,diff)
    }
    const text=model==='rec'?decode(actual.data,actual.dims,dictionary):null
    check(text===c.text,'CTC parity failed: '+c.name+' '+text)
    results.push({round,name:c.name,model,inferenceMs,maxAbs,text})
   }finally{input.dispose();for(const tensor of Object.values(outputs??{}))tensor.dispose()}
  }
  const releaseStart=performance.now()
  await session.release()
  session=null
  self.postMessage({type:'complete',results,releaseMs:performance.now()-releaseStart,
                    resources:performance.getEntriesByType('resource').map(r=>r.name)})
 }catch(error){
  if(session){try{await session.release()}catch{}}
  self.postMessage({type:'error',message:String(error?.stack??error)})
 }
}
