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

export function todayNutritionView({cached=null,remote=null,queued={},day}){
  const base=remote??cached
  const entries=Array.isArray(base?.entries)?base.entries:[]
  const water=Array.isArray(base?.water)?base.water:[]
  const merge=(rows,patches)=>[...new Map([...rows,...(patches||[])].filter(x=>x?.id).map(row=>[row.id,row])).values()]
  const foods=merge(entries,queued.entries),drinks=merge(water,queued.water)
  const prefs={...NUTRITION_DEFAULTS,...base?.preferences,...queued.preferences}
  const known=Boolean(base)||Boolean(foods.some(x=>x.entry_date===day)||drinks.some(x=>x.entry_date===day))
  return {known,source:remote?'live':cached?'cached':'local',totals:summarizeDay(foods,drinks,day),prefs}
}
export function todayNutritionText(view){
  if(!view.known)return null
  const {totals:t,prefs:p}=view
  const fmt=value=>round1(value).toLocaleString(undefined,{maximumFractionDigits:1})
  return {food:p.mode==='macros'?'P '+fmt(t.protein_g)+' / '+fmt(p.protein_goal)+' g · C '+fmt(t.carbs_g)+' / '+fmt(p.carbs_goal)+' g · F '+fmt(t.fat_g)+' / '+fmt(p.fat_goal)+' g':fmt(t.calories)+' / '+fmt(p.calorie_goal)+' kcal',water:fmt(t.water_oz)+' / '+fmt(p.water_goal_oz)+' oz water'}
}
