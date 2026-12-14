import test from 'node:test'
import assert from 'node:assert/strict'
import {replayInsertClient} from './helpers/offlineReplayClient.js'
import {queueUpserts, getPendingOfflineCount, syncOfflineQueue, upsertOfflineFirst, setOfflineSyncOwner} from '../src/offline.js'

test('account switch during replay stops subsequent requests, preserves pending edits and resumes only for the original owner',async()=>{
 const storage=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}})
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
 const a='account-a',b='account-b'
 const operation=(userId,id)=>({userId,table:'hydration_entries',payload:{id,user_id:userId,amount_oz:8,updated_at:'2026-12-14T18:00:00Z'}})
 setOfflineSyncOwner(a)
 await queueUpserts([operation(a,'a-first'),operation(a,'a-second'),operation(b,'b-first')])
 const calls=[]
 let release,started
 const firstStarted=new Promise(resolve=>{started=resolve})
 const firstResponse=new Promise(resolve=>{release=resolve})
 const client=replayInsertClient(async (_table,payload)=>{
  calls.push(payload.id)
  if(payload.id==='a-first'){started();await firstResponse}
  return {error:null}
 })
 const replay=syncOfflineQueue(client,a)
 await firstStarted
 setOfflineSyncOwner(b)
 release()
 const interrupted=await replay
 assert.equal(interrupted.synced,1)
 assert.equal(interrupted.pending,1)
 assert.match(interrupted.error.message,/Account changed/)
 assert.deepEqual(calls,['a-first'])
 const stale=await upsertOfflineFirst(client,operation(a,'a-late'))
 assert.equal(stale.offline,true)
 assert.equal(stale.error,null)
 assert.equal(getPendingOfflineCount(a),2)
 assert.deepEqual(calls,['a-first'])
 await syncOfflineQueue(client,b)
 assert.deepEqual(calls,['a-first','b-first'])
 assert.equal(getPendingOfflineCount(b),0)
 setOfflineSyncOwner(null)
 const signedOut=await syncOfflineQueue(client,a)
 assert.match(signedOut.error.message,/Account changed/)
 assert.equal(signedOut.pending,2)
 assert.deepEqual(calls,['a-first','b-first'])
 setOfflineSyncOwner(a)
 const resumed=await syncOfflineQueue(client,a)
 assert.equal(resumed.pending,0)
 assert.deepEqual(calls,['a-first','b-first','a-second','a-late'])
})

test('conflicted diary edits remain queued while an independent workout syncs',async()=>{
 const owner='conflict-owner',time='2026-12-14T18:00:00Z';
 setOfflineSyncOwner(owner);
 await queueUpserts([
  {userId:owner,table:'hydration_entries',payload:{id:'conflict-water',user_id:owner,updated_at:time,amount_oz:8}},
  {userId:owner,table:'training_sessions',payload:{id:'independent-workout',user_id:owner}}
 ]);
 const writes=[];
 const client={from(table){
  if(table==='hydration_entries'){
   const chain={select:()=>chain,eq:()=>chain,maybeSingle:async()=>({data:{id:'conflict-water',user_id:owner,updated_at:'2026-12-14T19:00:00Z',amount_oz:24},error:null})};
   return chain;
  }
  return {upsert:async row=>{writes.push(row.id);return {error:null}}};
 }};
 const result=await syncOfflineQueue(client,owner);
 assert.equal(result.synced,1);
 assert.equal(result.pending,1);
 assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT');
 assert.deepEqual(writes,['independent-workout']);
 const retry=await syncOfflineQueue(client,owner);
 assert.equal(retry.synced,0);
 assert.equal(retry.pending,1);
 assert.deepEqual(writes,['independent-workout']);
});
