import test from 'node:test'
import assert from 'node:assert/strict'
import {analyticsDateKey,weeklyTrend,completedWeekComparison,strengthSummary} from '../src/analyticsTrends.js'
test('calendar weeks use local date keys and distinguish sessions from training days',()=>{
 const now=new Date(2026,11,20,15)
 const rows=[{date:'2026-12-14',volume:100},{date:'2026-12-14',volume:200},{date:'2026-12-20',volume:50},{date:'2026-12-07',volume:300},{date:'2026-12-06',volume:100},{date:'2026-12-21',volume:1000},{date:'bad',volume:400}]
 const result=weeklyTrend(rows,['volume'],{weeks:3,now})
 assert.equal(result.at(-1).start,'2026-12-14')
 assert.equal(result.at(-1).volume,350)
 assert.equal(result.at(-1).workouts,3)
 assert.equal(result.at(-1).activeDays,2)
 assert.equal(result.at(-1).partial,true)
 assert.equal(result[0].end,'2026-12-06')
 assert.deepEqual(completedWeekComparison(result,'volume'),{latest:300,previous:100,delta:200,percent:200})
 assert.equal(analyticsDateKey('2026-02-30'),'')
})
test('zero, invalid and missing measurements never create false positive progress',()=>{
 const result=weeklyTrend([{date:'2026-12-14',miles:-2,minutes:'bad',steps:30}],['miles','minutes','steps'],{weeks:8,now:new Date(2026,11,20)})
 assert.equal(result.length,8)
 assert.equal(result.at(-1).miles,0)
 assert.equal(result.at(-1).minutes,0)
 assert.equal(result.at(-1).steps,30)
 assert.equal(completedWeekComparison(result,'miles'),null)
 assert.equal(strengthSummary([{date:'bad',value:100}]),null)
})
test('strength distinguishes most recent from best and excludes invalid points',()=>{
 assert.deepEqual(strengthSummary([{date:'2026-12-03',value:150},{date:'2026-12-01',value:100},{date:'2026-12-04',value:120},{date:'bad',value:999}]),{first:100,latest:120,best:150,delta:20,count:3})
})
