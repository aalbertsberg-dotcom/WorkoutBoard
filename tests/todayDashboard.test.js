import test from 'node:test'
import assert from 'node:assert/strict'
import {nextWorkoutSubtitle,weekWorkoutCount,todayNutritionView,todayNutritionText} from '../src/todayDashboard.js'
test('next program shows the exact upcoming week and day without changing targets',()=>{
 assert.equal(nextWorkoutSubtitle([{name:'Program',upcoming:[{title:'Bench',week:4,dayIndex:1}]}]),'Bench · Week 4 · Day 2')
 assert.match(nextWorkoutSubtitle([{name:'Program',complete:true}]),/complete/)
 assert.match(nextWorkoutSubtitle([{},{}]),/2 programs/)
})
test('weekly recorded workouts use Monday through today and stable IDs',()=>{
 const row=(id,day)=>({id,session_date:day,completed_at:day+'T12:00:00'})
 assert.equal(weekWorkoutCount([row('a','2026-11-30'),row('a','2026-11-30'),row('b','2026-12-05'),row('c','2026-11-29'),row('d','2026-12-06'),{id:'incomplete',session_date:'2026-12-05'}],new Date(2026,11,5,12)),2)
})
test('daily nutrition distinguishes unknown from zero and preserves queued edits and deletions',()=>{
 const day='2026-12-05'
 assert.equal(todayNutritionText(todayNutritionView({day})),null)
 const cached={preferences:{mode:'macros',protein_goal:180},entries:[{id:'a',entry_date:day,protein_g:20},{id:'b',entry_date:day,protein_g:10}],water:[{id:'w',entry_date:day,amount_oz:16}]}
 const queued={entries:[{id:'a',entry_date:day,protein_g:30},{id:'b',entry_date:day,deleted_at:'now'}],water:[{id:'x',entry_date:day,amount_oz:8}]}
 const view=todayNutritionView({cached,queued,day})
 assert.equal(view.totals.protein_g,30)
 assert.equal(view.totals.water_oz,24)
 assert.equal(view.source,'cached')
 assert.match(todayNutritionText(view).food,/P 30 \/ 180 g/)
 const remote=todayNutritionView({cached,remote:{preferences:{mode:'calories'},entries:[],water:[]},day})
 assert.equal(remote.totals.water_oz,0)
 assert.equal(remote.source,'live')
})
