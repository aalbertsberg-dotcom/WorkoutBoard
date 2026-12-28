import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {confirmWorkset,DialogPortal} from './worksetDialogs'
import {readOwnedRecoveryQueue,inspectDiaryConflict,keepAccountWorkoutConflict,keepDeviceActiveWorkout,readWorkoutRecoveryCopies,readOfflineState,isOnline,getPendingOfflineSummary} from './offline.js'

const label=table=>table==='planned_workouts'?'Workout plan':table==='session_results'?'Shared workout result':table==='one_rep_maxes'?'Saved 1RMs':table==='training_maxes'?'Training maxes':'Completed workout'
const details=row=>!row?'No matching account record':[
 row.title||(Object.hasOwn(row,'squat')?'Strength maxima':'Workout'),row.status||null,row.session_date||row.scheduled_date,
 row.total_volume!=null?Number(row.total_volume).toLocaleString()+' lb':null,
 Object.hasOwn(row,'squat')?['squat','bench','deadlift','press'].map(k=>k[0].toUpperCase()+k.slice(1)+': '+(row[k]??'—')+' lb').join(' · '):null,
 row.updated_at?'Updated '+new Date(row.updated_at).toLocaleString():null
].filter(Boolean).join(' · ')
function WorkoutVersion({row,title}){
 return <div><strong>{title}</strong><p>{details(row)}</p>{row&&<details><summary>Recorded exercises and details</summary>
 {(row.workout?.exercises||[]).map((ex,i)=><div key={i}><b>{ex.name||'Exercise'}</b><p>{(ex.setProgress||[]).map((s,j)=>'Set '+(j+1)+': '+(s.weight??'—')+' lb × '+(s.actual_reps??s.actualReps??s.reps??'—')+(s.skipped?' (skipped)':s.done?' (completed)':'')).join(' · ')||ex.result||'No sets recorded'}</p></div>)}
 {row.workout?.note&&<p>Notes: {row.workout.note}</p>}
 <details><summary>Full record</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(row,null,2)}</pre></details></details>}</div>
}
export default function WorkoutConflictRecovery({userId,onResolved,quick=false,onClose}){
 const [ops,setOps]=useState([]),[copies,setCopies]=useState([]),[classicCopies,setClassicCopies]=useState([]),[review,setReview]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState('')
 const mounted=useRef(false),autoOpened=useRef(false)
 const [loaded,setLoaded]=useState(false)
 useEffect(()=>{
  mounted.current=true
  let live=true
  const load=async()=>{try{const rows=await readOwnedRecoveryQueue(userId);if(live){setLoaded(true);setOps(rows.filter(op=>['planned_workouts','training_sessions','session_results','one_rep_maxes','training_maxes'].includes(op.table)));setCopies(readWorkoutRecoveryCopies(userId));const archived=readOfflineState(userId,'classic-draft-recovery-v1',[]);setClassicCopies(Array.isArray(archived)?archived.filter(item=>item.key?.startsWith('wb-draft-'+userId+'-')):[])}}catch{if(live){setLoaded(true);setNotice('Saved edits could not be loaded. They have not been removed.')}}}
  void load()
  window.addEventListener('workset:offline-change',load)
  window.addEventListener('focus',load)
  return()=>{live=false;mounted.current=false;window.removeEventListener('workset:offline-change',load);window.removeEventListener('focus',load)}
 },[userId])
 const open=async id=>{
  setBusy(true);setReview(null);setNotice('')
  try{const value=await inspectDiaryConflict(supabase,userId,id);if(mounted.current)setReview(value)}
  catch(error){if(mounted.current)setNotice(error.message)}
  finally{if(mounted.current)setBusy(false)}
 }
 // Open the only conflict immediately. A list remains available if more
 // than one record needs a decision. Offline users can still export copies.
 useEffect(()=>{
  if(!quick||!loaded||busy||review||autoOpened.current||!isOnline())return
  const conflicts=ops.filter(op=>op.userId===userId&&op.needsReview)
  if(conflicts.length===1){autoOpened.current=true;void open(conflicts[0].id)}
 },[quick,loaded,ops,busy,review,userId])
 const keep=async()=>{
  if(busy||!review)return
  if(!quick&&!await confirmWorkset('Keep the account record and save the pending device edit as a recovery copy? This stops automatic replay of this edit. You can review or export the copy later.',{title:'Keep account workout',confirmLabel:'Keep account'}))return
  if(!mounted.current)return
  setBusy(true)
  try{
   await keepAccountWorkoutConflict(supabase,{userId,review})
   if(!mounted.current)return
   setReview(null);setNotice('Account version retained. Your device workout remains in Recovery copies.')
   await onResolved?.(review)
   window.dispatchEvent(new Event('workset:retry-offline-sync'))
   if(quick&&mounted.current&&getPendingOfflineSummary(userId).pending===0)onClose?.()
  }catch(error){if(mounted.current)setNotice(error.message)}
  finally{if(mounted.current)setBusy(false)}
 }
 const keepDevice=async()=>{
  if(busy||!review)return
  if(!await confirmWorkset('Apply your saved exercise progress to the reviewed active workout? A newer change or completed workout will still be protected.',{title:'Keep device workout',confirmLabel:'Keep device progress'}))return
  if(!mounted.current)return
  setBusy(true)
  try{
   await keepDeviceActiveWorkout(supabase,{userId,review})
   if(!mounted.current)return
   setReview(null);setNotice('Device progress retained for conditional synchronization.')
   window.dispatchEvent(new Event('workset:retry-offline-sync'))
   await onResolved?.(review)
  }catch(error){if(mounted.current)setNotice(error.message)}
  finally{if(mounted.current)setBusy(false)}
 }
 const exportCopy=copy=>{
  if(copy?.local?.user_id!==userId)return
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'WorkSet workout recovery',version:1,...copy},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download='workset-workout-recovery.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const ownedOps=ops.filter(op=>op.userId===userId),ownedCopies=copies.filter(copy=>copy.local?.user_id===userId)
 const content=<section className={'me-inner-card'+(quick?' quick-sync-recovery':'')} aria-label="Workout sync recovery">
  {!quick&&<div className="me-inner-heading"><span className="card-label">OFFLINE</span><h4>Workout sync recovery</h4></div>}
  {quick?<p>Choose which workout version to keep. Your device copy is preserved when you keep the account version.</p>:<p>Conflicting workouts and strength maxima are paused here rather than overwriting another device. For completed workouts, use the history correction editor to apply any recovered details after review.</p>}
  {!loaded?<p role="status">Loading saved changes…</p>:!ownedOps.length?<p>No workout edits need review.</p>:null}
  {quick&&busy&&!review&&<p role="status">Loading account version…</p>}
  {quick&&!isOnline()&&<p>Reconnect to compare account versions. You can still export device copies.</p>}
  {ownedOps.filter(op=>!quick||review?.id!==op.id).map(op=><div key={op.id}><strong>{label(op.table)}: {op.payload.title||'Workout'}</strong><p>{details(op.payload)}</p><p>{op.needsReview?'Review required':'Waiting to sync; original device copy retained'}</p>
   {op.needsReview&&<button type="button" disabled={busy||!isOnline()} onClick={()=>open(op.id)}>Compare versions</button>}
   <button type="button" disabled={busy} onClick={()=>exportCopy({id:op.id,table:op.table,local:op.payload})}>Export device copy</button></div>)}
  {review?.local?.user_id===userId&&<div className="nutrition-review-alert">
   <div className="sync-version-pair"><WorkoutVersion row={review.local} title="Device version"/><WorkoutVersion row={review.server} title="Account version"/></div>
   <p>{quick?'Keeping the account version stops replay of this device edit and saves it in Recovery copies. No workout history is deleted.':'Keep the account version to retire this pending edit while preserving a recovery copy. A missing record will not be recreated automatically.'}{['one_rep_maxes','training_maxes'].includes(review.table)?' For saved maxima, review both records before entering your chosen values again in the 1RM editor.':''}</p>
   {review.table==='planned_workouts'&&review.local.status==='started'&&['started','planned'].includes(review.server?.status)&&!review.server?.workout?.cancelled_explicitly&&<button type="button" disabled={busy} onClick={keepDevice}>Keep device workout progress</button>}
   <button type="button" className="primary-action" disabled={busy||!isOnline()} onClick={keep}>{busy?'Saving recovery copy…':quick?'Keep account and save device copy':'Keep account and save recovery copy'}</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>quick?onClose?.():setReview(null)}>Review later</button>
  </div>}
  {!quick&&ownedCopies.length>0&&<details><summary>Recovery copies ({ownedCopies.length})</summary>{ownedCopies.map(copy=><div key={copy.id}><WorkoutVersion row={copy.local} title={label(copy.table)}/><button type="button" onClick={()=>exportCopy(copy)}>Export recovery copy</button></div>)}</details>}
  {!quick&&classicCopies.length>0&&<details><summary>Classic workout recovery copies ({classicCopies.length})</summary>{classicCopies.map((copy,i)=><div key={copy.savedAt+':'+i}><WorkoutVersion title="Classic workout draft" row={{workout:copy.workout}}/><button type="button" onClick={()=>exportCopy({id:copy.key,table:'classic_workout',local:{user_id:userId,workout:copy.workout},base:copy.base,savedAt:copy.savedAt})}>Export recovery copy</button></div>)}</details>}
  {notice&&<p role="status">{notice}</p>}
 </section>
 if(!quick)return content
 const close=()=>{if(!busy)onClose?.()}
 return <DialogPortal role="dialog" label="Resolve sync changes" onDismiss={close}>
  <div className="quick-sync-heading"><h3>Resolve sync changes</h3><button type="button" className="secondary-action" data-dialog-focus disabled={busy} onClick={close}>Close</button></div>
  {content}
  {!review&&ownedOps.some(op=>!op.needsReview)&&<button type="button" className="secondary-action" disabled={busy||!isOnline()} onClick={()=>window.dispatchEvent(new Event('workset:retry-offline-sync'))}>Retry pending changes</button>}
 </DialogPortal>
}
