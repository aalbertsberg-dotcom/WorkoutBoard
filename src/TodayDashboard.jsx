import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {readOfflineState,writeOfflineState,pendingUpsertsForTable,pendingCompletedWorkouts,hydrateOfflineQueue,isOnline,offlineUuid,queueUpsert,syncOfflineQueue} from './offline'
import {dateKey,makeWaterEntry,NUTRITION_DEFAULTS} from './nutritionModel.js'
import {todayNutritionView,todayNutritionText,weekWorkoutCount,mergeTodayNutritionCache} from './todayDashboard.js'

const CACHE='nutrition-hydration-v1'
const DAILY='today-nutrition-summary-v1'
const queueFor=userId=>({
  entries:pendingUpsertsForTable(userId,'nutrition_entries'),
  water:pendingUpsertsForTable(userId,'hydration_entries'),
  preferences:pendingUpsertsForTable(userId,'nutrition_preferences').at(-1)
})
const snapshot=(userId,day,remote=null)=>todayNutritionView({cached:mergeTodayNutritionCache(readOfflineState(userId,DAILY,null),readOfflineState(userId,CACHE,null),day),remote,queued:queueFor(userId),day})

export function TodayNutritionSummary({userId}){
  const [view,setView]=useState(()=>snapshot(userId,dateKey()))
  useEffect(()=>{
    let cancelled=false,sequence=0,day=dateKey(),lastFetch=0,fetching=false
    const refresh=async(force=false)=>{
      if(force!==true&&day===dateKey()&&(fetching||Date.now()-lastFetch<5000))return
      const request=++sequence
      day=dateKey()
      const requestedDay=day
      const fetchedAt=Date.now()
      fetching=true
      try{await hydrateOfflineQueue()}catch{fetching=false;return}
      if(cancelled||request!==sequence)return
      setView(snapshot(userId,requestedDay))
      if(!isOnline()){fetching=false;return}
      try{
        const [preferences,entries,water]=await Promise.all([
          supabase.from('nutrition_preferences').select('*').eq('user_id',userId).maybeSingle(),
          supabase.from('nutrition_entries').select('*').eq('user_id',userId).eq('entry_date',requestedDay),
          supabase.from('hydration_entries').select('*').eq('user_id',userId).eq('entry_date',requestedDay)
        ])
        if(cancelled||request!==sequence||[preferences,entries,water].some(x=>x.error)||dateKey()!==requestedDay)return
        const daily={day:requestedDay,fetchedAt,fullRows:true,preferences:preferences.data,entries:entries.data||[],water:water.data||[]}
        writeOfflineState(userId,DAILY,daily)
        setView(snapshot(userId,requestedDay,daily));lastFetch=Date.now()
      }catch{}finally{if(request===sequence)fetching=false}
    }
    refresh()
    const visible=()=>{if(!document.hidden)refresh()}
    const offline=()=>{++sequence;fetching=false;setView(snapshot(userId,dateKey()))}
    const changed=()=>refresh(true)
    for(const event of ['online','workset:nutrition-change','workset:offline-synced'])window.addEventListener(event,changed)
    window.addEventListener('offline',offline)
    window.addEventListener('focus',visible)
    document.addEventListener('visibilitychange',visible)
    const timer=setInterval(()=>{if(!document.hidden&&dateKey()!==day)refresh()},60000)
    return ()=>{
      cancelled=true;++sequence;clearInterval(timer)
      for(const event of ['online','workset:nutrition-change','workset:offline-synced'])window.removeEventListener(event,changed)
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

// One deliberate tap, one stable row, persisted before success is shown. No optimistic success on storage failure.
export function TodayQuickWater({userId}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const lock=useRef(false),mounted=useRef(false)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const add=async()=>{
  if(lock.current||!userId)return
  lock.current=true;setBusy(true);setNotice('')
  try{
   const row=makeWaterEntry({id:offlineUuid(),userId,date:dateKey(),oz:8})
   await queueUpsert({userId,table:'hydration_entries',payload:row,dedupeKey:'nutrition:hydration_entries:'+row.id})
   const previous=readOfflineState(userId,CACHE,null)
   const base=previous||{partial:true,preferences:{...NUTRITION_DEFAULTS},entries:[],foods:[],water:[]}
   writeOfflineState(userId,CACHE,{...base,water:[row,...(base.water||[]).filter(item=>item.id!==row.id)]})
   const daily=readOfflineState(userId,DAILY,null)
   if(daily?.day===row.entry_date)writeOfflineState(userId,DAILY,{...daily,water:[row,...(daily.water||[]).filter(item=>item.id!==row.id)]})
   window.dispatchEvent(new Event('workset:nutrition-change'))
   if(mounted.current)setNotice('8 oz saved on this device.')
   if(isOnline()&&mounted.current){
    try{
     const result=await syncOfflineQueue(supabase,userId)
     if(mounted.current)setNotice(result.pending?'8 oz saved · waiting to sync.':'8 oz logged.')
    }catch{if(mounted.current)setNotice('8 oz saved · waiting to sync.')}
   }
  }catch{if(mounted.current)setNotice('Water not saved. Try again.')}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 return <div className="today-quick-water"><button type="button" disabled={busy} onClick={add}>{busy?'Saving water…':'+ 8 oz water'}</button>{notice&&<small role="status">{notice}</small>}</div>
}
