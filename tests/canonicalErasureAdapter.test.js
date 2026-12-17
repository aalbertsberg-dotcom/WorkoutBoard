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
