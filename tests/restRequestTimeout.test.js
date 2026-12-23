import test from 'node:test'
import assert from 'node:assert/strict'
import {boundedRestFetch,boundedPasswordFetch} from '../src/restRequestTimeout.js'
test('stalled REST request aborts with a network timeout, while auth is not timed out',async()=>{
 const fetcher=async(input,init)=>{if(String(input).includes('/auth/'))return 'auth';return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))}
 const fetch=boundedRestFetch(fetcher,'https://example.test',5)
 await assert.rejects(fetch('https://example.test/rest/v1/planned_workouts'),/Network request timed out/)
 assert.equal(await fetch('https://example.test/auth/v1/user'),'auth')
})

test('password grant timeout aborts the actual request while refresh, logout, and other origins are untouched',async()=>{
 const observed=[]
 const transport=async(input,init)=>{
  const url=new URL(String(input));observed.push({path:url.pathname,grant:url.searchParams.get('grant_type'),signal:init.signal})
  if(url.searchParams.get('grant_type')==='password'&&url.origin==='https://example.test')return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))
  return new Response('{}',{status:200})
 }
 const fetch=boundedPasswordFetch(transport,'https://example.test',5)
 await assert.rejects(fetch('https://example.test/auth/v1/token?grant_type=password'),/Sign-in network request timed out/)
 assert.equal(observed[0].signal.aborted,true)
 await fetch('https://example.test/auth/v1/token?grant_type=refresh_token')
 await fetch('https://example.test/auth/v1/logout')
 await fetch('https://other.test/auth/v1/token?grant_type=password')
 assert.ok(observed.slice(1).every(entry=>entry.signal===undefined))
})
test('password grant preserves a successful response body and error status',async()=>{
 const fetch=boundedPasswordFetch(async()=>new Response(JSON.stringify({message:'Invalid login credentials'}),{status:400,headers:{'content-type':'application/json'}}),'https://example.test')
 const result=await fetch('https://example.test/auth/v1/token?grant_type=password')
 assert.equal(result.status,400)
 assert.deepEqual(await result.json(),{message:'Invalid login credentials'})
})
