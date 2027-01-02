import test from 'node:test'
import assert from 'node:assert/strict'
import {prepareWorkoutTextImport,prepareProgramFileImport,reviewImport} from '../src/workoutImport.js'
import {draftFromBoardText} from '../src/reviewedWod.js'
import {inspectProgramFile} from '../src/importedPrograms.js'

test('paste and whiteboard share the same editable workout draft without modifying the source',()=>{
 const raw='  8 min AMRAP\r\n40 air squats\r\n20 push-ups\r\nRest 2 minutes\r\n4 min AMRAP\r\nMax reps sandbag thrusters  '
 const pasted=prepareWorkoutTextImport(raw)
 const scanned=prepareWorkoutTextImport(raw,{source:'whiteboard'})
 assert.deepEqual(pasted.draft,scanned.draft)
 assert.deepEqual(pasted.draft,draftFromBoardText(raw))
 assert.equal(pasted.source.text,raw)
 assert.equal(scanned.source.text,raw)
 assert.equal(pasted.intent,'review')
 assert.equal(scanned.requiresReview,true)
 assert.equal(reviewImport('workout',scanned.draft).canCommit,false)
 assert.equal(reviewImport('workout',scanned.draft,true).canCommit,true)
 scanned.draft.steps=scanned.draft.steps.replace('Rest 2 minutes','Rest 3 minutes')
 assert.equal(scanned.source.text,raw)
 assert.equal(reviewImport('workout',scanned.draft,false).canCommit,false)
 assert.equal(reviewImport('workout',{...scanned.draft,steps:''},true).canCommit,false)
})

test('completed result text does not silently create prescribed sets or invent a missing weight',()=>{
 const raw='8 min AMRAP\n40 air squats\n20 push-ups\nScore: 4 + 25\nRest 3 minutes\n4 min AMRAP\nSandbag squat clean thrusters\nScore: 30 reps'
 const proposal=prepareWorkoutTextImport(raw,{intent:'completed'})
 assert.equal(proposal.intent,'completed')
 assert.equal(proposal.draft.steps,raw)
 assert.equal(proposal.requiresReview,true)
 assert.equal(proposal.draft.exercises,undefined)
 assert.equal(proposal.draft.weight,undefined)
 assert.equal(reviewImport('workout',proposal.draft).canCommit,false)
 assert.throws(()=>prepareWorkoutTextImport(raw,{intent:'auto-log'}))
 assert.throws(()=>prepareWorkoutTextImport('   '))
})

test('existing Plan spreadsheet parsing and source error checks remain authoritative',async()=>{
 const file=new File(['Week,Day,Exercise,Sets,Reps,Weight\n1,Day 1,Squat,3,5,100\n'],'day.csv',{type:'text/csv'})
 const options={name:'Day 1'}
 const proposal=await prepareProgramFileImport(file,options)
 assert.deepEqual(proposal.draft,await inspectProgramFile(file,options))
 assert.equal(proposal.source.name,'day.csv')
 assert.equal(proposal.intent,'planned')
 assert.equal(proposal.requiresReview,true)
 assert.equal(reviewImport('program',proposal.draft).canCommit,false)
 assert.equal(reviewImport('program',proposal.draft,true).canCommit,true)
 assert.equal(reviewImport('program',{...proposal.draft,canSave:false},true).canCommit,false)
 assert.equal(reviewImport('program',{...proposal.draft,name:''},true).canCommit,false)
})
