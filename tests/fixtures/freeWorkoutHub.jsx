import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import FreeWorkoutHub from '../../src/FreeWorkoutHub.jsx'
import '../../src/styles.css'
function Fixture(){
 const [action,setAction]=useState('')
 return <main><FreeWorkoutHub userId="fixture-owner" onClose={()=>setAction('closed')} onGenerate={()=>setAction('generate')} onBuild={()=>setAction('build')} onStart={async day=>{setAction(day.libraryWorkout.id+':'+day.libraryScale);return true}}/><output aria-label="Selected action">{action}</output></main>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
