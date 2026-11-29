import test from 'node:test'
import assert from 'node:assert/strict'
import {persistWorkoutDraft,recoverWorkoutDraft,clearWorkoutDraft} from '../src/durableStore.js'
import {queueUpsert,getPendingOfflineCount,syncOfflineQueue} from '../src/offline.js'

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
   payload:{id:'food',user_id:userId,calories:200}})
 await queueUpsert({userId,table:'training_sessions',dedupeKey:key,
   payload:{id:'workout',user_id:userId,title:'Today'}})
 await queueUpsert({userId,table:'nutrition_entries',dedupeKey:key,
   payload:{id:'food',user_id:userId,calories:250}})
 assert.equal(getPendingOfflineCount(userId),2,
   'Updating food must not erase pending workout')
 let fail=true
 const sent=[]
 const client={from(table){return {upsert:async(payload)=>{
   sent.push({table,payload})
   if(fail){fail=false;return {error:new Error('Network temporarily unavailable')}}
   return {error:null}
 }}}}
 let result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,0)
 assert.equal(result.pending,2)
 result=await syncOfflineQueue(client,userId)
 assert.equal(result.synced,2)
 assert.equal(result.pending,0)
 assert.deepEqual(sent.slice(-2).map(x=>x.table),['training_sessions','nutrition_entries'].sort().reverse().reverse().sort(),
   'Both different table updates were synced')
 assert.equal(sent.at(-1).payload.calories,250)
})
