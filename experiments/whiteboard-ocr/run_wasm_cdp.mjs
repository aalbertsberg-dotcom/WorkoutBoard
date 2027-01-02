// Same probe runner for desktop Chromium and installed Android WebView.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
const [url,output,platform='browser',rootPid,policy='staged-per-scan']=process.argv.slice(2)
assert.ok(url&&output)
let target
for(let i=0;i<60;i++){
 try{target=(await (await fetch('http://127.0.0.1:9222/json/list')).json()).find(p=>p.type==='page'&&p.webSocketDebuggerUrl);if(target)break}catch{}
 await sleep(500)
}
assert.ok(target,'DevTools target not available')
const ws=new URL(target.webSocketDebuggerUrl);ws.hostname='127.0.0.1'
const socket=new WebSocket(ws)
await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
let id=0
const pending=new Map(),external=[],failed=[],requests=new Map()
const allowed=new URL(url).origin
const cancelPolicy=policy==='worker-region-images-cancel'
const prototypePolicy=policy==='worker-region-prototype'
const adapterPolicy=policy==='worker-native-adapter'
const reviewPolicy=policy==='worker-region-review'||prototypePolicy||adapterPolicy
const annotationPolicy=policy==='worker-region-annotations'
const multiPolicy=policy==='worker-region-multi'||annotationPolicy
const imagePolicy=policy==='worker-region-images'||cancelPolicy||reviewPolicy||multiPolicy
const workerPolicy=policy==='worker-staged-url'||imagePolicy
const workerSessions=new Set(),detachedWorkers=new Set(),workerAuditErrors=[],workerAuditTasks=[]
socket.addEventListener('message',ev=>{
 const p=JSON.parse(ev.data),r=pending.get(p.id)
 if(r){pending.delete(p.id);clearTimeout(r.timer);p.error?r.reject(Error(p.error.message)):r.resolve(p.result)}
 if(p.method==='Target.attachedToTarget'&&workerPolicy){
  const sid=p.params.sessionId
  if(p.params.targetInfo.type!=='worker'){workerAuditErrors.push('Unexpected target type '+p.params.targetInfo.type);return}
  workerSessions.add(sid)
  workerAuditTasks.push((async()=>{
   try{
    await send('Network.enable',{},sid)
    await send('Network.setCacheDisabled',{cacheDisabled:true},sid)
   }catch(error){workerAuditErrors.push(String(error))}
   finally{try{await send('Runtime.runIfWaitingForDebugger',{},sid)}catch(error){workerAuditErrors.push(String(error))}}
  })())
 }
 if(p.method==='Target.detachedFromTarget'&&workerSessions.has(p.params.sessionId))detachedWorkers.add(p.params.sessionId)
 if(p.method==='Network.requestWillBeSent'){
  const u=p.params.request.url
  requests.set((p.sessionId??'page')+':'+p.params.requestId,u)
  if(/^https?:/.test(u)&&new URL(u).origin!==allowed)external.push(u)
 }
 if(p.method==='Network.loadingFailed'){
  const key=(p.sessionId??'page')+':'+p.params.requestId
  if(requests.has(key))failed.push({url:requests.get(key),error:p.params.errorText})
 }
})
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout '+method))},240000)
 pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params,...(sessionId?{sessionId}:{})}))
})
const evaluate=async expression=>{
 const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
 return r.result.value
}
const samples=[]
let missedSamples=0
assert.ok(['staged-per-scan','resident','resident-no-arena','resident-no-pattern','resident-basic-graph','resident-url-model','resident-combined','worker-staged-url','worker-region-images','worker-region-images-cancel','worker-region-review','worker-region-multi','worker-region-annotations','worker-region-prototype','worker-native-adapter'].includes(policy),'Unknown session policy')
if(platform==='browser')assert.ok(Number(rootPid)>0,'Missing Chromium root PID')
if(adapterPolicy)assert.equal(platform,'android','Native adapter policy requires installed Android')
function sample(){
 try{
  if(platform==='android'){
   // App + all sandboxed WebView renderers on this disposable emulator.
   // Includes non-probe WebViews if present: conservative sampled upper bound.
   const ps=execFileSync('adb',['shell','ps','-A','-o','PID,NAME'],{encoding:'utf8',timeout:10000})
   const processes=ps.split('\n').map(s=>s.trim().split(/\s+/)).filter(([pid,name])=>/^\d+$/.test(pid)&&(/^(com\.workset\.mobile)(:|$)/.test(name)||/webview.*sandboxed_process/i.test(name)))
   assert.ok(processes.some(([,name])=>/^com\.workset\.mobile(:|$)/.test(name)),'Missing app process')
   assert.ok(processes.some(([,name])=>/webview.*sandboxed_process/i.test(name)),'Missing WebView renderer')
   const rows=processes.map(([pid,name])=>{
    // One meminfo call per PID, as before; full table adds private pages and RSS.
    const data=execFileSync('adb',['shell','dumpsys','meminfo',pid],{encoding:'utf8',timeout:10000})
    const pssKiB=Number(data.match(/TOTAL PSS:\s*(\d+)/)?.[1]??NaN)
    const rssKiB=Number(data.match(/TOTAL RSS:\s*(\d+)/)?.[1]??NaN)
    // Android 15 detail table columns begin Pss Total, Private Dirty, Private Clean.
    const total=data.match(/^\s*TOTAL\s+(\d+)\s+(\d+)\s+(\d+)(?=\s|$)/m)
    const privateDirtyKiB=Number(total?.[2]??NaN),privateCleanKiB=Number(total?.[3]??NaN)
    const privateKiB=privateDirtyKiB+privateCleanKiB
    assert.ok([pssKiB,rssKiB,privateKiB].every(Number.isFinite)&&pssKiB>0&&rssKiB>0,'Incomplete Android meminfo '+pid)
    assert.equal(Number(total?.[1]),pssKiB,'Android detail/summary PSS mismatch '+pid)
    return {pid,name,pssKiB,rssKiB,privateKiB,privateDirtyKiB,privateCleanKiB}
   })
   const sum=k=>1024*rows.reduce((n,r)=>n+r[k],0)
   samples.push({at:Date.now(),bytes:sum('pssKiB'),rssBytes:sum('rssKiB'),privateBytes:sum('privateKiB'),rows})
  }else{
   const rows=execFileSync('ps',['-eo','pid=,ppid=,rss=,comm='],{encoding:'utf8'}).trim().split('\n').map(s=>{const [pid,ppid,rss,name]=s.trim().split(/\s+/);return {pid:Number(pid),ppid:Number(ppid),psRssKiB:Number(rss),name}})
   const ids=new Set([Number(rootPid)])
   let changed=true
   while(changed){changed=false;for(const r of rows)if(ids.has(r.ppid)&&!ids.has(r.pid)){ids.add(r.pid);changed=true}}
   const tree=rows.filter(r=>ids.has(r.pid))
   assert.ok(tree.some(r=>r.pid===Number(rootPid)),'Chromium root missing')
   const measured=tree.map(r=>{
    const data=readFileSync('/proc/'+r.pid+'/smaps_rollup','utf8')
    const cmd=readFileSync('/proc/'+r.pid+'/cmdline','utf8')
    const field=k=>Number(data.match(new RegExp('^'+k+':\\s+(\\d+)\\s+kB','m'))?.[1]??NaN)
    const pssKiB=field('Pss'),rssKiB=field('Rss'),privateKiB=field('Private_Clean')+field('Private_Dirty')
    assert.ok([pssKiB,rssKiB,privateKiB].every(Number.isFinite),'Incomplete smaps_rollup '+r.pid)
    return {...r,role:cmd.match(/--type=([^\0 ]+)/)?.[1]??(r.pid===Number(rootPid)?'browser':'other'),pssKiB,rssKiB,privateKiB}
   })
   const sum=k=>1024*measured.reduce((n,r)=>n+r[k],0)
   samples.push({at:Date.now(),bytes:sum('pssKiB'),rssBytes:sum('rssKiB'),legacyRssBytes:sum('psRssKiB'),privateBytes:sum('privateKiB'),rows:measured})
  }
 }catch(error){missedSamples++;console.warn('Memory sample unavailable:',error.message)}
}
let interval,report
try{
 // Android's initial Capacitor document is not the OCR probe. Let its
 // packaged startup scripts finish before navigating away; otherwise CDP
 // records an intentional navigation abort as a failed OCR asset request.
 // This readiness wait is outside the inference baseline. The complete
 // probe navigation, every model/worker request and all existing assertions
 // below are unchanged. No ERR_ABORTED exemptions or retries.
 if(platform==='android'){
  let stableSince=null
  const deadline=Date.now()+30000
  while(Date.now()<deadline){
   let state
   try{state=await evaluate("({origin:location.origin,ready:document.readyState,href:location.href})")}catch{}
   if(state?.origin===allowed&&state.ready==='complete'){
    stableSince??=Date.now()
    if(Date.now()-stableSince>=1500)break
   }else stableSince=null
   await sleep(250)
  }
  assert.ok(stableSince!==null&&Date.now()-stableSince>=1500,'Initial Capacitor document did not settle before OCR navigation')
  console.log('Initial Capacitor document settled; starting full OCR request audit')
 }
 await send('Network.enable')
 await send('Network.setCacheDisabled',{cacheDisabled:true})
 await send('Page.enable')
 if(workerPolicy){
  assert.ok(platform==='browser'||(platform==='android'&&imagePolicy),'Unsupported worker probe platform')
  await send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true,filter:[{type:'worker',exclude:false},{exclude:true}]})
 }
 const nav=await send('Page.navigate',{url})
 assert.ok(!nav.errorText,nav.errorText)
 let ready=false
 for(let i=0;i<60;i++){try{ready=await evaluate("typeof window.runOnnxProbe==='function'")}catch{}if(ready)break;await sleep(500)}
 assert.ok(ready,'Local WASM probe failed to load')
 sample()
 const baselineSample=samples.at(-1)
 const baseline=baselineSample?.bytes??null
 assert.ok(baseline>0,'Missing pre-inference baseline')
 interval=setInterval(sample,platform==='browser'?250:750)
 const result=await evaluate('window.runOnnxProbe('+JSON.stringify({repeats:5,policy})+')')
 const releaseObservedAt=Date.now()
 sample()
 const afterReleaseSample=samples.at(-1)
 await sleep(platform==='browser'?5000:2000) // No forced GC; Android timing unchanged.
 clearInterval(interval);sample()
 const finalSample=samples.at(-1)
 await Promise.all(workerAuditTasks)
 const peak=samples.length?Math.max(...samples.map(s=>s.bytes)):null
 const summarize=k=>{const values=samples.map(s=>s[k]).filter(Number.isFinite);const baseline=baselineSample?.[k]??null;const peak=values.length?Math.max(...values):null;return {baselineBytes:baseline,peakBytes:peak,deltaBytes:baseline!==null&&peak!==null?peak-baseline:null,finalBytes:samples.at(-1)?.[k]??null}}
 const attribution={pss:summarize('bytes'),rss:summarize('rssBytes'),legacyRss:summarize('legacyRssBytes'),private:summarize('privateBytes')}
 const timings=Object.fromEntries(['det','rec'].map(k=>{const v=result.results.filter(r=>r.model===k).map(r=>r.inferenceMs);return [k,{count:v.length,meanMs:v.reduce((a,b)=>a+b,0)/v.length,maxMs:Math.max(...v)}]}))
 report={platform,...result,timings,baselineBytes:baseline,sampledPeakBytes:peak,deltaBytes:peak!==null&&baseline!==null?peak-baseline:null,
         memoryMethod:platform==='android'?'sampled app plus WebView sandbox PSS (upper bound)':'sampled Chromium process-tree PSS from smaps_rollup; RSS and private bytes retained for comparison',
         attribution,releaseObservedAt,postReleaseObservationMs:platform==='browser'?5000:2000,afterReleaseSample,finalSample,missedSamples,samples,external,failed,
         workerAudit:{attached:workerSessions.size,detached:detachedWorkers.size,errors:workerAuditErrors}}
 console.log(JSON.stringify({...report,samples:undefined,results:undefined,resources:undefined,afterReleaseSample:undefined,finalSample:undefined},null,2))
 assert.equal(result.passed,true)
 assert.equal(result.results.length,multiPolicy?45:reviewPolicy?35:imagePolicy?20:25)
 if(adapterPolicy){
  assert.equal(result.imageResults.length,5)
  assert.equal(new Set(result.imageResults.map(r=>r.name)).size,2)
  const normalized=s=>s.normalize('NFC').toLowerCase().trim().replace(/\s+/g,' ')
  for(const r of result.imageResults){
   assert.equal(r.lines,3)
   assert.ok(r.candidateRequiresReview&&r.fallbackRequiresReview&&r.nativeTransport&&r.cancelled)
   assert.ok(r.exactText&&r.exactNumericSequence)
   for(const reading of [r.text,r.alternate,r.fallbackText])assert.equal(normalized(reading),normalized(r.reference))
  }
  assert.ok(result.cycles.every(c=>Number.isFinite(c.fallbackMs)&&c.fallbackMs>0&&c.fallbackMs<=90000),'Native fallback deadline exceeded')
 }else if(multiPolicy){
  assert.equal(result.imageResults.length,5)
  for(const r of result.imageResults){
   assert.equal(r.requiresReview,true)
   assert.ok(r.exactText&&r.exactNumericSequence)
   assert.deepEqual(r.regions.map(x=>x.id),['left','right','result'])
   assert.deepEqual(r.regions.map(x=>x.lines),[3,3,1])
   assert.ok(r.regions.every(x=>x.requiresReview&&x.text.toUpperCase()===x.reference.toUpperCase()))
   assert.ok(r.regions.slice(0,2).every(x=>x.minIoU>=.75))
   assert.equal(r.regions[2].text,'7')
   if(annotationPolicy){
    assert.ok(Number.isFinite(r.annotationDetectionMs)&&r.annotationDetectionMs<=10000)
    const a=r.regions[2].annotation
    assert.equal(a.rawText,'7');assert.equal(a.possibleNumericResult,true)
    assert.equal(a.requiresReview,true);assert.equal(a.applyToWorkout,false)
   }
  }
 }else if(imagePolicy){
  assert.equal(result.imageResults.length,5)
  assert.equal(new Set(result.imageResults.map(r=>r.name)).size,2)
  if(reviewPolicy)assert.ok(result.imageResults.every(r=>r.reviewedLines===3&&r.allRequireReview&&r.layout.requiresConfirmation),'Missing dual-reading review')
  if(prototypePolicy)assert.ok(result.imageResults.every(r=>r.editResetsReview&&r.localPreviewOnly),'Prototype review safeguards failed')
  assert.ok(result.imageResults.every(r=>r.exactText&&r.exactNumericSequence&&r.lines===3&&r.minIoU>=.75),'Full image accuracy or geometry failed')
 }
 assert.equal(result.sessionPolicy,policy)
 assert.equal(result.cycles.length,5)
 if(workerPolicy){
  const expectedStages=adapterPolicy?15:multiPolicy?25:cancelPolicy?13:10
  assert.equal(result.workerStages,expectedStages,'Missing worker stages')
  assert.equal(workerSessions.size,expectedStages,'Missing worker network audit target')
  assert.equal(detachedWorkers.size,expectedStages,'Worker realm did not detach')
  if(cancelPolicy){
   assert.deepEqual(result.cancellations.map(c=>c.model),['det','rec'])
   assert.ok(result.cancellations.every(c=>c.discarded&&Number.isFinite(c.abortMs)&&c.abortMs<=5000),'Live cancellation or teardown failed')
  }
  assert.deepEqual(workerAuditErrors,[],'Worker network audit failed')
 }
 for(const cycle of result.cycles){
  assert.deepEqual(cycle.stages.map(s=>s.model),multiPolicy?['det','rec','det','rec','rec']:['det','rec'])
  assert.ok(cycle.stages.every(s=>Number.isFinite(s.initMs)&&Number.isFinite(s.releaseMs)))
  assert.equal(result.results.filter(r=>r.round===cycle.round).length,multiPolicy?9:reviewPolicy?7:imagePolicy?4:5)
 }

 assert.equal(external.length,0,'External HTTP(S) dependency')
 assert.ok(result.resources.every(u=>!/^https?:/.test(u)||new URL(u).origin===allowed),'Unexpected resource origin')
 assert.equal(failed.length,0,'Local request failure')
 assert.ok(samples.length>=2&&peak>0,'Missing process memory measurements')
 if(platform==='browser'){
  assert.ok(samples.every(s=>s.rows.some(r=>r.pid===Number(rootPid))), 'Missing root process sample')
  assert.ok(samples.some(s=>s.rows.some(r=>r.role==='renderer')), 'Missing renderer sample')
  assert.ok(samples.every(s=>Number.isFinite(s.rssBytes)&&Number.isFinite(s.privateBytes)), 'Missing RSS/private attribution')
 }
 if(platform==='android'){
  assert.ok(samples.every(s=>s.rows.some(r=>/sandboxed_process/i.test(r.name))),'Missing WebView renderer memory sample')
  assert.ok(samples.every(s=>Number.isFinite(s.rssBytes)&&Number.isFinite(s.privateBytes)),'Missing Android RSS/private attribution')
 }
 assert.ok(finalSample?.at>=releaseObservedAt+(platform==='browser'?5000:2000),'Missing final post-release memory sample')
 assert.equal(missedSamples,0,'Incomplete memory samples; repeat before selecting a runtime')
 // Diagnostic budgets for investigation, not release certification.
 report.provisionalBudget={coldInitUnder30s:result.coldInitMs<=30000&&result.cycles.every(c=>c.initMs<=30000),
   maxInferenceUnder10s:Object.values(timings).every(v=>v.maxMs<=10000),
   sampledDeltaUnder256MiB:report.deltaBytes!==null&&report.deltaBytes<=256*1024*1024}
 console.log('Provisional resource budget:',JSON.stringify(report.provisionalBudget))
 console.log('Legacy RSS delta (diagnostic only):',attribution.legacyRss.deltaBytes)
 assert.ok(Object.values(report.provisionalBudget).every(Boolean),'Provisional resource budget exceeded')
}finally{
 clearInterval(interval)
 if(report)writeFileSync(output,JSON.stringify(report,null,2))
 socket.close()
}
