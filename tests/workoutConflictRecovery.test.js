import test from 'node:test'
import assert from 'node:assert/strict'
import {queueUpsert,queueUpserts,keepDeviceActiveWorkout,readOwnedRecoveryQueue,syncOfflineQueue,inspectDiaryConflict,keepAccountWorkoutConflict,readWorkoutRecoveryCopies,setOfflineSyncOwner,writeOfflineState,readOfflineState} from '../src/offline.js'
import {newQueuedRow,versionedQueueClient,testRevision} from './helpers/versionedQueueClient.js'
const storage=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}})
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
test('legacy workout writes never overwrite or recreate records without a known revision',async()=>{
 const userId='legacy-workout-owner';setOfflineSyncOwner(userId)
 const local={id:'plan',user_id:userId,status:'started',updated_at:testRevision,workout:{note:'local'}}
 const remote={...local,workout:{note:'server'}}
 const op=await queueUpsert({userId,table:'planned_workouts',payload:local})
 await queueUpsert({userId,table:'planned_workouts',payload:{...local,id:'missing'}})
 const client=versionedQueueClient({rows:new Map([['planned_workouts:plan',remote]]),onWrite:async()=>{throw Error('Unexpected write')}})
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.pending,2);assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT')
 assert.equal(client.rows.get('planned_workouts:plan').workout.note,'server')
 assert.equal((await readOwnedRecoveryQueue(userId)).every(item=>item.needsReview),true)
 const review=await inspectDiaryConflict(client,userId,op.id)
 assert.deepEqual(review.local,local);assert.deepEqual(review.server,remote)
})
test('keeping account retains complete recovery copy, isolates accounts, and retires only the reviewed edit',async()=>{
 const userId='recovery-owner';setOfflineSyncOwner(userId)
 const local={id:'local-session',user_id:userId,planned_workout_id:'plan',updated_at:testRevision,workout:{note:'device detail'}}
 const remote={...local,id:'remote-session',workout:{note:'account detail'}}
 const op=await queueUpsert(newQueuedRow(userId,'training_sessions',local,{needsReview:true}))
 const sibling=await queueUpsert(newQueuedRow(userId,'planned_workouts',{id:'plan',status:'completed'}))
 const other=await queueUpsert(newQueuedRow('other-owner','planned_workouts',{id:'other'}))
 writeOfflineState(userId,'app-core',{completedTrainingSessions:[local,{id:'unrelated'}],todayCompletedWorkouts:[local]})
 const client=versionedQueueClient({rows:new Map([['training_sessions:remote-session',remote]]),onWrite:async()=>{throw Error('Unexpected write')}})
 const review=await inspectDiaryConflict(client,userId,op.id)
 assert.equal(review.server.id,'remote-session')
 setOfflineSyncOwner('other-owner')
 await assert.rejects(keepAccountWorkoutConflict(client,{userId,review}),/original account/)
 assert.deepEqual(readWorkoutRecoveryCopies(userId),[])
 setOfflineSyncOwner(userId)
 client.rows.set('training_sessions:remote-session',{...remote,workout:{note:'another change'}})
 await assert.rejects(keepAccountWorkoutConflict(client,{userId,review}),/changed/)
 client.rows.set('training_sessions:remote-session',remote)
 const old=localStorage.setItem
 localStorage.setItem=(k,v)=>{if(k.includes('workout-conflict-recovery-v1'))throw Error('Quota');old(k,v)}
 try{await assert.rejects(keepAccountWorkoutConflict(client,{userId,review}),/retain the recovery copy/)}
 finally{localStorage.setItem=old}
 assert.equal((await readOwnedRecoveryQueue(userId)).length,2)
 await keepAccountWorkoutConflict(client,{userId,review})
 assert.deepEqual(readWorkoutRecoveryCopies(userId)[0].local,local)
 const remaining=await readOwnedRecoveryQueue(userId)
 assert.equal(remaining.length,1);assert.equal(remaining[0].id,sibling.id);assert.equal(remaining[0].needsReview,true)
 assert.equal((await readOwnedRecoveryQueue('other-owner'))[0].id,other.id)
 assert.deepEqual(readOfflineState(userId,'app-core').completedTrainingSessions,[{id:'unrelated'}])
 assert.equal((await syncOfflineQueue(client,userId)).pending,1)
})

