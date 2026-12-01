import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {PlannedWorkoutRunner} from '../../src/productFeatures.jsx'
import {emptyOutdoorTrack} from '../../src/outdoorTracking.jsx'
import '../../src/styles.css'
const kind=new URLSearchParams(location.search).get('kind')||'walk'
const start=Date.now()-25*60000
const title={walk:'Walk',run:'Run',bike:'Bike'}[kind]
const planned={id:'00000000-0000-4000-8000-000000000091',user_id:'00000000-0000-4000-8000-000000000092',title,scheduled_date:'2026-12-01',created_at:new Date(start).toISOString(),updated_at:new Date(start).toISOString(),status:'planned',workout:{
  quick_cardio:true,quick_cardio_kind:kind,quick_timer_started_at:new Date(start).toISOString(),quick_timer_elapsed_seconds:0,
  metcon:{activity:kind,duration:'',distance:''},exercises:[],outdoor:{...emptyOutdoorTrack(kind),status:'recording',distance_m:2200,points:[{lat:30,lng:-88,t:start,d:0},{lat:30.01,lng:-88,t:start+1490000,d:2200,break_before:true,gap_reason:'no_updates'}]}
}}
function Fixture(){
 const [summary,setSummary]=useState(null)
 return summary?<pre data-testid="finished-summary">{JSON.stringify(summary)}</pre>:<PlannedWorkoutRunner planned={planned} onFinished={setSummary}/>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
