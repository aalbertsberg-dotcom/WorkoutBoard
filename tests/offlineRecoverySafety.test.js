import test from 'node:test'
import assert from 'node:assert/strict'
import {replayInsertClient} from './helpers/offlineReplayClient.js'
import {persistWorkoutDraft,recoverWorkoutDraft,clearWorkoutDraft} from '../src/durableStore.js'
import {queueUpsert,queueUpserts,pendingCompletedWorkouts,mergePendingHistory,getPendingOfflineCount,syncOfflineQueue,reconcileCachedWorkouts,capturePendingWorkoutReads,mergePendingWorkoutReads} from '../src/offline.js'

const map=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:key=>map.get(key)??null,
  setItem:(key,value)=>{map.set(key,String(value))},
  removeItem:key=>{map.delete(key)}
}})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})

test('workout drafts are scoped by account even if planned workout identifier matches',async()=>{
 const planned='planned-common-100'
 const a='user-a-100',b='user-b-100'
 assert.equal(await persistWorkoutDraft(a,planned,{exercise:'Bench',sets:[1,2]}),true)
 assert.deepEqual((await recoverWorkoutDraft(a,planned))?.value?.sets,[1,2])
 assert.equal(await recoverWorkoutDraft(b,planned),null,'Account B must not see A draft')
 await clearWorkoutDraft(b,planned)
 assert.deepEqual((await recoverWorkoutDraft(a,planned))?.value?.sets,[1,2],
   'Account B cannot delete another account draft')
 await clearWorkoutDraft(a,planned)
 assert.equal(await recoverWorkoutDraft(a,planned),null)
})

test('legacy unscoped workout draft remains recoverable without losing earlier offline progress',async()=>{
 const planned='legacy-200',a='user-a-200'
 map.set('wb-planned-draft-'+planned,JSON.stringify({exercise:'Squat'}))
 map.set('wb-planned-draft-ts-'+planned,String(Date.now()))
 assert.equal((await recoverWorkoutDraft(a,planned))?.value?.exercise,'Squat')
 await persistWorkoutDraft(a,planned,{exercise:'Deadlift'})
 assert.equal(await recoverWorkoutDraft('user-b-200',planned),null)
 await clearWorkoutDraft(a,planned)
})

test('offline queue rejects another account owner in any pending operation',async()=>{
 const a='user-a-300',b='user-b-300'
 await assert.rejects(queueUpsert({userId:a,table:'training_sessions',
   payload:{id:'mismatch',user_id:b}}),/owner does not match/)
 assert.equal(getPendingOfflineCount(a),0)
})

test('offline deduplication preserves different tables and retries an interrupted sync',async()=>{
 const userId='user-a-400', key='same-id'
 await queueUpsert({userId,table:'nutrition_entries',dedupeKey:key,
   payload:{id:'food',user_id:userId,calories:200,updated_at:'2026-12-14T17:00:00Z'}})
 await queueUpsert({userId,table:'training_sessions',dedupeKey:key,
   payload:{id:'workout',user_id:userId,title:'Today'}})
 await queueUpsert({userId,table:'nutrition_entries',dedupeKey:key,
   payload:{id:'food',user_id:userId,calories:250,updated_at:'2026-12-14T18:00:00Z'}})
 assert.equal(getPendingOfflineCount(userId),2,
   'Updating food must not erase pending workout')
 let fail=true
 const sent=[]
 const client=replayInsertClient(async(table,payload)=>{
   sent.push({table,payload})
   if(fail){fail=false;return {error:new Error('Network temporarily unavailable')}}
   return {error:null}
 })
 let result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,0)
 assert.equal(result.pending,2)
 result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,2)
 assert.equal(result.pending,0)
 assert.deepEqual(sent.slice(-2).map(x=>x.table),['training_sessions','nutrition_entries'],
   'Both different table updates were synced')
 assert.equal(sent.at(-1).payload.calories,250)
})


