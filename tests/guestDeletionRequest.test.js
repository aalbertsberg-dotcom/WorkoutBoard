import test from 'node:test'
import assert from 'node:assert/strict'
import {handleGuestDeletionRequest} from '../supabase/staging/functions/account-deletion/guestDeletionRequest.mjs'
const id='10000000-0000-4000-8000-000000000004',sessionId='20000000-0000-4000-8000-000000000004'
const auth='Bearer verified-token'
const expiry='2099-01-01T00:05:00Z'
function fixture(overrides={}){
 const calls=[]
 const deps={assertReady:async()=>true,verifyUser:async()=>({id,sessionId,isAnonymous:true}),guestTransition:async args=>{calls.push(args);return args.action==='challenge'?{status:'challenge_ready',expiresAt:expiry}:{status:'purging',purgeAt:expiry,leaseToken:'private'}},...overrides}
 return {deps,calls,request:body=>handleGuestDeletionRequest(deps,{authorization:auth,body})}
}
test('disabled candidate and untrusted identities cannot reach the transition',async()=>{
 for(const override of [{assertReady:async()=>false},{verifyUser:async()=>null},{verifyUser:async()=>({id,sessionId,isAnonymous:false})},{verifyUser:async()=>({id,sessionId,isAnonymous:true,email:'linked@example.invalid'})},{verifyUser:async()=>({id,isAnonymous:true})}]){
  const f=fixture(override)
  assert.ok((await f.request({action:'guest_challenge'})).status>=400)
  assert.equal(f.calls.length,0)
 }
})
test('challenge requires exact request, creates a random secret and stores only digest',async()=>{
 const f=fixture()
 for(const body of [{action:'guest_challenge',accountId:id},{action:'guest_delete_now',confirmation:'DELETE',challenge:'bad'},{action:'guest_delete_now',confirmation:'DELETE',challenge:'a'.repeat(64),userId:id},{action:'schedule'}])assert.equal((await f.request(body)).status,400)
 assert.equal(f.calls.length,0)
 const a=await f.request({action:'guest_challenge'})
 const b=await f.request({action:'guest_challenge'})
 assert.equal(a.status,200);assert.match(a.body.challenge,/^[0-9a-f]{64}$/)
 assert.notEqual(a.body.challenge,b.body.challenge)
 assert.notEqual(f.calls[0].digest,a.body.challenge)
 assert.deepEqual(Object.keys(f.calls[0]).sort(),['accountId','action','digest','sessionId'])
 const c=await f.request({action:'guest_delete_now',confirmation:'DELETE',challenge:a.body.challenge})
 assert.deepEqual(c,{status:200,body:{status:'purging',purgeAt:expiry}})
 assert.equal(f.calls[2].digest,f.calls[0].digest)
 assert.equal(f.calls[2].accountId,id);assert.equal(f.calls[2].sessionId,sessionId)
})
test('database denial, throttle and ambiguous response are not successful deletion',async()=>{
 for(const [value,code] of [[{status:'denied'},403],[{status:'rate_limited'},429],[{status:'deleted'},503]]){
  const f=fixture({guestTransition:async()=>value})
  assert.equal((await f.request({action:'guest_delete_now',confirmation:'DELETE',challenge:'a'.repeat(64)})).status,code)
 }
 const f=fixture({guestTransition:async()=>{throw Error('secret provider detail')}})
 assert.deepEqual(await f.request({action:'guest_challenge'}),{status:503,body:{code:'check_status'}})
})
