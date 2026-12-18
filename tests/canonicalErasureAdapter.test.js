import test from 'node:test'
import assert from 'node:assert/strict'
import {createCanonicalErasureDependencies} from '../supabase/functions/_shared/canonicalErasureAdapter.mjs'
const scope={accountId:'f3000000-0000-4000-8000-000000000001',leaseToken:'f3000000-0000-4000-8000-000000000003'}
const stage='https://wcycxkncsnfitsgkaycq.supabase.co'
const setup=({url=stage,enabled=true,banError=null,inventory={authPresent:true,objects:[]}}={})=>{
 const calls=[]
 const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='workset_erasure_inventory'?inventory:true,error:null}},auth:{admin:{
 updateUserById:async(id,attrs)=>{calls.push(['ban',id,attrs]);return {data:{user:{id}},error:banError}},
 deleteUser:async(id,soft)=>{calls.push(['delete',id,soft]);return {error:null}}
 }},storage:{from:bucket=>({remove:async paths=>{calls.push(['remove',bucket,paths]);return {error:null}}})}}
 return {calls,deps:createCanonicalErasureDependencies({client,projectUrl:url,enabled})}
}
test('adapter refuses production or disabled operation',async()=>{
 for(const input of [{url:'https://lplybuzlgowxeszkvtqe.supabase.co'},{enabled:false}]){
  const {deps,calls}=setup(input)
  assert.equal(await deps.assertReady(),false)
  await assert.rejects(deps.claim(),/disabled/)
  assert.equal(await deps.hardDeleteAuth(scope),false)
  assert.deepEqual(calls,[])
 }
})
test('final authorization bans exact owner before lease-bound approval',async()=>{
 const {deps,calls}=setup()
 assert.equal(await deps.authorizeFinalDeletion(scope),true)
 assert.deepEqual(calls.map(x=>x[0]),['workset_erasure_inventory','ban','workset_authorize_final_erasure'])
 assert.equal(calls[1][1],scope.accountId)
 assert.deepEqual(calls[2][1],{p_account:scope.accountId,p_token:scope.leaseToken})
 const failed=setup({banError:{message:'denied'}})
 assert.equal(await failed.deps.authorizeFinalDeletion(scope),false)
 assert.equal(failed.calls.some(x=>x[0]==='workset_authorize_final_erasure'),false)
})
test('removal requires exact lease inventory and owner path',async()=>{
 const path=scope.accountId+'/photo.png'
 const {deps,calls}=setup({inventory:{authPresent:true,objects:[{path,bucket:'workoutboard-progress'}]}})
 assert.equal(await deps.removeObjects(scope,{bucket:'workoutboard-progress',paths:[scope.accountId+'/other.png']}),false)
 assert.equal(await deps.removeObjects(scope,{bucket:'workoutboard-progress',paths:[path]}),true)
 assert.equal(calls.filter(x=>x[0]==='remove').length,1)
})

// In-memory contract test: compose the actual worker, adapter and notification
// handler. No live clients, credentials, network calls or account operations.
test('composed worker and adapter fail closed on a shared-record error',async()=>{
 const {processAccountErasure}=await import('../supabase/functions/_shared/accountErasureWorker.mjs')
 const calls=[]
 const diagnostics=[]
 const client={rpc:async(name,args)=>{
  calls.push(name)
  if(name==='workset_deletion_claim')return {data:scope,error:null}
  assert.equal(args.p_account,scope.accountId)
  assert.equal(args.p_token,scope.leaseToken)
  if(name==='workset_deletion_worker')return {data:{status:'purging'},error:null}
  if(name==='workset_capture_deletion_receipt')return {data:true,error:null}
  if(name==='workset_prepare_shared_erasure')return {data:null,error:{message:'invalid input syntax for type uuid: "deleted"'}}
  assert.fail('Unexpected RPC: '+name)
 },storage:{from:()=>assert.fail('Storage must not be touched')},auth:{admin:{
  updateUserById:()=>assert.fail('Auth must not be touched'),
  deleteUser:()=>assert.fail('Auth must not be touched')
 }}}
 const deps=createCanonicalErasureDependencies({client,projectUrl:stage,enabled:true})
 assert.deepEqual(await processAccountErasure({...deps,reportDiagnostic:d=>diagnostics.push(d)}),{status:'retry'})
 assert.deepEqual(calls,['workset_deletion_claim','workset_deletion_worker','workset_capture_deletion_receipt','workset_deletion_worker','workset_prepare_shared_erasure','workset_deletion_worker'])
 assert.deepEqual(diagnostics,[{event:'erasure_retry',stage:'prepare_shared_records'}])
})

