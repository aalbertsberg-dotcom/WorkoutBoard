import test from 'node:test'
import assert from 'node:assert/strict'
import {swapWorkoutExercise,canSwapWorkoutExercise} from '../src/exerciseSwap.js'
const source={id:'press',name:'Press',prescription:'3x5',rest_seconds:90,supersetGroupId:'pair',setProgress:[{set:1,reps:5,weight:'100',actual_reps:'5',done:true},{set:2,reps:5,skipped:true,weight:'90'},{set:3,reps:5,weight:'110',actual_reps:'4',weight_lift:'Press',pct:90,done:false}]}
test('swap preserves recorded exercise identity and transfers only pending sets and pair',()=>{
 const result=swapWorkoutExercise([source,{id:'row',name:'Row',supersetGroupId:'pair'}],0,'DB Press','new')
 assert.equal(result.retained,true)
 assert.equal(result.replacementIndex,1)
 assert.deepEqual(result.items[0].setProgress,source.setProgress.slice(0,2))
 assert.equal(result.items[0].name,'Press')
 assert.equal(result.items[0].supersetGroupId,undefined)
 assert.equal(result.items[1].name,'DB Press')
 assert.equal(result.items[1].supersetGroupId,'pair')
 assert.equal(result.items[1].setProgress[0].weight,'')
 assert.equal(result.items[1].setProgress[0].actual_reps,'')
 assert.equal(result.items[1].setProgress[0].weight_lift,undefined)
 assert.equal(result.items[2].id,'row')
 assert.equal(source.setProgress.length,3)
})
test('unstarted swap replaces in place and finished items cannot be swapped',()=>{
 const unstarted={...source,setProgress:[source.setProgress[2]]}
 const result=swapWorkoutExercise([unstarted],0,'DB Press','new')
 assert.equal(result.items.length,1)
 assert.equal(result.replacementIndex,0)
 assert.equal(canSwapWorkoutExercise({...source,setProgress:source.setProgress.slice(0,2)}),false)
 assert.equal(swapWorkoutExercise([source],0,'press','new'),null)
})
