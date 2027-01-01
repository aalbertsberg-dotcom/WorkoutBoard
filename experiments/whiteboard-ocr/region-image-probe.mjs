// Full selected-region WASM validation, independent of tensor parity probe.
import {arrange} from './region-pixels.mjs'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const load=async(name,type='json')=>{
 const url=new URL(name,import.meta.url)
 check(url.origin===location.origin,'Remote fixture forbidden')
 const res=await fetch(url,{cache:'no-store',redirect:'error'})
 check(res.ok,'Fixture unavailable '+name)
 return res[type]()
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const area=q=>Math.abs(q.reduce((s,p,i)=>s+p[0]*q[(i+1)%q.length][1]-p[1]*q[(i+1)%q.length][0],0))/2
function iou(a,b){
 let p=a
 for(let i=0;i<b.length;i++){
  const u=b[i],v=b[(i+1)%b.length],out=[]
  for(let j=0;j<p.length;j++){
   const x=p[j],y=p[(j+1)%p.length],d=cross(u,v,x),e=cross(u,v,y)
   if(d>=0)out.push(x)
   if((d>=0)!==(e>=0)){const t=d/(d-e);out.push([x[0]+t*(y[0]-x[0]),x[1]+t*(y[1]-x[1])])}
  }
  p=out;if(!p.length)break
 }
 const overlap=p.length?area(p):0
 return overlap/(area(a)+area(b)-overlap)
}
function verifyBoxes(actual,expected){
 check(actual.length===expected.length,'Incorrect detector count')
 const available=new Set(expected.map((_,i)=>i)),overlaps=[]
 for(const box of actual){
  const choices=[...available].map(i=>[iou(box.quad,expected[i]),i]).sort((a,b)=>b[0]-a[0])
  check(choices[0]?.[0]>=.75,'Native DB geometry mismatch '+JSON.stringify(choices[0]))
  overlaps.push(choices[0][0]);available.delete(choices[0][1])
 }
 return Math.min(...overlaps)
}
export async function runRegionImages({repeats=5,signal,onStageInitialized}={}){
 check(repeats===5,'Expected five complete selected-region scans')
 const start=performance.now(),manifest=await load('manifest.json'),dict=await load('dictionary.json')
 const {fixtures,mode,params}=await load('region-fixtures.json')
 const metadataInitMs=performance.now()-start
 check(fixtures.length===2,'Missing independent fixtures')
 const cycles=[],results=[],resources=[],phases=[],imageResults=[]
 const status=document.querySelector('#status')
 const checkpoint=()=>{if(signal?.aborted)throw new DOMException('Scan cancelled','AbortError')}
 async function stage(model,im,round,boxes){
  checkpoint()
  const meta=manifest.models[model],t=performance.now()
  phases.push({phase:'before-init',round,model,at:Date.now()})
  const worker=new Worker(new URL('./region-image-worker.mjs',import.meta.url),{type:'module'})
  let timer,abort,initMs,report,releaseMs
  try{
   report=await new Promise((resolve,reject)=>{
    abort=()=>reject(new DOMException('Scan cancelled','AbortError'))
    signal?.addEventListener('abort',abort,{once:true})
    if(signal?.aborted){abort();return}
    timer=setTimeout(()=>reject(Error('Image worker timeout')),60000)
    worker.onerror=e=>reject(Error('Image worker failed: '+e.message))
    worker.onmessageerror=()=>reject(Error('Image worker message error'))
    worker.onmessage=({data:m})=>{
     if(m.type==='initialized'){
      if(initMs!==undefined){reject(Error('Duplicate init'));return}
      initMs=performance.now()-t
      phases.push({phase:'after-init',round,model,at:Date.now()})
      try{onStageInitialized?.(model,round)}catch(error){reject(error)}
     }else if(m.type==='complete'){
      if(initMs===undefined)reject(Error('Missing initialization'))
      else resolve(m)
     }else if(m.type==='error')reject(Error(m.message))
     else reject(Error('Unknown image worker message'))
    }
    // Only input pixels, pinned model configuration and detected boxes are sent.
    // No reference transcript or reference geometry is supplied to inference.
    worker.postMessage({model,meta,im,mode,params,boxes,dictionary:dict})
   })
   resources.push(...report.resources)
  }finally{
   clearTimeout(timer);signal?.removeEventListener('abort',abort)
   const r=performance.now();worker.terminate()
   await new Promise(resolve=>setTimeout(resolve,250))
   releaseMs=(report?.releaseMs??0)+performance.now()-r
   phases.push({phase:'after-terminate',round,model,at:Date.now()})
  }
  checkpoint()
  return {report,stage:{model,initMs,releaseMs}}
 }
 for(let round=0;round<repeats;round++){
  checkpoint()
  const f=fixtures[round%fixtures.length],cycleStart=performance.now()
  status.textContent='Scanning '+f.name
  const im={width:f.width,height:f.height,rgb:new Uint8Array(await load(f.rgb,'arrayBuffer'))}
  const det=await stage('det',im,round)
  const minIoU=verifyBoxes(det.report.boxes,f.native_boxes)
  const rec=await stage('rec',im,round,det.report.boxes)
  const text=arrange(rec.report.lines)
  check(text.toUpperCase()===f.reference.toUpperCase(),'Whole-region transcript mismatch: '+text)
  const num=s=>s.match(/\d+(?:[.,]\d+)?/g)??[]
  check(JSON.stringify(num(text))===JSON.stringify(num(f.reference)),'Numeric sequence mismatch')
  results.push({round,name:f.name,model:'det',inferenceMs:det.report.inferenceMs},
    ...rec.report.lines.map((l,i)=>({round,name:f.name+'-line-'+i,model:'rec',inferenceMs:l.inferenceMs,text:l.text})))
  const stages=[det.stage,rec.stage]
  cycles.push({round,stages,initMs:stages.reduce((n,s)=>n+s.initMs,0),elapsedMs:performance.now()-cycleStart})
  imageResults.push({name:f.name,text,reference:f.reference,minIoU,lines:rec.report.lines.length,exactNumericSequence:true,exactText:true})
 }
 status.textContent='Passed selected-region image validation'
 return {passed:true,coldInitMs:metadataInitMs+cycles[0].initMs,results,cycles,metadataInitMs,
  sessionPolicy:'worker-region-images',phases,workerStages:cycles.length*2,imageResults,
  scope:'synthetic printed RGB selected regions, not handwriting accuracy',userAgent:navigator.userAgent,
  resources:[...resources,...performance.getEntriesByType('resource').map(r=>r.name)]}
}


// Cancel a live initialized detector and then a live initialized recognizer.
// Each cancellation rejects the entire scan and terminates its active worker;
// a subsequent independent five-scan run must still pass. No mock workers.
export async function runRegionImagesWithCancellation(){
 const started=performance.now(),cancellations=[]
 for(const target of ['det','rec']){
  const controller=new AbortController()
  let reached=false,abortAt
  try{
   await runRegionImages({signal:controller.signal,onStageInitialized(model,round){
    if(round===0&&model===target){
     reached=true;abortAt=performance.now();controller.abort()
    }
   }})
   throw Error('Cancelled scan returned a result')
  }catch(error){
   if(!reached||error?.name!=='AbortError')throw error
   cancellations.push({model:target,discarded:true,abortMs:performance.now()-abortAt})
  }
 }
 const report=await runRegionImages()
 return {...report,sessionPolicy:'worker-region-images-cancel',
  cancellations,workerStages:report.workerStages+3,totalElapsedMs:performance.now()-started}
}
