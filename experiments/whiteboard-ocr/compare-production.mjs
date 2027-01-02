// Offline diagnostic only. Each engine sees the same complete selected region.
import {recognizeProduction,recognizeBoundedFallback,createWhiteboardScanAdapter} from './production-scan.mjs'
import {recognizeCandidate} from './candidate-scan-entry.mjs'
import {scanSelectedBoard,fullRegion} from './paddle/region-scan-service.mjs'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const norm=s=>s.normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ')
const numbers=s=>s.match(/\d+(?:[.,]\d+)?/g)??[]
export function distance(a,b){
 let row=Array.from({length:b.length+1},(_,i)=>i)
 for(let i=0;i<a.length;i++){
  const next=[i+1]
  for(let j=0;j<b.length;j++)next.push(Math.min(row[j+1]+1,next[j]+1,row[j]+Number(a[i]!==b[j])))
  row=next
 }
 return row[b.length]
}
export function score(reference,text){
 const a=norm(reference),b=norm(text),na=numbers(a),nb=numbers(b),wa=a?a.split(' '):[],wb=b?b.split(' '):[]
 return {chars:[...a].length,char_edits:distance([...a],[...b]),words:wa.length,word_edits:distance(wa,wb),
  numbers:na.length,number_edits:distance(na,nb),exact_numeric_sequence:JSON.stringify(na)===JSON.stringify(nb)}
}
export function summarize(rows){
 const keys=['chars','char_edits','words','word_edits','numbers','number_edits']
 const totals=Object.fromEntries(keys.map(k=>[k,rows.reduce((n,r)=>n+r.metrics[k],0)]))
 return {...totals,samples:rows.length,completed:rows.filter(r=>r.completed).length,failed:rows.filter(r=>!r.completed).length,
  exact_numeric_sequences:rows.filter(r=>r.completed&&r.metrics.exact_numeric_sequence).length,
  CER:totals.char_edits/Math.max(1,totals.chars),WER:totals.word_edits/Math.max(1,totals.words),
  numeric_error_rate:totals.number_edits/Math.max(1,totals.numbers),
  total_seconds:rows.reduce((n,r)=>n+r.seconds,0)}
}
const asset=async(name,type,signal)=>{
 const url=new URL(name,location.href);check(url.origin===location.origin,'Remote comparison asset prohibited')
 const res=await fetch(url,{signal,cache:'no-store',redirect:'error'});check(res.ok,'Missing local asset '+name)
 return res[type]()
}
async function rasterFile(im){
 const canvas=document.createElement('canvas');canvas.width=im.width;canvas.height=im.height
 try{
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(im.width,im.height)
  for(let i=0;i<im.width*im.height;i++){data.data[i*4]=im.rgb[i*3];data.data[i*4+1]=im.rgb[i*3+1];data.data[i*4+2]=im.rgb[i*3+2];data.data[i*4+3]=255}
  ctx.putImageData(data,0,0)
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed')),'image/png'))
  return new File([blob],'selected-region.png',{type:'image/png'})
 }finally{canvas.width=canvas.height=0}
}
export async function compareCorpus({manifest='paddle/region-fixtures.json',synthetic=true,signal,onStatus=()=>{}}={}){
 const spec=await asset(manifest,'json',signal),fixtures=spec.fixtures
 check(Array.isArray(fixtures)&&fixtures.length>0&&fixtures.length<=40,'Invalid corpus size')
 const rows=[]
 for(const f of fixtures){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError')
  check(typeof f.reference==='string'&&f.reference.trim()&&typeof f.name==='string'&&Number.isInteger(f.width)&&Number.isInteger(f.height)&&Math.min(f.width,f.height)>0&&Math.max(f.width,f.height)<=2200,'Invalid reference region')
  const rgb=new Uint8Array(await asset((synthetic?'paddle/':'')+f.rgb,'arrayBuffer',signal))
  check(rgb.length===f.width*f.height*3,'RGB size mismatch')
  const im={width:f.width,height:f.height,rgb},file=await rasterFile(im)
  for(const mode of ['normal','enhanced','paddle']){
   if(signal?.aborted)throw new DOMException('Cancelled','AbortError')
   onStatus(f.name+' / '+mode)
   const start=performance.now()
   let raw,alternate=null,completed=false,error=null,method=null,requiresReview=null,stages=null
   try{
    if(mode==='paddle'){
     const report=await scanSelectedBoard(im,[fullRegion(im)],{signal})
     const region=report.regions[0]
     raw=region.text;alternate=region.alternate;method='axis-with-rectified-review';requiresReview=report.requiresReview;stages=report.stages
    }else{
     const report=await recognizeProduction(file,{native:false,enhanced:mode==='enhanced',signal})
     raw=report.text;alternate=report.alternate?.text??null;method=report.method;requiresReview=report.requiresReview
    }
    completed=true
   }catch(e){if(signal?.aborted)throw e;error=String(e?.message??e);raw=''}
   const seconds=(performance.now()-start)/1000
   const add=(engine,text)=>rows.push({sample:f.name,engine,text,reference:f.reference,completed,error,method,requiresReview,seconds,metrics:score(f.reference,text),stages})
   add(mode==='paddle'?'paddle-axis':mode,raw)
   if(mode==='paddle')add('paddle-rectified',alternate??'')
   // Stagger cold scans; no retained sessions or forced GC.
   await new Promise(resolve=>setTimeout(resolve,300))
  }
 }
 const engines=['normal','enhanced','paddle-axis','paddle-rectified']
 return {scope:synthetic?'public printed fixtures':'private selected-region development corpus',
  timingNote:'Paddle axis and rectified are from one dual-reading scan; their elapsed time is shared, not additive.',
  rows,summary:Object.fromEntries(engines.map(engine=>[engine,summarize(rows.filter(r=>r.engine===engine))]))}
}


