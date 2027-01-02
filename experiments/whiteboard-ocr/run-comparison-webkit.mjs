// Additional WebKit compatibility evidence, not an iPhone or native memory test.
// The workflow runs this process and browser in an OS network namespace with
// only loopback enabled. Never serve private corpus files from CI.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createReadStream,statSync,writeFileSync} from 'node:fs'
import {resolve,extname,sep} from 'node:path'
import {webkit} from 'playwright'
const [dir,output]=process.argv.slice(2)
const root=resolve(dir),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.wasm':'application/wasm','.css':'text/css','.bin':'application/octet-stream','.gz':'application/gzip','.onnx':'application/octet-stream'}
const report={scope:'Public synthetic fixtures in iPhone-sized Playwright WebKit; not physical iOS acceptance or a memory measurement',requests:[],external:[],failed:[],pageErrors:[],passed:false}
const server=createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname)
  const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
  assert.ok(file.startsWith(root+sep)&&req.method==='GET')
  const stat=statSync(file)
  assert.ok(stat.isFile())
  report.requests.push({path:pathname,status:200})
  res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':'no-store'})
  createReadStream(file).on('error',()=>res.destroy()).pipe(res)
 }catch{
  report.requests.push({path:req.url,status:404})
  res.writeHead(404);res.end()
 }
})
let browser,context
try{
 await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)})
 const origin='http://127.0.0.1:'+server.address().port
 browser=await webkit.launch({headless:true})
 context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3,serviceWorkers:'block'})
 await context.route('**/*',route=>{
  const url=route.request().url()
  if(/^https?:/.test(url)&&new URL(url).origin!==origin){report.external.push(url);return route.abort()}
  return route.continue()
 })
 context.on('requestfailed',r=>report.failed.push({url:r.url(),error:r.failure()?.errorText}))
 // Count page-side worker ownership, without claiming CDP-level WebKit
 // worker-network visibility. OS isolation protects worker requests too.
 await context.addInitScript(()=>{
  const counts={created:0,terminated:0}
  Object.defineProperty(window,'__worksetWorkerOwnership',{value:counts})
  window.Worker=new Proxy(window.Worker,{construct(target,args,newTarget){
   const worker=Reflect.construct(target,args,newTarget)
   const terminate=worker.terminate.bind(worker)
   let ended=false
   counts.created++
   worker.terminate=()=>{if(!ended){ended=true;counts.terminated++}return terminate()}
   return worker
  }})
 })
 const page=await context.newPage()
 page.on('pageerror',e=>report.pageErrors.push(String(e)))
 await page.goto(origin+'/index.html',{waitUntil:'load'})
 await page.waitForFunction(()=>typeof window.runComparison==='function')
 report.browser=await page.evaluate(()=>({userAgent:navigator.userAgent,offscreenCanvas:typeof OffscreenCanvas==='function',imageBitmap:typeof createImageBitmap==='function',wasm:typeof WebAssembly==='object'}))
 assert.ok(report.browser.offscreenCanvas&&report.browser.imageBitmap&&report.browser.wasm,'Required OCR browser capabilities unavailable')
 report.comparison=await page.evaluate(()=>window.runComparison())
 console.log(JSON.stringify({summary:report.comparison.summary,failures:report.comparison.rows.filter(r=>!r.completed).map(r=>({sample:r.sample,engine:r.engine,error:r.error}))},null,2))
 assert.equal(report.comparison.rows.length,8)
 for(const engine of ['normal','enhanced','paddle-axis','paddle-rectified']){
  const s=report.comparison.summary[engine]
  assert.equal(s.samples,2);assert.equal(s.completed,2,engine+' failed')
  assert.equal(s.char_edits,0,engine+' text mismatch')
  assert.equal(s.exact_numeric_sequences,2,engine+' numeric mismatch')
 }
 for(const row of report.comparison.rows.filter(r=>r.engine==='paddle-axis')){
  assert.equal(row.stages.length,2)
  for(const stage of row.stages){
   assert.equal(stage.allocationPolicy?.enableCpuMemArena,true,'WebKit arena path not exercised')
   assert.equal(stage.allocationPolicy?.enableMemPattern,false,'Unexpected allocation cache')
   assert.equal(stage.allocationPolicy?.graphOptimizationLevel,'all','Graph optimization drift')
  }
 }
 report.integration=await page.evaluate(()=>window.runAdapterIntegration())
 for(const key of ['passed','candidateRequiresReview','fallbackRequiresReview','cancelled'])assert.equal(report.integration[key],true,key)
 report.parity=await page.evaluate(rows=>window.runBoundedFallbackParity(rows),report.comparison.rows)
 assert.equal(report.parity.passed,true);assert.equal(report.parity.rows.length,4)
 report.studio=await page.evaluate(()=>window.runStudioIntegration())
 for(const key of ['passed','explicitApply','defaultTitle','reviewGates','editResetsReview','startCallback'])assert.equal(report.studio[key],true,key)
 report.workerOwnership=await page.evaluate(()=>({...window.__worksetWorkerOwnership}))
 assert.equal(report.workerOwnership.created,17)
 assert.equal(report.workerOwnership.terminated,17)
 assert.equal(report.external.length,0)
 assert.equal(report.failed.length,0)
 assert.equal(report.pageErrors.length,0)
 assert.ok(report.requests.length>0&&report.requests.every(r=>r.status===200),'Failed loopback asset request')
 report.passed=true
 console.log(JSON.stringify({scope:report.scope,browser:report.browser,summary:report.comparison.summary,integration:report.integration,parity:report.parity,studio:report.studio,workerOwnership:report.workerOwnership},null,2))
}catch(error){
 report.error=String(error?.stack??error);throw error
}finally{
 try{await context?.close();await browser?.close()}finally{
  server.close()
  writeFileSync(output,JSON.stringify(report,null,2))
 }
}
