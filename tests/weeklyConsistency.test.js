import test from 'node:test'
import assert from 'node:assert/strict'
import {weeklyConsistency} from '../src/weeklyConsistency.js'
const days=['2026-11-23','2026-11-25','2026-11-27','2026-11-30','2026-12-02','2026-12-04','2026-12-07','2026-12-09','2026-12-11','2026-12-14']
test('weekly goal streak remains intact while current week is still open',()=>{
 const x=weeklyConsistency([...days,'2026-12-14'],'2026-12-15')
 assert.equal(x.currentDays,1);assert.equal(x.goalWeeks.current,3);assert.equal(x.goalWeeks.best,3);assert.equal(x.activeWeeks.current,4)
})
test('an ended below-goal week resets goal streak but not active streak',()=>{
 const x=weeklyConsistency(days,'2026-12-21')
 assert.equal(x.goalWeeks.current,0);assert.equal(x.goalWeeks.best,3);assert.equal(x.activeWeeks.current,4)
})
test('future dates and duplicates never inflate progress; empty history is valid',()=>{
 assert.deepEqual(weeklyConsistency(['2026-12-14','2026-12-14','2026-12-19','bad'],'2026-12-15'),{goal:3,currentDays:1,activeWeeks:{current:1,best:1},goalWeeks:{current:0,best:0}})
 assert.equal(weeklyConsistency([],'2026-12-15').goalWeeks.current,0)
})
test('calendar weeks span DST and year boundaries without extra/missing days',()=>{
 const x=weeklyConsistency(['2026-10-26','2026-10-28','2026-11-01','2026-11-02','2026-11-04','2026-11-06'],'2026-11-08')
 assert.equal(x.goalWeeks.current,2)
 const y=weeklyConsistency(['2026-12-28','2026-12-30','2027-01-01','2027-01-04','2027-01-06','2027-01-08'],'2027-01-10')
 assert.equal(y.goalWeeks.current,2)
})
