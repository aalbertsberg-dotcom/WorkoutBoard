import test from 'node:test'
import assert from 'node:assert/strict'
import {runOperatorCompletionNotice} from '../scripts/operator-completion-notice.mjs'

test('operator completion test uses real adapter but only fixed recipient, stable key and explicit synthetic label',async()=>{
 const requests=[]
 const fake=async(url,options)=>{requests.push({url,options,body:JSON.parse(options.body)});return new Response(JSON.stringify({id:'synthetic-provider-id'}),{status:200,headers:{'Content-Type':'application/json'}})}
 for(let i=0;i<2;i++){
  assert.deepEqual(await runOperatorCompletionNotice({apiKey:'synthetic-key',fetchImpl:fake}),{status:'sent',providerAccepted:true,httpStatus:200,providerId:'synthetic-provider-id'})
 }
 assert.equal(requests.length,2)
 for(const {url,options,body} of requests){
  assert.equal(url,'https://api.resend.com/emails')
  assert.equal(options.redirect,'error')
  assert.deepEqual(body.to,['workset@aalbertsberg.us'])
  assert.match(body.subject,/^\[WORKSET TEST - NO ACCOUNT DELETED\]/)
  assert.match(body.text,/No account was deleted/)
  assert.match(body.text,/Copies you previously downloaded/)
 }
 assert.equal(requests[0].options.headers['Idempotency-Key'],requests[1].options.headers['Idempotency-Key'])
})
test('operator completion test fails closed on provider rejection, missing id, and missing secret',async()=>{
 for(const [status,value] of [[403,{error:'denied'}],[200,{}]]){
  const result=await runOperatorCompletionNotice({apiKey:'synthetic-key',fetchImpl:async()=>new Response(JSON.stringify(value),{status})})
  assert.equal(result.providerAccepted,false)
  assert.equal(result.status,'retry')
 }
 await assert.rejects(runOperatorCompletionNotice({}),/RESEND_API_KEY/)
})