test('finished workout queues its plan and history together and remains visible while offline',async()=>{
 const userId='finish-batch-user',id='finish-batch-plan'
 await queueUpserts([{userId,table:'planned_workouts',payload:{id,user_id:userId,status:'completed'},dedupeKey:'planned:'+id},{userId,table:'training_sessions',payload:{id,user_id:userId,planned_workout_id:id,completed_at:'2026-12-05T10:00:00Z',total_volume:18720,workout:{exercises:[{name:'Leg press'}]}},dedupeKey:'training:'+id}])
 const pending=pendingCompletedWorkouts(userId)
 assert.equal(pending.length,1)
 assert.equal(pending[0].total_volume,18720)
 assert.equal(pending[0].__pendingSync,true)
 assert.equal(pendingCompletedWorkouts('other-user').length,0)
 assert.equal(mergePendingHistory([{id,completed_at:'2026-12-05T10:00:00Z'}],pending).length,1)
 const failed=await syncOfflineQueue({from:()=>({upsert:async()=>({error:new Error('network unavailable')})})},userId)
 assert.equal(failed.pending,2)
 assert.equal(pendingCompletedWorkouts(userId).length,1)
 await syncOfflineQueue({from:()=>({upsert:async()=>({error:null})})},userId)
 assert.equal(pendingCompletedWorkouts(userId).length,0)
})


test('offline reopen cannot resume a completed plan from a stale app-core snapshot',async()=>{
 const userId='abrupt-close-user',id='abrupt-close-plan',day='2026-12-05';
 const cached={plannedToday:{id,user_id:userId,status:'started'},resumeStandalonePlan:{id,user_id:userId,status:'started'},todayCompletedWorkouts:[],completedTrainingSessions:[]};
 await queueUpserts([{userId,table:'planned_workouts',payload:{id,user_id:userId,status:'completed'}},{userId,table:'training_sessions',payload:{id,user_id:userId,planned_workout_id:id,completed_at:day+'T10:00:00Z',session_date:day,total_volume:1180}}]);
 const recovered=reconcileCachedWorkouts(userId,cached,day);
 assert.equal(recovered.plannedToday,null);assert.equal(recovered.resumeStandalonePlan,null);
 assert.equal(recovered.todayCompletedWorkouts.length,1);assert.equal(recovered.completedTrainingSessions[0].total_volume,1180);
 assert.equal(reconcileCachedWorkouts('unrelated',cached,day).completedTrainingSessions.length,0);
 await syncOfflineQueue({from:()=>({upsert:async()=>({error:null})})},userId);
});