// Actual candidate and actual legacy fallback through the studio contract.
export async function runAdapterIntegration(){
 const {fixtures}=await asset('paddle/region-fixtures.json','json')
 const f=fixtures[0],rgb=new Uint8Array(await asset('paddle/'+f.rgb,'arrayBuffer'))
 const file=await rasterFile({width:f.width,height:f.height,rgb})
 let legacyCalls=0,candidateLoads=0
 const legacy=(...args)=>{legacyCalls++;return recognizeProduction(...args)}
 const scan=createWhiteboardScanAdapter({legacy,enableCandidate:true,loadCandidate:async()=>{candidateLoads++;return recognizeCandidate}})
 const actual=await scan(file,{enhanced:true,native:false})
 check(actual.method==='paddle-axis-review'&&actual.requiresReview&&!actual.fallback,'Candidate not returned as explicit suggestion')
 check(score(f.reference,actual.text).char_edits===0,'Candidate transcript mismatch')
 check(candidateLoads===1&&legacyCalls===0,'Unexpected fallback or load')
 const phases=[]
 const fallback=createWhiteboardScanAdapter({legacy,enableCandidate:true,loadCandidate:async()=>{throw Error('Simulated unavailable candidate assets')}})
 const backup=await fallback(file,{enhanced:true,native:false,onPhase:p=>phases.push(p)})
 check(backup.fallback===true&&backup.requiresReview&&legacyCalls===1,'Fallback not preserved')
 check(phases[0]==='Using existing OCR fallback'&&score(f.reference,backup.text).char_edits===0,'Fallback text or phase mismatch')
 const abort=new AbortController();abort.abort()
 let cancelled=false
 try{await scan(file,{enhanced:true,signal:abort.signal})}catch(e){cancelled=/cancel/i.test(e.message)}
 check(cancelled&&candidateLoads===1&&legacyCalls===1,'Cancelled scan loaded an engine')
 return {passed:true,candidateMethod:actual.method,candidateRequiresReview:true,fallbackRequiresReview:true,legacyCalls,candidateLoads,cancelled}
}


