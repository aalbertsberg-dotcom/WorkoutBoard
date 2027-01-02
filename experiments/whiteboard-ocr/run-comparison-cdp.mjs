// Separate comparison driver; not a replacement for any existing runtime gate.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {setTimeout as sleep} from 'node:timers/promises'
const [url,output]=process.argv.slice(2)
let target
for(let i=0;i<60;i++){
 try{target=(await (await fetch('http://127.0.0.1:9222/json/list')).json()).find(t=>t.type==='page'&&t.webSocketDebuggerUrl);if(target)break}catch{}
 await sleep(500)
}
assert.ok(target,'No comparison browser')
const ws=new URL(target.webSocketDebuggerUrl);ws.hostname='127.0.0.1'
const socket=new WebSocket(ws)
await new Promise((r,j)=>{socket.addEventListener('open',r,{once:true});socket.addEventListener('error',j,{once:true})})
let id=0,report
const pending=new Map(),requests=new Map(),external=[],failed=[],auditErrors=[],tasks=[],workers=new Set(),detached=new Set()
const send=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
 const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('Timeout '+method))},360000)
 pending.set(n,{resolve,reject,timer});socket.send(JSON.stringify({id:n,method,params,...(sessionId?{sessionId}:{})}))
})
socket.addEventListener('message',e=>{
 const p=JSON.parse(e.data),r=pending.get(p.id)
 if(r){pending.delete(p.id);clearTimeout(r.timer);p.error?r.reject(Error(p.error.message)):r.resolve(p.result)}
 if(p.method==='Target.attachedToTarget'){
  const sid=p.params.sessionId;workers.add(sid)
  tasks.push((async()=>{try{await send('Network.enable',{},sid);await send('Network.setCacheDisabled',{cacheDisabled:true},sid)}
   catch(e){auditErrors.push(String(e))}finally{try{await send('Runtime.runIfWaitingForDebugger',{},sid)}catch(e){auditErrors.push(String(e))}}})())
 }
 if(p.method==='Target.detachedFromTarget')detached.add(p.params.sessionId)
 if(p.method==='Network.requestWillBeSent'){
  const u=p.params.request.url;requests.set((p.sessionId??'page')+':'+p.params.requestId,u)
  if(/^https?:/.test(u)&&new URL(u).origin!==new URL(url).origin)external.push(u)
 }
 if(p.method==='Network.loadingFailed'){const key=(p.sessionId??'page')+':'+p.params.requestId;if(requests.has(key))failed.push({url:requests.get(key),error:p.params.errorText})}
})
async function evalInPage(expression){
 const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text)
 return r.result.value
}
try{
 await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});await send('Page.enable')
 await send('Target.setAutoAttach',{autoAttach:true,waitForDebuggerOnStart:true,flatten:true,filter:[{type:'worker',exclude:false},{exclude:true}]})
 const nav=await send('Page.navigate',{url});assert.ok(!nav.errorText,nav.errorText)
 let ready=false
 for(let i=0;i<60;i++){try{ready=await evalInPage("typeof window.runComparison==='function'")}catch{}if(ready)break;await sleep(500)}
 assert.ok(ready,'Comparison page failed to initialize')
 report=await evalInPage('window.runComparison()')
 await sleep(1000);await Promise.all(tasks)
 report.audit={external,failed,auditErrors,workers:workers.size,detached:detached.size}
 console.log(JSON.stringify({scope:report.scope,summary:report.summary,audit:report.audit},null,2))
 assert.equal(report.rows.length,8,'Missing matched engine results')
 for(const engine of ['normal','enhanced','paddle-axis','paddle-rectified']){
  const s=report.summary[engine];assert.equal(s.samples,2);assert.equal(s.completed,2,'Engine failed: '+engine)
  assert.ok(Number.isFinite(s.total_seconds)&&s.total_seconds>0)
 }
 for(const engine of ['paddle-axis','paddle-rectified']){
  assert.equal(report.summary[engine].char_edits,0);assert.equal(report.summary[engine].exact_numeric_sequences,2)
 }
 assert.equal(external.length,0);assert.equal(failed.length,0);assert.equal(auditErrors.length,0)
 assert.equal(workers.size,8,'Expected four Tesseract and four Paddle workers');assert.equal(detached.size,workers.size)
 // Preserve the complete eight-worker comparison gate above; then exercise
 // the isolated integration separately with the same request audit.
 report.integration=await evalInPage('window.runAdapterIntegration()')
 await sleep(1000);await Promise.all(tasks)
 report.integrationAudit={external,failed,auditErrors,workers:workers.size,detached:detached.size}
 assert.equal(report.integration.passed,true)
 assert.equal(report.integration.candidateRequiresReview,true)
 assert.equal(report.integration.fallbackRequiresReview,true)
 assert.equal(report.integration.cancelled,true)
 assert.equal(external.length,0);assert.equal(failed.length,0);assert.equal(auditErrors.length,0)
 assert.equal(workers.size,11,'Expected two candidate workers and one actual fallback worker');assert.equal(detached.size,workers.size)
 console.log(JSON.stringify({integration:report.integration,audit:report.integrationAudit},null,2))
 // Independently compare the memory-optimized legacy implementation to
 // the immutable production reference after all original checks pass.
 report.boundedFallbackParity=await evalInPage('window.runBoundedFallbackParity('+JSON.stringify(report.rows)+')')
 await sleep(1000);await Promise.all(tasks)
 report.boundedFallbackAudit={external,failed,auditErrors,workers:workers.size,detached:detached.size}
 assert.equal(report.boundedFallbackParity.passed,true)
 assert.equal(report.boundedFallbackParity.rows.length,4)
 assert.equal(external.length,0);assert.equal(failed.length,0);assert.equal(auditErrors.length,0)
 assert.equal(workers.size,15,'Expected four additional bounded fallback workers')
 assert.equal(detached.size,workers.size)
 console.log(JSON.stringify({boundedFallbackParity:report.boundedFallbackParity,audit:report.boundedFallbackAudit},null,2))
 // After all previous assertions, exercise real studio UI, not mocked OCR.
 report.studioIntegration=await evalInPage('window.runStudioIntegration()')
 await sleep(1000);await Promise.all(tasks)
 report.studioAudit={external,failed,auditErrors,workers:workers.size,detached:detached.size}
 for(const key of ['passed','explicitApply','defaultTitle','reviewGates','editResetsReview','startCallback'])assert.equal(report.studioIntegration[key],true,key)
 assert.equal(external.length,0);assert.equal(failed.length,0);assert.equal(auditErrors.length,0)
 assert.equal(workers.size,17,'Expected two real candidate workers in editor')
 assert.equal(detached.size,workers.size)
 console.log(JSON.stringify({studioIntegration:report.studioIntegration,audit:report.studioAudit},null,2))
}finally{
 if(report)writeFileSync(output,JSON.stringify(report,null,2))
 socket.close()
}