test('offline cold reopen recovers a newly queued workout absent from the older screen cache',async()=>{
 const userId='new-offline-plan-user',day='2026-12-11',id='new-offline-plan'
 const workout={standalone:true,started_explicitly:true,exercises:[{name:'Bench Press',sets:[{weight:135,reps:8}]}]}
 const row={id,user_id:userId,status:'started',scheduled_date:day,created_at:day+'T12:00:00Z',workout}
 const cached={plannedToday:null,resumeStandalonePlan:null,completedTrainingSessions:[],todayCompletedWorkouts:[]}
 await queueUpsert({userId,table:'planned_workouts',payload:row,dedupeKey:'planned:'+id})
 assert.deepEqual(reconcileCachedWorkouts(userId,cached,day).plannedToday,row)
 assert.deepEqual(reconcileCachedWorkouts(userId,cached,'2026-12-12',{preferredId:id}).plannedToday,row)
 assert.equal(reconcileCachedWorkouts(userId,cached,'2026-12-12').plannedToday,null)
 assert.equal(reconcileCachedWorkouts('different-owner',cached,day).plannedToday,null)
 assert.equal(reconcileCachedWorkouts(userId,cached,day,{cancelledIds:[id]}).plannedToday,null)
 assert.equal(reconcileCachedWorkouts(userId,cached,day,{cancelledBefore:Date.parse(day+'T13:00:00Z')}).plannedToday,null)
 await queueUpserts([{userId,table:'planned_workouts',payload:{...row,status:'completed'},dedupeKey:'planned:'+id},
 {userId,table:'training_sessions',payload:{id,user_id:userId,planned_workout_id:id,completed_at:day+'T13:00:00Z',session_date:day}}])
 const recovered=reconcileCachedWorkouts(userId,{...cached,plannedToday:row},day,{preferredId:id})
 assert.equal(recovered.plannedToday,null)
 assert.equal(recovered.completedTrainingSessions.length,1)
 const server=new Map()
 const client={from:table=>({upsert:async payload=>{server.set(table+':'+payload.id,payload);return {error:null}}})}
 await Promise.all([syncOfflineQueue(client,userId),syncOfflineQueue(client,userId)])
 assert.equal([...server.keys()].filter(k=>k.startsWith('training_sessions:')).length,1)
 assert.equal(getPendingOfflineCount(userId),0)
})
test('a queued but not explicitly started scheduled workout is not auto-resumed',async()=>{
 const userId='scheduled-only-user',day='2026-12-11'
 await queueUpsert({userId,table:'planned_workouts',payload:{id:'scheduled-only',user_id:userId,status:'planned',scheduled_date:day,workout:{tracking_program_key:'archive:example'}}})
 assert.equal(reconcileCachedWorkouts(userId,{},day).plannedToday,null)
 assert.equal(reconcileCachedWorkouts(userId,{plannedToday:{id:'foreign',user_id:'other',status:'started'}},day).plannedToday,null)
 await syncOfflineQueue({from:()=>({upsert:async()=>({error:null})})},userId)
})

test('a server read started before replay cannot hide a locally completed workout or reopen its plan',async()=>{
 const userId='read-race-owner',day='2026-12-11',id='read-race-plan'
 const stale={id,user_id:userId,status:'started',scheduled_date:day,workout:{started_explicitly:true}}
 const result={id,user_id:userId,planned_workout_id:id,session_date:day,completed_at:day+'T12:00:00Z',total_volume:1337}
 await queueUpserts([{userId,table:'planned_workouts',payload:{...stale,status:'completed'}},{userId,table:'training_sessions',payload:result}])
 const before=await capturePendingWorkoutReads(userId)
 await syncOfflineQueue({from:()=>({upsert:async()=>({error:null})})},userId)
 assert.equal(getPendingOfflineCount(userId),0)
 const merged=mergePendingWorkoutReads(userId,{activeRows:[stale],completedRows:[],today:day,before})
 assert.equal(merged.activeRows.length,0)
 assert.equal(merged.completedRows.length,1)
 assert.equal(merged.completedRows[0].total_volume,1337)
 const confirmed=mergePendingWorkoutReads(userId,{activeRows:[stale],completedRows:[result],today:day,before})
 assert.deepEqual(confirmed.completedRows,[result])
 assert.equal(confirmed.activeRows.length,0)
 assert.equal(mergePendingWorkoutReads('other-owner',{before,today:day}).completedRows.length,0)
})
test('a newer server plan is not overwritten by a pending older active snapshot',async()=>{
 const userId='read-active-owner',day='2026-12-11',id='read-active-plan'
 const base={id,user_id:userId,status:'started',scheduled_date:day,workout:{started_explicitly:true},updated_at:day+'T11:00:00Z'}
 await queueUpsert({userId,table:'planned_workouts',payload:base})
 const before=await capturePendingWorkoutReads(userId)
 const server={...base,updated_at:day+'T12:00:00Z',workout:{...base.workout,note:'newer server note'}}
 assert.deepEqual(mergePendingWorkoutReads(userId,{activeRows:[server],today:day,before}).activeRows,[server])
 assert.deepEqual(mergePendingWorkoutReads(userId,{today:day,before}).activeRows,[base])
 assert.equal(mergePendingWorkoutReads(userId,{today:'2026-12-12',before}).activeRows.length,0)
 await syncOfflineQueue({from:()=>({upsert:async()=>({error:null})})},userId)
})
