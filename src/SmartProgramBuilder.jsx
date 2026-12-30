import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {buildSmartProgram,profileEquipment,EQUIPMENT,GOALS} from './smartProgramBuilder.js'
import {normalizeReviewedProgram,validateReviewedProgram,normalizeProgramAuthor} from './importedPrograms.js'
import './smartProgramBuilder.css'
export default function SmartProgramBuilder({session,displayName='',oneRepMaxes={},single=false,onStart,onSaved,onClose,onManual}){
 const [weeks,setWeeks]=useState(single?1:4),[days,setDays]=useState(single?1:3),[goal,setGoal]=useState('Strength & muscle'),[minutes,setMinutes]=useState(45)
 const [equipment,setEquipment]=useState(['Bodyweight']),[profiles,setProfiles]=useState([]),[profileId,setProfileId]=useState(''),[profileMessage,setProfileMessage]=useState('')
 const [draft,setDraft]=useState(null),[selectedWeek,setSelectedWeek]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const lock=useRef(false),changed=useRef(false)
 const [reviewing,setReviewing]=useState(false)
 const reviewHeading=useRef(null),settingsHeading=useRef(null),navigated=useRef(false)
 useEffect(()=>{
  if(!navigated.current)return
  const target=reviewing?reviewHeading.current:settingsHeading.current
  if(!target)return
  target.focus({preventScroll:true})
  const modal=target.closest('.smart-builder-overlay')
  if(modal)modal.scrollTop=0
  else target.scrollIntoView({block:'start',behavior:'auto'})
 },[reviewing])
 const navigateReview=next=>{navigated.current=true;setReviewing(next)}
 useEffect(()=>{
  let live=true
  if(!session?.user?.id)return
  supabase.from('equipment_profiles').select('id,name,equipment,is_active').eq('user_id',session.user.id).order('is_active',{ascending:false}).then(({data,error})=>{
   if(!live)return
   if(error){setProfileMessage('Saved equipment unavailable. Select what you have today.');return}
   setProfiles(data||[])
   const active=(data||[]).find(x=>x.is_active)
   if(active&&!changed.current){setProfileId(active.id);setEquipment(profileEquipment(active.equipment))}
  })
  return()=>{live=false}
 },[session?.user?.id])
 const change=(setter,value)=>{setter(value);setDraft(null);setError('')}
 const preview=()=>{
  changed.current=true;setError('')
  try{if(!draft){setDraft(buildSmartProgram({weeks:single?1:weeks,days:single?1:days,goal,minutes,equipment,maxes:oneRepMaxes}));setSelectedWeek(0)}navigateReview(true)}
  catch(e){setError(e.message)}
 }
 const edit=(day,ex,field,value)=>setDraft(prev=>({...prev,weeks:prev.weeks.map((w,wi)=>wi!==selectedWeek?w:{...w,days:w.days.map((d,di)=>di!==day?d:{...d,exercises:d.exercises.map((e,ei)=>ei!==ex?e:{...e,imported:{...e.imported,[field]:field==='reps'?String(value):value===''?null:Number(value)}})})})}))
 const replaceExercise=(day,ex,name)=>{
  setDraft(prev=>({...prev,weeks:prev.weeks.map((w,wi)=>wi!==selectedWeek?w:{...w,days:w.days.map((d,di)=>di!==day?d:{...d,exercises:d.exercises.map((e,ei)=>{
   if(ei!==ex||!e.alternatives.includes(name))return e
   const alternatives=[e.name,...e.alternatives.filter(x=>x!==name)]
   return {...e,name,alternatives,imported:{...e.imported,weight:null}}
  })})})}))
 }
 const save=async()=>{
  if(lock.current||!draft||!session?.user?.id)return
  const issues=validateReviewedProgram(draft)
  if(issues.length){setError(issues[0]);return}
  lock.current=true;setBusy(true);setError('')
  try{
   if(single){const accepted=await onStart?.({...draft.weeks[0].days[0],title:draft.name.trim()});if(accepted===false)setError('Could not start workout. Review and try again.');return}
   const p=normalizeReviewedProgram(draft)
   const {data,error}=await supabase.from('program_library').insert({owner_user_id:session.user.id,name:draft.name.trim(),description:'Optional equipment-aware WorkSet generated program',source_type:'manual',status:'active',visibility:'private',weeks_count:p.weekCount,plan:{schema_version:1,reviewed:true,import_source:'smart_builder',author_name:normalizeProgramAuthor(displayName)||'WorkSet',source_file:'WorkSet Smart Program Builder',weeks:p.weeks.map((w,wi)=>({...w,days:w.days.map((d,di)=>({...d,exercises:d.exercises.map((ex,ei)=>({...ex,rest_seconds:draft.weeks[wi].days[di].exercises[ei].rest_seconds}))}))})),generated_options:{goal,minutes,equipment,days}}}).select('id,name').single()
   if(error)throw error
   await onSaved?.(data)
  }catch(e){setError('Could not '+(single?'start workout':'save program')+'. Try again when connected.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <section className="simple-card smart-builder" aria-label={single?'Build something for you':'Build a program'}>
  <div className="smart-builder-heading"><div><span className="card-label">OPTIONAL TRAINING · STEP {reviewing?2:1} OF 2</span><h3 ref={reviewing?reviewHeading:settingsHeading} tabIndex={-1}>{reviewing?(single?'Review your workout':'Review your program'):(single?'Build something for you':'Build a program')}</h3></div>{onClose&&<button type="button" className={'secondary-action smart-builder-close'+(single?' workset-back-control':'')} onClick={onClose} disabled={busy}>{single?'← Back':'Close'}</button>}</div>
  {!reviewing&&<>
  {single&&onManual&&<button type="button" className="secondary-action smart-manual" onClick={onManual} disabled={busy}>Add exercises myself</button>}
  <p className="helper-text">Choose what you have today. Nothing changes your current program or maxes. Suggested loads are conservative starting points; adjust to a comfortable effort.</p>
  <fieldset disabled={busy} className="smart-builder-options">
   {!single&&<div className="builder-two"><label>Weeks<select aria-label="Weeks" value={weeks} onChange={e=>change(setWeeks,Number(e.target.value))}>{Array.from({length:12},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label><label>Days / week<select aria-label="Days / week" value={days} onChange={e=>change(setDays,Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label></div>}
   <div className="builder-two"><label>Goal<select aria-label="Goal" value={goal} onChange={e=>change(setGoal,e.target.value)}>{GOALS.map(g=><option key={g}>{g}</option>)}</select></label><label>Time (approx.)<select aria-label="Time (approx.)" value={minutes} onChange={e=>change(setMinutes,Number(e.target.value))}>{[20,35,45,60].map(n=><option key={n} value={n}>{n} min</option>)}</select></label></div>
   {profiles.length>0&&<label>Equipment profile<select aria-label="Equipment profile" value={profileId} onChange={e=>{changed.current=true;setProfileId(e.target.value);change(setEquipment,profileEquipment(profiles.find(p=>p.id===e.target.value)?.equipment))}}><option value="">Custom / travel</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
   <strong>Available equipment</strong>
   <div className="smart-equipment">{EQUIPMENT.map(e=><label key={e}><input type="checkbox" checked={equipment.includes(e)} onChange={ev=>{changed.current=true;change(setEquipment,ev.target.checked?[...equipment,e]:equipment.filter(x=>x!==e))}}/>{e}</label>)}</div>
   {equipment.includes('Exercise machines')&&<small>Machine types vary. Choose a specific compatible alternative in the workout; generic machine access does not assume any particular machine.</small>}{profileMessage&&<small>{profileMessage}</small>}
   {draft&&<small>Changing settings regenerates the preview. Returning without changes keeps your edits.</small>}
   <button type="button" className="primary-action" onClick={preview}>{draft?(single?'Review generated workout':'Review generated program'):'Generate preview'}</button>
  </fieldset></>}
  {reviewing&&draft&&<div className="smart-preview">
   <div className="smart-preview-toolbar"><span>{single?'Single workout':draft.weeks.length+' '+(draft.weeks.length===1?'week':'weeks')+' · '+days+' '+(days===1?'day':'days')+'/week'} · ~{minutes} min</span><button type="button" className="secondary-action" onClick={()=>navigateReview(false)} disabled={busy}>Edit settings</button></div>
   <label>Workout / program name<input value={draft.name} maxLength={100} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></label>
   <p className="helper-text">Review and adjust sets, reps and loads before saving. Spread training days across the week and take rest days. Conditioning here is resistance-based; use Walk, Run or Bike for cardio.</p>
   {!single&&<label>Review week<select aria-label="Review week" value={selectedWeek} onChange={e=>setSelectedWeek(Number(e.target.value))}>{draft.weeks.map((w,i)=><option key={w.week} value={i}>Week {w.week}</option>)}</select></label>}
   {draft.weeks[selectedWeek].days.map((day,di)=><details key={di} open={di===0}><summary>{day.title} · {day.exercises.length} exercises</summary>{day.exercises.map((ex,ei)=><div className="smart-exercise" key={ei}><strong>{ex.name}</strong>{ex.alternatives?.length>0&&<label>Alternative exercise<select aria-label={'Alternative exercise for '+ex.name} value={ex.name} onChange={e=>replaceExercise(di,ei,e.target.value)} disabled={busy}>{[ex.name,...ex.alternatives].map(n=><option key={n}>{n}</option>)}</select></label>}<div className="smart-targets">{[['sets','Sets'],['reps','Reps'],['weight','Weight (lb)']].map(([field,label])=><label key={field}>{label}<input type="number" min={field==='weight'?0:1} max={field==='weight'?2000:field==='sets'?30:100} step={field==='weight'?'any':1} value={ex.imported[field]??''} onChange={e=>edit(di,ei,field,e.target.value)} disabled={busy}/></label>)}</div><small>{ex.note}</small></div>)}</details>)}
   <button type="button" className="primary-action" onClick={save} disabled={busy}>{busy?'Saving…':single?'Start generated workout':'Save to My Programs'}</button>
  </div>}
  {error&&<p role="alert" className="status-message">{error}</p>}
 </section>
}
