import test from 'node:test'
import assert from 'node:assert/strict'
import {guidancePreferences,validRatings,workoutFeelSummary,progressionSuggestions,recommendPrograms,exerciseGuide} from '../src/trainingGuidance.js'
test('guidance defaults and explicit off settings are independent',()=>{assert.deepEqual(guidancePreferences(null),{feedback:true,progression:false,programs:false,exercises:false});assert.equal(guidancePreferences({feedback:false}).feedback,false);assert.equal(guidancePreferences({programs:true}).programs,true)})
test('feedback counts only completed owned sessions, deduplicates and rejects invalid ratings',()=>{
 const rows=[{id:'1',user_id:'a',completed_at:'now'},{id:'1',user_id:'a',completed_at:'now'},{id:'2',user_id:'b',completed_at:'now'},{id:'3',user_id:'a'}]
 const ratings=validRatings({'1':{feeling:'Easy',recordedAt:'now'},'2':{feeling:'Hard',recordedAt:'now'},'3':{feeling:'About right',recordedAt:'now'},'4':{feeling:'bad',recordedAt:'now'}})
 assert.equal(workoutFeelSummary(rows,ratings,'a').total,1);assert.equal(workoutFeelSummary(rows,ratings,'a').counts.Easy,1);assert.equal(ratings['4'],undefined)
})
test('progression requires three comparable actual completed sets and does not mutate inputs',()=>{
 const rows=[1,2,3].map(i=>({id:String(i),user_id:'a',completed_at:'2026-12-0'+i,workout:{lift:'Bench',main:[{done:true,weight:185,actualReps:5}]}}))
 const ratings=Object.fromEntries(rows.map(r=>[r.id,{feeling:'Easy'}]));const before=JSON.stringify(rows)
 assert.deepEqual(progressionSuggestions(rows,ratings,'a'),[{name:'Bench',weight:185,reps:5,historyId:'3'}]);assert.equal(JSON.stringify(rows),before)
 assert.equal(progressionSuggestions(rows,{...ratings,'3':{feeling:'Too heavy'}},'a').length,0);assert.equal(progressionSuggestions(rows,ratings,'b').length,0)
 const incomplete={id:'4',user_id:'a',completed_at:'2026-12-04',workout:{lift:'Bench',main:[{done:false,weight:185,actualReps:5}]}}
 assert.equal(progressionSuggestions([...rows,incomplete],ratings,'a').length,0)
})
test('program suggestions use existing goals or completed focus, never active/paused or incomplete programs',()=>{
 const p=(key,category,full=true)=>({key,name:key,category,transcriptionStatus:full?'full':'source',getWeek:()=>[]})
 const catalog=[p('old','Strength'),p('new','Strength'),p('active','Strength'),p('paused','Strength'),p('bad','Strength',false),p('cardio','Conditioning')]
 const tracking=[{user_id:'a',program_key:'old',status:'completed',completed_at:'now'},{user_id:'a',program_key:'active',status:'tracking'},{user_id:'a',program_key:'paused',status:'paused'}]
 assert.deepEqual(recommendPrograms(catalog,tracking,[],'a').map(x=>x.program.key),['new','old'])
 assert.deepEqual(recommendPrograms(catalog,tracking,[{user_id:'a',status:'active',goal_type:'Conditioning'}],'a').map(x=>x.program.key),['cardio','new','old'])
 assert.deepEqual(recommendPrograms(catalog,tracking,[],'b'),[])
})
test('exact exercise matching avoids showing barbell technique for different equipment',()=>{assert.match(exerciseGuide('Bench').url,/acefitness\.org/);assert.equal(exerciseGuide('DB Bench Press'),null);assert.equal(exerciseGuide('Romanian Deadlift'),null);assert.equal(exerciseGuide('Leg Press'),null)})
