const key=value=>String(value||'').trim().toLowerCase()
const positiveInt=(value,max)=>Number.isInteger(Number(value))&&Number(value)>0&&Number(value)<=max?Number(value):null
export const blankTeamStatus=()=>({activity:'not_tracking',week:null,day_number:null,workout_title:null,completed_count:0,total_count:0})
// Only the signed-in member's own program state is eligible. Do not send weights,
// sets, location, notes, personal maxes, or another account's cached state.
export function teamStatusSnapshot(userId,programName,tracks=[],planned=null){
  if(!userId||!key(programName))return null
  const matches=tracks.filter(t=>t.ownerUserId===userId&&key(t.name)===key(programName))
  // Name-only legacy groups cannot distinguish two different same-name programs.
  if(matches.length!==1)return null
  const track=matches[0]
  const total=Math.max(0,Math.floor(Number(track.total)||0))
  const completed=Math.max(0,Math.min(total,Math.floor(Number(track.completed)||0)))
  if(track.complete)return {...blankTeamStatus(),activity:'complete',completed_count:completed,total_count:total}
  const next=track.upcoming?.[0]
  const active=planned?.user_id===userId&&planned.workout?.tracking_program_key===track.key&&
    (planned.status==='started'||(planned.status==='planned'&&planned.workout?.started_explicitly===true))&&
    !planned.workout?.cancelled_explicitly
  const slot=active?[...(track.weekChoices||[]),...(track.upcoming||[])].find(x=>x.trackingWorkoutKey===planned.workout.tracking_workout_key):next
  const day=slot?.dayIndex==null?null:positiveInt(Number(slot.dayIndex)+1,365)
  const week=positiveInt(active?(planned.source_week||slot?.week):next?.week,520)
  const title=String(active?(slot?.title||''):next?.title||'').trim().slice(0,160)||null
  return {activity:active?'started':'next',week,day_number:day,workout_title:title,completed_count:completed,total_count:total}
}
export function teamStatusMatches(row,snapshot){
  return Object.keys(snapshot).every(k=>(row[k]??null)===(snapshot[k]??null))
}
export function latestSharedTeamWorkout(member,posts,results){
  const byId=new Map(posts.map(p=>[p.id,p]))
  const last=results.filter(r=>r.user_id===member.user_id&&byId.has(r.post_id))
    .sort((a,b)=>Date.parse(b.completed_at)-Date.parse(a.completed_at))[0]
  if(!last)return null
  const post=byId.get(last.post_id)
  return {week:post.week,title:post.title,completed_at:last.completed_at}
}
