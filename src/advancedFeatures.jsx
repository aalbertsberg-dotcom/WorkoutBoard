import {erasedOnDevice} from './deviceErasure.js'
import {confirmWorkset,noticeWorkset,DialogPortal} from './worksetDialogs'
import {GuidanceSettings} from './TrainingGuidance.jsx'
import {buildAccountBackup,mergeAccountBackup} from './accountBackup.js'
import {encryptAccountBackup,openAccountBackup} from './encryptedBackup.js'
import './backupSecurity.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import {buildPersonalRecords,REP_PR_TARGETS} from './personalRecords'
import {exerciseAliasLookup} from './exerciseIdentity.js'
import {prepareProgressPhoto} from './progressPhotoSecurity.js'
import {correctedWorkoutMetrics,exerciseSetWeight,exerciseSetReps,isDistanceExercise} from './workoutMetrics.js'

const today=()=>new Date().toISOString().slice(0,10)
const round5=n=>Math.round(Number(n||0)/5)*5
const codeChars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeCode=()=>Array.from({length:8},()=>codeChars[Math.floor(Math.random()*codeChars.length)]).join('')

function parseSet(value){
  const m=String(value||'').replace(/,/g,'').replace(/[×X]/g,'x').match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/i)
  if(!m)return null
  const weight=Number(m[1]),reps=Number(m[2]),sets=m[3]?Number(m[3]):1
  return {weight,reps,sets,volume:weight*reps*sets,e1rm:weight*(1+reps/30)}
}
function metricsFromWorkout(workout){
  let volume=0,best=0
  if(Array.isArray(workout?.main)){
    for(const s of workout.main){
      const w=Number(s.weight||0),r=Number(s.actualReps||0)
      if(w&&r){volume+=w*r;best=Math.max(best,w*(1+r/30))}
    }
  }
  for(const ex of workout?.exercises||[]){
    if(ex.setProgress?.length){
      for(const set of ex.setProgress){
        if(!set.done||set.skipped)continue
        const w=Number(set.weight||0),rep=Number(set.actual_reps??set.reps??0)
        if(w>0&&rep>0){volume+=w*rep;if(!set.drop_set)best=Math.max(best,w*(1+rep/30))}
      }
    }else{
      const p=parseSet(ex.result)
      if(p){volume+=p.volume;best=Math.max(best,p.e1rm)}
    }
  }
  return {volume:Math.round(volume),e1rm:Math.round(best)}
}
function download(name,content,type='application/json'){
  const blob=new Blob([content],{type}),url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url)
}
function sourceKey(name){return String(name||'').trim().toLowerCase()}

export function WorkoutCoach({session,lift,log,history=[],tm,plan}) {
  const programRest=Number(plan?.rest?.main||150)
  const overrideKey='wb-rest-override-'+String(plan?.programId||'program')+'-'+sourceKey(lift)
  const [rest,setRest]=useState(()=>Number(localStorage.getItem(overrideKey)||programRest))
  const [hasOverride,setHasOverride]=useState(()=>Boolean(localStorage.getItem(overrideKey)))
  useEffect(()=>{
    const saved=localStorage.getItem(overrideKey)
    setHasOverride(Boolean(saved))
    setRest(saved?Number(saved):programRest)
  },[overrideKey,programRest])
  const rows=useMemo(()=>history.filter(r=>r.completed_at&&r.lift===lift).sort((a,b)=>String(b.completed_at).localeCompare(String(a.completed_at))),[history,lift])
  const past=useMemo(()=>{
    let bestWeight=0,bestE=0,maxRepsByWeight={}
    for(const row of rows)for(const s of row.workout?.main||[]){
      const w=Number(s.weight||0),r=Number(s.actualReps||0)
      if(!w||!r)continue
      bestWeight=Math.max(bestWeight,w);bestE=Math.max(bestE,w*(1+r/30))
      maxRepsByWeight[w]=Math.max(maxRepsByWeight[w]||0,r)
    }
    const last=rows[0]?.workout?.main?.filter(s=>Number(s.weight)&&Number(s.actualReps)).at(-1)||null
    return {bestWeight,bestE,maxRepsByWeight,last}
  },[rows])
  const current=useMemo(()=>{
    let weightPR=false,e1rmPR=false,repPR=false,best=null
    for(const s of log?.main||[]){
      const w=Number(s.weight||0),r=Number(s.actualReps||0)
      if(!w||!r)continue
      const e=w*(1+r/30)
      if(!best||e>best.e)best={w,r,e}
      if(w>past.bestWeight)weightPR=true
      if(e>past.bestE+.5)e1rmPR=true
      if(r>(past.maxRepsByWeight[w]||0)&&past.maxRepsByWeight[w])repPR=true
    }
    return {weightPR,e1rmPR,repPR,best}
  },[log,past])
  const suggested=past.last?round5(Number(past.last.weight)+(lift==='Squat'||lift==='Deadlift'?10:5)):null
  const workWeight=Number((log?.main||[]).find(s=>Number(s.weight))?.weight||tm||0)
  const warmups=workWeight?[{p:40,r:5},{p:50,r:5},{p:60,r:3},{p:70,r:1}].map(x=>({...x,w:round5(workWeight*x.p/100)})):[]
  const saveRest=async value=>{
    const seconds=Number(value);setRest(seconds);setHasOverride(true);localStorage.setItem(overrideKey,String(seconds))
    if(session?.user)await supabase.from('exercise_timer_presets').upsert({user_id:session.user.id,exercise:String(plan?.programId||'program')+':'+lift,seconds,updated_at:new Date().toISOString()},{onConflict:'user_id,exercise'})
  }
  const resetRest=()=>{
    localStorage.removeItem(overrideKey)
    setHasOverride(false)
    setRest(programRest)
  }
  return <section className="coach-card">
    <div className="section-heading"><div><span className="card-label">WORKOUT COACH</span><h3>{lift} guidance</h3></div>{(current.weightPR||current.e1rmPR||current.repPR)&&<span className="pr-live">PR!</span>}</div>
    <div className="coach-grid">
      <div><span>Last top set</span><strong>{past.last?`${past.last.weight} × ${past.last.actualReps}`:'—'}</strong></div>
      <div><span>Suggested next load</span><strong>{suggested?suggested+' lb':'—'}</strong></div>
      <div><span>Today best</span><strong>{current.best?`${current.best.w} × ${current.best.r}`:'—'}</strong></div>
      <div className="coach-rest-control"><span>Rest after set · Program {programRest<120?programRest+' sec':programRest/60+' min'}</span><select value={rest} onChange={e=>saveRest(e.target.value)}>{[60,75,90,120,150,180,240,300].map(s=><option value={s} key={s}>{s<120?s+' sec':s/60+' min'}</option>)}</select>{hasOverride&&<button type="button" onClick={resetRest}>Use program</button>}</div>
    </div>
    {warmups.length>0&&<div className="warmup-line"><b>Warm-up:</b>{warmups.map(x=><span key={x.p}>{x.w}×{x.r}</span>)}</div>}
    <div className="pr-flags">
      {current.weightPR&&<b>Weight PR</b>}{current.repPR&&<b>Rep PR</b>}{current.e1rmPR&&<b>e1RM PR</b>}
      {!current.weightPR&&!current.repPR&&!current.e1rmPR&&<span>PR flags appear live as you enter work sets.</span>}
    </div>
    {past.last&&current.best&&<p className="comparison-line">Last: {past.last.weight}×{past.last.actualReps} → Today: {current.best.w}×{current.best.r} ({Math.round(current.best.e-past.last.weight*(1+Number(past.last.actualReps)/30))>=0?'+':''}{Math.round(current.best.e-past.last.weight*(1+Number(past.last.actualReps)/30))} e1RM)</p>}
  </section>
}

