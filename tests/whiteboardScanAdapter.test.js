import test from 'node:test'
import assert from 'node:assert/strict'
import {createWhiteboardScanAdapter} from '../src/whiteboardScanAdapter.js'
const legacyResult={text:'5 ROWS',confidence:95}
test('default and normal modes retain existing scanner and never load candidate',async()=>{
 let loads=0,calls=0
 const legacy=async()=>{calls++;return legacyResult}
 const loadCandidate=async()=>{loads++;return async()=>({text:'7 ROWS'})}
 const off=createWhiteboardScanAdapter({legacy,loadCandidate})
 assert.equal(await off({}, {enhanced:true}),legacyResult)
 const on=createWhiteboardScanAdapter({legacy,loadCandidate,enableCandidate:true})
 assert.equal(await on({}, {enhanced:false}),legacyResult)
 assert.equal(loads,0);assert.equal(calls,2)
})
test('enabled candidate preserves full raw alternatives and requires review',async()=>{
 const result={text:'5 ROWS',alternate:{text:'7 ROWS'},confidence:99,requiresReview:false}
 const scan=createWhiteboardScanAdapter({legacy:async()=>{throw Error('Unexpected fallback')},enableCandidate:true,loadCandidate:async()=>async()=>result})
 assert.deepEqual(await scan({}, {enhanced:true}),{...result,requiresReview:true})
})
test('failed or blank candidate uses unchanged options for sequential fallback',async()=>{
 for(const candidate of [async()=>{throw Error('Missing model')},async()=>({text:' '})]){
  const file={},events=[],options={enhanced:true,crop:{left:10},onPhase:p=>events.push(p)}
  const scan=createWhiteboardScanAdapter({enableCandidate:true,loadCandidate:async()=>candidate,legacy:async(f,o)=>{assert.equal(f,file);assert.equal(o,options);events.push('legacy');return legacyResult}})
  assert.deepEqual(await scan(file,options),{...legacyResult,requiresReview:true,fallback:true})
  assert.deepEqual(events,['Using existing OCR fallback','legacy'])
 }
})
test('abort or cancellation never triggers fallback',async()=>{
 for(const candidate of [async()=>{throw new DOMException('Cancelled','AbortError')},async()=>{throw Error('Scan cancelled.')} ]){
  const scan=createWhiteboardScanAdapter({enableCandidate:true,loadCandidate:async()=>candidate,legacy:async()=>assert.fail('fallback after cancel')})
  await assert.rejects(scan({}, {enhanced:true}),/cancel/i)
 }
 const controller=new AbortController()
 const scan=createWhiteboardScanAdapter({enableCandidate:true,loadCandidate:async()=>async()=>{controller.abort();return {text:'5 ROWS'}},legacy:async()=>assert.fail('fallback after abort')})
 await assert.rejects(scan({}, {enhanced:true,signal:controller.signal}),/cancel/i)
})
