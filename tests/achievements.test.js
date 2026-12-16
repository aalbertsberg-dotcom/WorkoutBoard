import test from 'node:test'
import assert from 'node:assert/strict'
import {achievementBadges,achievementProgress,loadAchievementSessions} from '../src/achievements.js'
import {dailyWorkout} from '../src/whiteboardWorkouts.js'
const owner='a'
const row=(id,date,extra={})=>({id,user_id:owner,session_date:date,started_at:date+'T12:00:00Z',completed_at:date+'T13:00:00Z',...extra})
const wod=(id,date,extra={})=>row(id,date,{workout:{library_workout_id:dailyWorkout(new Date(date+'T00:00:00Z')).id,metcon:{scale:'Scaled'}},...extra})
test('WOD milestones credit distinct completed daily challenges including historical and scaled sessions',()=>{
 const rows=Array.from({length:50},(_,i)=>wod('w'+i,new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10)))
 rows.push(wod('repeat','2026-11-01'),wod('other','2026-11-02',{user_id:'b'}),wod('unfinished','2026-12-31',{completed_at:null}))
 const badges=achievementBadges(rows,owner)
 for(const target of ['wod-first','wod-10','wod-25','wod-50'])assert.equal(badges.find(b=>b.id===target).earned,true)
 assert.equal(achievementProgress(rows,owner).wod,50)
 assert.equal(achievementBadges(rows.slice(0,24),owner).find(b=>b.id==='wod-25').earned,false)
});
test('incorrect or forged WOD date and unrelated library workouts do not earn daily credit',()=>{
 const date='2026-12-15'
 const wrong=row('wrong',date,{workout:{library_workout_id:'unknown'}})
 const tag=row('tag',date,{workout:{library_daily_date:'2026-12-14',library_workout_id:dailyWorkout(new Date('2026-12-14T00:00:00Z')).id}})
 assert.equal(achievementProgress([wrong,tag],owner).wod,0)
});
test('only owner completed records count; legacy duplicates are counted once and team completions count',()=>{
 const a=row('1','2026-12-01',{legacy_log_id:'legacy',shared_session_id:'team'})
 const b={...a,id:'2'}
 const c=row('3','2026-12-01',{user_id:'other'})
 const d=row('4','2026-12-01',{completed_at:null})
 assert.deepEqual(achievementProgress([a,b,c,d],owner),{total:1,team:1,wod:0,bestWeeks:0})
});
test('weekly consistency permits rest days and counts distinct training days',()=>{
 const rows=[]
 for(let week=0;week<4;week++)for(const day of [0,2,4]){
  const date=new Date(Date.UTC(2026,10,2+week*7+day)).toISOString().slice(0,10)
  rows.push(row(date,date),row(date+'repeat',date))
 }
 assert.equal(achievementProgress(rows,owner).bestWeeks,4)
 assert.equal(achievementProgress(rows.filter(r=>r.session_date<'2026-11-16'||r.session_date>='2026-11-23'),owner).bestWeeks,2)
});
test('history pagination rejects cross-account results and stops after cancellation',async()=>{
 const rows=[row('1','2026-12-01'),row('2','2026-12-02'),row('3','2026-12-03')]
 const client={from:table=>{
  assert.equal(table,'training_sessions')
  const q={select:()=>q,eq:(key,value)=>{assert.equal(key,'user_id');assert.equal(value,owner);return q},not:()=>q,order:()=>q,range:async(a,b)=>({data:rows.slice(a,b+1)})}
  return q
 }}
 assert.deepEqual(await loadAchievementSessions(client,owner,{pageSize:2}),rows)
 await assert.rejects(loadAchievementSessions(client,owner,{isCurrent:()=>false}),/Account changed/)
 rows.push(row('4','2026-12-04',{user_id:'other'}))
 await assert.rejects(loadAchievementSessions(client,owner,{pageSize:2}),/Invalid achievement history/)
});
