import test from 'node:test'
import assert from 'node:assert/strict'
import {waitForWorkoutSave} from '../src/workoutCancel.js'
test('a stalled autosave releases the cancellation wait without cancelling the operation',async()=>{
 let resolve
 const save=new Promise(r=>{resolve=r})
 await assert.rejects(waitForWorkoutSave(save,5),/draft is kept/)
 resolve()
 await waitForWorkoutSave(save,50)
})
test('successful and rejected prior saves settle the cancellation wait',async()=>{
 await waitForWorkoutSave(Promise.resolve(),50)
 await waitForWorkoutSave(Promise.reject(Error('previous save failed')),50)
})