test('a conflicted completion pauses its plan and shared result without blocking unrelated work',async()=>{
 const userId='linked-workout-owner';setOfflineSyncOwner(userId)
 const planId='plan-group',sharedId='shared-group'
 await queueUpsert(newQueuedRow(userId,'planned_workouts',{id:planId,status:'completed'},{completionGroup:planId}))
 await queueUpsert(newQueuedRow(userId,'training_sessions',{id:'session-group',planned_workout_id:planId,shared_session_id:sharedId},{completionGroup:planId,needsReview:true}))
 await queueUpsert({userId,table:'session_results',onConflict:'session_id,user_id',completionGroup:planId,baseRevision:{kind:'insert'},payload:{session_id:sharedId,user_id:userId,updated_at:testRevision,total_volume:123}})
 await queueUpsert(newQueuedRow(userId,'planned_workouts',{id:'unrelated-plan',status:'started'}))
 const writes=[]
 const client=versionedQueueClient({onWrite:async(table,row)=>{writes.push([table,row.id]);return null}})
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,1);assert.equal(result.pending,3)
 assert.deepEqual(writes,[['planned_workouts','unrelated-plan']])
 assert.equal((await readOwnedRecoveryQueue(userId)).every(item=>item.needsReview),true)
})
test('legacy shared results cannot overwrite another device or silently recreate a missing result',async()=>{
 const userId='legacy-shared-owner';setOfflineSyncOwner(userId)
 const local={session_id:'shared-result',user_id:userId,updated_at:testRevision,total_volume:100}
 await queueUpsert({userId,table:'session_results',onConflict:'session_id,user_id',payload:local})
 const remote={...local,total_volume:200}
 const client=versionedQueueClient({rows:new Map([['session_results:shared-result',remote]]),onWrite:async()=>{throw Error('Unexpected overwrite')}})
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.pending,1);assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT')
 const [op]=await readOwnedRecoveryQueue(userId)
 const review=await inspectDiaryConflict(client,userId,op.id)
 assert.equal(review.server.total_volume,200)
 await keepAccountWorkoutConflict(client,{userId,review})
 assert.equal(readWorkoutRecoveryCopies(userId)[0].local.total_volume,100)
 assert.equal((await readOwnedRecoveryQueue(userId)).length,0)
})

test('active draft recovery rebases progress only and never reopens a terminal plan',async()=>{
 const userId='active-recovery-owner';setOfflineSyncOwner(userId)
 const local={id:'active-plan',user_id:userId,status:'started',updated_at:testRevision,workout:{note:'saved progress'},title:'Old title'}
 const server={...local,title:'New title',updated_at:'2026-12-15T11:00:00Z',workout:{note:'account progress'}}
 const op=await queueUpsert({userId,table:'planned_workouts',payload:local,needsReview:true})
 const client=versionedQueueClient({rows:new Map([['planned_workouts:active-plan',server]])})
 const review=await inspectDiaryConflict(client,userId,op.id)
 client.rows.set('planned_workouts:active-plan',{...server,status:'completed'})
 await assert.rejects(keepDeviceActiveWorkout(client,{userId,review}),/changed/)
 const terminal=await inspectDiaryConflict(client,userId,op.id)
 await assert.rejects(keepDeviceActiveWorkout(client,{userId,review:terminal}),/changed/)
 client.rows.set('planned_workouts:active-plan',server)
 await keepDeviceActiveWorkout(client,{userId,review})
 const [pending]=await readOwnedRecoveryQueue(userId)
 assert.equal(pending.payload.title,'New title');assert.equal(pending.payload.workout.note,'saved progress')
 assert.equal(pending.baseRevision.updatedAt,server.updated_at)
 assert.equal((await syncOfflineQueue(client,userId)).pending,0)
 assert.equal(client.rows.get('planned_workouts:active-plan').workout.note,'saved progress')
 assert.equal(readWorkoutRecoveryCopies(userId)[0].local.title,'Old title')
})
test('completion groups use one RPC and retain every row until a verified receipt',async()=>{
 const userId='atomic-queue-owner';setOfflineSyncOwner(userId)
 const id='atomic-plan'
 await queueUpserts([newQueuedRow(userId,'planned_workouts',{id,status:'completed'},{completionGroup:id}),newQueuedRow(userId,'training_sessions',{id:'atomic-history',planned_workout_id:id},{completionGroup:id})])
 let calls=0
 const client={from(){throw Error('Unexpected individual write')},rpc:async(name,args)=>{
  calls++;assert.equal(name,'workset_complete_workout');assert.equal(args.p_plan.id,id);assert.equal(args.p_session.planned_workout_id,id)
  return calls===1?{data:null,error:{message:'Network acknowledgement lost'}}:{data:{committed:true,session_id:'atomic-history'},error:null}
 }}
 assert.equal((await syncOfflineQueue(client,userId)).pending,2)
 assert.equal((await syncOfflineQueue(client,userId)).pending,0);assert.equal(calls,2)
})
test('transaction conflict marks entire group for review; no individual fallback',async()=>{
 const userId='atomic-conflict-owner';setOfflineSyncOwner(userId)
 const id='conflict-plan'
 await queueUpserts([newQueuedRow(userId,'planned_workouts',{id,status:'completed'},{completionGroup:id}),newQueuedRow(userId,'training_sessions',{id:'conflict-history',planned_workout_id:id},{completionGroup:id})])
 const client={from(){throw Error('Unexpected partial write')},rpc:async()=>({data:null,error:{code:'40001',message:'Plan changed'}})}
 const result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,0);assert.equal(result.pending,2)
 assert.equal((await readOwnedRecoveryQueue(userId)).every(op=>op.needsReview),true)
})

