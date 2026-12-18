import test from 'node:test'
import assert from 'node:assert/strict'
import {fulfillDeletion} from '../scripts/fulfill-account-deletion.mjs'
const target='00000000-0000-4000-8000-000000000001',operation='00000000-0000-4000-8000-000000000002'
const ok=data=>Promise.resolve({data,error:null})
function mock({media={ready:true,objects:[target+'/photo.jpg']},fail='',verify={error:{status:404,code:'user_not_found'},data:null},final={ready:true,authorized_until:'2099-01-01T00:00:00Z'}}={}){
 const calls=[]
 const step=(name,data)=>{calls.push(name);return fail===name?Promise.resolve({error:{message:'private error'}}):ok(data)}
 return {calls,client:{
  rpc:(name,args)=>{assert.equal(args.p_target,target);assert.equal(args.p_operation,operation);return step(args.p_action||'claim',args.p_action==='finalize'?final:args.p_action==='media'?media:args.p_action==='revoke'?{ready:false,drain_until:'2026-12-18T00:00:00Z'}:{ready:true})},
  storage:{from:bucket=>{assert.equal(bucket,'workoutboard-progress');return {remove:paths=>{assert.ok(paths.every(p=>p.startsWith(target+'/')));return step('remove',[])}}}},
  auth:{admin:{updateUserById:(id,attrs)=>{assert.equal(id,target);assert.ok(attrs.ban_duration);return step('ban',{})},deleteUser:(id,soft)=>{assert.equal(id,target);assert.equal(soft,false);return step('delete',{})},getUserById:id=>{assert.equal(id,target);calls.push('verify');return Promise.resolve(verify)}}}
 }}
}
test('prepare claims, validates shared records, bans and revokes; never deletes',async()=>{
 const {client,calls}=mock()
 assert.equal((await fulfillDeletion(client,{target,operation,phase:'prepare'})).status,'draining')
 assert.deepEqual(calls,['claim','check','ban','revoke'])
})
test('finish cannot delete before the drain window ends',async()=>{
 const {client,calls}=mock({media:{ready:false,drain_until:'2026-12-18T00:00:00Z'}})
 assert.equal((await fulfillDeletion(client,{target,operation,phase:'finish'})).status,'draining')
 assert.deepEqual(calls,['claim','check','media'])
})
test('finish removes only inventoried objects then confirms hard deletion',async()=>{
 const {client,calls}=mock()
 assert.deepEqual(await fulfillDeletion(client,{target,operation,phase:'finish'}),{status:'deleted'})
 assert.deepEqual(calls,['claim','check','media','remove','finalize','delete','verify'])
})
test('cross-account objects or failed cleanup cannot reach Auth deletion',async()=>{
 for(const options of [{media:{ready:true,objects:['other/photo.jpg']}},{fail:'claim'},{fail:'check'},{fail:'remove'},{fail:'finalize'}]){
  const {client,calls}=mock(options)
  await assert.rejects(fulfillDeletion(client,{target,operation,phase:'finish'}))
  assert.ok(!calls.includes('delete'))
 }
})
test('deletion cannot report success when Auth absence is unconfirmed',async()=>{
 const {client}=mock({verify:{data:{user:{id:target}},error:null}})
 await assert.rejects(fulfillDeletion(client,{target,operation,phase:'finish'}),/absence not confirmed/)
})

test('missing or expired final authorization prevents Auth deletion',async()=>{
 for(const final of [{ready:true},{ready:true,authorized_until:'2000-01-01T00:00:00Z'},{ready:false}]){
  const {client,calls}=mock({final})
  await assert.rejects(fulfillDeletion(client,{target,operation,phase:'finish'}),/Final readiness/)
  assert.ok(!calls.includes('delete'))
 }
})
test('generic HTTP 404 cannot establish that an account was deleted',async()=>{
 const {client}=mock({verify:{error:{status:404},data:null}})
 await assert.rejects(fulfillDeletion(client,{target,operation,phase:'finish'}),/absence not confirmed/)
})
