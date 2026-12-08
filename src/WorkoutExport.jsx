import {useRef,useState} from 'react'
import {Capacitor} from '@capacitor/core'
import {Share} from '@capacitor/share'
import {buildWorkoutExport,workoutExportCsv,workoutExportText,workoutExportFilename,workoutExportWhoop} from './workoutExport.js'

export default function WorkoutExport({row}){
 const [open,setOpen]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const [whoopOpen,setWhoopOpen]=useState(false),[whoopStatus,setWhoopStatus]=useState('')
 const whoopTextRef=useRef(null)
 const native=Capacitor.isNativePlatform()
 const documentForWorkout=()=>buildWorkoutExport(row)
 const whoopText=open?workoutExportWhoop(documentForWorkout()):''
 const copyForWhoop=async()=>{
  setWhoopStatus('')
  try{
   if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable')
   await navigator.clipboard.writeText(whoopText)
   setWhoopStatus('Copied. Paste into WHOOP Coach and review before linking your activity.')
  }catch{
   const field=whoopTextRef.current
   field?.focus();field?.select();field?.setSelectionRange(0,whoopText.length)
   setWhoopStatus('Select and copy the text below using your device’s Copy command.')
  }
 }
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
  <button type="button" className="secondary-action" aria-expanded={open} onClick={()=>{setOpen(v=>!v);setStatus('');setWhoopOpen(false);setWhoopStatus('')}}>Export this workout {open?'▲':'▼'}</button>
  {open&&<div className="workout-export-options">
   <p>Only this workout. Excludes account information, notes and GPS routes.</p>
   {whoopText&&<div className="workout-export-whoop">
    <div className="workout-export-whoop-heading"><div><strong>WHOOP</strong><small>Strength Trainer · manual transfer</small></div><span>Copy &amp; paste</span></div>
    <p>Use the workout text import in WHOOP Coach, if available in your app. No accounts are connected.</p>
    <button type="button" className="secondary-action" aria-expanded={whoopOpen} onClick={()=>{setWhoopOpen(v=>!v);setWhoopStatus('')}}>{whoopOpen?'Hide WHOOP export':'Export for WHOOP'}</button>
    {whoopOpen&&<div className="workout-export-whoop-details">
     <p>In WHOOP, open Strength Trainer → Generate with WHOOP AI. Paste the workout, check exercises, weights and reps, then link your existing activity. Avoid creating a duplicate.</p>
     <button type="button" className="primary-action" onClick={copyForWhoop}>Copy for WHOOP</button>
     {whoopStatus&&<p role="status">{whoopStatus}</p>}
     <label>Workout text<textarea aria-label="Workout text" ref={whoopTextRef} readOnly rows={5} value={whoopText}/></label>
     <small>Missing set details are omitted. Unrecorded loads are identified, not guessed. WHOOP availability and AI interpretation may vary.</small>
    </div>}
   </div>}
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('text')}>Share workout summary</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('csv')}>{native?'Share CSV data':'Download CSV'}</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('json')}>{native?'Share JSON data':'Download JSON'}</button>
   {status&&<p role="status">{status}</p>}
  </div>}
 </section>
}
