import test from 'node:test'
import assert from 'node:assert/strict'
import {createAccountDeletionClient,deletionStatus,deletionChoices} from '../src/accountDeletionClient.js'
test('only appropriate actions shown for each server state',()=>{
 assert.deepEqual(deletionChoices('active'),['schedule','delete_now'])
 assert.deepEqual(deletionChoices('scheduled'),['restore','delete_now'])
 for(const status of ['purging','deleted',null])assert.deepEqual(deletionChoices(status),[])
})
test('server deadline required; no optimistic state or private fields',()=>{
 assert.throws(()=>deletionStatus({status:'scheduled'}))
 assert.throws(()=>deletionStatus({status:'unknown'}))
 assert.deepEqual(deletionStatus({status:'active',leaseToken:'secret'}),{status:'active',purgeAt:null})
})
test('only confirmed action and password sent, no account UUID',async()=>{
 const client=createAccountDeletionClient({invoke:async(name,{body})=>{
  assert.equal(name,'account-deletion')
  assert.deepEqual(body,{action:'restore',confirm:'restore',password:'test'})
  return {data:{status:'active'}}
 }})
 assert.equal((await client('restore','test')).status,'active')
})
test('ambiguous request never claims success',async()=>{
 const client=createAccountDeletionClient({invoke:async()=>({error:Error('network')})})
 await assert.rejects(client('delete_now','test'),/Check account status/)
})
