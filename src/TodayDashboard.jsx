import {useEffect,useState} from 'react'
import {supabase} from './supabase'
import {readOfflineState,writeOfflineState,pendingUpsertsForTable,pendingCompletedWorkouts,hydrateOfflineQueue,isOnline} from './offline'
import {dateKey} from './nutritionModel.js'
import {readDeviceNutrition} from './deviceNutrition.js'
import {cachedOtherDeviceNutrition,syncDeviceNutrition} from './deviceNutritionSync.js'
import {todayNutritionView,todayNutritionText,weekWorkoutCount,mergeTodayNutritionCache} from './todayDashboard.js'

const CACHE='nutrition-hydration-v1'
const DAILY='today-nutrition-summary-v1'
const queueFor=userId=>({
  entries:pendingUpsertsForTable(userId,'nutrition_entries'),
  water:pendingUpsertsForTable(userId,'hydration_entries'),
  preferences:pendingUpsertsForTable(userId,'nutrition_preferences').at(-1)
})
const snapshot=(userId,day,remote=null)=>{
 const queued=queueFor(userId);
 queued.entries=[...queued.entries,...readDeviceNutrition(userId).entries.filter(row=>row.entry_date===day)];
 return todayNutritionView({cached:mergeTodayNutritionCache(readOfflineState(userId,DAILY,null),readOfflineState(userId,CACHE,null),day),remote,queued,day,otherDeviceDays:cachedOtherDeviceNutrition(userId)});
}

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
    const syncDevice=async()=>{
      await syncDeviceNutrition(supabase,userId,{canWrite:()=>!cancelled});
      if(!cancelled)setView(snapshot(userId,dateKey()));
    };
    syncDevice();
    window.addEventListener('online',syncDevice);
    window.addEventListener('workset:device-nutrition-change',syncDevice);
    const visible=()=>{if(!document.hidden){refresh();syncDevice()}}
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
      window.removeEventListener('online',syncDevice)
      window.removeEventListener('workset:device-nutrition-change',syncDevice)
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
