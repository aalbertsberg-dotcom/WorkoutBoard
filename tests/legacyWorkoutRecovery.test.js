import test from 'node:test'
import assert from 'node:assert/strict'
import {legacyWorkoutRecoveryOptions} from '../src/classicDraftRevision.js'
test('only existing owner drafts or incomplete account rows are recovery options',()=>{
 const data=new Map([['wb-draft-owner-program-a-1-Squat',JSON.stringify({version:1,dirty:true,workout:{}})],['wb-draft-owner-program-a-2-Bench',JSON.stringify({version:1,dirty:false,workout:{}})],['wb-draft-other-program-a-3-Squat',JSON.stringify({version:1,dirty:true,workout:{}})]])
 const storage={length:data.size,key:i=>[...data.keys()][i],getItem:key=>data.get(key)}
 const programs={'program-a':{name:'A',dbName:'a',weeksCount:4}}
 const history=[{user_id:'owner',program:'a',week:3,lift:'Bench',workout:{}},{user_id:'owner',program:'a',week:4,lift:'Bench',workout:{},completed_at:'now'},{user_id:'other',program:'a',week:4,lift:'Squat',workout:{}}]
 const result=legacyWorkoutRecoveryOptions({owner:'owner',programs,lifts:['Squat','Bench'],history,storage})
 assert.deepEqual(result.map(x=>x.key).sort(),['wb-draft-owner-program-a-1-Squat','wb-draft-owner-program-a-3-Bench'])
})
