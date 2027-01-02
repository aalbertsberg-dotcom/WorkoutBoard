import test from 'node:test'
import assert from 'node:assert/strict'
import {canEditImportedProgram,prepareImportedProgramEdit,updateReviewedImportedProgram} from '../src/importedProgramEdit.js'
import {convertSpreadsheetSheets,normalizeReviewedProgram,importedProgramKey} from '../src/importedPrograms.js'
const owner='owner-1',id='program-1'
const cells=(...values)=>values.map(value=>({value:String(value),formula:false}))
function record(){
 const draft=convertSpreadsheetSheets([{name:'Sheet1',rows:[cells('Week','Day','Exercise','Sets','Reps','Weight'),cells(1,'Day 1','Squat',3,5,100)]}],{name:'Original'})
 return {id,owner_user_id:owner,name:'Original',visibility:'private',status:'active',source_type:'manual',updated_at:'2026-12-31T12:00:00Z',weeks_count:1,plan:{schema_version:1,reviewed:true,import_source:'spreadsheet',author_name:'Author',source_format:'csv',source_file:'original.csv',weeks:normalizeReviewedProgram(draft).weeks,import_warnings:['Existing warning']}}
}
function mock(row,{tracking=[],versions=[],stale=false,readError=false}={}){
 const calls=[]
 return {calls,from(table){
  const filters={},call={table,filters};calls.push(call)
  const query={
   select(fields){call.fields=fields;return query},
   eq(key,value){filters[key]=value;return query},
   update(payload){call.payload=payload;return query},
   async limit(){return {data:table==='program_versions'?versions:tracking,error:readError?Error('read failed'):null}},
   async maybeSingle(){return {data:stale?null:{...row,...call.payload},error:null}}
  }
  return query
 }}
}
test('only reviewed owner-private untracked spreadsheet programs are eligible',()=>{
 const row=record()
 assert.equal(canEditImportedProgram(row,owner),true)
 for(const changed of [{owner_user_id:'other'},{visibility:'community'},{status:'draft'},{updated_at:null},{plan:{...row.plan,reviewed:false}},{plan:{...row.plan,import_source:'shared'}}])assert.equal(canEditImportedProgram({...row,...changed},owner),false)
 assert.equal(canEditImportedProgram(row,owner,[{program_key:importedProgramKey(id),status:'completed'}]),false)
 const draft=prepareImportedProgramEdit(row,owner)
 draft.weeks[0].days[0].exercises[0].imported.weight=120
 assert.equal(row.plan.weeks[0].days[0].exercises[0].imported.weight,100)
 assert.equal(draft.issues[0].text,'Existing warning')
})
test('reviewed edit patches the original record with owner and revision guards, not a new program',async()=>{
 const row=record(),client=mock(row),draft=prepareImportedProgramEdit(row,owner)
 draft.weeks[0].days[0].title='Revised day'
 draft.weeks[0].days[0].exercises[0].imported.weight=125
 const saved=await updateReviewedImportedProgram(client,{row,owner,draft,title:'Corrected',author:'Author',reviewed:true})
 assert.equal(saved.id,id)
 assert.equal(saved.name,'Corrected')
 assert.equal(saved.plan.source_file,'original.csv')
 assert.deepEqual(saved.plan.import_warnings,['Existing warning'])
 assert.equal(saved.plan.weeks[0].days[0].title,'Revised day')
 assert.equal(saved.plan.weeks[0].days[0].exercises[0].imported.weight,125)
 assert.deepEqual(client.calls.map(c=>c.table),['user_program_tracking','program_versions','program_library'])
 const patch=client.calls[2]
 assert.deepEqual(patch.filters,{id,owner_user_id:owner,visibility:'private',status:'active',source_type:'manual',updated_at:row.updated_at})
 assert.deepEqual(Object.keys(patch.payload).sort(),['name','plan','updated_at','weeks_count'])
 assert.equal(row.name,'Original')
})
test('history, missing review and failed reads block updates; stale update fails closed',async()=>{
 const row=record(),draft=prepareImportedProgramEdit(row,owner),input={row,owner,draft,title:'Corrected',author:'Author',reviewed:true}
 for(const [options,expected] of [[{tracking:[{id:'run'}]},/training runs/],[{versions:[{id:'version'}]},/training runs/],[{readError:true},/confirm program history/]]){
  const client=mock(row,options)
  await assert.rejects(updateReviewedImportedProgram(client,input),expected)
  assert.equal(client.calls.some(c=>c.table==='program_library'),false)
 }
 const unreviewed=mock(row)
 await assert.rejects(updateReviewedImportedProgram(unreviewed,{...input,reviewed:false}),/Review an eligible/)
 assert.equal(unreviewed.calls.length,0)
 await assert.rejects(updateReviewedImportedProgram(mock(row,{stale:true}),input),/Update not confirmed/)
})
