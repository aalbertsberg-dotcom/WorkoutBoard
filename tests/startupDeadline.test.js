import test from 'node:test'
import assert from 'node:assert/strict'
import {readStartupBatch,confirmedReadRows} from '../src/startupDeadline.js'
test('fast startup reads return unchanged',async()=>{
 assert.deepEqual(await readStartupBatch(async()=>['profile','workouts']),['profile','workouts'])
})
test('stalled startup reads time out, abort the request, and cannot later resolve',async()=>{
 let resolve,signal
 const result=readStartupBatch(s=>{signal=s;return new Promise(r=>resolve=r)},{timeoutMs:10})
 await assert.rejects(result,/timed out/)
 assert.equal(signal.aborted,true);resolve(['late result'])
})
test('account switch aborts the startup batch',async()=>{
 const c=new AbortController()
 let started
 const promise=readStartupBatch(s=>{started=s;return new Promise(()=>{})},{signal:c.signal})
 await Promise.resolve()
 c.abort();await assert.rejects(promise,/cancelled/)
 assert.equal(started.aborted,true)
})

test('failed or malformed startup reads cannot masquerade as confirmed empty results',()=>{
 assert.equal(confirmedReadRows([{data:[],error:null},{data:[{id:'program'}],error:null}]),true)
 assert.equal(confirmedReadRows([{data:null,error:{message:'network failed'}}]),false)
 assert.equal(confirmedReadRows([{data:[],error:{code:'503'}}]),false)
 assert.equal(confirmedReadRows([{data:null,error:null}]),false)
 assert.equal(confirmedReadRows([]),false)
})
