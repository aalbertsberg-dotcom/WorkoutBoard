import test from 'node:test'
import assert from 'node:assert/strict'
import {validateReviewedProgram,normalizeReviewedProgram,importedProgramFromLibrary,makePlannedFromImported} from '../src/importedPrograms.js'
import {buildSmartProgram,profileEquipment,standaloneSmartWorkout,likelyEmailTypo,GOALS} from '../src/smartProgramBuilder.js'
test('equipment profiles map known aliases without assuming unlisted gear',()=>{
 assert.deepEqual(profileEquipment(['Rack','Barbell','Dumbbells','unknown']),['Bodyweight','Squat rack','Barbell','Dumbbells'])
})
test('bodyweight program never assumes extra equipment and supports one day and four weeks',()=>{
 for(const [weeks,days] of [[1,1],[4,3],[12,6]]){
  const p=buildSmartProgram({weeks,days,equipment:['Bodyweight']})
  assert.equal(p.weeks.length,weeks)
  assert.ok(p.weeks.every(w=>w.days.length===days&&w.days.every(d=>d.exercises.every(e=>e.requires.every(r=>r==='Bodyweight')))))
 }
})
test('barbell bench requires bench and rack; no unsupported prescribed loads',()=>{
 const p=buildSmartProgram({weeks:1,days:1,equipment:['Bodyweight','Barbell'],maxes:{Bench:200}})
 assert.ok(!p.weeks[0].days[0].exercises.some(e=>e.name==='Bench'))
 const p2=buildSmartProgram({weeks:1,days:1,equipment:['Bodyweight','Barbell','Squat rack','Bench'],maxes:{Bench:200}})
 assert.equal(p2.weeks[0].days[0].exercises.find(e=>e.name==='Bench').imported.weight,80)
})
test('short sessions and recovery weeks are bounded; all goals generate',()=>{
 for(const goal of GOALS){
  const p=buildSmartProgram({weeks:4,days:3,goal,minutes:20})
  assert.ok(p.weeks.every(w=>w.days.every(d=>d.exercises.length<=3)))
  assert.ok(p.weeks[3].days[0].exercises[0].imported.sets<=p.weeks[0].days[0].exercises[0].imported.sets)
 }
})
test('generated free workout is standalone, not program tracking or max mutation',()=>{
 const maxes={Bench:200}
 const p=buildSmartProgram({weeks:1,days:1,maxes})
 const w=standaloneSmartWorkout(p.weeks[0].days[0])
 assert.equal(w.standalone,true);assert.equal(w.imported_program_id,undefined);assert.equal(w.tracking_id,undefined)
 assert.ok(w.exercises.every(e=>e.rest_seconds>0&&e.setProgress.length===e.imported.sets&&e.setProgress.every(s=>!s.done)))
 assert.deepEqual(maxes,{Bench:200})
})
test('common email typo blocked only for known domains; plus aliases unchanged',()=>{
 assert.equal(likelyEmailTypo('person@yahoo.con'),'yahoo.com')
 assert.equal(likelyEmailTypo('person+workset@gmail.com'),null)
 assert.equal(likelyEmailTypo('person@other.example'),null)
})

test('short full body includes pushing and pulling; cable access supports an actual cable movement',()=>{
 const p=buildSmartProgram({weeks:1,days:1,minutes:20,equipment:['Bodyweight','Cable machine']})
 assert.deepEqual(p.weeks[0].days[0].exercises.map(x=>x.name),['Bodyweight Squat','Cable Chest Press','Cable Row'])
})

test('four-week generated program round-trips through existing reviewed library and runner',()=>{
 const draft=buildSmartProgram({weeks:4,days:3,equipment:['Bodyweight','Barbell','Squat rack','Bench'],maxes:{Bench:200}})
 assert.deepEqual(validateReviewedProgram(draft),[])
 const normalized=normalizeReviewedProgram(draft)
 const program=importedProgramFromLibrary({id:'synthetic-program',status:'active',name:draft.name,weeks_count:4,plan:{schema_version:1,reviewed:true,source_file:'WorkSet Smart Program Builder',weeks:normalized.weeks}})
 assert.equal(program.weeksCount,4)
 assert.equal(program.getWeek(4).length,3)
 const planned=makePlannedFromImported(program,1,0,'2026-12-09')
 assert.equal(planned.workout.imported_program_id,'synthetic-program')
 assert.ok(planned.workout.exercises.every(e=>e.setProgress.length>0))
 assert.equal(planned.workout.exercises.find(e=>e.name==='Bench').setProgress[0].weight,80)
})
