import test from 'node:test'
import assert from 'node:assert/strict'
import {exerciseFeedback,exerciseAccent,withoutExerciseFeedback} from '../src/exerciseFeedback.js'
import {completionCounts} from '../src/completionReview.js'
import {buildWorkoutExport,workoutExportText,workoutExportWhoop} from '../src/workoutExport.js'
test('optional notes and valid integer RPE only; legacy workouts have no rating',()=>{
 assert.deepEqual(exerciseFeedback(),{exercise_note:'',exercise_rpe:null})
 for(const bad of [null,'',0,11,7.5,'abc'])assert.equal(exerciseFeedback({exercise_rpe:bad}).exercise_rpe,null)
 assert.equal(exerciseFeedback({exercise_rpe:'9'}).exercise_rpe,9)
 assert.equal(exerciseFeedback({exercise_note:'a'.repeat(3000)}).exercise_note.length,2000)
 assert.deepEqual([0,1,2,3].map(exerciseAccent),['exercise-accent-a','exercise-accent-b','exercise-accent-a','exercise-accent-b'])
})
test('notes and RPE survive completed workout review without changing metrics',()=>{
 const workout={exercises:[{name:'Deadlift',note:'Program cue',exercise_note:'Last set dead-stop',exercise_rpe:9,setProgress:[{done:true,weight:335,reps:10}]},{name:'Press',exercise_note:'Smooth',exercise_rpe:7,setProgress:[{done:true,weight:135,reps:10}]}]}
 const c=completionCounts(workout);assert.equal(c.sets,2);assert.equal(c.rows[0].volume,3350)
 assert.equal(c.rows[0].exercise_note,'Last set dead-stop');assert.equal(c.rows[1].exercise_rpe,7)
 const raw=JSON.stringify(buildWorkoutExport({workout}));assert.doesNotMatch(raw,/Last set dead-stop|Smooth|exercise_rpe|Program cue/)
 assert.doesNotMatch(workoutExportWhoop(buildWorkoutExport({workout})),/dead-stop|Smooth/)
})
test('classic main and assistance observations are retained in review',()=>{
 const c=completionCounts({lift:'Bench',main:[{done:true,weight:100,actualReps:5}],main_feedback:{exercise_note:'Paused',exercise_rpe:8},assistance:[{name:'Rows',exercise_note:'Slow',exercise_rpe:6}]})
 assert.equal(c.rows[0].exercise_rpe,8);assert.equal(c.rows[1].exercise_note,'Slow')
})
test('shared copy removes personal observations at all nesting levels without mutating original',()=>{
 const original={main_feedback:{exercise_note:'private'},exercises:[{name:'Bench',note:'Program cue',exercise_note:'private',exercise_rpe:10}],shared_template:{exercises:[{exercise_note:'private',exercise_rpe:9}]}}
 const shared=withoutExerciseFeedback(original)
 assert.equal(shared.exercises[0].note,'Program cue');assert.doesNotMatch(JSON.stringify(shared),/private|exercise_rpe|main_feedback/)
 assert.equal(original.exercises[0].exercise_note,'private')
})
test('ordinary unrecorded exercises are distinguished from recovered missing details',()=>{
 assert.match(workoutExportText(buildWorkoutExport({workout:{exercises:[{name:'Jumps'}]}})),/No individual sets recorded/)
 assert.match(workoutExportText(buildWorkoutExport({workout:{recovered_summary:{exact_set_details_available:false,exercises:[{name:'Jumps',completed_sets:2}]}}})),/2 recorded sets · individual details unavailable/)
})
