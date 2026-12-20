import test from 'node:test'
import assert from 'node:assert/strict'
import {newQueuedRow,versionedQueueClient} from './helpers/versionedQueueClient.js'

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
  a.queueUpsert(newQueuedRow(userId,'training_sessions',{id:'workout',completed_at:'2026-12-07T12:00:00Z'})),
  b.queueUpsert(newQueuedRow(userId,'planned_workouts',{id:'plan',status:'started'}))
 ])
 assert.equal(a.getPendingOfflineCount(userId),2)
 assert.equal(b.getPendingOfflineCount(userId),2)
 navigator.onLine=true
 const sent=[],client=versionedQueueClient({onWrite:async(table,row)=>{sent.push([table,row.id]);return null}})
 await Promise.all([a.syncOfflineQueue(client,userId),b.syncOfflineQueue(client,userId)])
 assert.deepEqual(sent.sort(),[['planned_workouts','plan'],['training_sessions','workout']])
 assert.equal(a.getPendingOfflineCount(userId),0)
 assert.equal(b.getPendingOfflineCount(userId),0)
})

test('cancellation queue acquisition times out without a late write',async()=>{
 const store=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}})
 let release,blocked
 const gate=new Promise(r=>{release=r})
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false,locks:{request(name,options,fn){
  if(blocked)return gate.then(fn)
  return fn()
 }}}})
 const module=await import('../src/offline.js?cancel-timeout')
 await module.hydrateOfflineQueue()
 blocked=true
 await assert.rejects(module.queueUpsert(newQueuedRow('owner','planned_workouts',{id:'plan',status:'skipped'}),{waitMs:5}),/Local storage is busy/)
 release()
 await module.refreshOfflineQueue()
 assert.equal(module.getPendingOfflineCount('owner'),0)
})
