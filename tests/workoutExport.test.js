import test from 'node:test'
import assert from 'node:assert/strict'
import {buildWorkoutExport,workoutExportCsv,workoutExportText,workoutExportFilename,workoutExportWhoop} from '../src/workoutExport.js'
test('one-workout export includes recorded sets but excludes account and route information',()=>{
 const doc=buildWorkoutExport({title:'Bench session',user_id:'secret-owner',session_date:'2026-12-07',completed_at:'2026-12-07T12:00:00Z',total_volume:500,workout:{note:'private',outdoor:{points:[{lat:12,lon:34}]},exercises:[{name:'Bench',setProgress:[{weight:100,reps:5,done:true},{weight:120,reps:5,done:false},{weight:140,reps:5,skipped:true}]}]}})
 assert.equal(doc.completed_sets,1)
 assert.equal(doc.exercises[0].sets[0].weight_lb,100)
 assert.equal(doc.exercises[0].sets[1].weight_lb,null)
 assert.equal(doc.exercises[0].sets[2].weight_lb,null)
 const raw=JSON.stringify(doc)
 assert.doesNotMatch(raw,/secret-owner|private|points|lat|lon/)
 assert.match(workoutExportText(doc),/100 lb/)
 assert.match(workoutExportCsv(doc),/Not completed/)
 assert.equal(workoutExportFilename(doc,'csv'),'WorkSet-workout-2026-12-07.csv')
})
test('recovered summaries do not invent individual sets or completion times',()=>{
 const doc=buildWorkoutExport({completed_at:'2026-12-07T12:00:00Z',workout:{recovered_summary:{completion_time_known:false,exact_set_details_available:false,exercises:[{name:'Squat',completed_sets:3,volume:600}]}}})
 assert.equal(doc.completed_at,null)
 assert.equal(doc.exercises[0].sets.length,0)
 assert.equal(doc.exercises[0].completed_sets,3)
 assert.equal(doc.exact_set_details_available,false)
 assert.match(workoutExportCsv(doc),/Set details unavailable/)
})
test('CSV neutralizes formula-like workout and exercise names',()=>{
 const doc=buildWorkoutExport({title:'=1+1',workout:{exercises:[{name:'@SUM(A1)',done:true}]}})
 assert.match(workoutExportCsv(doc),/"'=1\+1"/)
 assert.match(workoutExportCsv(doc),/"'@SUM\(A1\)"/)
})

 test('WHOOP text contains completed sets only, explicit pounds, and no private data',()=>{
 const doc=buildWorkoutExport({user_id:'private-owner',session_date:'2026-12-07',workout:{note:'private note',exercises:[{name:'Bench Press',setProgress:[{weight:135,reps:5,done:true},{weight:150,reps:4,done:true},{weight:200,reps:3,done:false},{weight:225,reps:3,skipped:true}]},{name:'Push-up',setProgress:[{reps:10,done:true}]},{name:'Run',setProgress:[{reps:10,done:true}]}]}})
 const text=workoutExportWhoop(doc)
 assert.ok(text.includes('Bench Press:'))
 assert.ok(text.includes('Set 1: 5 reps at 135 lb'))
 assert.ok(text.includes('Set 2: 4 reps at 150 lb'))
 assert.ok(text.includes('10 reps (load not recorded)'))
 assert.doesNotMatch(text,/200 lb|225 lb|private-owner|private note|Run:/)
 })
 test('WHOOP text is unavailable for recovered-only, cardio or unfinished records',()=>{
 for(const workout of [{recovered_summary:{exact_set_details_available:false,exercises:[{name:'Bench',completed_sets:3}]}},{quick_cardio:true},{exercises:[{name:'Bench',setProgress:[{done:false,reps:5,weight:100}]}]}])assert.equal(workoutExportWhoop(buildWorkoutExport({workout})),'')
 })
