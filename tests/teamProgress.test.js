import test from 'node:test'
import assert from 'node:assert/strict'
import {teamStatusSnapshot,latestSharedTeamWorkout,teamStatusMatches} from '../src/teamProgress.js'
const track={ownerUserId:'a',key:'classic:x',name:'Test',completed:13,total:48,upcoming:[{week:4,dayIndex:1,title:'Bench Day',trackingWorkoutKey:'x'}]}
test('team status is scoped to owner and program and excludes raw workout data',()=>{
 assert.equal(teamStatusSnapshot('b','Test',[track]),null)
 assert.equal(teamStatusSnapshot('a','Other',[track]),null)
 const s=teamStatusSnapshot('a','Test',[track],{user_id:'b',workout:{tracking_program_key:'classic:x',started_explicitly:true},title:'private'})
 assert.deepEqual(s,{activity:'next',week:4,day_number:2,workout_title:'Bench Day',completed_count:13,total_count:48})
 assert.equal(teamStatusMatches({...s,user_id:'a'},s),true)
 const active=teamStatusSnapshot('a','Test',[track],{user_id:'a',status:'started',source_week:4,title:'Bench Day',workout:{tracking_program_key:'classic:x',tracking_workout_key:'x',private_notes:'secret'}})
 assert.equal(active.activity,'started');assert.equal(active.day_number,2);assert.equal(active.private_notes,undefined)
})
test('last shared recap follows actual completion time rather than highest week',()=>{
 const posts=[{id:'p',week:4,title:'Bench'},{id:'q',week:3,title:'Squat'}]
 const results=[{user_id:'a',post_id:'p',completed_at:'2026-12-01T10:00:00Z'},{user_id:'a',post_id:'q',completed_at:'2026-12-02T10:00:00Z'},{user_id:'b',post_id:'p',completed_at:'2026-12-03T10:00:00Z'}]
 assert.equal(latestSharedTeamWorkout({user_id:'a'},posts,results).title,'Squat')
 assert.equal(latestSharedTeamWorkout({user_id:'c'},posts,results),null)
})

test('terminal and cancelled plans never report a workout as started',()=>{
 const row={user_id:'a',status:'completed',source_week:4,title:'Private title',workout:{tracking_program_key:'classic:x',tracking_workout_key:'x',started_explicitly:true}}
 for(const status of ['completed','skipped','cancelled']){
  assert.equal(teamStatusSnapshot('a','Test',[track],{...row,status}).activity,'next')
 }
 assert.equal(teamStatusSnapshot('a','Test',[track],{...row,status:'started',workout:{...row.workout,cancelled_explicitly:true}}).activity,'next')
 assert.equal(teamStatusSnapshot('a','Test',[track],{...row,status:'started'}).workout_title,'Bench Day')
 assert.equal(teamStatusSnapshot('a','Test',[track],{...row,status:'started',workout:{...row.workout,tracking_workout_key:'unknown'}}).workout_title,null)
})
test('ambiguous same-name programs are not selected arbitrarily for group sharing',()=>{
 assert.equal(teamStatusSnapshot('a','Test',[track,{...track,key:'custom:other'}]),null)
 assert.equal(teamStatusSnapshot('a','Test',[track,{...track,ownerUserId:'b'}]).activity,'next')
})
