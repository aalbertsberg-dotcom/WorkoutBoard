import test from 'node:test'
import assert from 'node:assert/strict'
import {openBoardWorker} from '../src/whiteboardWorker.js'

test('native OCR transfers one-use assets but preserves reusable line bytes',async()=>{
 const oldWorker=globalThis.Worker,oldFetch=globalThis.fetch
 const calls=[],workers=[]
 class FakeWorker{
  constructor(path){this.path=path;workers.push(this)}
  postMessage(message,transfer=[]){
   const received=structuredClone(message,{transfer})
   calls.push({message:received,transferred:transfer.length})
   queueMicrotask(()=>this.onmessage?.({data:{jobId:received.jobId,action:received.action,status:'resolve',data:{text:'6 ROWS'}}}))
  }
  terminate(){this.terminated=true}
 }
 globalThis.Worker=FakeWorker
 globalThis.fetch=async url=>new Response(String(url).endsWith('eng-model.bin')?new Uint8Array([31,139,8,1]):'local script',{headers:{'content-type':'application/octet-stream'}})
 let worker
 try{
  worker=await openBoardWorker('https://localhost/ocr-v6/',{native:true})
  const lang=calls.find(c=>c.message.action==='loadLanguage')
  assert.equal(lang.transferred,1)
  assert.deepEqual([...lang.message.payload.langs[0].data],[31,139,8,1])
  const original=new Uint8Array([1,2,3])
  await worker.recognize(original,{consumeImage:true})
  assert.equal(original.byteLength,0)
  assert.deepEqual([...calls.at(-1).message.payload.image],[1,2,3])
  const line=new Uint8Array([4,5,6])
  await worker.recognize(line,{singleLine:true})
  await worker.recognize(line,{rawLine:true})
  assert.deepEqual([...line],[4,5,6])
  assert.equal(calls.at(-1).transferred,0)
  assert.equal(calls.at(-2).transferred,0)
  worker.close()
  assert.equal(workers[0].terminated,true)
  assert.equal(workers[0].onmessage,null)
 }finally{
  worker?.close()
  if(oldWorker===undefined)delete globalThis.Worker;else globalThis.Worker=oldWorker
  globalThis.fetch=oldFetch
 }
})
