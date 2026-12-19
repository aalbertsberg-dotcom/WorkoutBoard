import test from 'node:test'
import assert from 'node:assert/strict'
import {linkSuperset,unlinkSuperset,supersetPair,supersetNextTarget} from '../src/supersetPairs.js'
import {completeExerciseSet,completeExerciseEarly} from '../src/workoutSetActions.js'
const exercise=(id,n=2)=>({id,name:id,setProgress:Array.from({length:n},(_,i)=>({set:i+1,weight:50,reps:5,done:false}))})
test('independent pairs use matching A1/A2 and B1/B2 and retain recorded sets',()=>{
 const source=[exercise('squat'),exercise('bench'),exercise('row'),exercise('curl')]
 const two=linkSuperset(linkSuperset(source,0,1,'one'),2,3,'two')
 assert.equal(two.length,4)
 assert.equal(two[0].setProgress,source[0].setProgress)
 assert.equal(two[1].setProgress,source[1].setProgress)
 assert.deepEqual(supersetPair(two,0),{group:'one',partnerIndex:1,badge:'A1'})
 assert.equal(supersetPair(two,1).badge,'A2')
 assert.equal(supersetPair(two,2).badge,'B1')
 assert.equal(supersetPair(two,3).badge,'B2')
 assert.equal(linkSuperset(two,0,2,'three'),two)
 assert.equal(linkSuperset(source,0,0,'bad'),source)
 const restored=JSON.parse(JSON.stringify(two))
 const unlinked=unlinkSuperset(restored,1)
 assert.equal(unlinked[0].supersetGroupId,undefined)
 assert.equal(unlinked[1].supersetGroupId,undefined)
 assert.equal(unlinked[2].supersetGroupId,'two')
 assert.deepEqual(unlinked[0].setProgress,source[0].setProgress)
})
test('alternates pending sets and does not revisit completed or skipped partner sets',()=>{
 let rows=linkSuperset([exercise('squat',3),exercise('bench',2)],0,1,'pair')
 rows[0]=completeExerciseSet(rows[0],0,100)
 assert.deepEqual(supersetNextTarget(rows,0),{index:1,setIndex:0})
 rows[1]=completeExerciseSet(rows[1],0,80)
 assert.deepEqual(supersetNextTarget(rows,1),{index:0,setIndex:1})
 rows[0]=completeExerciseSet(rows[0],1,105)
 rows[1]=completeExerciseEarly(rows[1])
 assert.equal(supersetNextTarget(rows,0),null)
 assert.equal(rows[0].setProgress[0].weight,100)
 assert.equal(rows[1].setProgress[0].weight,80)
 assert.equal(rows[1].setProgress[1].skipped,true)
 assert.equal(supersetPair(unlinkSuperset(rows,0).slice(1),0),null)
})
test('invalid and incomplete groups cannot cause navigation',()=>{
 const rows=[{...exercise('a'),supersetGroupId:'broken'},exercise('b')]
 assert.equal(supersetPair(rows,0),null)
 assert.equal(supersetNextTarget(rows,0),null)
 assert.equal(linkSuperset(rows,0,1,'new'),rows)
 assert.equal(linkSuperset([exercise('a'),{id:'b',setProgress:[]}],0,1,'new')[0].supersetGroupId,undefined)
})