test('strength maxima are one durable transaction and conflicts retain both values',async()=>{
 const userId='strength-pair-owner';setOfflineSyncOwner(userId)
 const one={user_id:userId,squat:225,bench:200,deadlift:300,press:100,updated_at:testRevision}
 const training={...one,squat:191.25,bench:170,deadlift:255,press:85}
 await queueUpserts([
  {userId,table:'one_rep_maxes',onConflict:'user_id',payload:one,strengthGroup:true,baseRevision:{kind:'insert'}},
  {userId,table:'training_maxes',onConflict:'user_id',payload:training,strengthGroup:true,baseRevision:{kind:'insert'}},
 ])
 let calls=0
 const client={from(){throw Error('Unexpected independent max write')},rpc:async(name,args)=>{
  assert.equal(name,'workset_save_strength_maxes')
  assert.deepEqual(args.p_one,one);assert.deepEqual(args.p_training,training)
  return ++calls===1?{error:{message:'Network acknowledgement lost'}}:{data:{committed:true,user_id:userId}}
 }}
 assert.equal((await syncOfflineQueue(client,userId)).pending,2)
 assert.equal((await syncOfflineQueue(client,userId)).pending,0)
 assert.equal(calls,2)
 await queueUpserts([
  {userId,table:'one_rep_maxes',onConflict:'user_id',payload:one,strengthGroup:true,baseRevision:{kind:'insert'}},
  {userId,table:'training_maxes',onConflict:'user_id',payload:training,strengthGroup:true,baseRevision:{kind:'insert'}},
 ])
 const conflict=await syncOfflineQueue({from:client.from,rpc:async()=>({error:{code:'40001',message:'Changed'}})},userId)
 assert.equal(conflict.pending,2);assert.equal(conflict.synced,0)
 assert.equal((await readOwnedRecoveryQueue(userId)).every(op=>op.needsReview),true)
})
test('legacy strength maxima never overwrite current records without a reviewed pair',async()=>{
 const userId='legacy-strength-owner';setOfflineSyncOwner(userId)
 const local={user_id:userId,squat:225,updated_at:testRevision}
 const remote={...local,squat:300}
 const op=await queueUpsert({userId,table:'one_rep_maxes',onConflict:'user_id',payload:local})
 const client=versionedQueueClient({rows:new Map([['one_rep_maxes:'+userId,remote]]),onWrite:async()=>{throw Error('Unexpected overwrite')}})
 assert.equal((await syncOfflineQueue(client,userId)).pending,1)
 const review=await inspectDiaryConflict(client,userId,op.id)
 assert.equal(review.server.squat,300)
 await keepAccountWorkoutConflict(client,{userId,review})
 assert.equal(readWorkoutRecoveryCopies(userId)[0].local.squat,225)
 assert.equal((await readOwnedRecoveryQueue(userId)).length,0)
})