export function MetconTracker({value,onChange,onRemove}) {
  const v={
    name:'',format:'',activity:'',duration:'',workTime:'',restTime:'',interval:'',
    rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Rx',intensity:'Easy',
    ...(value||{})
  }
  const set=(k,x)=>onChange?.({...v,[k]:x})
  const field=(label,control)=><label className="conditioning-field"><span>{label}</span>{control}</label>

  return <section className="simple-card metcon-tracker universal-conditioning">
    <div className="section-heading">
      <div><span className="card-label">CONDITIONING</span><h3>Log conditioning</h3></div>
      {onRemove&&<button type="button" className="conditioning-remove" onClick={onRemove}>Remove</button>}
    </div>

    {field('Type',
      <select value={v.format} onChange={e=>set('format',e.target.value)}>
        <option value="">Choose type…</option>
        <option>Easy cardio</option>
        <option>Intervals</option>
        <option>For time</option>
        <option>AMRAP</option>
        <option>EMOM</option>
        <option>Distance</option>
        <option>Calories</option>
      </select>
    )}

    {!v.format&&<p className="conditioning-help">Choose how you’re conditioning and only the fields you need will appear.</p>}

    {v.format==='Easy cardio'&&<div className="conditioning-fields">
      {field('Activity',<input value={v.activity} onChange={e=>set('activity',e.target.value)} placeholder="Row, bike, walk, sled…"/>)}
      {field('Duration',<input value={v.duration} onChange={e=>set('duration',e.target.value)} placeholder="e.g. 15 min"/>)}
      {field('Intensity',<select value={v.intensity} onChange={e=>set('intensity',e.target.value)}><option>Easy</option><option>Moderate</option><option>Hard</option></select>)}
      {field('Distance (optional)',<input value={v.distance} onChange={e=>set('distance',e.target.value)} placeholder="e.g. 2 mi or 2500 m"/>)}
      {field('Calories (optional)',<input type="number" inputMode="numeric" value={v.calories} onChange={e=>set('calories',e.target.value)} placeholder="Calories"/>)}
    </div>}

    {v.format==='Intervals'&&<div className="conditioning-fields">
      {field('Activity',<input value={v.activity} onChange={e=>set('activity',e.target.value)} placeholder="Bike, row, run, sled…"/>)}
      {field('Work',<input value={v.workTime} onChange={e=>set('workTime',e.target.value)} placeholder="e.g. 30 sec"/>)}
      {field('Rest',<input value={v.restTime} onChange={e=>set('restTime',e.target.value)} placeholder="e.g. 60 sec"/>)}
      {field('Rounds',<input type="number" inputMode="numeric" value={v.rounds} onChange={e=>set('rounds',e.target.value)} placeholder="Rounds"/>)}
    </div>}

    {v.format==='For time'&&<div className="conditioning-fields">
      {field('Workout / movements',<input value={v.name} onChange={e=>set('name',e.target.value)} placeholder="What are you doing?"/>)}
      {field('Result',<input value={v.time} onChange={e=>set('time',e.target.value)} placeholder="Time e.g. 12:34"/>)}
      {field('Version',<select value={v.scale} onChange={e=>set('scale',e.target.value)}><option>Rx</option><option>Scaled</option><option>Modified</option></select>)}
    </div>}

    {v.format==='AMRAP'&&<div className="conditioning-fields">
      {field('Workout / movements',<input value={v.name} onChange={e=>set('name',e.target.value)} placeholder="What are you doing?"/>)}
      {field('Duration',<input value={v.duration} onChange={e=>set('duration',e.target.value)} placeholder="e.g. 12 min"/>)}
      {field('Rounds',<input type="number" inputMode="numeric" value={v.rounds} onChange={e=>set('rounds',e.target.value)} placeholder="Completed rounds"/>)}
      {field('Extra reps',<input type="number" inputMode="numeric" value={v.reps} onChange={e=>set('reps',e.target.value)} placeholder="Extra reps"/>)}
    </div>}

    {v.format==='EMOM'&&<div className="conditioning-fields">
      {field('Movements',<input value={v.name} onChange={e=>set('name',e.target.value)} placeholder="Movement(s) each interval"/>)}
      {field('Duration',<input value={v.duration} onChange={e=>set('duration',e.target.value)} placeholder="e.g. 12 min"/>)}
      {field('Interval',<input value={v.interval} onChange={e=>set('interval',e.target.value)} placeholder="e.g. Every 1 min"/>)}
    </div>}

    {v.format==='Distance'&&<div className="conditioning-fields">
      {field('Activity',<input value={v.activity} onChange={e=>set('activity',e.target.value)} placeholder="Run, row, bike…"/>)}
      {field('Distance',<input value={v.distance} onChange={e=>set('distance',e.target.value)} placeholder="e.g. 1 mi or 2000 m"/>)}
      {field('Time',<input value={v.time} onChange={e=>set('time',e.target.value)} placeholder="e.g. 8:42"/>)}
    </div>}

    {v.format==='Calories'&&<div className="conditioning-fields">
      {field('Activity',<input value={v.activity} onChange={e=>set('activity',e.target.value)} placeholder="Bike, row, ski…"/>)}
      {field('Calories',<input type="number" inputMode="numeric" value={v.calories} onChange={e=>set('calories',e.target.value)} placeholder="Calories"/>)}
      {field('Time',<input value={v.time} onChange={e=>set('time',e.target.value)} placeholder="e.g. 10:00"/>)}
    </div>}
  </section>
}

