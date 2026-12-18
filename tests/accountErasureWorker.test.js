import test from 'node:test'
import assert from 'node:assert/strict'
import {processAccountErasure,PROGRESS_BUCKET} from '../supabase/functions/_shared/accountErasureWorker.mjs'
const A='00000000-0000-4000-8000-000000000001'
const B='00000000-0000-4000-8000-000000000002'
const T='00000000-0000-4000-8000-000000000003'
const obj=(path,bucket=PROGRESS_BUCKET)=>({path,bucket})
function harness(overrides={}){
 const calls=[]
 const state={objects:[obj(A+'/photo.jpg'),obj(A+'/orphan.png')],auth:'present'}
 const run=(name,fn)=>async(scope,...args)=>{
  assert.deepEqual(scope,{accountId:A,leaseToken:T})
  calls.push(name)
  return fn(...args)
 }
 const deps={
  assertReady:async()=>true,claim:async()=>({accountId:A,leaseToken:T}),
  renew:run('renew',()=>true),
  ensureCompletionReceipt:run('receipt',()=>true),
  prepareSharedErasure:run('prepare',()=>true),
  listOwnedObjects:run('list',()=>state.objects.slice(0,100)),
  removeObjects:run('remove',({bucket,paths})=>{
   assert.equal(bucket,PROGRESS_BUCKET)
   state.objects=state.objects.filter(o=>!paths.includes(o.path));return true
  }),
  authState:run('authState',()=>state.auth),
  authorizeFinalDeletion:run('authorize',()=>true),
  hardDeleteAuth:run('deleteAuth',()=>{state.auth='absent';return true}),
  verifyErasure:run('verify',()=>state.auth==='absent'&&state.objects.length===0),
  completeAndEnqueueNotice:run('complete',()=>true),
  retry:run('retry',()=>true),
  ...overrides
 }
 return {deps,calls,state}
}
test('verified storage and Auth erasure precede completion outbox',async()=>{
 const {deps,calls}=harness()
 assert.deepEqual(await processAccountErasure(deps),{status:'completed'})
 assert.deepEqual(calls.filter(x=>x!=='renew'),['receipt','prepare','list','remove','list','authState','authorize','deleteAuth','authState','verify','complete'])
})
test('worker cannot claim before activation gate passes',async()=>{
 let claimed=false
 const {deps}=harness({assertReady:async()=>false,claim:async()=>{claimed=true}})
 await assert.rejects(processAccountErasure(deps),/disabled/)
 assert.equal(claimed,false)
})
test('no claim means no deletion',async()=>{
 const {deps,calls}=harness({claim:async()=>null})
 assert.deepEqual(await processAccountErasure(deps),{status:'idle'})
 assert.deepEqual(calls,[])
})
test('other account, traversal and unexpected bucket reject entire batch',async()=>{
 for(const invalid of [obj(B+'/other.jpg'),obj(A+'/../other.jpg'),obj(A+'/x','another-bucket'),obj(A+'/')]){
  const {deps,calls,state}=harness()
  state.objects.push(invalid)
  assert.deepEqual(await processAccountErasure(deps),{status:'retry'})
  assert.ok(!calls.includes('remove')&&!calls.includes('deleteAuth')&&!calls.includes('complete'))
 }
})
test('missing receipt, failed graph preservation and lost lease cannot erase',async()=>{
 for(const overrides of [{ensureCompletionReceipt:async()=>false},{prepareSharedErasure:async()=>false},{renew:async()=>false}]){
  const {deps,calls}=harness(overrides)
  assert.equal((await processAccountErasure(deps)).status,'retry')
  assert.ok(!calls.includes('remove')&&!calls.includes('deleteAuth')&&!calls.includes('complete'))
 }
})
test('partial storage failure and no progress never delete Auth',async()=>{
 for(const removeObjects of [async()=>false,async()=>true,async()=>{throw Error('network')}]){
  const {deps,calls}=harness({removeObjects})
  assert.equal((await processAccountErasure(deps)).status,'retry')
  assert.ok(!calls.includes('deleteAuth')&&!calls.includes('complete'))
 }
})
test('storage batch limit defers remaining objects safely',async()=>{
 const {deps,calls,state}=harness()
 state.objects=Array.from({length:101},(_,i)=>obj(A+'/'+i+'.jpg'))
 assert.equal((await processAccountErasure(deps,{maxBatches:1})).status,'retry')
 assert.equal(state.objects.length,1)
 assert.ok(!calls.includes('deleteAuth'))
 assert.equal((await processAccountErasure(deps,{maxBatches:1})).status,'completed')
})
test('Auth already absent after interrupted deletion is recoverable without a second delete',async()=>{
 const {deps,calls,state}=harness()
 state.auth='absent';state.objects=[]
 assert.equal((await processAccountErasure(deps)).status,'completed')
 assert.ok(!calls.includes('deleteAuth'))
 assert.ok(calls.includes('receipt')&&calls.includes('verify')&&calls.includes('complete'))
})
test('uncertain Auth state or failed final verification cannot claim completion',async()=>{
 for(const overrides of [{authState:async()=>{throw Error('network')}},{authState:async()=>undefined},{hardDeleteAuth:async()=>false},{verifyErasure:async()=>false}]){
  const {deps,calls}=harness(overrides)
  assert.equal((await processAccountErasure(deps)).status,'retry')
  assert.ok(!calls.includes('complete'))
 }
})

test('expired or absent final authorization prevents Auth deletion',async()=>{
 const {deps,calls}=harness({authorizeFinalDeletion:async()=>false})
 assert.equal((await processAccountErasure(deps)).status,'retry')
 assert.ok(!calls.includes('deleteAuth')&&!calls.includes('complete'))
})

test('retry diagnostics identify failed stage without exposing private exception data',async()=>{
 for(const [method,stage] of [['ensureCompletionReceipt','capture_receipt'],['prepareSharedErasure','prepare_shared_records'],['listOwnedObjects','inventory_storage'],['authorizeFinalDeletion','authorize_final'],['verifyErasure','verify_references']]){
  const diagnostics=[]
  const {deps}=harness({[method]:async()=>{throw Error('private path or token')},reportDiagnostic:event=>diagnostics.push(event)})
  assert.deepEqual(await processAccountErasure(deps),{status:'retry'})
  assert.deepEqual(diagnostics,[{event:'erasure_retry',stage}])
 }
})
test('diagnostic failure cannot change retry behavior or skip lease release',async()=>{
 const {deps,calls}=harness({prepareSharedErasure:async()=>false,reportDiagnostic:()=>{throw Error('logging unavailable')}})
 assert.deepEqual(await processAccountErasure(deps),{status:'retry'})
 assert.ok(calls.includes('retry'))
 assert.ok(!calls.includes('deleteAuth'))
})
