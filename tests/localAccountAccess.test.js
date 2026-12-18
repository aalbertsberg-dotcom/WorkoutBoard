import test from 'node:test'
import assert from 'node:assert/strict'
import {localAccessKey,sessionLineage,rememberLocalAccess,hasLocalAccess,clearLocalAccess,grantRemoteAccess,revokeRemoteAccess,remoteAccessAllowed,createAccountGatedFetch} from '../src/localAccountAccess.js'
import {erasedPrefix} from '../src/deviceErasure.js'
const userId='00000000-0000-4000-8000-000000000001',sessionId='00000000-0000-4000-8000-000000000002'
const token=(sub,sid,version=1)=>'header.'+Buffer.from(JSON.stringify({sub,session_id:sid,version})).toString('base64url')+'.signature'
const session={user:{id:userId},access_token:token(userId,sessionId)}
const storage=()=>{const entries=new Map();return {getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,String(v)),removeItem:k=>entries.delete(k)}}
test('local access is tied to the previously verified session lineage, including tokenless offline mirror',()=>{
 const local=storage()
 assert.equal(hasLocalAccess(session,local),false)
 assert.deepEqual(sessionLineage(session),{userId,sessionId})
 assert.equal(rememberLocalAccess(session,local),true)
 const offline={user:session.user,offline:true,local_session_id:sessionId}
 assert.equal(hasLocalAccess(offline,local),true)
 assert.equal(hasLocalAccess({...session,access_token:token(userId,sessionId,2)},local),true)
 assert.equal(hasLocalAccess({...session,access_token:token(userId,userId)},local),false)
 assert.equal(hasLocalAccess({...offline,local_session_id:undefined},local),false)
 assert.equal(rememberLocalAccess(offline,local),false)
 assert.equal(hasLocalAccess({...offline,user:{id:sessionId}},local),false)
 local.setItem(erasedPrefix+userId,'confirmed')
 assert.equal(hasLocalAccess(offline,local),false)
 clearLocalAccess(local)
 assert.equal(local.getItem(localAccessKey),null)
})
test('remote gate fails closed, including stale tokens and reconnection before fresh authorization',async()=>{
 const origin='https://staging.example.test'
 let requests=0
 const fetcher=createAccountGatedFetch({origin,fetchImpl:async()=>{requests++;return {ok:true}}})
 const req=(path,accessToken=session.access_token)=>fetcher(origin+path,{headers:{Authorization:'Bearer '+accessToken}})
 revokeRemoteAccess()
 assert.equal(remoteAccessAllowed(userId,session.access_token),false)
 await assert.rejects(req('/rest/v1/training_sessions'),/Network access unavailable/)
 await req('/functions/v1/account-deletion')
 await req('/auth/v1/token')
 grantRemoteAccess(session)
 assert.equal(remoteAccessAllowed(userId,session.access_token),true)
 await req('/rest/v1/training_sessions')
 await assert.rejects(req('/rest/v1/training_sessions',token(userId,sessionId,2)),/Network access unavailable/)
 revokeRemoteAccess()
 await assert.rejects(req('/rest/v1/rpc/workset_complete_workout'),/Network access unavailable/)
 await assert.rejects(req('/storage/v1/object/private'),/Network access unavailable/)
 await assert.rejects(fetcher('https://other.example.test/rest/v1/training_sessions'),/Unexpected API origin/)
 assert.equal(requests,3)
})
