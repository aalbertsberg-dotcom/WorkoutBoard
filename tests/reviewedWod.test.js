import test from 'node:test'
import assert from 'node:assert/strict'
import {draftFromBoardText,validateWod,standaloneReviewedWod} from '../src/reviewedWod.js'
test('OCR transcription preserves uncertain instructions and requires explicit reviewed data',()=>{
 const draft=draftFromBoardText('12 min AMRAP\n10 air squats\n8 push-ups\n7O lb?')
 assert.equal(draft.format,'AMRAP')
 assert.equal(draft.minutes,'12')
 assert.match(draft.steps,/7O lb\?/)
 const checked=validateWod(draft)
 assert.equal(checked.value.steps.length,4)
 assert.equal(checked.value.minutes,12)
 const workout=standaloneReviewedWod(checked.value)
 assert.equal(workout.exercises.length,0)
 assert.equal(workout.conditioningEnabled,true)
 assert.equal(workout.metcon.duration,'12 min')
 assert.deepEqual(workout.library_workout_steps,checked.value.steps)
 assert.equal(workout.library_timer.elapsed_seconds,0)
 assert.equal(workout.metcon.reps,'')
})
test('invalid or unreadable drafts cannot be converted',()=>{
 for(const draft of [{title:'',format:'Other',steps:'row'},{title:'A',format:'Other',steps:''},{title:'A',format:'Unknown',steps:'row'},{title:'A',format:'Other',minutes:241,steps:'row'},{title:'A',format:'Other',steps:'x'.repeat(201)}]){
  assert.ok(validateWod(draft).error)
  assert.throws(()=>standaloneReviewedWod(draft))
 }
 assert.equal(validateWod(draftFromBoardText('')).error,'Enter 1–40 readable instructions, at most 200 characters per line and 6,000 total.')
})