// Installed Android integration: actual image-file adapter, actual default
// native legacy transport, and repeated sequential engine lifecycle.
export async function runNativeAdapterIntegration({repeats=5}={}){
 check(repeats===5&&location.origin==='https://localhost','Installed Android probe only')
 const started=performance.now(),{fixtures}=await asset('paddle/region-fixtures.json','json')
 const cycles=[],results=[],imageResults=[],resources=[],phaseTimeline=[]
 let coldInitMs=0,legacyCalls=0,candidateLoads=0
 const legacy=(...args)=>{legacyCalls++;return recognizeBoundedFallback(...args)}
 const scan=createWhiteboardScanAdapter({legacy,enableCandidate:true,loadCandidate:async()=>{candidateLoads++;return recognizeCandidate}})
 const fallback=createWhiteboardScanAdapter({legacy,enableCandidate:true,loadCandidate:async()=>{throw Error('Simulated unavailable candidate assets')}})
 for(let round=0;round<repeats;round++){
  const t=performance.now(),f=fixtures[round%fixtures.length]
  const file=await rasterFile({width:f.width,height:f.height,rgb:new Uint8Array(await asset('paddle/'+f.rgb,'arrayBuffer'))})
  let diagnostic
  const mark=(engine,phase)=>phaseTimeline.push({round,engine,phase,at:Date.now()})
  mark('candidate','start')
  const actual=await scan(file,{enhanced:true,onPhase:p=>mark('candidate',p),onDiagnostic:r=>{diagnostic=r}})
  mark('candidate','complete')
  check(actual.method==='paddle-axis-review'&&actual.requiresReview&&!actual.fallback&&diagnostic?.requiresReview,'Candidate did not return review suggestion')
  check(score(f.reference,actual.text).char_edits===0,'Candidate transcript mismatch')
  const r=diagnostic.regions[0]
  check(r.lines.length===3&&score(f.reference,r.alternate).char_edits===0,'Candidate alternate mismatch')
  check(legacyCalls===round&&candidateLoads===round+1,'Unexpected candidate fallback')
  const initMs=diagnostic.stages.reduce((n,s)=>n+s.initMs,0)
  if(round===0)coldInitMs=performance.now()-started
  results.push({round,name:f.name,model:'det',inferenceMs:r.detInferenceMs})
  for(const [i,l] of r.lines.entries()){
   check(l.review.requiresReview,'Missing mandatory line review')
   results.push({round,name:f.name+'-line-'+i,model:'rec',inferenceMs:l.inferenceMs,text:l.text},
    {round,name:f.name+'-alternate-'+i,model:'rec',inferenceMs:l.alternateInferenceMs,text:l.review.rectified.text})
  }
  const phases=[],legacyStart=performance.now()
  mark('legacy','start')
  const backup=await fallback(file,{enhanced:true,onPhase:p=>{phases.push(p);mark('legacy',p)}})
  mark('legacy','complete')
  const fallbackMs=performance.now()-legacyStart
  check(backup.fallback===true&&backup.requiresReview&&legacyCalls===round+1,'Native fallback not preserved')
  check(phases[0]==='Using existing OCR fallback'&&phases.includes('Loading packaged Android OCR assets'),'Did not exercise native legacy asset transport')
  check(score(f.reference,backup.text).char_edits===0,'Native fallback transcript mismatch')
  const abort=new AbortController();abort.abort()
  let cancelled=false
  try{await scan(file,{enhanced:true,signal:abort.signal})}catch(e){cancelled=/cancel/i.test(e.message)}
  check(cancelled&&candidateLoads===round+1&&legacyCalls===round+1,'Cancelled scan loaded engine')
  cycles.push({round,stages:diagnostic.stages,initMs,elapsedMs:performance.now()-t,fallbackMs})
  resources.push(...diagnostic.resources)
  imageResults.push({name:f.name,text:actual.text,alternate:r.alternate,fallbackText:backup.text,reference:f.reference,
   exactText:true,exactNumericSequence:true,lines:r.lines.length,candidateRequiresReview:true,fallbackRequiresReview:true,nativeTransport:true,cancelled})
  // Give terminated realms time to settle without GC or resetting the baseline.
  await new Promise(resolve=>setTimeout(resolve,300))
 }
 return {passed:true,sessionPolicy:'worker-native-adapter',coldInitMs,results,cycles,workerStages:15,imageResults,resources,phaseTimeline,
  scope:'Installed Android debug WebView with real candidate and native legacy fallback on printed fixtures',
  userAgent:navigator.userAgent}
}


// Differential check against the exact pre-change production reference.
// This is additional coverage, not a replacement for the original comparison.
export async function runBoundedFallbackParity(referenceRows){
 const {fixtures}=await asset('paddle/region-fixtures.json','json')
 const rows=[]
 for(const f of fixtures){
  const file=await rasterFile({width:f.width,height:f.height,rgb:new Uint8Array(await asset('paddle/'+f.rgb,'arrayBuffer'))})
  for(const mode of ['normal','enhanced']){
   const baseline=referenceRows.find(r=>r.sample===f.name&&r.engine===mode)
   check(baseline?.completed,'Missing production reference')
   const start=performance.now()
   const result=await recognizeBoundedFallback(file,{native:false,enhanced:mode==='enhanced'})
   check(norm(result.text)===norm(baseline.text),'Bounded fallback changed reference text')
   check(result.method===baseline.method&&result.requiresReview===baseline.requiresReview,'Bounded fallback changed review or recognition selection')
   rows.push({sample:f.name,mode,text:result.text,method:result.method,requiresReview:result.requiresReview,seconds:(performance.now()-start)/1000})
  }
 }
 return {passed:true,rows}
}


// End-to-end actual editor, using the same candidate and adapter tested above.
export async function runStudioIntegration(){
 const {runStudioProbe}=await import('./studio-probe.mjs')
 const {fixtures}=await asset('paddle/region-fixtures.json','json')
 const f=fixtures[0]
 const file=await rasterFile({width:f.width,height:f.height,rgb:new Uint8Array(await asset('paddle/'+f.rgb,'arrayBuffer'))})
 let legacyCalls=0,candidateLoads=0
 const scan=createWhiteboardScanAdapter({legacy:(...args)=>{legacyCalls++;return recognizeBoundedFallback(...args)},enableCandidate:true,loadCandidate:async()=>{candidateLoads++;return recognizeCandidate}})
 const report=await runStudioProbe({file,reference:f.reference,scan})
 check(candidateLoads===1&&legacyCalls===0,'Editor did not use actual candidate')
 return {...report,candidateLoads,legacyCalls}
}
