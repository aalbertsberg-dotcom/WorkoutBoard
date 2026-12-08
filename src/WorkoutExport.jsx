import {useRef,useState} from 'react'
import {Capacitor} from '@capacitor/core'
import {Share} from '@capacitor/share'
import {DialogPortal} from './worksetDialogs.jsx'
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
   setWhoopStatus('Copied! Paste into WHOOP Coach, review, and link your existing activity.')
  }catch{
   setWhoopOpen(true)
   setWhoopStatus('Clipboard unavailable. Select and copy the workout text below.')
   requestAnimationFrame(()=>{const field=whoopTextRef.current;field?.focus();field?.select();field?.setSelectionRange(0,whoopText.length)})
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
 const dismiss=()=>{if(!busy)setOpen(false)}
 return <section className="workout-export" aria-label="Export this workout">
  <button type="button" className="secondary-action workout-export-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={()=>{setOpen(true);setStatus('');setWhoopOpen(false);setWhoopStatus('')}}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3m-5 5 5-5 5 5M4 13v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/></svg> Export workout</button>
  {open&&<DialogPortal label="Export workout" role="dialog" onDismiss={dismiss}>
   <div className="workout-export-menu">
    <div className="workout-export-menu-header"><div><h3>Export workout</h3><p>{row.title||'Completed workout'}</p></div><button type="button" className="secondary-action workout-export-close" aria-label="Close export" data-dialog-focus disabled={busy} onClick={dismiss}>×</button></div>
    {whoopText&&<section className="workout-export-destination" aria-label="WHOOP">
     <div><strong>WHOOP</strong><small>Strength Trainer · manual transfer</small></div>
     <button type="button" className="primary-action" disabled={busy} onClick={copyForWhoop}>Copy for WHOOP</button>
     {whoopStatus&&<p role="status" className="workout-export-feedback">{whoopStatus}</p>}
     <p>Paste in Strength Trainer → Generate with WHOOP AI, if available. Review the results before linking an activity.</p>
     <button type="button" className="workout-export-text-toggle" aria-expanded={whoopOpen} onClick={()=>setWhoopOpen(v=>!v)}>{whoopOpen?'Hide workout text':'View workout text'}</button>
     {whoopOpen&&<div className="workout-export-whoop-details"><label>Workout text<textarea aria-label="Workout text" ref={whoopTextRef} readOnly rows={5} value={whoopText}/></label><small>Only recorded strength sets are included. Unknown loads are not guessed.</small></div>}
    </section>}
    <div className="workout-export-menu-formats">
     <button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('text')}>Share workout summary</button>
     <div><button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('csv')}>{native?'Share CSV data':'Download CSV'}</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>exportWorkout('json')}>{native?'Share JSON data':'Download JSON'}</button></div>
    </div>
    {status&&<p role="status">{status}</p>}
    <small>Only this workout. No account information, notes or GPS routes.</small>
   </div>
  </DialogPortal>}
 </section>
}
