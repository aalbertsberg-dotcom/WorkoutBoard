import test from 'node:test'
import assert from 'node:assert/strict'
import {handleDeletionRequest,createPasswordReauthentication} from '../supabase/functions/_shared/accountDeletionRequest.mjs'
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002'
const S='10000000-0000-4000-8000-000000000001'
const email='a@example.invalid',user={id:A,sessionId:S,email,email_confirmed_at:'2026-01-01'}
const auth='Bearer abc.def.ghi',deadline='2027-01-08T00:00:00Z'
const action=(action='schedule')=>({action,confirm:action,password:'example-password'})
function harness(overrides={}){
 const calls=[]
 const deps={assertReady:async()=>true,verifyUser:async token=>{calls.push(['verify',token]);return user},
 allowAttempt:async id=>{calls.push(['throttle',id]);return true},
 reauthenticate:async args=>{calls.push(['reauth',args.userId,args.email]);return true},
 transition:async args=>{calls.push(['transition',args]);return {status:args.action==='restore'?'active':args.action==='delete_now'?'purging':args.action==='status'?'active':'scheduled',purgeAt:deadline,leaseToken:'private',email}},
 ...overrides}
 return {deps,calls}
}
test('status requires server-verified identity but not a fresh password',async()=>{
 const {deps,calls}=harness()
 const r=await handleDeletionRequest(deps,{authorization:auth,body:{action:'status'}})
 assert.equal(r.status,200)
 assert.deepEqual(calls,[['verify','abc.def.ghi'],['transition',{accountId:A,sessionId:S,action:'status'}]])
 assert.deepEqual(Object.keys(r.body).sort(),['purgeAt','status'])
})
test('mutations derive account from verified identity, require confirmation and reauth',async()=>{
 for(const name of ['schedule','delete_now','restore']){
  const {deps,calls}=harness()
  const r=await handleDeletionRequest(deps,{authorization:auth,body:action(name)})
  assert.equal(r.status,200)
  assert.deepEqual(calls.map(x=>x[0]),['verify','throttle','reauth','verify','transition'])
  assert.deepEqual(calls.at(-1)[1],{accountId:A,sessionId:S,action:name})
  assert.doesNotMatch(JSON.stringify(r),/private|example-password|example.invalid/)
 }
})
test('no client-chosen UUID, email or action substitution',async()=>{
 for(const body of [{...action(),accountId:B},{...action(),email:'b@example.invalid'},{...action(),confirm:'delete_now'}, {action:'claim_due'}, {action:'status',password:'x'}]){
  const {deps,calls}=harness()
  assert.equal((await handleDeletionRequest(deps,{authorization:auth,body})).status,400)
  assert.equal(calls.length,0)
 }
})
test('disabled, missing auth, throttled, failed password and changed account cannot mutate',async()=>{
 for(const [overrides,authorization,status] of [
  [{assertReady:async()=>false},auth,503],[{},null,401],[{verifyUser:async()=>null},auth,401],
  [{allowAttempt:async()=>false},auth,429],[{reauthenticate:async()=>false},auth,403],
  [{verifyUser:async()=>({...user,email_confirmed_at:null})},auth,403],
  [{verifyUser:(()=>{let n=0;return async()=>++n===1?user:{...user,id:B}})()},auth,401]
 ]){
  const {deps,calls}=harness(overrides)
  assert.equal((await handleDeletionRequest(deps,{authorization,body:action()})).status,status)
  assert.ok(!calls.some(x=>x[0]==='transition'))
 }
})
test('malformed/ambiguous server response is never reported as success',async()=>{
 for(const transition of [async()=>({status:'scheduled'}),async()=>({status:'active'}),async()=>{throw Error('private error')} ]){
  const {deps}=harness({transition})
  assert.deepEqual(await handleDeletionRequest(deps,{authorization:auth,body:action()}),{status:503,body:{code:'check_status'}})
 }
})
test('fresh password session must match both user IDs and be revoked locally',async()=>{
 for(const [id,signOutError,expected] of [[A,null,true],[B,null,false],[A,Error('failed'),false]]){
  let signedOut=false
  const verify=createPasswordReauthentication(()=>({auth:{
   signInWithPassword:async input=>{assert.deepEqual(input,{email,password:'pw'});return {data:{user:{id},session:{access_token:'temporary',user:{id}}}}},
   signOut:async opts=>{assert.deepEqual(opts,{scope:'local'});signedOut=true;return {error:signOutError}}
  }}))
  assert.equal(await verify({userId:A,email,password:'pw'}),expected)
  assert.equal(signedOut,true)
 }
})
