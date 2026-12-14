import test from 'node:test'
import assert from 'node:assert/strict'
import {replayInsertClient} from './helpers/offlineReplayClient.js'

test('independent tabs preserve both queued entries and replay each once',async()=>{
 const store=new Map(),chains=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}})
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false,locks:{request(name,options,fn){
  const prior=chains.get(name)||Promise.resolve()
  const run=prior.catch(()=>{}).then(fn)
  chains.set(name,run.catch(()=>{}));return run
 }}}})
 const a=await import('../src/offline.js?tab=a'),b=await import('../src/offline.js?tab=b')
 await Promise.all([a.hydrateOfflineQueue(),b.hydrateOfflineQueue()])
 const userId='test-user'
 await Promise.all([
  a.queueUpsert({userId,table:'training_sessions',payload:{id:'workout',user_id:userId,completed_at:'2026-12-07T12:00:00Z'}}),
  b.queueUpsert({userId,table:'hydration_entries',payload:{id:'water',user_id:userId,amount_oz:8,updated_at:'2026-12-14T18:00:00Z'}})
 ])
 assert.equal(a.getPendingOfflineCount(userId),2)
 assert.equal(b.getPendingOfflineCount(userId),2)
 navigator.onLine=true
 const sent=[],client=replayInsertClient(async (table,row)=>{sent.push([table,row.id]);return {error:null}})
 await Promise.all([a.syncOfflineQueue(client,userId),b.syncOfflineQueue(client,userId)])
 assert.deepEqual(sent.sort(),[['hydration_entries','water'],['training_sessions','workout']])
 assert.equal(a.getPendingOfflineCount(userId),0)
 assert.equal(b.getPendingOfflineCount(userId),0)
})
