#!/usr/bin/env node
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'

const endpoint='http://127.0.0.1:9222/json/list'
let target
for(let i=0;i<60;i++){
 try{target=(await (await fetch(endpoint)).json()).find(p=>p.type==='page'&&p.webSocketDebuggerUrl);if(target)break}catch{}
 await sleep(1000)
}
if(!target)throw Error('Installed Android WebView DevTools target unavailable')
const debuggerUrl=new URL(target.webSocketDebuggerUrl);debuggerUrl.hostname='127.0.0.1'
const socket=new WebSocket(debuggerUrl)
await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})})
let id=0
const requests=new Map()
socket.addEventListener('message',event=>{
 const packet=JSON.parse(event.data),pending=requests.get(packet.id)
 if(!pending)return
 requests.delete(packet.id);clearTimeout(pending.timer)
 if(packet.error)pending.reject(Error(packet.error.message))
 else pending.resolve(packet.result)
})
const send=(method,params={})=>new Promise((resolve,reject)=>{
 const request=++id
 const timer=setTimeout(()=>{requests.delete(request);reject(Error('WebView command timed out: '+method))},110000)
 requests.set(request,{resolve,reject,timer})
 socket.send(JSON.stringify({id:request,method,params}))
})
const evaluate=async expression=>{
 const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
 return r.result?.value
}
try{
 await send('Page.enable')
 const navigation=await send('Page.navigate',{url:'https://localhost/ocr-engine-probe.html'})
 if(navigation.errorText)throw Error(navigation.errorText)
 let ready=false
 for(let i=0;i<40;i++){
  try{ready=await evaluate("location.pathname==='/ocr-engine-probe.html' && typeof window.runBoardOcrProbe==='function'")}catch{}
  if(ready)break
  await sleep(500)
 }
 assert.equal(ready,true,'Debug-only OCR probe did not load')
 const phase=process.argv[2]
 if(phase){
  assert.ok(['seed','switch','verify'].includes(phase))
  const result=await evaluate('window.runSecureSessionProbe('+JSON.stringify(phase)+')')
  assert.deepEqual(result,{phase,passed:true})
  console.log('Android secure storage phase passed: '+phase)
 }else{
 for(const enhanced of [false,true]){
  const result=await evaluate('window.runBoardOcrProbe('+JSON.stringify({requireAndroid:true,enhanced})+')')
  console.log(JSON.stringify({mode:enhanced?'enhanced':'normal',...result}))
  assert.equal(result.installed,true)
  assert.equal(result.platform,'android')
  assert.equal(result.error,undefined)
  assert.match(result.text,/12\s+SQUATS/i)
  assert.match(result.text,/8\s+PUSH\s+UPS/i)
  assert.ok(result.phases.includes('Loading packaged Android OCR assets'))
  assert.ok(result.phases.includes('Reading photo text'))
 }
 for(const enhanced of [false,true]){
  const result=await evaluate('window.runBoardOcrProbe('+JSON.stringify({requireAndroid:true,enhanced,handwritten:true})+')')
  console.log(JSON.stringify({fixture:'synthetic-handwritten-strokes',mode:enhanced?'enhanced':'normal',...result}))
  assert.equal(result.installed,true)
  assert.equal(result.error,undefined)
  assert.match(result.text.toUpperCase().replace(/\s+/g,' '),/12\s+ROWS.*8\s+PUSH\s+UPS.*REST.*30/)
  assert.ok(result.rawText)
  assert.deepEqual(result.progress,[...result.progress].sort((a,b)=>a-b))
  assert.equal(result.progress.at(-1),100)
  if(enhanced)assert.equal(result.passes,2)
 }
 const cancelled=await evaluate('window.runBoardOcrProbe({requireAndroid:true,cancel:true})')
 assert.equal(cancelled.error,'Scan cancelled.')
 console.log('Android WebView initialization cancellation passed')
 const retry=await evaluate('window.runBoardOcrProbe({requireAndroid:true})')
 assert.equal(retry.error,undefined)
 assert.match(retry.text,/12\s+SQUATS/i)
 console.log('Android WebView retry passed')
 }
}finally{socket.close()}
