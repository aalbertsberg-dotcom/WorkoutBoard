import test from 'node:test'
import assert from 'node:assert/strict'
import {canEditPrivateWorkout,updatePrivateWorkout,workoutStepsFilter} from '../src/privateWorkoutEdit.js'
const owner='owner',row={id:'workout',user_id:owner,status:'private',title:'Original',format:'AMRAP',minutes:null,steps:['10 squats','Rest, then "go"','Path \\ example'],created_at:'2026-12-31T12:00:00Z',reviewed_at:null}
const draft={title:'Corrected',format:'EMOM',minutes:'8',steps:'12 squats\nRest 2 minutes'}
function mock({stale=false,changed={}}={}){
 let call={filters:{},payload:null}
 const query={
  update(payload){call.payload=payload;return query},
  eq(k,v){call.filters[k]=v;return query},
  is(k,v){call.filters[k]=v;return query},
  select(fields){call.fields=fields;return query},
  async maybeSingle(){return {data:stale?null:{...row,...call.payload,...changed},error:null}}
 }
 return {call,from(table){call.table=table;return query}}
}
test('only own private saved workouts are editable',()=>{
 assert.equal(canEditPrivateWorkout(row,owner),true)
 for(const status of ['pending','approved','rejected'])assert.equal(canEditPrivateWorkout({...row,status},owner),false)
 assert.equal(canEditPrivateWorkout(row,'other'),false)
 assert.equal(canEditPrivateWorkout(row,null),false)
})
test('array filter escapes punctuation and sends exact original workout content',async()=>{
 assert.equal(workoutStepsFilter(['a,b','"x"','a\\b','NULL']),'{"a,b","\\"x\\"","a\\\\b","NULL"}')
 const client=mock(),saved=await updatePrivateWorkout(client,{row,owner,draft,reviewed:true})
 assert.equal(saved.id,row.id)
 assert.equal(saved.user_id,owner)
 assert.deepEqual(client.call.payload,{title:'Corrected',format:'EMOM',minutes:8,steps:['12 squats','Rest 2 minutes']})
 assert.deepEqual(client.call.filters,{id:row.id,user_id:owner,status:'private',title:row.title,format:row.format,steps:workoutStepsFilter(row.steps),minutes:null})
 assert.equal(row.title,'Original')
})
test('unreviewed, invalid, stale or unexpectedly altered rows fail closed',async()=>{
 for(const [options,expected] of [[{reviewed:false},/Review your own/],[{owner:'other'},/Review your own/],[{draft:{...draft,steps:''}},/instruction/i]]){
  const client=mock()
  await assert.rejects(updatePrivateWorkout(client,{row,owner,draft,reviewed:true,...options}),expected)
  assert.equal(client.call.payload,null)
 }
 for(const options of [{stale:true},{changed:{status:'approved'}},{changed:{reviewed_at:'changed'}},{changed:{id:'other'}}])
  await assert.rejects(updatePrivateWorkout(mock(options),{row,owner,draft,reviewed:true}),/Update not confirmed|update not confirmed/)
})
