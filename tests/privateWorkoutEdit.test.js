import test from 'node:test'
import assert from 'node:assert/strict'
import {canEditPrivateWorkout,updatePrivateWorkout} from '../src/privateWorkoutEdit.js'
const owner='owner',row={id:'workout',user_id:owner,status:'private',title:'Original',format:'AMRAP',minutes:null,steps:['10 squats','Rest, then "go"','Path \\ example'],created_at:'2026-12-31T12:00:00Z',reviewed_at:null}
const draft={title:'Corrected',format:'EMOM',minutes:'8',steps:'12 squats\nRest 2 minutes'}
function mock({stale=false,changed={}}={}){
 let call={payload:null}
 return {call,rpc(name,payload){
  call.name=name;call.payload=payload
  return {async maybeSingle(){return {data:stale?null:{...row,title:payload.p_title,format:payload.p_format,minutes:payload.p_minutes,steps:payload.p_steps,...changed},error:null}}}
 }}
}
test('only own private saved workouts are editable',()=>{
 assert.equal(canEditPrivateWorkout(row,owner),true)
 for(const status of ['pending','approved','rejected'])assert.equal(canEditPrivateWorkout({...row,status},owner),false)
 assert.equal(canEditPrivateWorkout(row,'other'),false)
 assert.equal(canEditPrivateWorkout(row,null),false)
})
test('original workout and corrections stay in the RPC request body',async()=>{
 const client=mock(),saved=await updatePrivateWorkout(client,{row,owner,draft,reviewed:true})
 assert.equal(saved.id,row.id)
 assert.equal(saved.user_id,owner)
 assert.equal(client.call.name,'workset_update_private_workout')
 assert.deepEqual(client.call.payload,{p_id:row.id,p_original_title:row.title,p_original_format:row.format,p_original_minutes:null,p_original_steps:row.steps,p_title:'Corrected',p_format:'EMOM',p_minutes:8,p_steps:['12 squats','Rest 2 minutes']})
 assert.equal(row.title,'Original')
})
test('unreviewed, invalid, stale or unexpectedly altered rows fail closed',async()=>{
 for(const [options,expected] of [[{reviewed:false},/Review your own/],[{owner:'other'},/Review your own/],[{draft:{...draft,steps:''}},/instruction/i]]){
  const client=mock()
  await assert.rejects(updatePrivateWorkout(client,{row,owner,draft,reviewed:true,...options}),expected)
  assert.equal(client.call.payload,null)
 }
 for(const options of [{stale:true},{changed:{status:'approved'}},{changed:{reviewed_at:'changed'}},{changed:{id:'other'}}])
  await assert.rejects(updatePrivateWorkout(mock(options),{row,owner,draft,reviewed:true}),/update not confirmed/i)
})
