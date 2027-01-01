import test from 'node:test'
import assert from 'node:assert/strict'
import {draftFromBoardText,applyBoardTranscription,emptyWod,validateWod,standaloneReviewedWod} from '../src/reviewedWod.js'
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

test('board metadata follows title/date and recognizes explicit workout notation',()=>{
 const cases=[
  ['MONDAY WOD\n12-20\n20 MIN A M R A P\n10 DB SNATCHES','AMRAP','20'],
  ["WOD\nAMRAP 12′\n8 pushups",'AMRAP','12'],
  ['WOD\nE2MOM\nEvery 2 minutes for 20 minutes\n15 wallballs','EMOM','20'],
  ['Partner workout\n4 rounds for time\n400 m run\nTime cap: 25 min','For time','25'],
  ['WOD\nFOR TIME\n21-15-9\nCap 15:00','For time','15'],
  ['WOD\nEMOM: 12:00\n8 burpees','EMOM','12'],
  ['WOD\nStrength\n5 × 5 squat','Strength',''],
 ]
 for(const [text,format,minutes] of cases){
  const draft=draftFromBoardText(text)
  assert.equal(draft.format,format,text)
  assert.equal(draft.minutes,minutes,text)
  assert.equal(draft.steps,text)
 }
})
test('uncertain numbers, distances, rounds, multiple blocks and rest times are not converted to total minutes',()=>{
 const cases=[
  ['WOD\nAMRAP 12 m\n400 m run','AMRAP',''],
  ['4 rounds: 3 min AMRAP\nRest 1 min\n7O lb?','AMRAP',''],
  ['EMOM\nEvery 2 min\n100 m carry','EMOM',''],
  ['AMRAP 10 min\nEMOM 12 min','Other',''],
  ['WOD\nFor time\nTime cap 12 min\nTime cap 15 min','For time',''],
  ['WOD\nAMRAP 1O min\n1O pushups','AMRAP',''],
  ['WOD\nEMOM 12:30\n6 squats','EMOM',''],
  ['WOD\n21-15-9\n200 m run\n65 lb','Other',''],
 ]
 for(const [text,format,minutes] of cases){
  const draft=draftFromBoardText(text)
  assert.equal(draft.format,format,text)
  assert.equal(draft.minutes,minutes,text)
  assert.equal(draft.steps,text)
 }
})

test('explicit uncertain scan application supplies a neutral title without replacing selected metadata',()=>{
 const suggestion=draftFromBoardText('10 min AMRAP\n4 PULL UPS\n7O lb?')
 const fresh=applyBoardTranscription(emptyWod(),suggestion)
 assert.equal(fresh.title,'Whiteboard workout')
 assert.equal(fresh.format,'Other');assert.equal(fresh.minutes,'')
 assert.equal(fresh.steps,suggestion.steps);assert.ok(validateWod(fresh).value)
 const prior={title:'My workout',format:'Strength',minutes:'22',steps:'Manual text'}
 assert.deepEqual(applyBoardTranscription(prior,suggestion),{...prior,steps:suggestion.steps})
 assert.equal(prior.steps,'Manual text')
 assert.equal(applyBoardTranscription({...prior,title:'   '},suggestion).title,'Whiteboard workout')
})
