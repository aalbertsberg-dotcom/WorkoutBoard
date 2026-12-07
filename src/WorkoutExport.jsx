import {useState} from 'react'
import {Capacitor} from '@capacitor/core'
import {Share} from '@capacitor/share'
import {buildWorkoutExport,workoutExportCsv,workoutExportText,workoutExportFilename} from './workoutExport.js'

export default function WorkoutExport({row}){
 const [open,setOpen]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const native=Capacitor.isNativePlatform()
 const documentForWorkout=()=>buildWorkoutExport(row)
 const exportWorkout=async format=>{
  if(busy)return
  setBusy(true);setStatus('')
  try{
   const doc=documentForWorkout()
   const content=format==='csv'?workoutExportCsv(doc):format==='json'?JSON.stringify(doc,null,2):workoutExportText(doc)
   if(native||format==='text'){
    if(native){await Share.share({title:'WorkSet workout',text:content,dialogTitle:'Export workout'});setStatus('Share sheet closed.')}
    else if(navigator.share){await navigator.share({title:'WorkSet workout',text:content});setStatus('Share sheet closed.')}
    else{await navigator.clipboard.writeText(content);setStatus('Workout copied.')}
   }else{
    const type=format==='csv'?'text/csv;charset=utf-8':'application/json'
    const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a')
    a.href=url;a.download=workoutExportFilename(doc,format);document.body.appendChild(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(url),30000);setStatus('Workout download requested.')
   }
  }catch(error){if(error?.name!=='AbortError')setStatus('Export unavailable: '+(error?.message||'Try again.'))}
  finally{setBusy(false)}
 }
 return <section className="workout-export" aria-label="Export this workout">
  <button type="button" className="secondary-action" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setStatus('')}}>Export this workout {open?'▲':'▼'}</button>
  {open&&<div className="workout-export-options">
   <p>Only this workout. Excludes account information, notes and GPS routes. Not an Apple Health or WHOOP import.</p>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('text')}>Share workout summary</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('csv')}>{native?'Share CSV data':'Download CSV'}</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('json')}>{native?'Share JSON data':'Download JSON'}</button>
   {status&&<p role="status">{status}</p>}
  </div>}
 </section>
}
