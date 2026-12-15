import {dateKey,summarizeDay,NUTRITION_DEFAULTS,round1} from './nutritionModel.js'

export function nextWorkoutSubtitle(tracks=[]){
  if(tracks.length>1)return tracks.length+' programs tracked · choose your next workout'
  const track=tracks[0]
  if(!track)return 'Open your program'
  if(track.complete)return (track.name||'Program')+' · complete'
  const next=track.upcoming?.[0]
  const title=next?.title||track.nextTitle||track.name||'Open your program'
  const week=next?.week??track.nextWeek
  const day=next?.dayIndex??track.nextDayIndex
  return [title,Number(week)>0&&Number.isInteger(day)&&day>=0?'Week '+week+' · Day '+(day+1):''].filter(Boolean).join(' · ')
}

export function weekWorkoutCount(rows=[],now=new Date()){
  const end=dateKey(now)
  const start=new Date(now)
  start.setDate(start.getDate()-((start.getDay()+6)%7))
  const from=dateKey(start)
  const ids=new Set()
  for(const row of rows){
    if(!row?.id||!row.completed_at)continue
    const day=row.session_date||dateKey(row.completed_at)
    if(day>=from&&day<=end)ids.add(row.id)
  }
  return ids.size
}

export const nutritionDayConfirmed=(state,day)=>Boolean(state&&(!state.partial||state.confirmedDay===day))
export function todayNutritionView({cached=null,remote=null,queued={},day,otherDeviceDays=[]}){
  const base=remote??cached
  const entries=Array.isArray(base?.entries)?base.entries:[]
  const water=Array.isArray(base?.water)?base.water:[]
  const merge=(rows,patches)=>[...new Map([...rows,...(patches||[])].filter(x=>x?.id).map(row=>[row.id,row])).values()]
  const foods=merge(entries,queued.entries),drinks=merge(water,queued.water)
  const prefs={...NUTRITION_DEFAULTS,...base?.preferences,...queued.preferences}
  const known=Boolean(base)||otherDeviceDays.some(row=>row.entry_date===day)||Boolean(foods.some(x=>x.entry_date===day)||drinks.some(x=>x.entry_date===day))
  const complete=nutritionDayConfirmed(base,day)
  return {known,complete,source:remote?'live':cached&&!cached.partial?'cached':'local',totals:summarizeDay(foods,drinks,day,otherDeviceDays),prefs}
}
export function todayNutritionText(view){
  if(!view.known)return null
  const {totals:t,prefs:p}=view
  const fmt=value=>round1(value).toLocaleString(undefined,{maximumFractionDigits:1})
  return {food:!view.complete?'Food totals unavailable':p.mode==='macros'?'P '+fmt(t.protein_g)+' / '+fmt(p.protein_goal)+' g · C '+fmt(t.carbs_g)+' / '+fmt(p.carbs_goal)+' g · F '+fmt(t.fat_g)+' / '+fmt(p.fat_goal)+' g':fmt(t.calories)+' / '+fmt(p.calorie_goal)+' kcal',water:!view.complete&&!t.water_oz?'Water totals unavailable':fmt(t.water_oz)+' / '+fmt(p.water_goal_oz)+' oz water'}
}

// Merge confirmed/durably queued local edits by ID. Older cached rows cannot replace newer daily reads.
export function mergeTodayNutritionCache(daily,full,day){
 if(!daily||daily.day!==day)return full||null
 if(!full)return daily
 // A newer complete diary snapshot is authoritative, including missing rows.
 if(!full.partial&&full.fetchedAt&&daily.fetchedAt&&full.fetchedAt>=daily.fetchedAt)return full
 const merge=(a,b)=>{
  const map=new Map((a||[]).map(row=>[row.id,row]))
  for(const row of b||[]){
   if(row.entry_date!==day||!row.id)continue
   const old=map.get(row.id)
   // Do not resurrect rows absent from a more recent successful server read.
   if(!old&&daily.fetchedAt&&Date.parse(row.updated_at||'')<=daily.fetchedAt)continue
   if(!old||String(row.updated_at||'')>=String(old.updated_at||''))map.set(row.id,row)
  }
  return [...map.values()]
 }
 return {day,fetchedAt:daily.fetchedAt,partial:false,preferences:String(full.preferences?.updated_at||'')>String(daily.preferences?.updated_at||'')?full.preferences:daily.preferences,entries:merge(daily.entries,full.entries),water:merge(daily.water,full.water)}
}

// A daily read includes full rows. Reuse it in the diary without discarding saved foods or other days.
export function mergeTodayIntoDiary(full,daily,day){
 if(!daily||daily.day!==day||daily.fullRows!==true)return full
 const merged=mergeTodayNutritionCache(daily,full,day)
 if(merged===full)return full
 return {...full,confirmedDay:day,preferences:merged.preferences||full.preferences,entries:[...(full.entries||[]).filter(row=>row.entry_date!==day),...merged.entries],water:[...(full.water||[]).filter(row=>row.entry_date!==day),...merged.water]}
}
