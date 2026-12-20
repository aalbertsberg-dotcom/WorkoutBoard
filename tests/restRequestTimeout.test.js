import test from 'node:test'
import assert from 'node:assert/strict'
import {boundedRestFetch} from '../src/restRequestTimeout.js'
test('stalled REST request aborts with a network timeout, while auth is not timed out',async()=>{
 const fetcher=async(input,init)=>{if(String(input).includes('/auth/'))return 'auth';return new Promise((_,reject)=>init.signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}))}
 const fetch=boundedRestFetch(fetcher,'https://example.test',5)
 await assert.rejects(fetch('https://example.test/rest/v1/planned_workouts'),/Network request timed out/)
 assert.equal(await fetch('https://example.test/auth/v1/user'),'auth')
})
