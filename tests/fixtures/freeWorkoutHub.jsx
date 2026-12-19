import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import FreeWorkoutHub from '../../src/FreeWorkoutHub.jsx'
import '../../src/styles.css'
const home={view:'home',depth:1}
function Fixture(){
 const [action,setAction]=useState('')
 const [route,setRoute]=useState(home)
 useEffect(()=>{
  // Fresh fixture visits/reloads start at the hub, while random limits persist.
  history.replaceState({fixtureRoute:home},'',location.href)
  const pop=e=>setRoute(e.state?.fixtureRoute||home)
  window.addEventListener('popstate',pop)
  return()=>window.removeEventListener('popstate',pop)
 },[])
 const navigate=(view,details={})=>{
  const next={...details,view,depth:route.depth+1}
  history.pushState({fixtureRoute:next},'',location.href)
  setRoute(next)
 }
 const back=()=>{if(route.depth>1&&history.state?.fixtureRoute?.depth===route.depth)history.back();else setAction('closed')}
 return <main><FreeWorkoutHub userId="fixture-owner" route={route} onNavigate={navigate} onBack={back} onGenerate={()=>setAction('generate')} onBuild={()=>setAction('build')} onStart={async day=>{setAction(day.libraryWorkout.id+':'+day.libraryScale);return true}}/><output aria-label="Selected action">{action}</output></main>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
