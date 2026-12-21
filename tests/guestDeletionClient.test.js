import test from 'node:test'
import assert from 'node:assert/strict'
import {createGuestDeletionClient,guestDeletionPreviewEnabled} from '../src/guestDeletionClient.js'
test('guest preview only accepts exact DEV loopback and explicit flag',()=>{
 const local={dev:true,flag:'true',url:'http://127.0.0.1:54321'}
 assert.equal(guestDeletionPreviewEnabled(local),true)
 for(const args of [{...local,dev:false},{...local,flag:'false'},{...local,url:'https://lplybuzlgowxeszkvtqe.supabase.co'},{...local,url:'https://wcycxkncsnfitsgkaycq.supabase.co'},{...local,url:'http://127.0.0.1:54321.evil.invalid'}])assert.equal(guestDeletionPreviewEnabled(args),false)
})
test('guest client sends no target identity or password; validates server response',async()=>{
 const bodies=[]
 const request=createGuestDeletionClient({enabled:true,token:'fixture-token',fetchImpl:async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:54329/guest-deletion')
  assert.equal(options.headers.Authorization,'Bearer fixture-token')
  const body=JSON.parse(options.body);bodies.push(body)
  return {ok:true,json:async()=>body.action==='guest_challenge'?{status:'challenge_ready',challenge:'a'.repeat(64),expiresAt:'2099-01-01T00:00:00Z'}:{status:body.action==='status'?'active':'purging'}}
 }})
 assert.deepEqual(await request('status'),{status:'active'})
 const proof=await request('guest_challenge')
 assert.deepEqual(await request('guest_delete_now',proof.challenge),{status:'purging'})
 assert.deepEqual(bodies,[{action:'status'},{action:'guest_challenge'},{action:'guest_delete_now',confirmation:'DELETE',challenge:'a'.repeat(64)}])
 await assert.rejects(request('schedule'))
})
test('disabled, expired, ambiguous or fabricated completion fails closed',async()=>{
 const blocked=createGuestDeletionClient({enabled:false,token:'fixture',fetchImpl:()=>{throw Error('Must not fetch')}})
 await assert.rejects(blocked('status'),/unavailable/)
 for(const value of [{status:'deleted'},{status:'active'},{status:'purging',error:'fake'}]){
  const request=createGuestDeletionClient({enabled:true,token:'fixture',fetchImpl:async()=>({ok:value.status!=='purging',json:async()=>value})})
  await assert.rejects(request('guest_delete_now','a'.repeat(64)))
 }
 const expired=createGuestDeletionClient({enabled:true,token:'fixture',fetchImpl:async()=>({ok:true,json:async()=>({status:'challenge_ready',challenge:'a'.repeat(64),expiresAt:'2000-01-01'})})})
 await assert.rejects(expired('guest_challenge'),/Invalid confirmation/)
})
