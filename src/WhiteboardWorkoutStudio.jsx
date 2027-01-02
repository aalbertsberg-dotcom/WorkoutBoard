import {useEffect,useRef,useState} from 'react'
import './whiteboardEditor.css'
import {supabase} from './supabase'
import {isGuestAccount} from './guestOnboarding.js'
import {confirmWorkset} from './worksetDialogs'
import {BlockMember} from './BlockMember.jsx'
import {emptyWod,applyBoardTranscription,WOD_FORMATS} from './reviewedWod.js'
import {prepareWorkoutTextImport,reviewImport} from './workoutImport.js'
import {canEditPrivateWorkout,updatePrivateWorkout,privateWorkoutFields} from './privateWorkoutEdit.js'
import {recognizeWhiteboard} from './whiteboardOcr.js'
import {isUnreliableBoardRead} from './whiteboardReadingOrder.js'
import {readOfflineState,writeOfflineState} from './offline.js'
export const WHITEBOARD_PREVIEW_KEY='whiteboard-workout-preview-v1'
export const PASTED_WORKOUT_PREVIEW_KEY='pasted-workout-preview-v1'
const safeDraft=value=>value&&typeof value.title==='string'&&typeof value.steps==='string'&&WOD_FORMATS.includes(value.format)?{title:value.title.slice(0,100),steps:value.steps.slice(0,8000),format:value.format,minutes:String(value.minutes??'').slice(0,4)}:null
const fullCrop=()=>({left:0,right:0,top:0,bottom:0})
const shortFilename=name=>String(name||'Photo').length>48?String(name).slice(0,30)+'…'+String(name).slice(-12):String(name||'Photo')

