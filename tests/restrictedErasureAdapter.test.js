import test from 'node:test'
import assert from 'node:assert/strict'
import {createRestrictedErasureDependencies} from '../supabase/functions/_shared/restrictedErasureAdapter.mjs'
const local='http://127.0.0.1:54321'
const scope={accountId:'f3100000-0000-4000-8000-000000000001',leaseToken:'f3100000-0000-4000-8000-000000000002'}
const foreign={...scope,accountId:'f3100000-0000-4000-8000-000000000003'}
function setup(options={}){
 const calls=[]
 let inventory={authPresent:true,objects:[]},failInventory=false
 const client={supabaseUrl:local,rpc:async(name,args)=>{
  assert.equal(name,'workset_erasure_worker_dispatch');calls.push([args.p_action,args])
  const results={claim:scope,inventory,authorize:true,renew:{status:'purging'},retry:{status:'purging'},complete:true}
  return {data:results[args.p_action],error:args.p_action==='inventory'&&failInventory?true:null}
 },storage:{from:bucket=>({remove:async paths=>{calls.push(['remove',bucket,paths]);return {error:null}}})},auth:{admin:{
  updateUserById:async(id,attrs)=>{calls.push(['ban',id,attrs]);return {data:{user:{id}},error:null}},
  deleteUser:async(id,soft)=>{calls.push(['delete',id,soft]);return {error:null}}
 }}}
 return {calls,setInventory:v=>inventory=v,loseLease:()=>failInventory=true,deps:createRestrictedErasureDependencies({client,projectUrl:local,enabled:true,synthetic:true,...options})}
}
test('hosted or disabled candidate cannot call any provider even with enabled flag',async()=>{
 for(const options of [{projectUrl:'https://lplybuzlgowxeszkvtqe.supabase.co'},{projectUrl:'https://wcycxkncsnfitsgkaycq.supabase.co'},{enabled:false},{synthetic:false},{client:{supabaseUrl:'https://example.invalid'}}]){
  const {deps,calls}=setup(options)
  assert.equal(await deps.assertReady(),false)
  await assert.rejects(deps.claim(),/disabled/)
  assert.equal(await deps.hardDeleteAuth(scope),false)
  assert.deepEqual(calls,[])
 }
})
test('claimed scope and one-use authorization required for hard delete',async()=>{
 const {deps,calls}=setup()
 assert.equal(await deps.hardDeleteAuth(scope),false)
 await assert.rejects(deps.authorizeFinalDeletion(scope),/Unclaimed/)
 await deps.claim()
 await assert.rejects(deps.claim(),/holds a claim/)
 await assert.rejects(deps.authorizeFinalDeletion(foreign),/Unclaimed/)
 assert.equal(await deps.hardDeleteAuth(scope),false)
 assert.equal(await deps.authorizeFinalDeletion(scope),true)
 assert.equal(await deps.hardDeleteAuth(foreign),false)
 assert.equal(await deps.hardDeleteAuth(scope),true)
 assert.equal(await deps.hardDeleteAuth(scope),false)
 assert.deepEqual(calls.map(x=>x[0]),['claim','inventory','ban','authorize','inventory','delete'])
 assert.deepEqual(calls.at(-1),['delete',scope.accountId,false])
})
test('loss of lease or remaining media prevents hard deletion',async()=>{
 const {deps,calls,loseLease,setInventory}=setup()
 await deps.claim()
 setInventory({authPresent:true,objects:[{bucket:'workoutboard-progress',path:scope.accountId+'/a.jpg'}]})
 assert.equal(await deps.authorizeFinalDeletion(scope),false)
 assert.equal(calls.some(x=>x[0]==='ban'),false)
 setInventory({authPresent:true,objects:[]})
 assert.equal(await deps.authorizeFinalDeletion(scope),true)
 loseLease()
 await assert.rejects(deps.hardDeleteAuth(scope),/dispatcher failed/)
 assert.equal(await deps.hardDeleteAuth(scope),false)
 assert.equal(calls.some(x=>x[0]==='delete'),false)
})
test('storage removal matches actual lease inventory and rejects invalid paths',async()=>{
 const {deps,calls,setInventory}=setup()
 await deps.claim()
 const path=scope.accountId+'/photo.jpg'
 setInventory({authPresent:true,objects:[{bucket:'workoutboard-progress',path}]})
 for(const paths of [[foreign.accountId+'/photo.jpg'],[scope.accountId+'/../photo.jpg'],[scope.accountId+'/other.jpg'],[],[path,path]])assert.equal(await deps.removeObjects(scope,{bucket:'workoutboard-progress',paths}),false)
 assert.equal(await deps.removeObjects(scope,{bucket:'workoutboard-progress',paths:[path]}),true)
 assert.equal(calls.filter(x=>x[0]==='remove').length,1)
 assert.equal(await deps.retry(scope),true)
 await assert.rejects(deps.listOwnedObjects(scope),/Unclaimed/)
})