export function EditableWorkout({sessionRow,onSaved,onCancel}){
  const draftKey='workset:completed-edit:'+sessionRow.user_id+':'+sessionRow.id
  const [base,setBase]=useState(()=>{try{const d=JSON.parse(localStorage.getItem(draftKey)||'null');if(d?.data&&typeof d.base==='string')return d.base}catch{}return String(sessionRow.updated_at||'')})
  const original=()=>({title:sessionRow.title||'Workout',workout:structuredClone(sessionRow.workout||{}),bodyweight:sessionRow.bodyweight??sessionRow.workout?.bodyweight??''})
  const [draft,setDraft]=useState(()=>{try{const d=JSON.parse(localStorage.getItem(draftKey)||'null');if(d?.data&&typeof d.base==='string')return d.data}catch{}return original()})
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[localSaved,setLocalSaved]=useState(false)
  const lock=useRef(false)
  const [review,setReview]=useState(null)
  const {title,workout,bodyweight}=draft
  const dirty=JSON.stringify(draft)!==JSON.stringify(original())||base!==String(sessionRow.updated_at||'')
  useEffect(()=>{if(!dirty||erasedOnDevice(sessionRow.user_id))return;try{localStorage.setItem(draftKey,JSON.stringify({base,data:draft}));setLocalSaved(true)}catch{setLocalSaved(false)}},[draft,dirty,draftKey,base])
  const field=(key,value)=>setDraft(v=>({...v,[key]:value}))
  const change=fn=>setDraft(v=>({...v,workout:fn(v.workout)}))
  const exChange=(i,fn)=>change(v=>({...v,exercises:(v.exercises||[]).map((ex,j)=>j===i?fn(ex):ex)}))
  const setChange=(i,k,patch)=>exChange(i,ex=>({...ex,setProgress:ex.setProgress.map((s,j)=>j===k?{...s,...patch}:s)}))
  const mainChange=(i,key,value)=>change(v=>({...v,main:v.main.map((s,j)=>j===i?{...s,[key]:value}:s)}))
  const addSet=i=>exChange(i,ex=>({...ex,setProgress:[...ex.setProgress,{set:ex.setProgress.length+1,weight:'',actual_reps:'',weight_edited:true,done:true,skipped:false,extra:true}]}))
  const metrics=correctedWorkoutMetrics(sessionRow,workout)
  const clear=()=>{try{localStorage.removeItem(draftKey)}catch{}}
  const save=async()=>{
    if(lock.current)return
    if(!title.trim()||(bodyweight!==''&&(!Number.isFinite(Number(bodyweight))||Number(bodyweight)<0))){setNotice('Enter a valid title and bodyweight.');return}
    for(const ex of workout.exercises||[]){
      if(!String(ex.name||'').trim()){setNotice('Every exercise needs a name.');return}
      if(isDistanceExercise(ex.name))continue
      for(const s of ex.setProgress||[]){
        if(!s.done||s.skipped)continue
        if((s.extra&&!exerciseSetReps(ex,s))||Number(s.weight)<0||(s.actual_reps!=null&&s.actual_reps!==''&&(!Number.isInteger(Number(s.actual_reps))||Number(s.actual_reps)<0))){setNotice('Check completed sets: enter valid weights and whole repetitions.');return}
      }
    }
    if((workout.main||[]).some(s=>Number(s.weight)<0||Number(s.actualReps)<0)){setNotice('Weights and reps cannot be negative.');return}
    if(navigator.onLine===false){setNotice(localSaved?'Draft saved on this device. Reconnect and tap Save changes.':'Offline: keep this editor open; draft storage unavailable.');return}
    lock.current=true;setBusy(true);setNotice('Saving and verifying…')
    try{
      const getRow=()=>supabase.from('training_sessions').select('*').eq('id',sessionRow.id).eq('user_id',sessionRow.user_id).maybeSingle()
      const latest=await getRow()
      if(latest.error||!latest.data)throw Error(latest.error?.message||'Workout not found.')
      if(!base||latest.data.updated_at!==base){setReview(latest.data);throw Error('Workout changed on another device. Compare the versions before saving.')}
      const nextWorkout={...workout,bodyweight:bodyweight===''?'':Number(bodyweight)}
      const {error}=await supabase.rpc('workset_correct_training_session',{target_session:sessionRow.id,expected_revision:base,new_title:title.trim(),new_workout:nextWorkout,new_total_volume:metrics.volume,new_estimated_1rm:metrics.e1rm,new_bodyweight:bodyweight===''?null:Number(bodyweight)})
      if(error){if(error.code==='40001'){const changed=await getRow();if(!changed.error&&changed.data)setReview(changed.data)}throw Error(error.message)}
      const check=await getRow()
      const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x
      if(check.error||!check.data||check.data.title!==title.trim()||Number(check.data.total_volume)!==metrics.volume||Number(check.data.estimated_1rm||0)!==metrics.e1rm||JSON.stringify(canonical(check.data.workout))!==JSON.stringify(canonical(nextWorkout)))throw Error('Save sent but not verified. Reopen the workout before retrying.')
      clear();await onSaved?.(check.data)
    }catch(error){setNotice(error.message+(localSaved?' · Draft retained on this device.':''))}
    finally{lock.current=false;setBusy(false)}
  }
  return <section className="edit-workout-card review-workout-editor" aria-label="Edit workout">
    <div className="section-heading"><div><span className="card-label">EDIT COMPLETED WORKOUT</span><h3>{sessionRow.title}</h3><small>Correct what actually happened. Your program and saved 1RMs are unchanged.</small></div></div>
    {review&&<div className="nutrition-review-alert" aria-label="Workout correction conflict">
      <strong>Compare workout versions</strong>
      <p>Device draft: {title} · {metrics.volume.toLocaleString()} lb</p>
      <p>Account version: {review.title} · {Number(review.total_volume||0).toLocaleString()} lb</p>
      <details><summary>Review recorded workout details</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(review.workout,null,2)}</pre></details>
      <button type="button" disabled={busy||!review.updated_at} onClick={async()=>{
        if(!await confirmWorkset('Keep your draft and replace the reviewed workout details when you next save? Other new changes will still be checked.',{title:'Keep device draft',confirmLabel:'Keep draft'}))return;
        setBase(String(review.updated_at));setReview(null);setNotice('Draft retained. Tap Save changes to apply it to the reviewed revision.');
      }}>Keep device draft</button>
      <button type="button" disabled={busy} onClick={async()=>{
        if(!await confirmWorkset('Discard this local correction draft and use the account workout instead?',{title:'Keep account version',confirmLabel:'Discard draft'}))return;
        clear();setReview(null);await onSaved?.(review);
      }}>Keep account version</button>
    </div>}
    <fieldset disabled={busy}>
    <label>Title<input value={title} onChange={e=>field('title',e.target.value)}/></label>
    {(workout.main||[]).map((s,i)=><div className="edit-set-row" key={i}><strong>Set {i+1}</strong><input type="number" min="0" inputMode="decimal" aria-label={'Main set '+(i+1)+' weight'} value={s.weight??''} onChange={e=>mainChange(i,'weight',e.target.value)}/><span>lb ×</span><input type="number" min="0" inputMode="numeric" aria-label={'Main set '+(i+1)+' reps'} value={s.actualReps??''} onChange={e=>mainChange(i,'actualReps',e.target.value)}/><span>reps</span></div>)}
    {(workout.exercises||[]).map((x,i)=><section className="edit-ex-row review-exercise" key={x.id||i}>
      <label>Exercise name<input value={x.name||''} onChange={e=>exChange(i,ex=>({...ex,name:e.target.value}))}/></label>
      {x.setProgress?.length?<div className="history-edit-sets">{x.setProgress.map((s,k)=><div className="review-set" key={k}>
        <strong>{s.drop_set?'Drop '+(s.drop_stage||k+1):'Set '+(k+1)}</strong>
        <label>Status<select aria-label={'Set '+(k+1)+' status'} value={s.skipped?'skipped':s.done?'done':'pending'} onChange={e=>setChange(i,k,{done:e.target.value==='done',skipped:e.target.value==='skipped'})}><option value="done">Completed</option><option value="skipped">Skipped</option><option value="pending">Not completed</option></select></label>
        <label>Weight (lb)<input type="number" min="0" step="any" inputMode="decimal" value={s.weight??(exerciseSetWeight(x,s)||'')} onChange={e=>setChange(i,k,{weight:e.target.value,weight_edited:true})} aria-label="Set weight"/></label>
        <label>Reps<input type="number" min="0" inputMode="numeric" value={s.actual_reps??s.actualReps??s.reps??''} onChange={e=>setChange(i,k,{actual_reps:e.target.value})} aria-label="Set repetitions"/></label>
      </div>)}</div>:<label>Result<input value={x.result||''} onChange={e=>exChange(i,ex=>({...ex,result:e.target.value}))}/></label>}
      {x.setProgress?.length>0&&!isDistanceExercise(x.name)&&<button type="button" className="secondary-action" onClick={()=>addSet(i)}>+ Add missed set</button>}
    </section>)}
    <label>Notes<textarea rows={2} value={workout.note??workout.notes??''} onChange={e=>change(v=>({...v,note:e.target.value}))}/></label>
    <label>Bodyweight<input type="number" min="0" inputMode="decimal" value={bodyweight} onChange={e=>field('bodyweight',e.target.value)}/></label>
    </fieldset>
    <div className="review-metrics"><div><small>Recorded volume</small><strong>{Number(sessionRow.total_volume||0).toLocaleString()} lb</strong></div><div><small>Corrected volume</small><strong>{metrics.volume.toLocaleString()} lb</strong></div></div>
    <p role="status" className="review-save-status">{notice||(dirty?(localSaved?'Draft saved on this device · not synced yet':'Unsaved changes'):'No corrections made.')}</p>
    <div className="edit-actions"><button type="button" className="secondary-action" disabled={busy} onClick={async()=>{if(dirty&&!await confirmWorkset('Discard these workout corrections?'))return;clear();onCancel?.()}}>Cancel</button><button type="button" className="primary-action" disabled={busy||!dirty} onClick={save}>{busy?'Verifying…':'Save changes'}</button></div>
  </section>
}

