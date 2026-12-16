import test from 'node:test'
import assert from 'node:assert/strict'
import {queueUpserts,queueUpsert,readOwnedRecoveryQueue,syncOfflineQueue,getPendingOfflineCount,setOfflineSyncOwner} from '../src/offline.js'
const storage=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
const owner='diary-revision-owner',old='2026-12-15T10:00:00Z',edit='2026-12-15T11:00:00Z',later='2026-12-15T12:00:00Z'
test('repeated edits preserve original base; conflict stays durable while unrelated workout syncs',async()=>{
 setOfflineSyncOwner(owner)
 const op={userId:owner,table:'hydration_entries',dedupeKey:'water-1',baseRevision:{kind:'update',updatedAt:old},payload:{id:'water-1',user_id:owner,updated_at:edit,amount_oz:16}}
 await queueUpsert(op)
 await queueUpsert({...op,baseRevision:{kind:'update',updatedAt:edit},payload:{...op.payload,updated_at:later,amount_oz:24}})
 await queueUpsert({userId:owner,table:'training_sessions',payload:{id:'workout-1',user_id:owner}})
 const pending=await readOwnedRecoveryQueue(owner)
 assert.deepEqual(pending.find(x=>x.table==='hydration_entries').baseRevision,op.baseRevision)
 let workoutWrites=0,diaryWrites=0
 const client={from(table){
  if(table==='training_sessions')return {upsert:async()=>{workoutWrites++;return {error:null}}}
  const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{...op.payload,updated_at:'2026-12-15T10:30:00Z',amount_oz:8},error:null}),update:()=>{diaryWrites++;throw Error('Unexpected overwrite')},upsert:()=>{diaryWrites++;throw Error('Unexpected insert')}}
  return q
 }}
 const result=await syncOfflineQueue(client,owner)
 assert.equal(result.synced,1);assert.equal(result.pending,1);assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT')
 assert.equal(workoutWrites,1);assert.equal(diaryWrites,0)
 assert.equal((await readOwnedRecoveryQueue(owner))[0].payload.amount_oz,24)
 assert.equal(getPendingOfflineCount('other'),0)
})


test('legacy unversioned diary operations remain recoverable without blocking unrelated workout replay',async()=>{
 const userId='legacy-diary-owner';setOfflineSyncOwner(userId);
 await queueUpsert({userId,table:'hydration_entries',payload:{id:'legacy-water',user_id:userId,updated_at:edit,amount_oz:12}});
 await queueUpsert({userId,table:'training_sessions',payload:{id:'independent-workout',user_id:userId}});
 let writes=0;
 const client={from(table){
  if(table==='training_sessions')return {upsert:async()=>{writes++;return {error:null}}};
  const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{id:'legacy-water',user_id:userId,updated_at:old,amount_oz:24},error:null}),upsert:()=>{throw Error('Unexpected legacy overwrite')},update:()=>{throw Error('Unexpected legacy update')}};
  return q;
 }};
 const result=await syncOfflineQueue(client,userId);
 assert.equal(result.synced,1);assert.equal(result.pending,1);assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(writes,1);
 assert.equal((await readOwnedRecoveryQueue(userId))[0].payload.amount_oz,12);
});