const table='workset_wod_templates'
const fields=privateWorkoutFields
const toDraft=row=>({title:row.title,format:row.format,minutes:row.minutes??'',steps:(row.steps||[]).join('\n')})
const verified=user=>!isGuestAccount(user)&&Boolean(user?.email&&user?.email_confirmed_at)
function WorkoutSummary({row}){
 return <><strong>{row.title}</strong><small>{row.format}{row.minutes?' · '+row.minutes+' min':''}</small><ol>{(row.steps||[]).map((step,i)=><li key={i}>{step}</li>)}</ol></>
}
// The original local object URL stays owned by the parent; no upload or OCR rerun.
function WhiteboardPhotoComparison({url,steps,onClose}){
 const dialog=useRef(null)
 useEffect(()=>{
  const node=dialog.current
  node.showModal()
  return()=>{if(node.open)node.close()}
 },[])
 return <dialog ref={dialog} className="wod-photo-comparison" aria-label="Compare whiteboard photo" onCancel={e=>{e.preventDefault();onClose()}}>
  <div className="wod-compare-header"><h3>Compare whiteboard photo</h3><button type="button" className="secondary-action" autoFocus onClick={onClose}>Close photo</button></div>
  <div className="wod-compare-image"><img src={url} alt="Enlarged whiteboard photo"/></div>
  <section className="wod-compare-text" aria-label="Current workout instructions"><h4>Current instructions</h4><pre>{steps||'No instructions entered yet.'}</pre></section>
 </dialog>
}
export default function WhiteboardWorkoutStudio(props){
 return <AccountWhiteboardWorkoutStudio key={props.session.user.id} {...props}/>
}
function AccountWhiteboardWorkoutStudio({session,isAdmin=false,onStart,startError='',initialDraft=null,initialSection='create',recognizePhoto=recognizeWhiteboard,mode='whiteboard',busyRef=null,onMoreImportOptions=null}){
 const pasteMode=mode==='paste',previewKey=pasteMode?PASTED_WORKOUT_PREVIEW_KEY:WHITEBOARD_PREVIEW_KEY
 const user=session.user,canShare=!pasteMode&&verified(user),admin=canShare&&isAdmin
 const [section,setSection]=useState(initialSection==='mine'?'mine':initialSection==='public'&&canShare?'public':'create')
 const [draft,setDraft]=useState(()=>safeDraft(initialDraft)||safeDraft(readOfflineState(user.id,previewKey))||emptyWod()),[reviewed,setReviewed]=useState(false)
 const [editingRow,setEditingRow]=useState(null),previousDraft=useRef(null)
 const [importSource,setImportSource]=useState(()=>{
  const saved=pasteMode?readOfflineState(user.id,previewKey)?.importSource:null
  return typeof saved==='string'?saved.slice(0,8000):''
 })
 const [pastedText,setPastedText]=useState(()=>{
  const saved=pasteMode?readOfflineState(user.id,previewKey)?.pasteInput:null
  return typeof saved==='string'?saved.slice(0,8000):importSource
 }),[pasteError,setPasteError]=useState('')
 const [photo,setPhoto]=useState(null),[photoUrl,setPhotoUrl]=useState(''),[busy,setBusy]=useState(''),[progress,setProgress]=useState(null)
 const [message,setMessage]=useState(''),[rows,setRows]=useState([]),[reports,setReports]=useState([]),[reporting,setReporting]=useState(null),[reason,setReason]=useState(''),[loading,setLoading]=useState(false)
 const scanRef=useRef(null),revision=useRef(0),lock=useRef(false),mounted=useRef(true)
 const editRevision=useRef(0)
 const [scanSuggestion,setScanSuggestion]=useState(null),[phase,setPhase]=useState(''),[scanNotice,setScanNotice]=useState('')
 const [scanAlternative,setScanAlternative]=useState(null)
 const [comparePhoto,setComparePhoto]=useState(false),studioRef=useRef(null),photoTrigger=useRef(null)
 const [crop,setCrop]=useState(fullCrop),progressRef=useRef(null)
 useEffect(()=>{if(busy!=='scan')return;const frame=requestAnimationFrame(()=>progressRef.current?.scrollIntoView({block:'center',inline:'nearest',behavior:'auto'}));return()=>cancelAnimationFrame(frame)},[busy])
 const ownerRef=useRef(user.id);ownerRef.current=user.id
 useEffect(()=>{if(!editingRow)writeOfflineState(user.id,previewKey,pasteMode?{...draft,importSource,pasteInput:pastedText}:draft)},[user.id,draft,previewKey,pasteMode,importSource,pastedText,editingRow])
 useEffect(()=>{if(busyRef)busyRef.current=Boolean(busy);return()=>{if(busyRef)busyRef.current=false}},[busyRef,busy])
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;scanRef.current?.abort();revision.current++}},[])
 useEffect(()=>{setComparePhoto(false);setCrop(fullCrop());if(!photo){setPhotoUrl('');return}const url=URL.createObjectURL(photo);setPhotoUrl(url);return()=>URL.revokeObjectURL(url)},[photo])
 useEffect(()=>{
  if(section!=='create')return
  const root=studioRef.current,html=document.documentElement,vv=window.visualViewport
  if(!root)return
  let frame=0,restHeight=vv?.height??window.innerHeight
  const update=()=>{
   cancelAnimationFrame(frame)
   frame=requestAnimationFrame(()=>{
    const active=document.activeElement
    const editing=root.contains(active)&&active.matches('textarea,input:not([type=file]):not([type=checkbox]),select')
    const height=vv?.height??window.innerHeight
    if(!editing){restHeight=height;html.classList.remove('workset-wod-keyboard');return}
    const reduced=restHeight-height>100||window.innerHeight-height>100
    html.classList.toggle('workset-wod-keyboard',reduced)
    if(!reduced)return
    const top=vv?.offsetTop??0,rect=active.getBoundingClientRect()
    if(rect.top<top+8||rect.bottom>top+height-12)active.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
   })
  }
  root.addEventListener('focusin',update);root.addEventListener('focusout',update)
  vv?.addEventListener('resize',update);window.addEventListener('resize',update)
  return()=>{cancelAnimationFrame(frame);html.classList.remove('workset-wod-keyboard');root.removeEventListener('focusin',update);root.removeEventListener('focusout',update);vv?.removeEventListener('resize',update);window.removeEventListener('resize',update)}
 },[section])
 const closeComparison=()=>{setComparePhoto(false);requestAnimationFrame(()=>photoTrigger.current?.focus({preventScroll:true}))}
 const load=async view=>{
  const request=++revision.current
  setLoading(true);setRows([]);setReports([]);setReporting(null)
  try{
   let query=supabase.from(table).select(fields).order('created_at',{ascending:false}).limit(100)
   if(view==='mine')query=query.eq('user_id',user.id)
   else if(view==='public')query=query.eq('status','approved')
   else if(view==='review'&&admin)query=query.in('status',['pending','approved'])
   else return
   const {data,error}=await query
   if(error)throw error
   if(request!==revision.current||!mounted.current)return
   setRows((data||[]).filter(row=>view==='public'?row.status==='approved':view==='mine'?row.user_id===user.id:['pending','approved'].includes(row.status)))
   if(view==='review'&&admin){
    const r=await supabase.from('workset_wod_reports').select('id,template_id,reason,created_at').order('created_at',{ascending:false}).limit(300)
    if(r.error)throw r.error
    if(request===revision.current&&mounted.current)setReports(r.data||[])
   }
  }catch{if(request===revision.current&&mounted.current)setMessage('Could not load workouts. Reconnect and retry.')}
  finally{if(request===revision.current&&mounted.current)setLoading(false)}
 }
 useEffect(()=>{setMessage('');if(section==='create'){revision.current++;setRows([]);setReports([]);setLoading(false)}else void load(section)},[section,user.id,admin])
 useEffect(()=>{const changed=e=>{if(e.detail?.userId===user.id&&section==='public')void load('public')};window.addEventListener('workset:block-changed',changed);return()=>window.removeEventListener('workset:block-changed',changed)},[section,user.id])
 const change=(key,value)=>{editRevision.current++;setDraft(v=>({...v,[key]:value}));setReviewed(false);if(!scanRef.current)setMessage('')}
 const importPastedText=async()=>{
  if(lock.current||!pastedText.trim())return
  lock.current=true;setPasteError('')
  try{
   const proposal=prepareWorkoutTextImport(pastedText,{source:'paste',intent:'planned',title:'Imported workout'})
   if((draft.steps.trim()||draft.title.trim()||draft.format!=='Other'||draft.minutes)&&!await confirmWorkset('Replace the current editable preview? Saved workouts remain unchanged.',{title:'Import workout',confirmLabel:'Replace preview',danger:false}))return
   if(!mounted.current)return
   editRevision.current++;setImportSource(proposal.source.text);setDraft(proposal.draft);setReviewed(false);setMessage('Review and correct the workout before starting or saving.')
  }catch(e){setPasteError(e?.message||'Could not prepare workout text.')}
  finally{lock.current=false}
 }
 const selectPhoto=file=>{
  scanRef.current?.abort();setScanSuggestion(null);setScanAlternative(null);setReviewed(false);setProgress(null);setPhase('');setScanNotice('')
  if(file&&(!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)){setPhoto(null);setMessage('Choose a JPG, PNG or WebP photo up to 12 MB. If your camera saves HEIC, export it as JPG.');return}
  setPhoto(file||null);setMessage('')
 }
 // File inputs are transient pickers; the selected File is the source of truth.
 // Reset after consuming the selection so switching sources, removing a photo
 // or choosing the same file again never leaves a stale native filename.
 const pickPhoto=event=>{
  const input=event.currentTarget,file=input.files?.[0]
  input.value=''
  if(file)selectPhoto(file)
 }
 const scan=async(enhanced=false)=>{
  if(!photo||lock.current)return
  lock.current=true
  try{
   if((draft.steps.trim()||draft.title.trim()||draft.format!=='Other'||draft.minutes)&&!await confirmWorkset('Scan this photo? Your existing preview stays unchanged until you explicitly apply the new transcription.',{title:'Scan another photo',confirmLabel:'Scan',danger:false}))return
   if(!mounted.current)return
   const controller=new AbortController(),startRevision=editRevision.current,hasDraft=Boolean(draft.steps.trim()||draft.title.trim()||draft.format!=='Other'||draft.minutes),scanOwner=user.id
   scanRef.current=controller;setBusy('scan');setScanSuggestion(null);setScanAlternative(null);setReviewed(false);setProgress(null);setMessage('');setScanNotice('');setPhase('Opening photo')
   try{
    const current=()=>mounted.current&&ownerRef.current===scanOwner&&scanRef.current===controller&&!controller.signal.aborted
    let onAbort
    const aborted=new Promise((_,reject)=>{onAbort=()=>reject(Error('Scan cancelled.'));controller.signal.addEventListener('abort',onAbort,{once:true})})
    let result
    try{result=await Promise.race([aborted,recognizePhoto(photo,{signal:controller.signal,enhanced,crop,onPhase:value=>{if(current())setPhase(value)},onProgress:n=>{if(current())setProgress(n)}})])}finally{controller.signal.removeEventListener('abort',onAbort)}
    if(!current())return
    const text=typeof result?.text==='string'?result.text.trim():''
    if(!text){setScanNotice('No readable text found. Your instructions are unchanged. Try Enhanced scan, crop the board, use better lighting, or type the workout below.');return}
    const next=prepareWorkoutTextImport(text,{source:'whiteboard'}).draft
    if(typeof result?.alternate?.text==='string'&&result.alternate.text.trim()&&result.alternate.text.trim()!==text)setScanAlternative(prepareWorkoutTextImport(result.alternate.text,{source:'whiteboard'}).draft)
    if(isUnreliableBoardRead(result)){
     setScanSuggestion(next)
     setScanNotice('Reading is unreliable. Your instructions are unchanged. Select a smaller scan region or retake the photo; review this raw transcription before applying it.')
     return
    }
    if(hasDraft||editRevision.current!==startRevision){
     setScanSuggestion(next)
     setScanNotice('Photo transcribed. Your manual edits are unchanged. Review the separate scan result before choosing to replace them.')
     return
    }
    setDraft(next)
    setScanNotice(Number(result?.confidence)<70?'Some text may be incomplete or incorrect. Try Enhanced scan for faint writing, or correct every instruction, weight and repetition before continuing.':'Photo transcribed. Compare it against the image and correct every instruction before continuing.')
   }catch(error){if(mounted.current&&ownerRef.current===scanOwner&&scanRef.current===controller)setScanNotice(controller.signal.aborted?'Scan cancelled. Your preview is unchanged.':(error?.message||'Photo could not be read.')+' Your instructions are unchanged. Try another photo or type the workout.')}
   finally{if(scanRef.current===controller)scanRef.current=null;if(mounted.current){setBusy('');setProgress(null);setPhase('')}}
  }finally{lock.current=false}
 }
 const applyScanSuggestion=async()=>{
  const suggestion=scanSuggestion,at=editRevision.current
  if(!suggestion||lock.current)return
  lock.current=true
  try{
   if(!await confirmWorkset('Replace your current instructions with this scan transcription? Your name, format and duration are retained. Saved workouts will not change.',{title:'Use scan transcription',confirmLabel:'Use transcription',danger:false}))return
   if(!mounted.current||editRevision.current!==at)return
   editRevision.current++
   setDraft(v=>applyBoardTranscription(v,suggestion));setScanSuggestion(null);setReviewed(false)
   setScanNotice('Scan transcription applied. Review every instruction before continuing.')
  }finally{lock.current=false}
 }
 const run=async action=>{
  if(lock.current||!reviewed||(editingRow&&action!=='update')||(!editingRow&&action==='update'))return
  const result=reviewImport('workout',draft,reviewed)
  if(result.error){setMessage(result.error);return}
  if(action==='pending'&&!canShare){setMessage('Verify your email before submitting public workouts.');return}
  if(action==='pending'&&!await confirmWorkset('Submit this reviewed workout for public sharing? Only the title, format, duration and instructions are submitted. Remove personal details and athlete-specific scores. It stays private until an administrator approves it.',{title:'Submit for approval',confirmLabel:'Submit for review',danger:false}))return
  lock.current=true;setBusy(action);setMessage('');setScanNotice('')
  try{
   if(action==='update'){
    const saved=await updatePrivateWorkout(supabase,{row:editingRow,owner:user.id,draft,reviewed})
    if(mounted.current){setEditingRow(saved);setDraft(toDraft(saved));setReviewed(false);setMessage('Workout updated. Previously logged workouts are unchanged.')}
    return
   }
   if(action==='start'){
    const ok=await onStart(result.value)
    if(ok===false)setMessage('Could not start. Finish or resume your active workout, or reconnect and try again.')
    return
   }
   const {data,error}=await supabase.from(table).insert({...result.value,user_id:user.id,status:action}).select(fields).single()
   if(error||data?.user_id!==user.id||data?.status!==action)throw error||Error('Unconfirmed save')
   setMessage(action==='pending'?'Submitted for review. This workout is not public.':'Saved privately. Only you can access this workout.')
  }catch(error){if(mounted.current)setMessage(action==='update'?(error?.message||'Update not confirmed. Your changes remain in the editor.'):action==='pending'?'Submission not confirmed. Reconnect and try again; nothing is published without approval.':'Save or start could not be confirmed. Your editable preview is unchanged.')}
  finally{lock.current=false;if(mounted.current)setBusy('')}
 }
 const editPrivate=row=>{
  if(lock.current||!canEditPrivateWorkout(row,user.id)||section!=='mine')return
  previousDraft.current=draft
  editRevision.current++;setEditingRow(row);setDraft(toDraft(row));setReviewed(false);setMessage('');setSection('create')
 }
 const exitPrivateEdit=async()=>{
  if(lock.current||!editingRow)return
  lock.current=true
  try{
   if(JSON.stringify(draft)!==JSON.stringify(toDraft(editingRow))&&!await confirmWorkset('Discard unsaved changes to this workout? Your saved workout is unchanged.',{title:'Discard edits',confirmLabel:'Discard changes'}))return
   if(!mounted.current)return
   setDraft(previousDraft.current||emptyWod());previousDraft.current=null;setEditingRow(null);setReviewed(false);setSection('mine');setMessage('')
  }finally{lock.current=false}
 }
 const edit=async row=>{
  if(lock.current)return
  if((draft.steps.trim()||draft.title.trim()||draft.format!=='Other'||draft.minutes)&&!await confirmWorkset('Replace the current unsaved preview? Saved workouts remain unchanged.',{title:'Open workout',confirmLabel:'Open',danger:false}))return
  editRevision.current++;setScanSuggestion(null);setScanAlternative(null);setScanNotice('');setDraft(toDraft(row));setReviewed(false);setPhoto(null);setSection('create');setMessage('Review this copy before starting or saving.')
 }
 const moderate=async(row,status)=>{
  if(!admin||lock.current)return
  if(!await confirmWorkset(status==='approved'?'Approve this exact workout for public visibility? Confirm it contains appropriate, reusable instructions and no personal information.':'Remove this workout from the public library or reject its submission?',{title:status==='approved'?'Approve workout':'Reject or remove workout',confirmLabel:status==='approved'?'Approve and publish':'Reject / remove',danger:status!=='approved'}))return
  lock.current=true;setBusy('moderate')
  try{
   const {data,error}=await supabase.from(table).update({status}).eq('id',row.id).eq('status',row.status).select(fields).maybeSingle()
   if(error||data?.status!==status)throw error||Error('Review not confirmed')
   await load(section);setMessage(status==='approved'?'Approved and published.':'Workout is not public.')
  }catch{setMessage('Review not confirmed. Reload and try again.')}
  finally{lock.current=false;setBusy('')}
 }
 const remove=async row=>{
  if(row.user_id!==user.id||lock.current)return
  if(!await confirmWorkset('Delete this saved workout or withdraw this submission? Already logged workout history is not affected.',{title:'Remove workout',confirmLabel:'Remove'}))return
  lock.current=true;setBusy('remove')
  try{const {data,error}=await supabase.from(table).delete().eq('id',row.id).eq('user_id',user.id).select('id').maybeSingle();if(error||data?.id!==row.id)throw Error('Removal unconfirmed');await load(section);setMessage('Workout removed.')}
  catch{setMessage('Removal not confirmed. Reconnect and try again.')}
  finally{lock.current=false;setBusy('')}
 }
 const report=async row=>{
  if(!canShare||row.status!=='approved'||!reason||lock.current)return
  lock.current=true;setBusy('report')
  try{const {error}=await supabase.from('workset_wod_reports').insert({template_id:row.id,reporter_user_id:user.id,reason});if(error&&error.code!=='23505')throw error;setReporting(null);setReason('');setMessage('Report received for administrator review.')}
  catch{setMessage('Report could not be confirmed. Try again or contact support.')}
  finally{lock.current=false;setBusy('')}
 }
 const clearPreview=async()=>{
  if(lock.current||busy)return
  lock.current=true
  try{
   if(!await confirmWorkset('Clear the unsaved workout preview and selected photo? Saved workouts will not change.',{title:'Clear workout preview',confirmLabel:'Clear preview'}))return
   if(!mounted.current)return
   editRevision.current++;setDraft(emptyWod());selectPhoto(null);setReviewed(false);if(pasteMode){setPastedText('');setImportSource('');setPasteError('')}
  }finally{lock.current=false}
 }
 const validation=reviewImport('workout',draft,reviewed)
 return <section ref={studioRef} className="simple-card wod-studio" aria-label={pasteMode?"Import workout":"Whiteboard workouts"}>
  <h2>{editingRow?'Edit saved workout':pasteMode?"Import workout":"Whiteboard workouts"}</h2>
  {!pasteMode&&!editingRow&&<div className="wod-studio-tabs" role="group" aria-label="Workout views">{[['create','Scan / Create'],['mine','My workouts'],...(canShare?[['public','Public workouts']]:[]),...(admin?[['review','Review queue']]:[])].map(([key,label])=><button type="button" key={key} className={'secondary-action'+(section===key?' active':'')} aria-pressed={section===key} disabled={Boolean(busy)} onClick={()=>setSection(key)}>{label}</button>)}</div>}
  {section==='create'?<>
   {editingRow?<><button type="button" className="secondary-action workset-back-control" disabled={Boolean(busy)} onClick={()=>void exitPrivateEdit()}>← My workouts</button><p className="helper-text">Update this private workout. Previously completed workouts stay unchanged.</p></>:pasteMode?<>
    <p className="helper-text">Paste a planned workout to review, start or save privately. Completed results are not automatically logged here.</p>
    <label>Paste workout text<textarea aria-label="Paste workout text" rows={6} maxLength={8000} value={pastedText} disabled={Boolean(busy)} onChange={e=>{setPastedText(e.target.value);setPasteError('');setReviewed(false)}} placeholder="Paste your workout instructions"/></label>
    <button type="button" className="primary-action" disabled={Boolean(busy)||!pastedText.trim()} onClick={()=>void importPastedText()}>Review import</button>
    {pasteError&&<p role="alert">{pasteError}</p>}
    {importSource&&<details className="simple-card"><summary>Original imported text</summary><pre className="wod-scan-transcription">{importSource}</pre></details>}
   </>:<>
   <p className="helper-text">Take or choose a photo of the whiteboard, or create a workout manually. Photo text recognition runs on your device. Your unsaved text stays on this device for recovery; only reviewed workouts can be saved to your library.</p>
   <div className="wod-photo-inputs">
    <label className="wod-photo-picker"><span>Choose photo</span><input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose whiteboard photo" disabled={Boolean(busy)} onChange={pickPhoto}/></label>
    <label className="wod-photo-picker"><span>Take photo</span><input type="file" accept="image/*" capture="environment" aria-label="Take whiteboard photo" disabled={Boolean(busy)} onChange={pickPhoto}/></label>
   </div>
   {photo&&<p className="helper-text" aria-label="Selected photo filename">Selected photo: <span title={photo.name}>{shortFilename(photo.name)}</span></p>}
   {photoUrl&&<button ref={photoTrigger} type="button" className="wod-photo-enlarge" aria-label="Enlarge whiteboard photo" onClick={()=>setComparePhoto(true)}><img className="wod-photo-preview" src={photoUrl} alt="Selected whiteboard photo"/><span>Tap to enlarge and compare</span></button>}
   {photoUrl&&<details className="wod-crop"><summary>Choose scan region (optional)</summary><p className="helper-text">Trim surrounding objects or isolate one column. The original photo stays on this device.</p><div className="wod-crop-preview"><img src={photoUrl} alt="Photo scan region"/><div aria-hidden="true" className="wod-crop-region" style={{left:crop.left+'%',right:crop.right+'%',top:crop.top+'%',bottom:crop.bottom+'%'}}/></div><div className="wod-crop-controls">{['left','right','top','bottom'].map(edge=>{const opposite={left:'right',right:'left',top:'bottom',bottom:'top'}[edge];return <label key={edge}>Trim {edge}: {crop[edge]}%<input type="range" aria-label={'Trim '+edge} min="0" max={Math.min(80,90-crop[opposite])} value={crop[edge]} disabled={Boolean(busy)} onChange={e=>setCrop(old=>({...old,[edge]:Number(e.target.value)}))}/></label>})}</div><button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>setCrop(fullCrop())}>Use entire photo</button></details>}
   {comparePhoto&&photoUrl&&<WhiteboardPhotoComparison url={photoUrl} steps={draft.steps} onClose={closeComparison}/>} 
   {photo&&<div className="wod-studio-actions"><button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>scan(false)}>{busy==='scan'?'Scanning…':'Scan photo'}</button><button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>scan(true)}>Enhanced scan</button>{busy==='scan'?<button type="button" className="secondary-action" onClick={()=>scanRef.current?.abort()}>Cancel scan</button>:<button type="button" className="secondary-action" onClick={()=>selectPhoto(null)}>Remove photo</button>}</div>}
   {photo&&<p className="helper-text">Enhanced scan compares readings with different lighting and layout preparation. Review the photo and every exercise, repetition and wrapped line. Handwriting may still be incorrect.</p>}
   {busy==='scan'&&<div ref={progressRef} className="wod-scan-progress"><p role="status">{phase||'Preparing recognition'}{progress!=null?' · '+progress+'%':'…'}</p><progress aria-label="Photo text recognition" {...(progress==null?{}:{value:progress})} max="100"/></div>}
   {scanNotice&&busy!=='scan'&&<p role="status" className="status-message wod-scan-notice">{scanNotice}</p>}
   </>}
   <div className="wod-preview-heading"><h3>{editingRow?"Review workout changes":"Editable workout preview"}</h3>{!editingRow&&<button type="button" className="secondary-action" disabled={Boolean(busy)||(!draft.title&&!draft.steps&&!draft.minutes&&draft.format==='Other'&&!photo)} onClick={()=>void clearPreview()}>Clear preview</button>}</div>
   {!editingRow&&scanAlternative&&!busy&&<details className="simple-card" aria-label="Alternate OCR reading"><summary>Compare alternate transcription</summary><p className="helper-text">A second reading may recognize different characters. Neither reading is guaranteed correct.</p><pre className="wod-scan-transcription">{scanAlternative.steps}</pre><button type="button" className="secondary-action" onClick={()=>{setScanSuggestion(scanAlternative);setScanAlternative(null);setReviewed(false);setScanNotice('Alternate transcription is separate from your current instructions. Apply it only after comparing the photo.')}}>Review alternate transcription</button></details>}
   {!editingRow&&scanSuggestion&&<section className="simple-card" aria-label="Separate scan transcription"><strong>New photo transcription</strong><p className="helper-text">Your manual instructions have not changed.</p><pre className="wod-scan-transcription">{scanSuggestion.steps}</pre><div className="wod-studio-actions"><button type="button" className="secondary-action" onClick={()=>void applyScanSuggestion()}>Use scan transcription</button><button type="button" className="secondary-action" onClick={()=>{setScanSuggestion(null);setScanNotice('Manual instructions kept.')}}>Keep manual instructions</button></div></section>}
   <label>Workout name<input aria-label="Workout name" maxLength={100} disabled={Boolean(busy)&&busy!=='scan'} value={draft.title} onChange={e=>change('title',e.target.value)} placeholder="Name your workout"/></label>
   <div className="builder-two"><label>Workout format<select aria-label="Workout format" value={draft.format} disabled={Boolean(busy)&&busy!=='scan'} onChange={e=>change('format',e.target.value)}>{WOD_FORMATS.map(format=><option key={format}>{format}</option>)}</select></label><label>Duration (minutes, optional)<input type="number" min="1" max="240" aria-label="Workout duration" disabled={Boolean(busy)&&busy!=='scan'} value={draft.minutes} onChange={e=>change('minutes',e.target.value)}/></label></div>
   <div className="wod-instructions-heading"><label htmlFor="wod-workout-instructions">Workout instructions (one per line)</label>{!editingRow&&photoUrl&&<button type="button" className="secondary-action" onClick={()=>setComparePhoto(true)}>Compare photo</button>}</div><textarea id="wod-workout-instructions" aria-label="Workout instructions" rows={8} maxLength={8000} disabled={Boolean(busy)&&busy!=='scan'} value={draft.steps} onChange={e=>change('steps',e.target.value)} placeholder="Type your workout instructions here" spellCheck={false}/>
   <p className="helper-text">Check movements, loads, time caps, distances and repetitions. Format and duration are suggestions; ambiguous values may be left blank. {!pasteMode&&!editingRow&&'The scanner may misread handwriting. '}Results are logged through the existing workout timer and Conditioning result fields.</p>
   {validation.value&&<div className="wod-confirm-preview" aria-label="Workout preview"><WorkoutSummary row={validation.value}/></div>}
   {validation.error&&<p id="wod-review-validation" className="wod-review-validation" aria-live="polite">Before reviewing: {validation.error}</p>}
   <label className="wod-review-check"><input type="checkbox" aria-describedby={validation.error?'wod-review-validation':undefined} checked={reviewed} disabled={Boolean(busy)||!validation.value} onChange={e=>setReviewed(e.target.checked)}/> I checked the workout and corrected the instructions.</label>
   {editingRow?<div className="wod-studio-actions"><button type="button" className="primary-action" disabled={!reviewed||!validation.value||Boolean(busy)||JSON.stringify(draft)===JSON.stringify(toDraft(editingRow))} onClick={()=>run('update')}>Save workout changes</button></div>:<div className="wod-studio-actions"><button type="button" className="primary-action" disabled={!reviewed||!validation.value||Boolean(busy)} onClick={()=>run('start')}>Start reviewed workout</button><button type="button" className="secondary-action" disabled={!reviewed||!validation.value||Boolean(busy)} onClick={()=>run('private')}>Save privately</button>{canShare&&<button type="button" className="secondary-action" disabled={!reviewed||!validation.value||Boolean(busy)} onClick={()=>run('pending')}>Submit for public review</button>}</div>}
   {!editingRow&&onMoreImportOptions&&!photo&&!busy&&!scanSuggestion&&<button type="button" className="secondary-action" onClick={onMoreImportOptions}>More import options</button>}
   {!editingRow&&!pasteMode&&!canShare&&<p className="helper-text">Verify your email to submit or browse community workouts. Private workouts remain available.</p>}
   
  </>:<>
   <div className="wod-studio-actions"><button type="button" className="secondary-action" disabled={Boolean(busy)||loading} onClick={()=>load(section)}>Refresh</button></div>
   {section==='public'&&<p className="helper-text">Only administrator-approved workouts appear here. Open a copy to review before starting.</p>}
   {section==='review'&&<p className="helper-text">Review the exact text, remove inappropriate or personal content, and explicitly approve before publication. Reject or remove any workout that should not be shared.</p>}
   {loading?<p role="status">Loading workouts…</p>:!rows.length?<p>No workouts here yet.</p>:rows.map(row=><article className="wod-template-card" key={row.id}>
    <WorkoutSummary row={row}/>{section!=='public'&&<span className="wod-status">{row.status}</span>}
    {section==='review'?<>
     {reports.filter(r=>r.template_id===row.id).map(r=><p key={r.id} className="helper-text">Reported: {r.reason}</p>)}
     <div className="wod-studio-actions">{row.status==='pending'&&<button type="button" className="primary-action" disabled={Boolean(busy)} onClick={()=>moderate(row,'approved')}>Approve</button>}<button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>moderate(row,'rejected')}>{row.status==='approved'?'Remove from public':'Reject'}</button></div>
    </>:<><div className="wod-studio-actions"><button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>edit(row)}>Open workout</button>{section==='mine'&&canEditPrivateWorkout(row,user.id)&&<button type="button" className="secondary-action" disabled={Boolean(busy)} onClick={()=>editPrivate(row)}>Edit saved workout</button>}{section==='mine'&&<button type="button" className="danger-lite" disabled={Boolean(busy)} onClick={()=>remove(row)}>{row.status==='private'?'Delete':'Withdraw'}</button>}{section==='public'&&row.user_id!==user.id&&<button type="button" className="danger-lite" disabled={Boolean(busy)} onClick={()=>{setReporting(row.id);setReason('')}}>Report workout</button>}</div>
     {section==='public'&&row.user_id!==user.id&&<BlockMember userId={user.id} peerId={row.user_id} onChanged={()=>load('public')}/>}
     {reporting===row.id&&<div><label>Report reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="">Choose reason</option><option value="inappropriate">Inappropriate content</option><option value="spam">Spam</option><option value="unsafe">Unsafe workout</option><option value="other">Other</option></select></label><button type="button" className="secondary-action" onClick={()=>setReporting(null)}>Cancel</button><button type="button" className="primary-action" disabled={!reason||Boolean(busy)} onClick={()=>report(row)}>Send report</button></div>}</>}
   </article>)}
  </>}
  {(message||startError)&&<p role="status" className="status-message">{message||startError}</p>}
 </section>
}
