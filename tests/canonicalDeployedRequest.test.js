import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handleDeletionRequest} from '../supabase/staging/functions/account-deletion/accountDeletionRequest.mjs'
import {createDeletionRequestDependencies} from '../supabase/staging/functions/account-deletion/accountDeletionServiceAdapter.mjs'

// Isolated request-boundary tests only: no network, worker, production credentials or mutations.
const userId='00000000-0000-4000-8000-000000000001'
const sessionId='00000000-0000-4000-8000-000000000002'
const bearer='Bearer test.token.value'
const deps=overrides=>({
 assertReady:async()=>true,
 verifyUser:async()=>({id:userId,sessionId}),
 transition:async()=>{throw Error('Unexpected transition')},
 ...overrides
})
test('deployed staging request returns unavailable without invoking authentication when disabled',async()=>{
 const result=await handleDeletionRequest(deps({assertReady:async()=>false,verifyUser:async()=>{throw Error('Unexpected auth')}}),{authorization:bearer,body:{action:'status'}})
 assert.deepEqual(result,{status:503,body:{code:'unavailable'}})
})
test('status cannot accept a client-selected account identifier',async()=>{
 const result=await handleDeletionRequest(deps({verifyUser:async()=>{throw Error('Unexpected auth')}}),{authorization:bearer,body:{action:'status',accountId:userId}})
 assert.deepEqual(result,{status:400,body:{code:'invalid_request'}})
})
test('status response comes only from verified caller and excludes internal identifiers',async()=>{
 const result=await handleDeletionRequest(deps({transition:async args=>{
  assert.deepEqual(args,{accountId:userId,sessionId,action:'status'})
  return {status:'active',accountId:userId,leaseToken:sessionId}
 }}),{authorization:bearer,body:{action:'status'}})
 assert.deepEqual(result,{status:200,body:{status:'active'}})
})
test('adapter rejects an unverified or missing session before database transition',async()=>{
 const adapter=createDeletionRequestDependencies({
  assertReady:async()=>true,
  authVerifier:{auth:{getUser:async()=>({data:{user:{id:userId}},error:null})}},
  serviceClient:{rpc:async()=>{throw Error('Unexpected RPC')}},
  createEphemeralClient:()=>{throw Error('Unexpected reauthentication')}
 })
 assert.equal(await adapter.verifyUser('invalid-token'),null)
})
test('deployed endpoint remains explicitly confined to staging and synthetic accounts',()=>{
 const index=readFileSync(new URL('../supabase/staging/functions/account-deletion/index.ts',import.meta.url),'utf8')
 assert.ok(index.includes("const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'"))
 assert.ok(index.includes("Deno.env.get('SUPABASE_URL')!==STAGE"))
 assert.ok(index.includes('ws-stage-')&&index.includes('example'))
 assert.ok(!index.includes('lplybuzlgowxeszkvtqe'))
})
