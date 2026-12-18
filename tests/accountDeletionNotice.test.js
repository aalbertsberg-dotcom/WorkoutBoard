import test from 'node:test'
import assert from 'node:assert/strict'
import {processDeletionNotice,createResendDeletionSender} from '../supabase/functions/_shared/accountDeletionNotice.mjs'
const id='00000000-0000-4000-8000-000000000001',token='00000000-0000-4000-8000-000000000002'
const job={noticeId:id,leaseToken:token,recipientEmail:'a@example.invalid'}
test('stable provider key, no recipient in completion response, fenced finish',async()=>{
 const calls=[]
 const deps={assertReady:async()=>true,claim:async()=>job,
 send:async x=>{calls.push(x);return true},finish:async x=>{calls.push(x);return true}}
 assert.deepEqual(await processDeletionNotice(deps),{status:'sent'})
 assert.deepEqual(calls,[{to:job.recipientEmail,idempotencyKey:'workset-account-deleted/'+id},{noticeId:id,leaseToken:token,outcome:'sent'}])
})
test('ambiguous provider acceptance or finish failures are retryable',async()=>{
 for(const send of [async()=>false,async()=>{throw Error('network')}]){
  let outcome
  assert.deepEqual(await processDeletionNotice({assertReady:async()=>true,claim:async()=>job,send,finish:async x=>{outcome=x.outcome;return true}}),{status:'retry'})
  assert.equal(outcome,'retry')
 }
 assert.deepEqual(await processDeletionNotice({assertReady:async()=>true,claim:async()=>job,send:async()=>true,finish:async()=>false}),{status:'retry'})
})
test('Resend adapter posts fixed transactional message with idempotency and no redirects',async()=>{
 const send=createResendDeletionSender({apiKey:'synthetic-test-key',from:'WorkSet <test@example.invalid>',fetchImpl:async(url,opts)=>{
  assert.equal(url,'https://api.resend.com/emails')
  assert.equal(opts.redirect,'error')
  assert.equal(opts.headers['Idempotency-Key'],'workset-account-deleted/'+id)
  assert.deepEqual(JSON.parse(opts.body).to,[job.recipientEmail])
  return {ok:true,json:async()=>({id:'accepted'})}
 }})
 assert.equal(await send({to:job.recipientEmail,idempotencyKey:'workset-account-deleted/'+id}),true)
})