test('composed worker, adapter and notice respect verified completion and idempotent provider contract',async()=>{
 const {processAccountErasure}=await import('../supabase/functions/_shared/accountErasureWorker.mjs')
 const {processDeletionNotice}=await import('../supabase/functions/_shared/accountDeletionNotice.mjs')
 const calls=[]
 // Synthetic state only; all provider responses are simulated.
 const noticeId='f3000000-0000-4000-8000-000000000004'
 let completed=false,providerAccepted=false
 const client={rpc:async(name,args)=>{
  calls.push(name)
  const results={
   workset_deletion_claim:scope,
   workset_deletion_worker:{status:'purging'},
   workset_capture_deletion_receipt:true,
   workset_prepare_shared_erasure:{groupsTransferred:0,sessionsTransferred:0,chatsTransferred:0,directPairsScrubbed:0,actorNotificationsRemoved:0},
   workset_scrub_erasure_actor_refs:0,
   workset_erasure_inventory:{authPresent:false,objects:[]},
   workset_verify_erasure_references:{ok:true},
   workset_complete_deletion_and_notice:true
  }
  assert.ok(Object.hasOwn(results,name),'Unexpected RPC: '+name)
  if(name!=='workset_deletion_claim'){
   assert.equal(args.p_account,scope.accountId)
   assert.equal(args.p_token,scope.leaseToken)
  }
  if(name==='workset_complete_deletion_and_notice'){
   assert.ok(calls.includes('workset_verify_erasure_references'))
   completed=true
  }
  return {data:results[name],error:null}
 },storage:{from:()=>assert.fail('No storage operations for an empty inventory')},auth:{admin:{
  updateUserById:()=>assert.fail('Absent Auth record must not be modified'),
  deleteUser:()=>assert.fail('Absent Auth record must not be modified')
 }}}
 const noticeDeps={
  assertReady:async()=>true,
  claim:async()=>completed&&!providerAccepted?{noticeId,leaseToken:scope.leaseToken,recipientEmail:'fixture@example.invalid'}:null,
  send:async({to,idempotencyKey})=>{
   assert.equal(completed,true)
   assert.equal(to,'fixture@example.invalid')
   assert.equal(idempotencyKey,'workset-account-deleted/'+noticeId)
   return true
  },
  finish:async({noticeId:id,leaseToken,outcome})=>{
   assert.equal(id,noticeId);assert.equal(leaseToken,scope.leaseToken)
   assert.equal(outcome,'sent');providerAccepted=true;return true
  }
 }
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'idle'})
 const deps=createCanonicalErasureDependencies({client,projectUrl:stage,enabled:true})
 assert.deepEqual(await processAccountErasure(deps),{status:'completed'})
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'sent'})
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'idle'})
 assert.ok(calls.indexOf('workset_capture_deletion_receipt')<calls.indexOf('workset_prepare_shared_erasure'))
 assert.ok(calls.indexOf('workset_verify_erasure_references')<calls.indexOf('workset_complete_deletion_and_notice'))
})


test('shared preparation requires complete, nonnegative SQL count evidence',async()=>{
 const valid={groupsTransferred:0,sessionsTransferred:0,chatsTransferred:1,directPairsScrubbed:1,actorNotificationsRemoved:0}
 for(const [prepared,scrubbed,expected,expectedCalls] of [
  [valid,0,true,2],
  [valid,2,true,2],
  [null,0,false,1],
  [true,0,false,1],
  [{directPairsScrubbed:0},0,false,1],
  [{...valid,chatsTransferred:-1},0,false,1],
  [{...valid,actorNotificationsRemoved:'0'},0,false,1],
  [valid,null,false,2],
  [valid,true,false,2],
  [valid,-1,false,2]
 ]){
  const calls=[]
  const client={rpc:async(name,args)=>{
   assert.deepEqual(args,{p_account:scope.accountId,p_token:scope.leaseToken})
   calls.push(name)
   assert.ok(['workset_prepare_shared_erasure','workset_scrub_erasure_actor_refs'].includes(name))
   return {data:name==='workset_prepare_shared_erasure'?prepared:scrubbed,error:null}
  }}
  const deps=createCanonicalErasureDependencies({client,projectUrl:stage,enabled:true})
  assert.equal(await deps.prepareSharedErasure(scope),expected)
  assert.equal(calls.length,expectedCalls)
 }
})
