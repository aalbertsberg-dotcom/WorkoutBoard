import {dailyWorkout,utcDay} from './whiteboardWorkouts.js'
const dayMs=86400000
const dayValue=value=>{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null
 const time=Date.parse(value+'T00:00:00Z')
 return Number.isFinite(time)&&utcDay(new Date(time))===value?time:null
}
const monday=time=>time-((new Date(time).getUTCDay()+6)%7)*dayMs
export function achievementProgress(rows,userId){
 const seen=new Set(),wodDays=new Set(),activeDays=new Set()
 let total=0,team=0
 for(const row of rows||[]){
  if(!userId||row?.user_id!==userId||!row.id||!row.completed_at||!Number.isFinite(Date.parse(row.completed_at)))continue
  const key=row.legacy_log_id?'legacy:'+row.legacy_log_id:'session:'+row.id
  if(seen.has(key))continue
  seen.add(key);total++
  if(row.shared_session_id)team++
  const completed=utcDay(new Date(row.completed_at))
  const date=dayValue(row.session_date)!==null?row.session_date:completed
  activeDays.add(date)
  const started=Number.isFinite(Date.parse(row.started_at||''))?utcDay(new Date(row.started_at)):completed
  const tag=row.workout?.library_daily_date
  // Legacy sessions can earn credit if they match the fixed WOD rotation on
  // their recorded start day. Browse of that same workout also qualifies.
  const challengeDay=tag||started
  const time=dayValue(challengeDay)
  if(time!==null&&challengeDay<=completed&&challengeDay===started&&row.workout?.library_workout_id===dailyWorkout(new Date(time))?.id)
   wodDays.add(challengeDay)
 }
 const weeks=new Map()
 for(const date of activeDays){const week=monday(dayValue(date));weeks.set(week,(weeks.get(week)||0)+1)}
 let streak=0,best=0,previous=null
 for(const week of [...weeks.keys()].sort((a,b)=>a-b)){
  if(weeks.get(week)<3){streak=0;previous=null;continue}
  streak=previous!==null&&week-previous===7*dayMs?streak+1:1
  best=Math.max(best,streak);previous=week
 }
 return {total,team,wod:wodDays.size,bestWeeks:best}
}
export const ACHIEVEMENTS=[
 ['wod-first','First WOD','Complete your first daily challenge','wod',1,'flame'],
 ['wod-10','WOD Regular','Complete 10 daily challenges','wod',10,'flame'],
 ['wod-25','WOD Dedicated','Complete 25 daily challenges','wod',25,'flame'],
 ['wod-50','WOD Veteran','Complete 50 daily challenges','wod',50,'flame'],
 ['training-10','Getting Stronger','Complete 10 workouts','total',10,'dumbbell'],
 ['training-25','Keep Showing Up','Complete 25 workouts','total',25,'dumbbell'],
 ['training-50','Iron Club','Complete 50 workouts','total',50,'dumbbell'],
 ['team-10','Better Together','Complete 10 shared workouts','team',10,'users'],
 ['consistency-4','On a Roll','Train on 3 days per week for 4 consecutive weeks','bestWeeks',4,'calendar']
].map(([id,title,description,metric,target,icon])=>({id,title,description,metric,target,icon}))
export function achievementBadges(rows,userId){
 const progress=achievementProgress(rows,userId)
 return ACHIEVEMENTS.map(b=>({...b,value:progress[b.metric],earned:progress[b.metric]>=b.target}))
}
export async function loadAchievementSessions(client,userId,{isCurrent=()=>true,pageSize=500}={}){
 if(!userId||!Number.isInteger(pageSize)||pageSize<1||pageSize>500)throw Error('Invalid achievement request')
 const rows=[]
 for(let offset=0;offset<100000;offset+=pageSize){
  if(!isCurrent())throw Error('Account changed')
  const {data,error}=await client.from('training_sessions').select('id,user_id,legacy_log_id,shared_session_id,session_date,started_at,completed_at,workout').eq('user_id',userId).not('completed_at','is',null).order('id',{ascending:true}).range(offset,offset+pageSize-1)
  if(!isCurrent())throw Error('Account changed')
  if(error)throw error
  if(!Array.isArray(data)||data.some(row=>row.user_id!==userId))throw Error('Invalid achievement history')
  rows.push(...data)
  if(data.length<pageSize)return rows
 }
 throw Error('Achievement history exceeds the supported size')
}
