import test from 'node:test'
import assert from 'node:assert/strict'
import {newQueuedRow,versionedQueueClient} from './helpers/versionedQueueClient.js'
import {queueUpserts,queueUpsert,upsertOfflineFirst,readOwnedRecoveryQueue,syncOfflineQueue,getPendingOfflineCount,setOfflineSyncOwner,inspectDiaryConflict,resolveDiaryConflict} from '../src/offline.js'
const storage=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
const owner='diary-revision-owner',old='2026-12-15T10:00:00Z',edit='2026-12-15T11:00:00Z',later='2026-12-15T12:00:00Z'
test('repeated edits preserve original base; conflict stays durable while unrelated workout syncs',async()=>{
 setOfflineSyncOwner(owner)
 const op={userId:owner,table:'hydration_entries',dedupeKey:'water-1',baseRevision:{kind:'update',updatedAt:old},payload:{id:'water-1',user_id:owner,updated_at:edit,amount_oz:16}}
 await queueUpsert(op)
 await queueUpsert({...op,baseRevision:{kind:'update',updatedAt:edit},payload:{...op.payload,updated_at:later,amount_oz:24}})
 await queueUpsert(newQueuedRow(owner,'training_sessions',{id:'workout-1'}))
 const pending=await readOwnedRecoveryQueue(owner)
 assert.deepEqual(pending.find(x=>x.table==='hydration_entries').baseRevision,op.baseRevision)
 let workoutWrites=0,diaryWrites=0
 const client={from(table){
  if(table==='training_sessions')return versionedQueueClient({onWrite:async()=>{workoutWrites++;return null}}).from(table)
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
 await queueUpsert(newQueuedRow(userId,'training_sessions',{id:'independent-workout'}));
 let writes=0;
 const client={from(table){
  if(table==='training_sessions')return versionedQueueClient({onWrite:async()=>{writes++;return null}}).from(table);
  const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{id:'legacy-water',user_id:userId,updated_at:old,amount_oz:24},error:null}),upsert:()=>{throw Error('Unexpected legacy overwrite')},update:()=>{throw Error('Unexpected legacy update')}};
  return q;
 }};
 const result=await syncOfflineQueue(client,userId);
 assert.equal(result.synced,1);assert.equal(result.pending,1);assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(writes,1);
 assert.equal((await readOwnedRecoveryQueue(userId))[0].payload.amount_oz,12);
});

test('review requires exact owner and unchanged device and server versions; explicit rebase is durable',async()=>{
 const userId='review-owner',id='review-water',stamp='2026-12-15T10:00:00Z';
 setOfflineSyncOwner(userId);
 const op=await queueUpsert({userId,table:'hydration_entries',needsReview:true,baseRevision:{kind:'unknown'},payload:{id,user_id:userId,amount_oz:12,updated_at:edit}});
 let remote={id,user_id:userId,amount_oz:24,updated_at:stamp},writes=0;
 const client={from(){
  const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:{...remote},error:null}),update:()=>{writes++;throw Error('Unexpected write during review')}};
  return q;
 }};
 const review=await inspectDiaryConflict(client,userId,op.id);
 assert.equal(review.local.amount_oz,12);assert.equal(review.server.amount_oz,24);
 setOfflineSyncOwner('different-user');
 await assert.rejects(resolveDiaryConflict(client,{userId,review,choice:'device'}),/original account/);
 setOfflineSyncOwner(userId);
 remote={...remote,amount_oz:32,updated_at:later};
 await assert.rejects(resolveDiaryConflict(client,{userId,review,choice:'device'}),/version changed/);
 const refreshed=await inspectDiaryConflict(client,userId,op.id);
 assert.deepEqual(await resolveDiaryConflict(client,{userId,review:refreshed,choice:'device'}),{queued:true});
 const [pending]=await readOwnedRecoveryQueue(userId);
 assert.equal(pending.payload.amount_oz,12);assert.equal(pending.baseRevision.updatedAt,later);
 assert.equal(pending.needsReview,false);assert.notEqual(pending.id,op.id);assert.equal(writes,0);
 await assert.rejects(resolveDiaryConflict(client,{userId,review:refreshed,choice:'account',persistAccountVersion:()=>true}),/edit changed/);
});
test('keeping account version requires successful cache persistence; missing rows are never automatically restored',async()=>{
 const userId='account-choice-owner';setOfflineSyncOwner(userId);
 const op=await queueUpsert({userId,table:'nutrition_entries',needsReview:true,payload:{id:'missing',user_id:userId,name:'Test',updated_at:edit}});
 const client={from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};return q}};
 const review=await inspectDiaryConflict(client,userId,op.id);
 await assert.rejects(resolveDiaryConflict(client,{userId,review,choice:'device'}),/missing/);
 await assert.rejects(resolveDiaryConflict(client,{userId,review,choice:'account',persistAccountVersion:()=>false}),/still preserved/);
 assert.equal(getPendingOfflineCount(userId),1);
 let persisted=false;
 await resolveDiaryConflict(client,{userId,review,choice:'account',persistAccountVersion:value=>{assert.equal(value.row,null);assert.equal(value.id,'missing');persisted=true;return true}});
 assert.equal(persisted,true);assert.equal(getPendingOfflineCount(userId),0);
});

