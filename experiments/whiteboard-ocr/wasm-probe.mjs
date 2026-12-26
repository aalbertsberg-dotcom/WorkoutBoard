// Synthetic tensor probe only. Never referenced by WorkSet's shipped UI.
import * as ort from './ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('./',location.href).href
const check=(ok,message)=>{if(!ok)throw Error(message)}
const load=async(name,kind='arrayBuffer')=>{
 const url=new URL(name,location.href)
 check(url.origin===location.origin,'Remote asset forbidden')
 const res=await fetch(url,{cache:'no-store'})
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
const status=document.querySelector('#status')
window.runOnnxProbe=async({repeats=5}={})=>{
 check(repeats>=1&&repeats<=10,'Invalid repeat count')
 const start=performance.now(),sessions={},results=[]
 const manifest=await load('manifest.json','json'),dictionary=await load('dictionary.json','json')
 const memory=()=>performance.memory?.usedJSHeapSize??null
 let peakJSHeap=memory()
 const sample=()=>{const v=memory();if(v!==null)peakJSHeap=Math.max(peakJSHeap??0,v)}
 try{
  for(const [key,m] of Object.entries(manifest.models)){
   const bytes=await load(m.file)
   sessions[key]=await ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'})
   sample()
  }
  const coldInitMs=performance.now()-start
  status.textContent='Running offline tensor parity'
  // Reuse one input and oracle at a time; dispose every tensor immediately.
  for(let round=0;round<repeats;round++)for(const c of manifest.cases){
   const m=manifest.models[c.model],input=new ort.Tensor('float32',new Float32Array(await load(c.input)),c.input_shape)
   let outputs
   try{
    const t=performance.now()
    outputs=await sessions[c.model].run({[m.input]:input})
    const inferenceMs=performance.now()-t,actual=outputs[m.output]
    const expected=new Float32Array(await load(c.output))
    check(JSON.stringify(actual.dims)===JSON.stringify(c.output_shape),'Output shape mismatch: '+c.name)
    check(expected.length===actual.data.length,'Output size mismatch')
    let maxAbs=0
    for(let i=0;i<expected.length;i++){
     const diff=Math.abs(actual.data[i]-expected[i])
     check(Number.isFinite(diff)&&diff<=.003+.003*Math.abs(expected[i]),'WASM numeric parity failed: '+c.name+' at '+i+' diff '+diff)
     maxAbs=Math.max(maxAbs,diff)
    }
    const text=c.model==='rec'?decode(actual.data,actual.dims,dictionary):null
    check(text===c.text,'CTC parity failed: '+c.name+' '+text)
    results.push({round,name:c.name,model:c.model,inferenceMs,maxAbs,text})
    sample()
   }finally{input.dispose();for(const tensor of Object.values(outputs??{}))tensor.dispose()}
  }
  status.textContent='Passed tensor parity'
  return {passed:true,coldInitMs,results,peakJSHeapBytes:peakJSHeap,
          jsHeapExcludesWasm:true,scope:manifest.scope,userAgent:navigator.userAgent,
          resources:performance.getEntriesByType('resource').map(r=>r.name)}
 }finally{for(const session of Object.values(sessions))await session.release()}
}
status.textContent='Ready'
