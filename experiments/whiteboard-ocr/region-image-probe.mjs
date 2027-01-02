// Full selected-region WASM validation, independent of tensor parity probe.
import {arrange} from './region-pixels.mjs'
import {extractSelectedRegions} from './region-review.mjs'
import {detectEnclosedMarks,annotationReading} from './region-annotations.mjs'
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
export async function runRegionImages({repeats=5,signal,onStageInitialized,reviewMode=false,multiMode=false,annotationMode=false}={}){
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
      try{
       onStageInitialized?.(model,round)
       if(!signal?.aborted)worker.postMessage({type:'start'})
      }catch(error){reject(error)}
     }else if(m.type==='complete'){
      if(initMs===undefined)reject(Error('Missing initialization'))
      else resolve(m)
     }else if(m.type==='error')reject(Error(m.message))
     else reject(Error('Unknown image worker message'))
    }
    // Only input pixels, pinned model configuration and detected boxes are sent.
    // No reference transcript or reference geometry is supplied to inference.
    worker.postMessage({model,meta,im,mode,params,boxes,dictionary:dict,cropMode:reviewMode?'review':'axis',waitForStart:true})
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
 if(multiMode||annotationMode){
  const fixture=await load('multi-region-fixture.json')
  const board={width:fixture.width,height:fixture.height,rgb:new Uint8Array(await load(fixture.rgb,'arrayBuffer'))}
  // Only the explicitly chosen rectangles and pixels enter inference.
  const selections=fixture.regions.filter(r=>!annotationMode||r.kind==='column').map(({id,x0,y0,x1,y1})=>({id,x0,y0,x1,y1}))
  for(let round=0;round<repeats;round++){
   const cycleStart=performance.now(),stages=[],regions=[]
   let annotationProposal,annotationDetectionMs
   if(annotationMode){
    const t=performance.now()
    const found=detectEnclosedMarks(board)
    annotationDetectionMs=performance.now()-t
    check(found.requiresReview&&found.proposals.length===1&&!found.reason,'Expected one enclosed mark in synthetic board')
    annotationProposal=found.proposals[0]
   }
   const selected=extractSelectedRegions(board,annotationMode?[...selections,{...annotationProposal,id:'result'}]:selections)
   check(selected.length===3,'Missing selected regions')
   for(const im of selected){
    checkpoint()
    const expected=fixture.regions.find(r=>r.id===im.id)
    let boxes,minIoU=null
    if(expected.kind==='column'){
     const det=await stage('det',im,round)
     minIoU=verifyBoxes(det.report.boxes,expected.native_boxes)
     boxes=det.report.boxes;stages.push(det.stage)
     results.push({round,name:im.id,model:'det',inferenceMs:det.report.inferenceMs})
    }else{
     // Explicit manual annotation selection: bypass DB detection only for
     // the selected glyph. Keep raw CTC output; never infer a missing result.
     boxes=[{quad:[[0,0],[im.width-1,0],[im.width-1,im.height-1],[0,im.height-1]],detector_confidence:null}]
    }
    const rec=await stage('rec',im,round,boxes)
    stages.push(rec.stage)
    const text=arrange(rec.report.lines)
    check(text.toUpperCase()===expected.reference.toUpperCase(),'Selected region transcript mismatch: '+im.id+' '+text)
    check(JSON.stringify(text.match(/\d+(?:[.,]\d+)?/g)??[])===JSON.stringify(expected.reference.match(/\d+(?:[.,]\d+)?/g)??[]),'Selected region numeric mismatch')
    results.push(...rec.report.lines.map((l,i)=>({round,name:im.id+'-line-'+i,model:'rec',inferenceMs:l.inferenceMs,text:l.text})))
    const annotation=annotationMode&&expected.kind==='annotation'?annotationReading(annotationProposal,rec.report.lines[0]):null
    regions.push({id:im.id,kind:expected.kind,text,reference:expected.reference,minIoU,lines:rec.report.lines.length,requiresReview:true,...(annotation?{annotation}:{})})
   }
   cycles.push({round,stages,initMs:stages.reduce((n,s)=>n+s.initMs,0),elapsedMs:performance.now()-cycleStart})
   imageResults.push({round,regions,exactText:true,exactNumericSequence:true,requiresReview:true,...(annotationMode?{annotationDetectionMs}:{})})
  }
  status.textContent='Passed explicit column and annotation selection'
  return {passed:true,coldInitMs:metadataInitMs+cycles[0].initMs,results,cycles,metadataInitMs,
   sessionPolicy:annotationMode?'worker-region-annotations':'worker-region-multi',phases,workerStages:cycles.reduce((n,c)=>n+c.stages.length,0),imageResults,
   scope:annotationMode?'synthetic printed board with automatic closed-outline proposal and raw isolated recognition; not handwriting accuracy':'synthetic printed board with explicit column and isolated glyph selections; not automatic annotation recovery',
   userAgent:navigator.userAgent,resources:[...resources,...performance.getEntriesByType('resource').map(r=>r.name)]}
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
  if(reviewMode){
   check(det.report.layout?.requiresConfirmation===true,'Layout not explicitly confirmed')
   const assigned=[...det.report.layout.columns.flatMap(c=>c.indices),...det.report.layout.unassigned].sort((a,b)=>a-b)
   check(JSON.stringify(assigned)===JSON.stringify(det.report.boxes.map((_,i)=>i)),'Layout lost or duplicated a detected box')
   for(const [i,l] of rec.report.lines.entries()){
    check(l.review?.requiresReview===true&&l.review.axis.text===l.text&&typeof l.review.rectified.text==='string','Raw review reading lost')
    check(Array.isArray(l.annotationHints)&&Array.isArray(l.review.reasons),'Review metadata missing')
    results.push({round,name:f.name+'-alternate-'+i,model:'rec',inferenceMs:l.alternateInferenceMs,text:l.review.rectified.text})
   }
   const alternateText=arrange(rec.report.lines.map(l=>({...l,text:l.review.rectified.text})))
   check(alternateText.toUpperCase()===f.reference.toUpperCase(),'Synthetic alternate transcript mismatch: '+alternateText)
  }
  const stages=[det.stage,rec.stage]
  cycles.push({round,stages,initMs:stages.reduce((n,s)=>n+s.initMs,0),elapsedMs:performance.now()-cycleStart})
  imageResults.push({name:f.name,text,reference:f.reference,minIoU,lines:rec.report.lines.length,exactNumericSequence:true,exactText:true,...(reviewMode?{reviewedLines:rec.report.lines.length,allRequireReview:rec.report.lines.every(l=>l.review.requiresReview),layout:det.report.layout}: {})})
 }
 status.textContent='Passed selected-region image validation'
 return {passed:true,coldInitMs:metadataInitMs+cycles[0].initMs,results,cycles,metadataInitMs,
  sessionPolicy:reviewMode?'worker-region-review':'worker-region-images',phases,workerStages:cycles.length*2,imageResults,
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


// Exercise the actual local review interface with the same public fixtures.
export async function runRegionPrototype(){
 const {mountReviewPrototype}=await import('./region-prototype-ui.mjs')
 const {fixtures}=await load('region-fixtures.json')
 const cycles=[],results=[],imageResults=[],resources=[]
 let coldInitMs=0
 for(let round=0;round<5;round++){
  const t=performance.now(),f=fixtures[round%fixtures.length],root=document.createElement('div')
  document.body.append(root)
  let ui
  try{
   ui=mountReviewPrototype(root)
   ui.loadRaster({width:f.width,height:f.height,rgb:new Uint8Array(await load(f.rgb,'arrayBuffer'))})
   await ui.run()
   const report=ui.getReport()
   check(report?.regions?.length===1&&report.requiresReview,'Prototype scan did not finish')
   const r=report.regions[0],minIoU=verifyBoxes(r.lines,f.native_boxes)
   check(r.text.toUpperCase()===f.reference.toUpperCase()&&r.alternate.toUpperCase()===f.reference.toUpperCase(),'Prototype OCR mismatch')
   const previewButton=[...root.querySelectorAll('button')].find(b=>b.textContent==='Preview reviewed text')
   const confirmation=root.querySelector('input[type=checkbox]'),editor=root.querySelector('textarea')
   check(previewButton?.disabled&&confirmation&&!confirmation.checked&&editor&&!ui.getPreview(),'Unreviewed preview enabled')
   confirmation.click()
   check(!previewButton.disabled&&ui.getPreview()?.workoutText===r.text,'Explicit review did not enable preview')
   editor.value=r.text+'\nNOTE';editor.dispatchEvent(new Event('input',{bubbles:true}))
   check(previewButton.disabled&&!confirmation.checked&&!ui.getPreview(),'Editing retained review')
   editor.value=r.text;editor.dispatchEvent(new Event('input',{bubbles:true}));confirmation.click();previewButton.click()
   check(ui.getPreview()?.workoutText===r.text&&ui.getPreview()?.localPreviewOnly,'Reviewed preview mismatch')
   results.push({round,name:f.name,model:'det',inferenceMs:r.detInferenceMs})
   for(const [i,l] of r.lines.entries()){
    check(l.review.requiresReview&&l.review.axis.text===l.text,'Raw line review lost')
    results.push({round,name:f.name+'-line-'+i,model:'rec',inferenceMs:l.inferenceMs,text:l.text},
     {round,name:f.name+'-alternate-'+i,model:'rec',inferenceMs:l.alternateInferenceMs,text:l.review.rectified.text})
   }
   const initMs=report.stages.reduce((n,s)=>n+s.initMs,0)
   if(round===0)coldInitMs=performance.now()-t
   cycles.push({round,stages:report.stages,initMs,elapsedMs:performance.now()-t})
   resources.push(...report.resources)
   imageResults.push({name:f.name,text:r.text,reference:f.reference,minIoU,lines:r.lines.length,exactText:true,exactNumericSequence:true,reviewedLines:r.lines.length,allRequireReview:true,layout:r.layout,editResetsReview:true,localPreviewOnly:true})
  }finally{
   const canvas=root.querySelector('canvas')
   try{
    ui?.dispose()
    if(ui)check(canvas?.width===0&&canvas?.height===0&&!ui.getReport()&&!ui.getState()&&root.childNodes.length===0,'Review screen retained resources after close')
   }finally{root.remove()}
  }
 }
 return {passed:true,sessionPolicy:'worker-region-prototype',coldInitMs,results,cycles,workerStages:10,imageResults,
  scope:'actual local prototype UI with printed public fixtures, not real-photo or production acceptance',userAgent:navigator.userAgent,
  resources:[...resources,...performance.getEntriesByType('resource').map(r=>r.name)]}
}
