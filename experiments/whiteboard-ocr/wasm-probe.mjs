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
// Termination discards the entire model/WASM realm, not just the ORT session.
// Parent retains only small result metadata, never model buffers or tensors.
async function workerProbe(repeats,policy){
 const start=performance.now(),results=[],cycles=[],phases=[],modelLoads=[],resources=[]
 const options={executionProviders:['wasm'],graphOptimizationLevel:'all'}
 const manifest=await load('manifest.json','json'),dictionary=await load('dictionary.json','json')
 const metadataInitMs=performance.now()-start
 const memory=()=>performance.memory?.usedJSHeapSize??null
 let peakJSHeap=memory()
 const sample=()=>{const v=memory();if(v!==null)peakJSHeap=Math.max(peakJSHeap??0,v)}
 const mark=(phase,round,model)=>phases.push({at:Date.now(),phase,round,model,jsHeapBytes:memory()})
 status.textContent='Running isolated single-model worker parity'
 for(let round=0;round<repeats;round++){
  const cycleStart=performance.now(),stages=[]
  for(const model of ['det','rec']){
   const meta=manifest.models[model],t=performance.now()
   mark('before-init',round,model)
   const worker=new Worker(new URL('./wasm-stage-worker.mjs',location.href),{type:'module'})
   let initMs, timer, initialized=false
   try{
    const report=await new Promise((resolve,reject)=>{
     timer=setTimeout(()=>reject(Error('Worker stage timeout: '+model)),60000)
     worker.onerror=e=>reject(Error('Worker failed: '+e.message))
     worker.onmessageerror=()=>reject(Error('Worker message decode failure'))
     worker.onmessage=({data:m})=>{
      if(m.type==='initialized'){
       if(initialized){reject(Error('Duplicate initialization'));return}
       initialized=true;initMs=performance.now()-t
       mark('after-init',round,model);sample()
      }else if(m.type==='complete'){
       if(!initialized){reject(Error('Worker completed before init'));return}
       resolve(m)
      }else if(m.type==='error')reject(Error(m.message))
      else reject(Error('Unknown worker message'))
     }
     worker.postMessage({model,meta,cases:manifest.cases.filter(c=>c.model===model),dictionary,round,options})
    })
    check(report.results.length===(model==='det'?2:3),'Missing worker parity fixtures')
    results.push(...report.results)
    resources.push(...report.resources)
    modelLoads.push({round,model,source:'url',bytes:meta.bytes,at:Date.now()})
    stages.push({model,initMs,releaseMs:report.releaseMs})
    sample()
   }finally{
    clearTimeout(timer)
    mark('before-terminate',round,model)
    const release=performance.now()
    worker.terminate()
    // Yield the event loop for realm teardown, without forced GC or resetting
    // the browser/process memory baseline. This time is included in the cycle.
    await new Promise(resolve=>setTimeout(resolve,250))
    if(stages.at(-1)?.model===model)stages.at(-1).releaseMs+=performance.now()-release
    mark('after-terminate',round,model);sample()
   }
  }
  cycles.push({round,stages,initMs:stages.reduce((n,s)=>n+s.initMs,0),elapsedMs:performance.now()-cycleStart})
 }
 status.textContent='Passed worker tensor parity'
 return {passed:true,coldInitMs:metadataInitMs+cycles[0].initMs,results,cycles,metadataInitMs,
         sessionPolicy:policy,sessionOptions:options,modelSource:'url',modelLoads,phases,
         peakJSHeapBytes:peakJSHeap,jsHeapExcludesWasm:true,scope:manifest.scope,userAgent:navigator.userAgent,
         workerStages:cycles.length*2,
         resources:[...resources,...performance.getEntriesByType('resource').map(r=>r.name)]}
}
window.runOnnxProbe=async({repeats=5,policy='staged-per-scan'}={})=>{
 check(repeats>=1&&repeats<=10,'Invalid repeat count')
 if(policy==='worker-staged-url')return workerProbe(repeats,policy)
 if(policy==='worker-region-images'){const {runRegionImages}=await import('./region-image-probe.mjs');return runRegionImages({repeats})}
 if(policy==='worker-region-review'){const {runRegionImages}=await import('./region-image-probe.mjs');return runRegionImages({repeats,reviewMode:true})}
 if(policy==='worker-region-multi'){const {runRegionImages}=await import('./region-image-probe.mjs');return runRegionImages({repeats,multiMode:true})}
 if(policy==='worker-region-annotations'){const {runRegionImages}=await import('./region-image-probe.mjs');return runRegionImages({repeats,annotationMode:true})}
 if(policy==='worker-region-prototype'){const {runRegionPrototype}=await import('./region-image-probe.mjs');return runRegionPrototype()}
 if(policy==='worker-region-images-cancel'){const {runRegionImagesWithCancellation}=await import('./region-image-probe.mjs');return runRegionImagesWithCancellation()}
 check(['staged-per-scan','resident','resident-no-arena','resident-no-pattern','resident-basic-graph','resident-url-model','resident-combined'].includes(policy),'Unknown policy')
 const start=performance.now(),results=[],cycles=[],phases=[],resident={}
 const mark=(phase,round,model)=>phases.push({at:Date.now(),phase,round,model,jsHeapBytes:memory()})
 const isResident=policy.startsWith('resident')
 const combined=policy==='resident-combined'
 const modelSource=policy==='resident-url-model'||combined?'url':'bytes'
 const options={executionProviders:['wasm'],graphOptimizationLevel:policy==='resident-basic-graph'||combined?'basic':'all',
  ...(policy==='resident-no-arena'||combined?{enableCpuMemArena:false}:{}),
  ...(policy==='resident-no-pattern'||combined?{enableMemPattern:false}:{})}
 const modelLoads=[]
 const manifest=await load('manifest.json','json'),dictionary=await load('dictionary.json','json')
 const memory=()=>performance.memory?.usedJSHeapSize??null
 let peakJSHeap=memory()
 const sample=()=>{const v=memory();if(v!==null)peakJSHeap=Math.max(peakJSHeap??0,v)}
 const metadataInitMs=performance.now()-start
 // Resident variants change one option at a time; combined is exploratory.
 // Android retains the staged lifecycle. No fixture, tolerance or count changes.
 status.textContent='Running offline tensor parity'
 try{
 for(let round=0;round<repeats;round++){
  const cycleStart=performance.now(),stages=[]
  for(const key of ['det','rec']){
   const m=manifest.models[key],initStart=performance.now()
   let session
   try{
    mark('before-init',round,key)
    session=resident[key]
    if(!session){
     const url=new URL(m.file,location.href)
     check(url.origin===location.origin,'Remote model forbidden')
     let payload=modelSource==='url'?url.href:await load(m.file)
     modelLoads.push({round,model:key,source:modelSource,bytes:modelSource==='bytes'?payload.byteLength:m.bytes,at:Date.now()})
     try{session=await ort.InferenceSession.create(payload,options)}finally{payload=null}
     if(isResident)resident[key]=session
    }
    mark('after-init',round,key)
    const initMs=performance.now()-initStart
    sample()
    const stage={model:key,initMs,releaseMs:null}
    stages.push(stage)
    // Preserve every original fixture, shape, tolerance and decoded text.
    for(const c of manifest.cases.filter(c=>c.model===key)){
   const input=new ort.Tensor('float32',new Float32Array(await load(c.input)),c.input_shape)
   let outputs
   try{
    const t=performance.now()
    outputs=await session.run({[m.input]:input})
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
   }finally{
    if(session&&!isResident){
     mark('before-release',round,key)
     const t=performance.now()
     await session.release()
     stages.at(-1).releaseMs=performance.now()-t
     mark('after-release',round,key)
     sample()
    }else if(session){stages.at(-1).releaseMs=0;mark('retained',round,key)}
   }
  }
  cycles.push({round,stages,initMs:stages.reduce((n,s)=>n+s.initMs,0),elapsedMs:performance.now()-cycleStart})
 }
 }finally{
  for(const [key,session] of Object.entries(resident)){mark('before-final-release',repeats,key);await session.release();delete resident[key];mark('after-final-release',repeats,key)}
 }
 const coldInitMs=metadataInitMs+cycles[0].initMs
 status.textContent='Passed tensor parity'
 return {passed:true,coldInitMs,results,cycles,metadataInitMs,sessionPolicy:policy,sessionOptions:options,modelSource,modelLoads,phases,
         peakJSHeapBytes:peakJSHeap,jsHeapExcludesWasm:true,scope:manifest.scope,userAgent:navigator.userAgent,
         resources:performance.getEntriesByType('resource').map(r=>r.name)}
}
status.textContent='Ready'
