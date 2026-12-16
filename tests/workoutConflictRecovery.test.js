import test from 'node:test'
import assert from 'node:assert/strict'
import {queueUpsert,readOwnedRecoveryQueue,syncOfflineQueue,inspectDiaryConflict,keepAccountWorkoutConflict,readWorkoutRecoveryCopies,setOfflineSyncOwner,writeOfflineState,readOfflineState} from '../src/offline.js'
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