export function CompletedWorkoutCenter({session}) {
  const [rows,setRows]=useState([])
  const [query,setQuery]=useState('')
  const [editing,setEditing]=useState(null)
  const [message,setMessage]=useState('')
  const load=async()=>{if(!session?.user)return;const {data,error}=await supabase.from('training_sessions').select('*').eq('user_id',session.user.id).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(500);if(error)setMessage(error.message);else setRows(data||[])}
  useEffect(()=>{load()},[session?.user?.id])
  const filtered=useMemo(()=>{const q=query.trim().toLowerCase();return !q?rows:rows.filter(r=>JSON.stringify(r).toLowerCase().includes(q))},[rows,query])
  const saveTemplate=async r=>{
    const {error}=await supabase.from('workout_templates').insert({user_id:session.user.id,name:r.title||'Saved workout',description:`Saved from ${new Date(r.completed_at).toLocaleDateString()}`,workout:r.workout})
    setMessage(error?error.message:'Saved as workout template.')
  }
  const share=async r=>{
    const code=makeCode();const {error}=await supabase.from('shared_library_items').insert({owner_user_id:session.user.id,share_code:code,item_type:'workout',title:r.title||'Workout',payload:{title:r.title,program:r.program,workout:r.workout}})
    if(error){setMessage(error.message);return}
    try{await navigator.clipboard.writeText(code)}catch{}
    setMessage('Share code '+code+' copied.')
  }
  return <section className="advanced-history">
    <section className="simple-card">
      <div className="section-heading"><div><span className="card-label">WORKOUT HISTORY</span><h3>Search, reopen, fix, reuse</h3></div></div>
      <input className="text-input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search bench, 225, Squatober, pain…"/>
      <div className="advanced-history-list">{filtered.slice(0,60).map(r=><article key={r.id}>
        <div><strong>{r.title}</strong><span>{new Date(r.completed_at).toLocaleDateString()} · {r.program||'Workout'} · {Number(r.total_volume||0).toLocaleString()} lb</span></div>
        <div><button onClick={()=>setEditing(r)}>Edit</button><button onClick={()=>saveTemplate(r)}>Template</button><button onClick={()=>share(r)}>Share</button></div>
      </article>)}</div>
      {!filtered.length&&<div className="empty-state">No workouts match. Clear the search or try an exercise/program name.</div>}
      {message&&<div className="status-message">{message}</div>}
    </section>
    {editing&&<EditableWorkout sessionRow={editing} onCancel={()=>setEditing(null)} onSaved={async()=>{setEditing(null);setMessage('Workout updated and metrics recalculated.');await load()}}/>}
  </section>
}

function monthCells(month){
  const first=new Date(month.getFullYear(),month.getMonth(),1),last=new Date(month.getFullYear(),month.getMonth()+1,0)
  const start=new Date(first);start.setDate(first.getDate()-first.getDay())
  return Array.from({length:42},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return d})
}

