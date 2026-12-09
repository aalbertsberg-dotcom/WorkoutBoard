import test from 'node:test'
import assert from 'node:assert/strict'
import {createDeletionRequestDependencies} from '../supabase/functions/_shared/accountDeletionServiceAdapter.mjs'
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',S='10000000-0000-4000-8000-000000000001'
const token=(sub=A,session_id=S)=>'a.'+Buffer.from(JSON.stringify({sub,session_id})).toString('base64url')+'.c'
function setup({user={id:A,email:'a@example.invalid'},valid=true}={}){
 const calls=[]
 const deps=createDeletionRequestDependencies({assertReady:async()=>true,authVerifier:{auth:{getUser:async jwt=>{calls.push(['getUser',jwt]);return {data:{user}}}}},
 serviceClient:{rpc:async(name,args)=>{calls.push([name,args]);return {data:name==='workset_deletion_session_valid'?valid:true}}},
 createEphemeralClient:()=>{throw Error('not required for this test')}})
 return {deps,calls}
}
test('exact verified token and live session required before returning identity',async()=>{
 const {deps,calls}=setup()
 assert.equal((await deps.verifyUser(token())).sessionId,S)
 assert.deepEqual(calls,[['getUser',token()],['workset_deletion_session_valid',{p_account:A,p_session:S}]])
})
test('substitution, invalid session and revoked session fail closed',async()=>{
 for(const [opts,jwt] of [[{},token(B)],[{},token(A,'bad')],[{valid:false},token()],[{user:null},token()]]){
  const {deps}=setup(opts);assert.equal(await deps.verifyUser(jwt),null)
 }
})
test('throttle and transition both bound to original verified session',async()=>{
 const {deps,calls}=setup()
 await deps.allowAttempt(A,S)
 await deps.transition({accountId:A,sessionId:S,action:'restore'})
 assert.deepEqual(calls,[['workset_deletion_allow_attempt',{p_account:A,p_session:S}],['workset_deletion_request_for_session',{p_account:A,p_session:S,p_action:'restore'}]])
})