// A preserved conflict must not indefinitely queue unrelated workout saves.
test('independent guarded workout saves online while a paused workout stays recoverable',async()=>{
 const userId='independent-workout-owner';setOfflineSyncOwner(userId)
 const paused=newQueuedRow(userId,'planned_workouts',{id:'old-plan',status:'started'},{needsReview:true,dedupeKey:'planned:old-plan'})
 await queueUpsert(paused)
 let writes=[]
 const client=versionedQueueClient({onWrite:async(table,row)=>{writes.push(row.id);return null}})
 const fresh=newQueuedRow(userId,'planned_workouts',{id:'new-plan',status:'planned'},{dedupeKey:'planned:new-plan'})
 const result=await upsertOfflineFirst(client,fresh)
 assert.equal(result.error,null);assert.equal(result.offline,false);assert.deepEqual(writes,['new-plan'])
 const rows=await readOwnedRecoveryQueue(userId)
 assert.equal(rows.length,1);assert.equal(rows[0].payload.id,'old-plan');assert.equal(rows[0].needsReview,true)
 const same=await upsertOfflineFirst(client,{...paused,payload:{...paused.payload,status:'started',updated_at:later}})
 assert.equal(same.offline,true);assert.deepEqual(writes,['new-plan'])
 assert.equal((await readOwnedRecoveryQueue(userId))[0].needsReview,true)
 const linked=await upsertOfflineFirst(client,newQueuedRow(userId,'training_sessions',{id:'linked-result',planned_workout_id:'old-plan'}))
 assert.equal(linked.offline,true);assert.deepEqual(writes,['new-plan'])
})
test('a transient failure still queues new workout rather than bypassing unsynced writes',async()=>{
 const userId='blocked-network-owner';setOfflineSyncOwner(userId)
 await queueUpsert(newQueuedRow(userId,'planned_workouts',{id:'first-plan'}))
 const client=versionedQueueClient({onWrite:async()=>Object.assign(Error('Failed to fetch'),{code:'NETWORK'})})
 const result=await upsertOfflineFirst(client,newQueuedRow(userId,'planned_workouts',{id:'second-plan'}))
 assert.equal(result.offline,true);assert.equal(getPendingOfflineCount(userId),2)
})

// The first write may succeed after a local autosave replaces its queue row.
test('a confirmed plan replay advances only its newer local replacement base',async()=>{
 const userId='in-flight-plan-owner';setOfflineSyncOwner(userId)
 const op=newQueuedRow(userId,'planned_workouts',{id:'same-plan',status:'started',workout:{set:1}},{dedupeKey:'planned:same-plan'})
 await queueUpsert(op)
 let writes=0
 const client=versionedQueueClient({onWrite:async()=>{
  if(++writes===1){
   await queueUpsert({...op,payload:{...op.payload,updated_at:edit,workout:{set:2}}})
   await queueUpsert({...op,payload:{...op.payload,updated_at:later,workout:{set:3}}})
  }
  return null
 }})
 const first=await syncOfflineQueue(client,userId)
 assert.equal(first.synced,1);assert.equal(first.pending,1)
 const [pending]=await readOwnedRecoveryQueue(userId)
 assert.deepEqual(pending.baseRevision,{kind:'update',updatedAt:op.payload.updated_at})
 assert.equal(pending.payload.workout.set,3)
 const second=await syncOfflineQueue(client,userId)
 assert.equal(second.pending,0);assert.equal(second.error,null);assert.equal(writes,2)
 assert.equal(client.rows.get('planned_workouts:same-plan').workout.set,3)
})
test('a real remote change after a confirmed plan replay still pauses its local replacement',async()=>{
 const userId='in-flight-remote-owner';setOfflineSyncOwner(userId)
 const op=newQueuedRow(userId,'planned_workouts',{id:'remote-plan',status:'started',workout:{set:1}},{dedupeKey:'planned:remote-plan'})
 await queueUpsert(op)
 let writes=0
 const client=versionedQueueClient({onWrite:async()=>{
  if(++writes===1)await queueUpsert({...op,payload:{...op.payload,updated_at:edit,workout:{set:2}}})
  return null
 }})
 await syncOfflineQueue(client,userId)
 client.rows.set('planned_workouts:remote-plan',{...op.payload,updated_at:later,workout:{set:9}})
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(result.pending,1);assert.equal(writes,1)
 assert.equal(client.rows.get('planned_workouts:remote-plan').workout.set,9)
 const [pending]=await readOwnedRecoveryQueue(userId)
 assert.equal(pending.needsReview,true);assert.equal(pending.payload.workout.set,2)
})
test('a linked workout completion is not rebased by a single plan receipt',async()=>{
 const userId='in-flight-completion-owner';setOfflineSyncOwner(userId)
 const op=newQueuedRow(userId,'planned_workouts',{id:'finish-plan',status:'started',workout:{set:1}},{dedupeKey:'planned:finish-plan'})
 await queueUpsert(op)
 const client=versionedQueueClient({onWrite:async()=>{
  await queueUpserts([{...op,completionGroup:'finish-plan',payload:{...op.payload,updated_at:edit,status:'completed'}},newQueuedRow(userId,'training_sessions',{id:'finish-history',planned_workout_id:'finish-plan'},{completionGroup:'finish-plan'})])
  return null
 }})
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.pending,2)
 const rows=await readOwnedRecoveryQueue(userId)
 assert.deepEqual(rows.find(row=>row.table==='planned_workouts').baseRevision,{kind:'insert'})
 assert.equal(rows.find(row=>row.table==='planned_workouts').payload.status,'completed')
})