export function AdvancedProgressCenter({session,photoOnly=false}) {
  const [tab,setTab]=useState(photoOnly?'Photos':'History')
  const [sessions,setSessions]=useState([])
  const [exerciseAliases,setExerciseAliases]=useState([])
  const [planned,setPlanned]=useState([])
  const [profiles,setProfiles]=useState([])
  const [subs,setSubs]=useState([])
  const [photos,setPhotos]=useState([])
  const [photoUrls,setPhotoUrls]=useState({})
  const [previewPhoto,setPreviewPhoto]=useState(null)
  const [photoBusy,setPhotoBusy]=useState(false)
  const [month,setMonth]=useState(()=>new Date())
  const [message,setMessage]=useState('')
  const [equipmentDraft,setEquipmentDraft]=useState({name:'Home Gym',equipment:'Barbell,Rack,Bench,Dumbbells',plates:'45,35,25,10,5,2.5'})
  const [subDraft,setSubDraft]=useState({exercise:'Bench Press',substitute:'DB Bench Press',reason:''})
  const load=async()=>{
    if(!session?.user)return
    const [s,p,e,sub,ph,aliases]=await Promise.all([
      supabase.from('training_sessions').select('*').eq('user_id',session.user.id).not('completed_at','is',null).order('completed_at',{ascending:false}).limit(1000),
      supabase.from('planned_workouts').select('*').eq('user_id',session.user.id).order('scheduled_date',{ascending:false}).limit(1000),
      supabase.from('equipment_profiles').select('*').eq('user_id',session.user.id).order('is_active',{ascending:false}),
      supabase.from('exercise_substitutions').select('*').eq('user_id',session.user.id).order('usage_count',{ascending:false}),
      supabase.from('progress_photos').select('*').eq('user_id',session.user.id).order('taken_on',{ascending:false}),
      supabase.from('exercise_name_aliases').select('alias_key,canonical_name')
        .eq('user_id',session.user.id),
    ])
    setSessions(s.data||[]);setPlanned(p.data||[]);setProfiles(e.data||[]);setSubs(sub.data||[]);setPhotos(ph.data||[])
    setExerciseAliases(aliases.data||[])
    const urls={}
    for(const x of ph.data||[]){const {data}=await supabase.storage.from('workoutboard-progress').createSignedUrl(x.storage_path,3600);if(data?.signedUrl)urls[x.id]=data.signedUrl}
    setPhotoUrls(urls)
  }
  useEffect(()=>{load()},[session?.user?.id])
  const aliasLookup=useMemo(()=>exerciseAliasLookup(exerciseAliases),[exerciseAliases])
  const prs=useMemo(()=>buildPersonalRecords(sessions,aliasLookup),[sessions,aliasLookup])
  const totalVolume=sessions.reduce((a,r)=>a+Number(r.total_volume||0),0)
  const achievements=useMemo(()=>{
    const arr=[]
    for(const n of [10,25,50,100,250,500])if(sessions.length>=n)arr.push(`${n} workouts`)
    for(const n of [100000,250000,500000,1000000,2500000])if(totalVolume>=n)arr.push(`${n.toLocaleString()} lb volume`)
    for(const [lift,marks] of Object.entries({Squat:[225,315,405,495],Bench:[135,225,315,405],Deadlift:[315,405,495,585]})){
      const best=Math.max(0,...sessions.filter(s=>String(s.primary_lift||s.title).toLowerCase().includes(lift.toLowerCase())).map(s=>Number(s.estimated_1rm||0)))
      for(const n of marks)if(best>=n)arr.push(`${lift} ${n}+`)
    }
    return arr
  },[sessions,totalVolume])
  const cells=monthCells(month)
  const scheduledByDate={},doneByDate={}
  for(const p of planned)(scheduledByDate[p.scheduled_date]??=[]).push(p)
  for(const s of sessions){const d=String(s.session_date||s.completed_at).slice(0,10);(doneByDate[d]??=[]).push(s)}
  const saveEquipment=async()=>{
    const equipment=equipmentDraft.equipment.split(',').map(x=>x.trim()).filter(Boolean),plates=equipmentDraft.plates.split(',').map(Number).filter(Number.isFinite)
    if(!profiles.length)equipmentDraft.is_active=true
    const {error}=await supabase.from('equipment_profiles').upsert({user_id:session.user.id,name:equipmentDraft.name,equipment,plates,is_active:profiles.length===0,updated_at:new Date().toISOString()},{onConflict:'user_id,name'})
    setMessage(error?error.message:'Equipment profile saved.');await load()
  }
  const activate=async id=>{await supabase.from('equipment_profiles').update({is_active:false}).eq('user_id',session.user.id);await supabase.from('equipment_profiles').update({is_active:true}).eq('id',id);await load()}
  const addSub=async()=>{
    const {error}=await supabase.from('exercise_substitutions').upsert({user_id:session.user.id,...subDraft},{onConflict:'user_id,exercise,substitute'});setMessage(error?error.message:'Substitution saved.');await load()
  }
  const uploadPhoto=async event=>{
    const file=event.target.files?.[0]
    if(!file||photoBusy)return
    setPhotoBusy(true)
    setMessage('')
    try{
      const {path,contentType}=await prepareProgressPhoto(file,session?.user?.id)
      const storage=supabase.storage.from('workoutboard-progress')
      const {error:uploadError}=await storage.upload(path,file,{contentType,upsert:false})
      if(uploadError)throw uploadError
      const {error:dbError}=await supabase.from('progress_photos').insert({
        user_id:session.user.id,taken_on:today(),storage_path:path
      })
      if(dbError){
        const {error:cleanupError}=await storage.remove([path])
        throw new Error('Photo record was not saved: '+dbError.message+
          (cleanupError?' The uploaded file could not be cleaned up.':' The uploaded file was removed.'))
      }
      setMessage('Progress photo saved privately.')
      await load()
    }catch(error){
      setMessage('Photo NOT saved: '+(error?.message||'Unexpected error'))
    }finally{
      setPhotoBusy(false)
      event.target.value=''
    }
  }
  const deletePhoto=async photo=>{
    if(photoBusy)return
    if(!await confirmWorkset('Delete this progress photo permanently? It is not included in training backups.',{
      title:'Delete progress photo',confirmLabel:'Delete photo',cancelLabel:'Keep photo',danger:true
    }))return
    setPhotoBusy(true)
    setMessage('')
    try{
      const {error:storageError}=await supabase.storage.from('workoutboard-progress').remove([photo.storage_path])
      if(storageError)throw storageError
      const {data:deleted,error:rowError}=await supabase.from('progress_photos').delete()
        .eq('id',photo.id).eq('user_id',session.user.id).select('id')
      if(rowError)throw rowError
      if(!deleted?.length)throw new Error('Photo metadata removal could not be confirmed.')
      if(previewPhoto?.id===photo.id)setPreviewPhoto(null)
      setMessage('Progress photo deleted.')
      await load()
    }catch(error){
      setMessage('Photo deletion incomplete: '+(error?.message||'Unexpected error'))
    }finally{
      setPhotoBusy(false)
    }
  }
  return <section className="advanced-progress">
    {!photoOnly&&<div className="segmented advanced-tabs">{['History','Records','Month','Milestones','Equipment'].map(x=><button className={tab===x?'active':''} key={x} onClick={()=>setTab(x)}>{x}</button>)}</div>}
    {tab==='History'&&<CompletedWorkoutCenter session={session}/>}
    {tab==='Records'&&<section className="simple-card">
      <div className="section-heading"><div><span className="card-label">PERSONAL RECORDS</span><h3>Your strongest completed sets</h3></div></div>
      <p className="helper-text">Only completed weighted sets count. A “5+ reps” record is your heaviest set of at least 5 reps; estimated 1RM is calculated, not a tested max.</p>
      {prs.length
        ? <div className="rep-pr-card-grid">{prs.map(pr=><article className="rep-pr-card" key={pr.name}>
            <div className="rep-pr-card-head"><strong>{pr.name}</strong><div><span>Best estimated 1RM</span><b>{Math.round(pr.e1rm)} lb</b><small>{pr.weight} lb × {pr.reps} reps</small></div></div>
            <div className="rep-pr-buckets">{REP_PR_TARGETS.map(reps=><div key={reps}><span>{reps}+ reps</span><strong>{pr.bestByReps[reps]?pr.bestByReps[reps]+' lb':'—'}</strong></div>)}</div>
          </article>)}</div>
        : <div className="empty-state action-empty"><strong>No completed weighted sets yet.</strong><span>Finish weighted strength sets and your records will appear here.</span></div>}
    </section>}
    {tab==='Month'&&<section className="simple-card"><div className="month-head"><button onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>‹</button><h3>{month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</h3><button onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>›</button></div><div className="month-grid">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=><b key={x}>{x}</b>)}{cells.map(d=>{const key=d.toISOString().slice(0,10),done=doneByDate[key]?.length||0,pl=scheduleByDateSafe(scheduledByDate,key),same=d.getMonth()===month.getMonth();return <div className={(same?'':'muted')+(done?' has-done':'')+(pl?' has-plan':'')} key={key}><span>{d.getDate()}</span>{done>0&&<i>{done}✓</i>}{pl>0&&!done&&<i>{pl} plan</i>}</div>})}</div></section>}
    {tab==='Milestones'&&<section className="simple-card"><div className="section-heading"><div><span className="card-label">MILESTONES</span><h3>Earned from your actual training</h3></div></div><div className="milestone-grid">{achievements.map(x=><div key={x}>✓ {x}</div>)}</div>{!achievements.length&&<div className="empty-state">No milestones yet. Keep logging workouts and they will appear automatically.</div>}</section>}
    {tab==='Equipment'&&<section className="equipment-stack"><section className="simple-card"><div className="section-heading"><div><span className="card-label">EQUIPMENT PROFILES</span><h3>Home / commercial / travel</h3></div></div><div className="equipment-form"><input value={equipmentDraft.name} onChange={e=>setEquipmentDraft(v=>({...v,name:e.target.value}))}/><input value={equipmentDraft.equipment} onChange={e=>setEquipmentDraft(v=>({...v,equipment:e.target.value}))} placeholder="Equipment, comma separated"/><input value={equipmentDraft.plates} onChange={e=>setEquipmentDraft(v=>({...v,plates:e.target.value}))} placeholder="Plates"/><button onClick={saveEquipment}>Save profile</button></div><div className="equipment-list">{profiles.map(p=><div key={p.id}><div><strong>{p.name}</strong><span>{(p.equipment||[]).join(', ')}</span></div><button className={p.is_active?'active':''} onClick={()=>activate(p.id)}>{p.is_active?'Active':'Use'}</button></div>)}</div></section><section className="simple-card"><div className="section-heading"><div><span className="card-label">SUBSTITUTIONS</span><h3>Exercise swaps</h3></div></div><div className="sub-form"><input value={subDraft.exercise} onChange={e=>setSubDraft(v=>({...v,exercise:e.target.value}))}/><span>→</span><input value={subDraft.substitute} onChange={e=>setSubDraft(v=>({...v,substitute:e.target.value}))}/><input value={subDraft.reason} onChange={e=>setSubDraft(v=>({...v,reason:e.target.value}))} placeholder="Reason / equipment"/><button onClick={addSub}>Add</button></div>{subs.map(s=><div className="sub-row" key={s.id}><strong>{s.exercise}</strong><span>→ {s.substitute}</span><small>{s.reason}</small></div>)}</section></section>}
    {tab==='Photos'&&<section className="simple-card"><div className="section-heading"><div><span className="card-label">PRIVATE PROGRESS PHOTOS</span><h3>Photos</h3><p className="helper-text">Private to your account. Tap a photo to view it full size.</p></div><label className="photo-upload">{photoBusy?'Working…':'+ Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={uploadPhoto}/></label></div><div className="photo-grid">{photos.map(p=><figure key={p.id}><button type="button" className="photo-thumbnail" aria-label={'Open progress photo from '+p.taken_on} disabled={!photoUrls[p.id]} onClick={()=>setPreviewPhoto(p)}>{photoUrls[p.id]?<img src={photoUrls[p.id]} alt="Progress photo thumbnail"/>:<span>Photo unavailable</span>}</button><figcaption>{new Date(p.taken_on+'T12:00:00').toLocaleDateString()}</figcaption><button type="button" className="photo-delete" aria-label={'Delete progress photo from '+p.taken_on} disabled={photoBusy} onClick={()=>deletePhoto(p)}>Delete photo</button></figure>)}</div>{photos.length===0&&<p className="helper-text">No photos yet. Add your first progress photo here.</p>}</section>}
    {previewPhoto&&photoUrls[previewPhoto.id]&&<DialogPortal label="View progress photo" onDismiss={()=>setPreviewPhoto(null)}><div className="workset-photo-viewer"><div className="workset-photo-viewer-header"><strong>{new Date(previewPhoto.taken_on+'T12:00:00').toLocaleDateString()}</strong><button type="button" className="secondary-action" onClick={()=>setPreviewPhoto(null)}>Close</button></div><img src={photoUrls[previewPhoto.id]} alt={'Progress photo taken '+previewPhoto.taken_on}/></div></DialogPortal>}
    {message&&<div className="status-message">{message}</div>}
  </section>
}
function scheduleByDateSafe(map,key){return map[key]?.length||0}

export function PlannedWorkoutTools({session,onChanged}) {
  const userId=session?.user?.id
  const [rows,setRows]=useState([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[moveRow,setMoveRow]=useState(null),[targetDate,setTargetDate]=useState('')
  const lock=useRef(false)
  const load=async()=>{
    const {data,error}=await supabase.from('planned_workouts').select('*').eq('user_id',userId).eq('status','planned').order('scheduled_date')
    if(error){setMessage('Could not load scheduled workouts. Try again online.');return}
    setRows(data||[])
  }
  useEffect(()=>{if(userId)load()},[userId])
  const move=async()=>{
    if(lock.current||!moveRow||!targetDate||targetDate===moveRow.scheduled_date)return
    lock.current=true;setBusy(true);setMessage('')
    try{
      const {data,error}=await supabase.from('planned_workouts').update({scheduled_date:targetDate,updated_at:new Date().toISOString()})
        .eq('id',moveRow.id).eq('user_id',userId).eq('status','planned').eq('scheduled_date',moveRow.scheduled_date).select('id').maybeSingle()
      if(error||!data){setMessage('Workout was not moved. It may have changed; refresh and try again.');return}
      setMoveRow(null);setMessage('Workout moved to '+targetDate+'.');await load();await onChanged?.()
    }catch{setMessage('Could not move workout. Check the connection.')}
    finally{lock.current=false;setBusy(false)}
  }
  const duplicate=async row=>{
    if(lock.current||row.status!=='planned')return
    // A tracked program day or a partially recorded workout is not a template.
    if(row.workout?.tracking_program_key||row.workout?.started_explicitly||row.workout?.exercises?.some(x=>x.done||x.setProgress?.some(s=>s.done||s.skipped))){
      setMessage('Schedule another program day from its preview, or use a fresh workout template.');return
    }
    if(!await confirmWorkset('Create another copy of this unstarted workout for the following day?',{title:'Duplicate scheduled workout?',confirmLabel:'Duplicate',cancelLabel:'Cancel',danger:false}))return
    if(lock.current)return
    lock.current=true;setBusy(true)
    try{
      const d=new Date(row.scheduled_date+'T12:00:00');d.setDate(d.getDate()+1)
      const date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
      const copy={...row,user_id:userId,scheduled_date:date,status:'planned'};delete copy.id;delete copy.created_at;delete copy.updated_at
      const {error}=await supabase.from('planned_workouts').insert(copy)
      if(error){setMessage('Workout was not duplicated. Check the connection.');return}
      setMessage('Workout duplicated for '+date+'.');await load();await onChanged?.()
    }catch{setMessage('Could not duplicate workout.')}
    finally{lock.current=false;setBusy(false)}
  }
  return <section className="simple-card">
    <div className="section-heading"><div><span className="card-label">SCHEDULE TOOLS</span><h3>Move or duplicate workouts</h3></div><button type="button" className="mini-action" onClick={load} disabled={busy}>Refresh</button></div>
    <p className="helper-text">Change an unstarted workout’s date without modifying its exercises or program. Active and completed workouts stay where they are.</p>
    <div className="schedule-tool-list">{rows.slice(0,20).map(r=><div key={r.id}><div><strong>{r.title}</strong><span>{r.scheduled_date}</span></div><div><button type="button" disabled={busy} onClick={()=>{setMoveRow(r);setTargetDate(r.scheduled_date);setMessage('')}}>Move</button><button type="button" disabled={busy} onClick={()=>duplicate(r)}>Duplicate</button></div></div>)}</div>
    {!rows.length&&<div className="empty-state action-empty"><strong>No planned workouts.</strong><span>Add one from a program preview or the weekly calendar above.</span></div>}
    {moveRow&&<DialogPortal label="Move scheduled workout" onDismiss={()=>{if(!busy)setMoveRow(null)}}>
      <h3>Move {moveRow.title}</h3><label>New workout date<input className="workset-dialog-input" type="date" value={targetDate} onChange={e=>setTargetDate(e.target.value)} disabled={busy}/></label>
      {message&&<p role="status">{message}</p>}
      <div className="workset-dialog-actions"><button type="button" className="secondary-action" disabled={busy} onClick={()=>setMoveRow(null)}>Cancel</button><button type="button" className="primary-action" disabled={busy||!targetDate||targetDate===moveRow.scheduled_date} onClick={move}>{busy?'Moving…':'Move workout'}</button></div>
    </DialogPortal>}
    {message&&!moveRow&&<div className="status-message" role="status">{message}</div>}
  </section>
}

export function ShareImportPanel({session}) {
  const [code,setCode]=useState(''),[message,setMessage]=useState('')
  const importCode=async()=>{
    const {data,error}=await supabase.from('shared_library_items').select('*').eq('share_code',code.trim().toUpperCase()).maybeSingle()
    if(error||!data){setMessage(error?.message||'Share code not found.');return}
    if(data.item_type==='workout'){
      const w=data.payload?.workout||{}
      await supabase.from('planned_workouts').insert({user_id:session.user.id,scheduled_date:today(),title:data.title,source_program_name:'Shared workout',source_day:data.title,workout:w,status:'planned'})
      setMessage('Shared workout added to Today.')
    }else if(data.item_type==='template'){
      await supabase.from('workout_templates').insert({user_id:session.user.id,name:data.title,workout:data.payload?.workout||{}})
      setMessage('Shared template imported.')
    }else{
      await supabase.from('program_library').insert({owner_user_id:session.user.id,name:data.title,description:'Imported by share code',source_type:'manual',visibility:'private',status:'draft',plan:data.payload})
      setMessage('Shared program imported as a draft.')
    }
  }
  return <section className="simple-card"><div className="section-heading"><div><span className="card-label">SHARE / IMPORT</span><h3>Import a Workset code</h3></div></div><div className="share-import"><input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} maxLength={8} placeholder="8-character code"/><button onClick={importCode}>Import</button></div>{message&&<div className="status-message">{message}</div>}</section>
}

export function AccountSecurityPanel({session,appUrl}) {
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const reset=async()=>{setBusy(true);const {error}=await supabase.auth.resetPasswordForEmail(session.user.email,{redirectTo:appUrl});setMessage(error?error.message:'Password reset email requested.');setBusy(false)}
  const resend=async()=>{setBusy(true);const {error}=await supabase.auth.resend({type:'signup',email:session.user.email,options:{emailRedirectTo:appUrl}});setMessage(error?error.message:'Confirmation email requested.');setBusy(false)}
  return <section className="simple-card"><div className="section-heading"><div><span className="card-label">EMAIL & SECURITY</span><h3>{session.user.email}</h3></div></div><div className="security-status"><span>Email confirmed</span><strong>{session.user.email_confirmed_at?'Yes':'No'}</strong></div><div className="security-actions"><button onClick={reset} disabled={busy}>Send password reset</button>{!session.user.email_confirmed_at&&<button onClick={resend} disabled={busy}>Resend confirmation</button>}</div><p className="helper-text">These use Supabase transactional email. Reliable production delivery requires custom SMTP configured in Supabase.</p>{message&&<div className="status-message">{message}</div>}</section>
}

export function BackupRestorePanel({session}) {
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [backupPassword,setBackupPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const fileRef=useRef(null)
  const backup=async()=>{
    if(busy)return
    setMessage('')
    if(backupPassword.length<12){
      setMessage('Choose a backup password of at least 12 characters.')
      return
    }
    if(backupPassword!==confirmation){
      setMessage('Backup passwords do not match.')
      return
    }
    setBusy(true)
    try{
      if(navigator.onLine===false)throw new Error('Connect to the internet before downloading a complete training backup.')
      const data=await buildAccountBackup(supabase,{
        userId:session?.user?.id,email:session?.user?.email
      })
      // Encryption must succeed before a download is offered; never silently
      // fall back to a readable JSON export if WebCrypto is unavailable.
      const encrypted=await encryptAccountBackup(data,backupPassword)
      download('WorkSet-training-backup-'+today()+'.workset',JSON.stringify(encrypted))
      setMessage('Encrypted training backup downloaded. Keep its password safe; it cannot be recovered.')
    }catch(error){
      setMessage('Backup NOT downloaded: '+(error?.message||'Could not encrypt and export every table.'))
    }finally{
      setBackupPassword('')
      setConfirmation('')
      setBusy(false)
    }
  }
  const restore=async event=>{
    const file=event.target.files?.[0]
    if(!file||busy)return
    setBusy(true)
    setMessage('')
    try{
      // Both encrypted .workset files and old unencrypted .json exports
      // must open. Decrypt and validate before allowing any database writes.
      const data=await openAccountBackup(JSON.parse(await file.text()),backupPassword)
      if(!await confirmWorkset('Merge this training backup into your current account? Existing matching records may be updated; nothing will be deleted.',{
        title:'Restore training backup',confirmLabel:'Merge backup',cancelLabel:'Keep current data',danger:false
      }))return
      const result=await mergeAccountBackup(supabase,data,{userId:session?.user?.id})
      setMessage(result.imported+' training records merged. Reload WorkSet to view updated history.')
    }catch(error){
      setMessage('Restore incomplete: '+(error?.message||'Unexpected error')+'.')
    }finally{
      setBackupPassword('')
      setConfirmation('')
      setBusy(false)
      event.target.value=''
    }
  }
  return <section className="simple-card">
    <div className="section-heading"><div><span className="card-label">ACCOUNT RECOVERY</span>
      <h3>Training data backup &amp; restore</h3></div></div>
    <p className="helper-text">Includes workouts, 1RMs, saved programs, measurements, board drawings and reviewed whiteboard workout templates, not sign-in credentials or photo files. Restored templates are private copies, never public submissions. New backups use AES-256-GCM encryption. Older unencrypted JSON backups can still be restored.</p>
    <div className="backup-password-inputs">
      <label>Backup password
        <input type="password" autoComplete="new-password" value={backupPassword} onChange={event=>setBackupPassword(event.target.value)}
          placeholder="12+ characters" minLength={12} disabled={busy} />
      </label>
      <label>Confirm password (new backups only)
        <input type="password" autoComplete="new-password" value={confirmation} onChange={event=>setConfirmation(event.target.value)}
          placeholder="Repeat password" disabled={busy} />
      </label>
    </div>
    <p className="helper-text">Use a strong, unique backup password. It is never saved and cannot be recovered. For an encrypted restore, enter that backup's password above. Old JSON backups need no password. Individual FatSecret nutrition saved only on this device is not included in account backups.</p>
    <div className="backup-actions">
      <button type="button" onClick={backup} disabled={busy}>{busy?'Working…':'Download encrypted backup'}</button>
      <button type="button" onClick={()=>fileRef.current?.click()} disabled={busy}>Restore training backup</button>
      <input ref={fileRef} type="file" accept="application/json,.json,.workset" onChange={restore} hidden/>
    </div>
    {message&&<div className="status-message" role="status">{message}</div>}
  </section>
}

export function AdminDashboardSummary() {
  const [stats,setStats]=useState(null),[error,setError]=useState('')
  useEffect(()=>{supabase.rpc('admin_dashboard_stats').then(({data,error})=>{if(error)setError(error.message);else setStats(data)})},[])
  if(error)return <div className="status-message">{error}</div>
  if(!stats)return <div className="loading-card">Loading admin dashboard…</div>
  return <section className="admin-dashboard-grid">
    <div><span>Users</span><strong>{stats.users}</strong></div>
    <div><span>Active this week</span><strong>{stats.active_this_week}</strong></div>
    <div><span>Workouts this month</span><strong>{stats.workouts_this_month}</strong></div>
    <div><span>Volume this month</span><strong>{Number(stats.volume_this_month||0).toLocaleString()} lb</strong></div>
    <div><span>Inactive 30+ days</span><strong>{stats.inactive_30_days}</strong></div>
    <div><span>Never signed in</span><strong>{stats.never_signed_in}</strong></div>
  </section>
}


export function WorkoutSettingsPanel({session}) {
  const [wake,setWake]=useState(()=>localStorage.getItem('wb-setting-wake-lock')!=='false')
  const [sound,setSound]=useState(()=>localStorage.getItem('wb-setting-sound')!=='false')
  const [vibrate,setVibrate]=useState(()=>localStorage.getItem('wb-setting-vibrate')!=='false')
  const [compoundRest,setCompoundRest]=useState(()=>Number(localStorage.getItem('wb-setting-compound-rest')||180))
  const [accessoryRest,setAccessoryRest]=useState(()=>Number(localStorage.getItem('wb-setting-accessory-rest')||90))
  const [profiles,setProfiles]=useState([])
  const [message,setMessage]=useState('')

  const load=async()=>{
    if(!session?.user)return
    const {data}=await supabase.from('equipment_profiles').select('*').eq('user_id',session.user.id).order('is_active',{ascending:false}).order('name')
    setProfiles(data||[])
  }
  useEffect(()=>{load()},[session?.user?.id])

  const persist=(key,value,setter)=>{
    setter(value)
    localStorage.setItem(key,String(value))
    window.dispatchEvent(new CustomEvent('workoutboard:settings-changed'))
  }

  const activateProfile=async id=>{
    if(!session?.user)return
    await supabase.from('equipment_profiles').update({is_active:false,updated_at:new Date().toISOString()}).eq('user_id',session.user.id)
    const {error}=await supabase.from('equipment_profiles').update({is_active:true,updated_at:new Date().toISOString()}).eq('id',id)
    setMessage(error?error.message:'Equipment profile updated.')
    await load()
  }

  return <section className="simple-card settings-panel">
    <div className="section-heading"><div><span className="card-label">SETTINGS</span><h3>Workout preferences</h3></div></div>

    <div className="settings-grid">
      <label className="settings-row"><div><strong>Weight units</strong><span>Workset currently stores program and training weights in pounds.</span></div><select value="lb" disabled><option value="lb">Pounds (lb)</option></select></label>

      <label className="settings-row"><div><strong>Keep screen awake</strong><span>Default for running workout timers.</span></div><input type="checkbox" checked={wake} onChange={e=>persist('wb-setting-wake-lock',e.target.checked,setWake)}/></label>

      <label className="settings-row"><div><strong>Timer sound</strong><span>Play an alert at the end of rests and timer transitions.</span></div><input type="checkbox" checked={sound} onChange={e=>persist('wb-setting-sound',e.target.checked,setSound)}/></label>

      <label className="settings-row"><div><strong>Timer vibration</strong><span>Vibrate on supported phones.</span></div><input type="checkbox" checked={vibrate} onChange={e=>persist('wb-setting-vibrate',e.target.checked,setVibrate)}/></label>

      <label className="settings-row"><div><strong>Fallback compound rest</strong><span>Used only when a workout does not provide its own rest time.</span></div><select value={compoundRest} onChange={e=>persist('wb-setting-compound-rest',Number(e.target.value),setCompoundRest)}>{[120,150,180,240,300].map(x=><option key={x} value={x}>{x/60} min</option>)}</select></label>

      <label className="settings-row"><div><strong>Fallback accessory rest</strong><span>Used for unprescribed assistance work.</span></div><select value={accessoryRest} onChange={e=>persist('wb-setting-accessory-rest',Number(e.target.value),setAccessoryRest)}>{[45,60,75,90,120].map(x=><option key={x} value={x}>{x<60?x+' sec':x/60+' min'}</option>)}</select></label>

      <label className="settings-row"><div><strong>Equipment profile</strong><span>Choose the gym/equipment set you are using now.</span></div><select value={profiles.find(x=>x.is_active)?.id||''} onChange={e=>activateProfile(e.target.value)}><option value="">No active profile</option>{profiles.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
    </div>

    <GuidanceSettings key={session.user.id} userId={session.user.id}/>
    {message&&<div className="status-message">{message}</div>}
  </section>
}
