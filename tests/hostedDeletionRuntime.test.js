import test from 'node:test'
import assert from 'node:assert/strict'
import {createHostedErasureDependencies,PRODUCTION} from '../supabase/functions/_shared/restrictedErasureAdapter.mjs'
import {hostedRequestEnabled,readBoundedBody,readRuntime} from '../supabase/functions/_shared/deletionRuntime.mjs'
const scope={accountId:'f3100000-0000-4000-8000-000000000001',leaseToken:'f3100000-0000-4000-8000-000000000002'}
test('hosted worker requires exact project, enabled flag and database gate; no bare legacy RPC',async()=>{
 let gate={ready:false,intake:false,fulfillment:false},calls=[],deleted=0
 const client={supabaseUrl:PRODUCTION,rpc:()=>{throw Error('Bare RPC forbidden')},auth:{admin:{updateUserById:async id=>({data:{user:{id}}}),deleteUser:async()=>{deleted++;return {error:null}}}}}
 const runtimeCall=async(operation,args)=>{
  calls.push([operation,args])
  if(operation==='readiness')return gate
  if(!gate.fulfillment)throw Error('Paused')
  if(args.action==='claim')return scope
  if(args.action==='inventory')return {authPresent:true,objects:[]}
  if(args.action==='authorize')return true
  throw Error('Unexpected operation')
 }
 const disabled=createHostedErasureDependencies({client,projectUrl:PRODUCTION,enabled:false,runtimeCall})
 assert.equal(await disabled.assertReady(),false);assert.deepEqual(calls,[])
 const deps=createHostedErasureDependencies({client,projectUrl:PRODUCTION,enabled:true,runtimeCall})
 assert.equal(await deps.assertReady(),false)
 await assert.rejects(deps.claim())
 gate={ready:true,intake:true,fulfillment:true}
 assert.equal(await deps.assertReady(),true)
 assert.deepEqual(await deps.claim(),scope)
 assert.equal(await deps.hardDeleteAuth(scope),false)
 assert.equal(await deps.authorizeFinalDeletion(scope),true)
 gate={ready:true,intake:false,fulfillment:false}
 await assert.rejects(deps.hardDeleteAuth(scope))
 assert.equal(deleted,0)
})
test('bounded request and exact project flags fail closed',async()=>{
 assert.equal(hostedRequestEnabled(PRODUCTION,'false'),false)
 assert.equal(hostedRequestEnabled(PRODUCTION+'.invalid','true'),false)
 assert.equal(hostedRequestEnabled(PRODUCTION,'true'),true)
 await assert.rejects(readRuntime(async()=>({ready:false,intake:true,fulfillment:true})))
 assert.deepEqual(await readBoundedBody(new Request('https://example.invalid',{method:'POST',body:'{}'}),32),{})
 await assert.rejects(readBoundedBody(new Request('https://example.invalid',{method:'POST',body:'x'.repeat(33)}),32))
})
