import test from 'node:test'
import assert from 'node:assert/strict'
import {processInviteEmail} from '../../supabase/functions/workset-invite-email/delivery.mjs'
const actor='e2000000-0000-4000-8000-000000000001',relatedId='e2000000-0000-4000-8000-000000000011'
const claim={status:'claimed',id:'e2000000-0000-4000-8000-000000000021',claimToken:'2026-12-28T22:00:00.123456+00:00',email:'receiver@example.invalid',title:'Invitation',body:'<unsafe>&'}
function setup({claimResponse={data:claim},finishResponse={data:true},sendResult=true,sendThrows=false}={}){
 const calls=[],keys=[],stages=[]
 const opts={actor,relatedId,kind:'friend_request',from:'test@example.invalid',page:'https://example.invalid/',report:s=>stages.push(s),
 rpc:async(name,args)=>{calls.push([name,args]);return name==='workset_invite_email_claim'?claimResponse:finishResponse},
 send:async(payload,key)=>{keys.push(key);assert.match(payload.html,/&lt;unsafe&gt;&amp;/);assert.deepEqual(payload.to,[claim.email]);if(sendThrows)throw Error('network');return sendResult}}
 return {calls,keys,stages,opts}
}
test('preference/claim lookup error fails closed; opt-out, missing, expired never send',async()=>{
 for(const v of [{error:{code:'42501'}},{data:{status:'opted_out'}},{data:{status:'not_found'}},{data:{status:'expired'}},{data:{status:'already_processing'}},{data:{status:'already_sent'}},{data:null}]){
  const {opts,calls,keys}=setup({claimResponse:v})
  assert.notEqual((await processInviteEmail(opts)).status,'sent');assert.equal(calls.length,1);assert.equal(keys.length,0)
 }
})
test('accepted provider and exact persisted finish required for sent',async()=>{
 const {opts,calls,keys}=setup();assert.equal((await processInviteEmail(opts)).status,'sent')
 assert.deepEqual(calls[1],['workset_invite_email_finish',{p_actor:actor,p_id:claim.id,p_claim:claim.claimToken}])
 assert.deepEqual(keys,['workset-invite/'+claim.id])
})
test('provider failure or ambiguous timeout retains lease and never finalizes',async()=>{
 for(const options of [{sendResult:false},{sendThrows:true}]){
  const {opts,calls,stages}=setup(options);assert.equal((await processInviteEmail(opts)).status,'unavailable');assert.equal(calls.length,1);assert.deepEqual(stages,['provider_unconfirmed'])
 }
})
test('finish errors or zero changed rows not sent; stable key on fresh lease',async()=>{
 for(const finishResponse of [{error:{code:'42501'}},{data:false},{data:null}]){
  const {opts,calls,keys,stages}=setup({finishResponse})
  assert.deepEqual(await processInviteEmail(opts),{status:'delivery_unconfirmed',http:503})
  assert.equal(calls.length,2);assert.deepEqual(stages,['delivery_status_unconfirmed'])
  const next=setup({claimResponse:{data:{...claim,claimToken:'2026-12-28T22:11:00+00:00'}}})
  await processInviteEmail(next.opts);assert.deepEqual(next.keys,keys)
 }
})
