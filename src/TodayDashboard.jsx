import {useEffect,useState} from 'react'
import {supabase} from './supabase'
import {readOfflineState,pendingUpsertsForTable,pendingCompletedWorkouts,hydrateOfflineQueue,isOnline} from './offline'
import {dateKey} from './nutritionModel.js'
import {todayNutritionView,todayNutritionText,weekWorkoutCount} from './todayDashboard.js'

const CACHE='nutrition-hydration-v1'
const queueFor=userId=>({
  entries:pendingUpsertsForTable(userId,'nutrition_entries'),
  water:pendingUpsertsForTable(userId,'hydration_entries'),
  preferences:pendingUpsertsForTable(userId,'nutrition_preferences').at(-1)
})
const snapshot=(userId,day,remote=null)=>todayNutritionView({cached:readOfflineState(userId,CACHE,null),remote,queued:queueFor(userId),day})

export function TodayNutritionSummary({userId}){
  const [view,setView]=useState(()=>snapshot(userId,dateKey()))
  useEffect(()=>{
    let cancelled=false,sequence=0,day=dateKey()
    const refresh=async()=>{
      const request=++sequence
      day=dateKey()
      const requestedDay=day
      await hydrateOfflineQueue()
      if(cancelled||request!==sequence)return
      setView(snapshot(userId,requestedDay))
      if(!isOnline())return
      try{
        const [preferences,entries,water]=await Promise.all([
          supabase.from('nutrition_preferences').select('*').eq('user_id',userId).maybeSingle(),
          supabase.from('nutrition_entries').select('id,entry_date,calories,protein_g,carbs_g,fat_g,deleted_at').eq('user_id',userId).eq('entry_date',requestedDay),
          supabase.from('hydration_entries').select('id,entry_date,amount_oz,deleted_at').eq('user_id',userId).eq('entry_date',requestedDay)
        ])
        if(cancelled||request!==sequence||[preferences,entries,water].some(x=>x.error)||dateKey()!==requestedDay)return
        setView(snapshot(userId,requestedDay,{preferences:preferences.data,entries:entries.data||[],water:water.data||[]}))
      }catch{}
    }
    refresh()
    const visible=()=>{if(!document.hidden)refresh()}
    const offline=()=>{++sequence;setView(snapshot(userId,dateKey()))}
    for(const event of ['online','workset:nutrition-change','workset:offline-synced'])window.addEventListener(event,refresh)
    window.addEventListener('offline',offline)
    window.addEventListener('focus',visible)
    document.addEventListener('visibilitychange',visible)
    const timer=setInterval(()=>{if(!document.hidden&&dateKey()!==day)refresh()},60000)
    return ()=>{
      cancelled=true;++sequence;clearInterval(timer)
      for(const event of ['online','workset:nutrition-change','workset:offline-synced'])window.removeEventListener(event,refresh)
      window.removeEventListener('offline',offline)
      window.removeEventListener('focus',visible)
      document.removeEventListener('visibilitychange',visible)
    }
  },[userId])
  const text=todayNutritionText(view)
  if(!text)return <small>Log meals, calories, macros &amp; hydration</small>
  return <span className="today-nutrition-summary"><small>{text.food}</small><small>{text.water}</small>{view.source!=='live'&&<small className="today-nutrition-source">{view.source==='cached'?'Last saved on this device':'Saved entries on this device'}</small>}</span>
}

export function WeeklyWorkoutSummary({rows,todayRows,userId,onOpen}){
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    const update=()=>setRevision(n=>n+1)
    window.addEventListener('workset:offline-change',update)
    window.addEventListener('focus',update)
    document.addEventListener('visibilitychange',update)
    hydrateOfflineQueue().then(update).catch(()=>{})
    return ()=>{window.removeEventListener('workset:offline-change',update);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)}
  },[userId])
  const count=weekWorkoutCount([...(rows||[]),...(todayRows||[]),...pendingCompletedWorkouts(userId)])
  return <button type="button" className="today-week-summary" onClick={onOpen}><span><b>This week</b><small>{count} recorded workout{count===1?'':'s'} · Mon–Sun</small></span><span aria-hidden="true">›</span></button>
}
