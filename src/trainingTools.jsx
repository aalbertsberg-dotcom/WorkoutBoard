import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import {createPortal} from 'react-dom'
import BeatTimer from './BeatTimer.jsx'
import {keepTimerPanelVisible,canSwitchTimerMode,timerIsActive,resolveRestSeconds} from './timerPolicies'
import {buildPersonalRecords} from './personalRecords'
import { readOfflineState, writeOfflineState, upsertOfflineFirst } from './offline'

const pad=n=>String(Math.max(0,Math.floor(n))).padStart(2,'0')
const fmt=seconds=>`${pad(seconds/60)}:${pad(seconds%60)}`
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}

function beep() {
  const sound=localStorage.getItem('wb-setting-sound')!=='false'
  const vibrate=localStorage.getItem('wb-setting-vibrate')!=='false'
  if(sound) try {
    const Ctx=window.AudioContext||window.webkitAudioContext
    if(!Ctx)return
    const ctx=new Ctx()
    const osc=ctx.createOscillator()
    const gain=ctx.createGain()
    osc.frequency.value=880
    gain.gain.value=.08
    osc.connect(gain);gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime+.18)
    osc.onended=()=>ctx.close()
  } catch {}
  if(vibrate) try { navigator.vibrate?.([120,60,120]) } catch {}
}

export function TrainingTimer({activeTab='today'}) {
  const [mode,setMode]=useState('Rest')
  const [modeMessage,setModeMessage]=useState('')
  const [beatsRunning,setBeatsRunning]=useState(false)
  const [beatsTempo,setBeatsTempo]=useState(120)
  // The imperative guard must update in the Start/Stop event itself,
  // not after React commits the header's visible active state.
  const beatsActiveRef=useRef(false)
  const onBeatsActive=useCallback(active=>{
    beatsActiveRef.current=active
    setBeatsRunning(active)
    if(active)setExpanded(keepTimerPanelVisible('Beats'))
  },[])
  const [running,setRunning]=useState(false)
  const [elapsed,setElapsed]=useState(0)
  const [restSeconds,setRestSeconds]=useState(()=>Number(localStorage.getItem('wb-rest-seconds')||90))
  const [duration,setDuration]=useState(12*60)
  const [emomMinutes,setEmomMinutes]=useState(10)
  const [workSeconds,setWorkSeconds]=useState(40)
  const [breakSeconds,setBreakSeconds]=useState(20)
  const [rounds,setRounds]=useState(8)
  const [keepAwake,setKeepAwake]=useState(()=>localStorage.getItem('wb-setting-wake-lock')!=='false')
  const [wakeActive,setWakeActive]=useState(false)
  const [expanded,setExpanded]=useState(false)
  // Presentation only: the floating card shares the header's existing clock.
  // Dismissal lasts for this rest period; the next accepted automatic rest
  // brings it back. Reset, Finish Workout and account unmount clear it.
  const [floatingRest,setFloatingRest]=useState(false)
  const timerRoot=useRef(null)
  const previousTab=useRef(activeTab)
  useEffect(()=>{
    if(previousTab.current!==activeTab){previousTab.current=activeTab;setExpanded(false)}
  },[activeTab])
  useEffect(()=>{
    // Listen throughout the mounted lifetime; native details visibility can
    // become observable before an expanded-dependent effect has run.
    const outside=e=>{if(timerRoot.current?.open&&!timerRoot.current.contains(e.target))setExpanded(false)}
    const escape=e=>{if(e.key==='Escape'&&timerRoot.current?.open){e.preventDefault();e.stopPropagation();setExpanded(false);timerRoot.current.querySelector('summary')?.focus()}}
    const nativeBack=e=>{if(timerRoot.current?.open){e.preventDefault();e.stopImmediatePropagation();setExpanded(false)}}
    const browserBack=()=>setExpanded(false)
    document.addEventListener('pointerdown',outside,true)
    document.addEventListener('keydown',escape,true)
    window.addEventListener('workset-native-back',nativeBack,true)
    window.addEventListener('popstate',browserBack)
    return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);window.removeEventListener('workset-native-back',nativeBack,true);window.removeEventListener('popstate',browserBack)}
  },[])
  const restGuardRef=useRef(null)
  restGuardRef.current={mode,running,elapsed,beatsRunning}
  const startAt=useRef(null)
  const baseElapsed=useRef(0)
  const wakeRef=useRef(null)
  const wakeGeneration=useRef(0)
  const endBeeped=useRef(false)
  const transitionRef=useRef('')

  const requestWake=async()=>{
    if(!keepAwake||!('wakeLock' in navigator)||document.visibilityState!=='visible')return
    try {
      if(wakeRef.current&&!wakeRef.current.released)return
      const generation=wakeGeneration.current
      const lock=await navigator.wakeLock.request('screen')
      // A finish/reset may have happened while permission was pending.
      if(generation!==wakeGeneration.current){await lock.release();return}
      if(wakeRef.current&&!wakeRef.current.released){await lock.release();return}
      wakeRef.current=lock
      setWakeActive(true)
      lock.addEventListener('release',()=>{if(wakeRef.current===lock)setWakeActive(false)})
    } catch { setWakeActive(false) }
  }
  const releaseWake=async()=>{
    wakeGeneration.current++
    const lock=wakeRef.current
    wakeRef.current=null
    setWakeActive(false)
    try { await lock?.release() } catch {}
  }

  useEffect(()=>{
    if(running&&keepAwake)void requestWake()
  },[running,keepAwake])
  useEffect(()=>{
    if(!running)return
    const tick=()=>{
      if(startAt.current===null)return
      const next=baseElapsed.current+(Date.now()-startAt.current)/1000
      setElapsed(next)
    }
    tick()
    const id=setInterval(tick,250)
    return()=>clearInterval(id)
  },[running])

  useEffect(()=>{
    const vis=()=>{ if((running||beatsRunning)&&document.visibilityState==='visible')requestWake() }
    document.addEventListener('visibilitychange',vis)
    return()=>document.removeEventListener('visibilitychange',vis)
  },[running,beatsRunning,keepAwake])

  useEffect(()=>()=>{releaseWake()},[])

  // Beats mode uses the existing optional screen wake lock, too.
  useEffect(()=>{
    if(mode!=='Beats')return
    if(beatsRunning)void requestWake()
    else void releaseWake()
  },[mode,beatsRunning,keepAwake])

  const totalInterval=rounds*(workSeconds+breakSeconds)
  const target = mode==='Rest' ? restSeconds
    : mode==='AMRAP'||mode==='Metcon' ? duration
    : mode==='EMOM' ? emomMinutes*60
    : mode==='Intervals' ? totalInterval
    : null

  useEffect(()=>{
    if(!running||target==null)return
    if(elapsed>=target&&!endBeeped.current){
      endBeeped.current=true
      setRunning(false)
      baseElapsed.current=target
      setElapsed(target)
      releaseWake()
      beep()
    }
  },[elapsed,running,target])

  useEffect(()=>{
    if(!running)return
    let key=''
    if(mode==='EMOM') key='emom-'+Math.floor(elapsed/60)
    if(mode==='Intervals'){
      const cycle=workSeconds+breakSeconds
      const idx=Math.floor(elapsed/cycle)
      const inCycle=elapsed-idx*cycle
      key='interval-'+idx+'-'+(inCycle<workSeconds?'work':'rest')
    }
    if(key && transitionRef.current && key!==transitionRef.current) beep()
    if(key) transitionRef.current=key
  },[elapsed,running,mode,workSeconds,breakSeconds])

  const start=()=>{
    if(running)return
    setModeMessage('')
    endBeeped.current=false
    startAt.current=Date.now()
    baseElapsed.current=elapsed
    setRunning(true)
    setExpanded(keepTimerPanelVisible(mode))
  }
  const pause=()=>{
    if(!running)return
    baseElapsed.current=elapsed
    setRunning(false)
    releaseWake()
  }
  const reset=()=>{
    setFloatingRest(false)
    setRunning(false)
    setElapsed(0)
    baseElapsed.current=0
    startAt.current=null
    endBeeped.current=false
    setModeMessage('')
    releaseWake()
  }
  const startRest=(seconds=restSeconds,{automatic=false}={})=>{
    // An auto-rest event must not replace an ongoing AMRAP/EMOM/Metcon workout.
    const state=restGuardRef.current
    if(beatsActiveRef.current||(state?.mode!=='Rest'&&(state?.running||state?.elapsed>0)))return
    if(automatic)setFloatingRest(true)
    setMode('Rest');setRestSeconds(seconds);localStorage.setItem('wb-rest-seconds',String(seconds))
    setElapsed(0);baseElapsed.current=0;startAt.current=Date.now();endBeeped.current=false;setRunning(true);setExpanded(keepTimerPanelVisible('Rest'))
  }

  useEffect(()=>{
    const listener=e=>{const seconds=resolveRestSeconds(e.detail?.seconds,restSeconds);if(seconds>0)startRest(seconds,{automatic:true})}
    window.addEventListener('workoutboard:rest-timer',listener)
    return()=>window.removeEventListener('workoutboard:rest-timer',listener)
  },[restSeconds])

  // Finish Workout ends only the rest countdown. Other independently
  // selected timer modes intentionally continue across tab changes.
  useEffect(()=>{
    const stopRest=()=>{
      if(restGuardRef.current?.mode!=='Rest')return
      reset()
      setExpanded(false)
    }
    window.addEventListener('workoutboard:stop-rest-timer',stopRest)
    return()=>window.removeEventListener('workoutboard:stop-rest-timer',stopRest)
  },[])

  const timerActive=timerIsActive({running,beatsRunning,mode})
  const switchMode=next=>{
    if(mode===next)return
    if(!canSwitchTimerMode({running,beatsRunning:beatsActiveRef.current,elapsed})){
      setModeMessage('Pause and reset the current timer before switching modes.')
      setExpanded(true)
      return
    }
    setFloatingRest(false);setModeMessage('');setMode(next)
  }
  let display=elapsed
  let phase=''
  let round=''
  if(target!=null){
    display=Math.max(0,target-elapsed)
  }
  if(mode==='EMOM'){
    const finished=elapsed>=emomMinutes*60
    const minute=finished?emomMinutes:Math.min(emomMinutes,Math.floor(elapsed/60)+1)
    round=`Minute ${minute} / ${emomMinutes}`
    display=finished?0:Math.max(0,60-(elapsed%60))
  }
  if(mode==='Intervals'){
    const cycle=workSeconds+breakSeconds
    const finished=elapsed>=totalInterval
    const idx=finished?rounds-1:Math.min(rounds-1,Math.floor(elapsed/cycle))
    const inCycle=elapsed-idx*cycle
    const working=inCycle<workSeconds
    phase=finished?'DONE':working?'WORK':'REST'
    round=`Round ${idx+1} / ${rounds}`
    display=finished?0:working?Math.max(0,workSeconds-inCycle):Math.max(0,cycle-inCycle)
  }
  if(mode==='Stopwatch') display=elapsed

  const showFloatingRest=mode==='Rest'&&floatingRest
  const restComplete=!running&&target!=null&&elapsed>=target
  return <><details ref={timerRoot} className={'training-timer-panel header-training-timer'+(mode==='Rest'&&timerActive?' header-rest-active':'')} open={expanded}>
    {/* React is the sole source of open state. Prevent delayed native toggle
        events from reopening a panel after Start, Escape, or Close. */}
    <summary onClick={e=>{e.preventDefault();setExpanded(v=>!v)}} aria-label="Timer" title={timerActive?mode+' · '+(mode==='Beats'?beatsTempo+' BPM':fmt(display)):'Timer'} aria-expanded={expanded}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6m-3 0v3m6 2 2-2"/></svg>
      {timerActive&&<span className="header-timer-live"><span className="sr-only">{phase||mode} </span><strong>{mode==='Beats'?beatsTempo+' BPM':fmt(display)}</strong></span>}
    </summary>
    <div className="training-timer header-timer-dropdown" role="region" aria-label="Timer controls">
      <div className="header-timer-heading"><strong>{mode} timer</strong><button type="button" className="header-sheet-close" aria-label="Close timer" onClick={()=>{setExpanded(false);timerRoot.current?.querySelector('summary')?.focus()}}>×</button></div>
      <div className="timer-modes">{['Rest','Beats','Stopwatch','AMRAP','EMOM','Intervals','Metcon'].map(x=><button type="button" key={x} className={mode===x?'active':''} onClick={()=>switchMode(x)}>{x}</button>)}</div>
      {modeMessage&&<p className="timer-mode-warning" role="status">{modeMessage}</p>}

      {mode==='Beats'?<BeatTimer onActiveChange={onBeatsActive} onTempoChange={setBeatsTempo}/>:<>

      <div className="timer-display">
        {phase&&<span className={'timer-phase '+phase.toLowerCase()}>{phase}</span>}
        {round&&<span className="timer-round">{round}</span>}
        <strong>{fmt(display)}</strong>
        <small>{running?(wakeActive?'Screen awake':'Timer running'):(target!=null&&elapsed>=target?'Complete':elapsed>0?'Paused':'Ready')}</small>
      </div>

      {!running&&mode==='Rest'&&<div className="timer-presets">
        {[60,90,120,180].map(s=><button key={s} onClick={()=>startRest(s)}>{s<120?s+' sec':s/60+' min'}</button>)}
      </div>}
      {!running&&(mode==='AMRAP'||mode==='Metcon')&&<label className="timer-setting">Time cap (minutes)<input type="number" min="1" value={Math.round(duration/60)} onChange={e=>setDuration(Math.max(1,Number(e.target.value))*60)}/></label>}
      {!running&&mode==='EMOM'&&<label className="timer-setting">Minutes<input type="number" min="1" value={emomMinutes} onChange={e=>setEmomMinutes(Math.max(1,Number(e.target.value)))}/></label>}
      {!running&&mode==='Intervals'&&<div className="timer-settings-grid">
        <label>Work sec<input type="number" min="1" value={workSeconds} onChange={e=>setWorkSeconds(Math.max(1,Number(e.target.value)))}/></label>
        <label>Rest sec<input type="number" min="0" value={breakSeconds} onChange={e=>setBreakSeconds(Math.max(0,Number(e.target.value)))}/></label>
        <label>Rounds<input type="number" min="1" value={rounds} onChange={e=>setRounds(Math.max(1,Number(e.target.value)))}/></label>
      </div>}

      <div className="timer-controls">
        <button className="primary-action" onClick={running?pause:start}>{running?'Pause':'Start'}</button>
        <button className="secondary-action" onClick={reset}>Reset</button>
      </div>
      </>}
      <label className="wake-toggle"><input type="checkbox" checked={keepAwake} onChange={e=>{setKeepAwake(e.target.checked);localStorage.setItem('wb-setting-wake-lock',String(e.target.checked));if(!e.target.checked)releaseWake()}}/><span>Keep screen awake while timer runs</span><b>{'wakeLock' in navigator?(wakeActive?'ON':'Available'):'Not supported'}</b></label>
      <p className="helper-text">Rest mode can start automatically when you mark a set complete. Wake lock only works while WorkSet is visible and the browser/device allows it.</p>
    </div>
  </details>
  {showFloatingRest&&createPortal(
    <aside className="automatic-rest-float" role="region" aria-label="Automatic rest timer">
      <div className="automatic-rest-float-head">
        <span>REST TIMER</span>
        <button type="button" aria-label="Dismiss floating rest timer" title="Hide countdown (rest continues)" onClick={()=>setFloatingRest(false)}>×</button>
      </div>
      <strong className="automatic-rest-time" role="timer" aria-live="off">{fmt(display)}</strong>
      <div className="automatic-rest-track" aria-hidden="true"><div style={{width:Math.max(0,Math.min(100,target>0?100*display/target:0))+'%'}}/></div>
      <small role="status">{restComplete?'Rest complete':running?'Resting':'Paused'}</small>
    </aside>,document.body)}
  </>
}

const circumferenceFields=[
  ['left_forearm','Left forearm'],['right_forearm','Right forearm'],['neck','Neck'],
  ['left_arm','Left arm'],['right_arm','Right arm'],['waist','Waist'],['hips','Hips'],
  ['left_thigh','Left thigh'],['right_thigh','Right thigh'],['left_calf','Left calf'],
  ['right_calf','Right calf'],['chest','Chest'],
]
const editableMeasurementFields=[
  ['bodyweight','Bodyweight','lb'],
  ...circumferenceFields.map(([key,label])=>[key,label,'in']),
  ['body_fat','Body fat','%'],
]

function measurementValue(row,key) {
  if(!row)return null
  let value=row[key]
  if(value==null&&key==='left_arm')value=row.arm
  if(value==null&&key==='right_arm')value=row.arm
  if(value==null&&key==='left_thigh')value=row.thigh
  if(value==null&&key==='right_thigh')value=row.thigh
  return value
}

function hasCompleteMeasurementSet(row={}) {
  return circumferenceFields.every(([key])=>Number(measurementValue(row,key)||0)>0)
}

function totalInches(row={}) {
  return circumferenceFields.reduce((sum,[key])=>{
    const value=Number(measurementValue(row,key)||0)
    return sum+(Number.isFinite(value)?value:0)
  },0)
}

function measurementDraft(row=null,date=today()) {
  const value=(key,fallback=null)=>row?.[key]??(fallback?row?.[fallback]:null)??''
  return {
    measured_on:row?.measured_on||date,
    bodyweight:value('bodyweight'),left_forearm:value('left_forearm'),right_forearm:value('right_forearm'),neck:value('neck'),
    left_arm:value('left_arm','arm'),right_arm:value('right_arm','arm'),waist:value('waist'),hips:value('hips'),
    left_thigh:value('left_thigh','thigh'),right_thigh:value('right_thigh','thigh'),left_calf:value('left_calf'),right_calf:value('right_calf'),
    chest:value('chest'),body_fat:value('body_fat'),note:row?.note||''
  }
}

function parseResult(text){
  const m=String(text||'').replace(/[×X]/g,'x').match(/(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i)
  return m?{weight:Number(m[1]),reps:Number(m[2]),e1rm:Number(m[1])*(1+Number(m[2])/30)}:null
}

export function ProgressToolbox({session,legacyHistory=[],flexSessions=[],formatWeight,initialTab='PRs',onlyTab=null,allowedTabs=null,onMeasurementMetricChange=null,onMeasurementsChanged=null}) {
  const [tab,setTab]=useState(onlyTab||initialTab)
  const activeTab=onlyTab||tab
  const [goals,setGoals]=useState([])
  const [measurements,setMeasurements]=useState([])
  const [planned,setPlanned]=useState([])
  const [tracking,setTracking]=useState([])
  const [newGoal,setNewGoal]=useState({label:'',goal_type:'Strength',target_value:'',unit:'lb',target_date:''})
  const [measurement,setMeasurement]=useState(()=>measurementDraft())
  const [measurementSaveStatus,setMeasurementSaveStatus]=useState('')
  const [editingMeasurementKey,setEditingMeasurementKey]=useState('')
  const [inlineMeasurementValue,setInlineMeasurementValue]=useState('')
  const [inlineMeasurementStatus,setInlineMeasurementStatus]=useState('')
  const measurementDraftLoadedRef=useRef('')
  const [message,setMessage]=useState('')

  const load=async()=>{
    if(!session?.user)return
    if(navigator.onLine===false){
      const cached=readOfflineState(session.user.id,'training-tools-data',null)
      if(cached){
        setGoals(cached.goals||[])
        setMeasurements(cached.measurements||[])
        setPlanned(cached.planned||[])
        setTracking(cached.tracking||[])
      }
      return
    }
    const [g,m,p,t]=await Promise.all([
      supabase.from('training_goals').select('*').eq('user_id',session.user.id).eq('status','active').order('updated_at',{ascending:false}),
      supabase.from('body_measurements').select('*').eq('user_id',session.user.id).order('measured_on',{ascending:false}).limit(100),
      supabase.from('planned_workouts').select('*').eq('user_id',session.user.id).order('scheduled_date',{ascending:false}).limit(500),
      supabase.from('user_program_tracking').select('*').eq('user_id',session.user.id).order('updated_at',{ascending:false}),
    ])
    if(g.error||m.error){setMessage((g.error||m.error).message);return}
    const goalRows=g.data||[]
    const measurementRows=m.data||[]
    const plannedRows=p.data||[]
    const trackingRows=t.data||[]
    setGoals(goalRows);setMeasurements(measurementRows);setPlanned(plannedRows);setTracking(trackingRows)
    writeOfflineState(session.user.id,'training-tools-data',{
      goals:goalRows,measurements:measurementRows,planned:plannedRows,tracking:trackingRows,
    })
    const draftDate=measurement.measured_on||today()
    if(measurementDraftLoadedRef.current!==draftDate){
      const existing=measurementRows.find(row=>row.measured_on===draftDate)
      setMeasurement(measurementDraft(existing,draftDate))
      measurementDraftLoadedRef.current=draftDate
    }
  }
  useEffect(()=>{load()},[session?.user?.id])

  const prs=useMemo(()=>buildPersonalRecords([...legacyHistory,...flexSessions]),[legacyHistory,flexSessions])

  const exerciseRows=useMemo(()=>{
    const map={}
    for(const row of flexSessions){
      for(const ex of row.workout?.exercises||[]){
        const key=String(ex.name||'').trim()
        if(!key)continue
        if(!map[key])map[key]={name:key,count:0,last:null,best:null}
        map[key].count++
        const completed=(ex.setProgress||[]).filter(set=>set.done===true&&Number(set.weight_edited?set.weight:(set.weight??ex.load))>0)
        const recent=completed.at(-1)
        const recentWeight=recent?Number(recent.weight_edited?recent.weight:(recent.weight??ex.load)):0
        const recentReps=recent?Number(recent.actual_reps??recent.actualReps??recent.reps):0
        const latestText=recentWeight>0&&recentReps>0?`${recentWeight} × ${recentReps}`:ex.result
        if(!map[key].last)map[key].last={result:latestText,date:row.completed_at||row.session_date}
        const parsed=recentWeight>0&&recentReps>0
          ?{weight:recentWeight,reps:recentReps,e1rm:recentWeight*(1+recentReps/30)}
          :parseResult(ex.result)
        if(parsed&&(!map[key].best||parsed.e1rm>map[key].best.e1rm))map[key].best={...parsed,date:row.completed_at||row.session_date}
      }
    }
    for(const row of legacyHistory.filter(x=>x.completed_at)){
      const key=row.lift
      if(!map[key])map[key]={name:key,count:0,last:null,best:null}
      map[key].count++
      const lastSet=(row.workout?.main||[]).filter(x=>x.weight&&x.actualReps).at(-1)
      if(lastSet&&!map[key].last)map[key].last={result:`${lastSet.weight} × ${lastSet.actualReps}`,date:row.completed_at}
    }
    for(const pr of prs){
      const key=Object.keys(map).find(name=>name.toLowerCase()===pr.name.toLowerCase())||pr.name
      if(!map[key])map[key]={name:pr.name,count:0,last:null,best:null}
      map[key].best={weight:pr.weight,reps:pr.reps,e1rm:pr.e1rm,date:pr.date}
      if(!map[key].last)map[key].last={result:`${pr.weight} × ${pr.reps}`,date:pr.date}
    }
    return Object.values(map).sort((a,b)=>b.count-a.count)
  },[legacyHistory,flexSessions,prs])

  const calendar=useMemo(()=>{
    const map={}
    for(const row of planned){ const d=row.scheduled_date; if(!map[d])map[d]={planned:0,completed:0}; map[d].planned++; if(row.status==='completed')map[d].completed++ }
    for(const row of flexSessions){ const d=String(row.session_date||row.completed_at).slice(0,10); if(!map[d])map[d]={planned:0,completed:0}; map[d].completed++ }
    for(const row of legacyHistory.filter(x=>x.completed_at)){ const d=String(row.completed_at).slice(0,10); if(!map[d])map[d]={planned:0,completed:0}; map[d].completed++ }
    return Object.entries(map).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,42)
  },[planned,flexSessions,legacyHistory])

  const adherence=useMemo(()=>{
    const scheduled=planned.filter(x=>new Date(x.scheduled_date)<=new Date()).length
    const completed=planned.filter(x=>x.status==='completed'&&new Date(x.scheduled_date)<=new Date()).length
    return {scheduled,completed,pct:scheduled?Math.round(completed/scheduled*100):null}
  },[planned])

  const addGoal=async e=>{
    e.preventDefault()
    if(!newGoal.label.trim())return
    const {error}=await supabase.from('training_goals').insert({...newGoal,user_id:session.user.id,target_value:newGoal.target_value===''?null:Number(newGoal.target_value),target_date:newGoal.target_date||null})
    if(error){setMessage(error.message);return}
    setNewGoal({label:'',goal_type:'Strength',target_value:'',unit:'lb',target_date:''});await load()
  }
  const completeGoal=async id=>{await supabase.from('training_goals').update({status:'completed',updated_at:new Date().toISOString()}).eq('id',id);await load()}
  const setMeasurementField=(key,value)=>{setMeasurementSaveStatus('');setMeasurement(v=>({...v,[key]:value}))}
  const chooseMeasurementDate=date=>{
    setMeasurementSaveStatus('')
    const existing=measurements.find(row=>row.measured_on===date)
    setMeasurement(measurementDraft(existing,date))
    measurementDraftLoadedRef.current=date
  }
  const saveMeasurement=async e=>{
    e.preventDefault()
    const date=measurement.measured_on||today()
    const numericKeys=[...circumferenceFields.map(([key])=>key),'body_fat']
    const changes={user_id:session.user.id,measured_on:date}
    for(const key of numericKeys){
      if(measurement[key]!==''&&measurement[key]!=null)changes[key]=Number(measurement[key])
    }
    if(String(measurement.note||'').trim())changes.note=measurement.note.trim()
    let existing=measurements.find(row=>row.measured_on===date)||null
    if(navigator.onLine!==false){
      const lookup=await supabase.from('body_measurements').select('*').eq('user_id',session.user.id).eq('measured_on',date).maybeSingle()
      if(!lookup.error)existing=lookup.data||existing
    }
    const payload=existing?{...existing,...changes}:{...changes}
    if(String(payload.id||'').startsWith('offline-'))delete payload.id
    setMeasurementSaveStatus('Saving…')
    const result=await upsertOfflineFirst(supabase,{
      userId:session.user.id,
      table:'body_measurements',
      payload,
      onConflict:'user_id,measured_on',
      dedupeKey:'measurement:'+session.user.id+':'+date,
      select:true,
      single:true,
    })
    if(result.error){setMeasurementSaveStatus('');setMessage(result.error.message);return}
    const saved=result.offline?{...payload,id:existing?.id||'offline-'+date}:result.data
    setMessage('')
    setMeasurement(measurementDraft(saved,date))
    measurementDraftLoadedRef.current=date
    setMeasurementSaveStatus(result.offline?'Saved offline':'Saved')
    if(result.offline){
      const nextRows=[...measurements.filter(row=>row.measured_on!==date),saved].sort((a,b)=>String(b.measured_on).localeCompare(String(a.measured_on)))
      setMeasurements(nextRows)
      writeOfflineState(session.user.id,'training-tools-data',{goals,measurements:nextRows,planned,tracking})
      const progressCached=readOfflineState(session.user.id,'progress-data',{})
      writeOfflineState(session.user.id,'progress-data',{...progressCached,measurements:[...nextRows].sort((a,b)=>String(a.measured_on).localeCompare(String(b.measured_on)))})
    }else await load()
    await onMeasurementsChanged?.()
  }

  const todayKey=today()
  const todayMeasurement=measurements.find(row=>row.measured_on===todayKey)||null
  const latestMeasurementFor=key=>{
    for(const row of measurements){
      const raw=measurementValue(row,key)
      if(raw!==null&&raw!==''&&Number.isFinite(Number(raw))&&Number(raw)>0){
        return {value:Number(raw),date:row.measured_on}
      }
    }
    return null
  }
  const todayMeasurementCount=editableMeasurementFields.filter(([key])=>{
    const raw=measurementValue(todayMeasurement,key)
    return raw!==null&&raw!==''&&Number(raw)>0
  }).length
  const startInlineMeasurement=key=>{
    const todayRaw=measurementValue(todayMeasurement,key)
    const prior=latestMeasurementFor(key)
    setEditingMeasurementKey(key)
    setInlineMeasurementValue(String(todayRaw??prior?.value??''))
    setInlineMeasurementStatus('')
    onMeasurementMetricChange?.(key)
  }
  const saveInlineMeasurement=async(key)=>{
    const value=Number(inlineMeasurementValue)
    if(!session?.user||!Number.isFinite(value)||value<=0){
      setInlineMeasurementStatus('Enter a valid value.')
      return
    }
    setInlineMeasurementStatus('Saving…')
    let existing=measurements.find(row=>row.measured_on===todayKey)||null
    if(navigator.onLine!==false){
      const lookup=await supabase.from('body_measurements').select('*').eq('user_id',session.user.id).eq('measured_on',todayKey).maybeSingle()
      if(!lookup.error)existing=lookup.data||existing
    }
    const payload={
      ...(existing||{}),
      user_id:session.user.id,
      measured_on:todayKey,
      [key]:value,
    }
    if(String(payload.id||'').startsWith('offline-'))delete payload.id
    const result=await upsertOfflineFirst(supabase,{
      userId:session.user.id,
      table:'body_measurements',
      payload,
      onConflict:'user_id,measured_on',
      dedupeKey:'measurement:'+session.user.id+':'+todayKey,
      select:true,
      single:true,
    })
    if(result.error){setInlineMeasurementStatus(result.error.message);return}
    const saved=result.offline?{...payload,id:existing?.id||'offline-'+todayKey}:result.data
    setMeasurement(measurementDraft(saved,todayKey))
    measurementDraftLoadedRef.current=todayKey
    setEditingMeasurementKey('')
    setInlineMeasurementValue('')
    setInlineMeasurementStatus(key)
    onMeasurementMetricChange?.(key)
    if(result.offline){
      const nextRows=[...measurements.filter(row=>row.measured_on!==todayKey),saved].sort((a,b)=>String(b.measured_on).localeCompare(String(a.measured_on)))
      setMeasurements(nextRows)
      writeOfflineState(session.user.id,'training-tools-data',{goals,measurements:nextRows,planned,tracking})
      const progressCached=readOfflineState(session.user.id,'progress-data',{})
      writeOfflineState(session.user.id,'progress-data',{...progressCached,measurements:[...nextRows].sort((a,b)=>String(a.measured_on).localeCompare(String(b.measured_on)))})
    }else await load()
    await onMeasurementsChanged?.()
  }

  const latest=measurements[0]
  const latestBodyMeasurement=measurements.find(row=>editableMeasurementFields.some(([key])=>Number(measurementValue(row,key)||0)>0))||null
  const summaryMeasurement=todayMeasurementCount?todayMeasurement:latestBodyMeasurement
  return <section className="progress-toolbox">
    {!onlyTab&&<div className="segmented toolbox-tabs">
      {['PRs','Exercises','Calendar','Goals','Measurements'].filter(x=>!allowedTabs||allowedTabs.includes(x)).map(x=><button key={x} className={tab===x?'active':''} onClick={()=>setTab(x)}>{x}</button>)}
    </div>}

    {activeTab==='PRs'&&<section className="simple-card">
      <div className="section-heading"><div><span className="card-label">PR BOARD</span><h3>Your best estimated sets</h3></div></div>
      <div className="pr-grid">{prs.slice(0,12).map(x=><div className="pr-card" key={x.name}><span>{x.name}</span><strong>{x.weight} × {x.reps}</strong><small>e1RM {formatWeight(x.e1rm)} lb</small></div>)}</div>
      {!prs.length&&<div className="empty-state">No PRs yet. Finish weighted sets and WorkSet will add them automatically.</div>}
    </section>}

    {activeTab==='Exercises'&&<section className="simple-card">
      <div className="section-heading"><div><span className="card-label">EXERCISE LIBRARY</span><h3>Everything you've trained</h3></div></div>
      <div className="exercise-library">{exerciseRows.map(x=><article key={x.name}><div><strong>{x.name}</strong><span>{x.count} logged session{x.count===1?'':'s'}</span></div><div><strong>{x.last?.result||'—'}</strong><span>{x.best?`Best e1RM ${formatWeight(x.best.e1rm)} lb`:'Latest result'}</span></div></article>)}</div>
      {!exerciseRows.length&&<div className="empty-state">No exercise history yet. Complete a workout and your exercise library will build itself.</div>}
    </section>}

    {activeTab==='Calendar'&&<section className="simple-card">
      <div className="section-heading"><div><span className="card-label">CALENDAR HISTORY</span><h3>Planned vs completed</h3></div><div className="adherence-score"><strong>{adherence.pct==null?'—':adherence.pct+'%'}</strong><span>adherence</span></div></div>
      <div className="calendar-history">{calendar.map(([date,v])=><div key={date}><strong>{new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}</strong><span>{v.completed} completed · {v.planned} planned</span></div>)}</div>
      {!calendar.length&&<div className="empty-state">No calendar history yet. Schedule or complete a workout to get started.</div>}
      {tracking.filter(x=>x.status==='tracking').map(x=><div className="adherence-program" key={x.id}><strong>{x.program_name}</strong><span>Run {x.run_number} · tracking</span></div>)}
    </section>}

    {activeTab==='Goals'&&<section className="simple-card">
      <div className="section-heading"><div><span className="card-label">GOALS</span><h3>Targets worth chasing</h3></div></div>
      <form className="goal-form" onSubmit={addGoal}>
        <input value={newGoal.label} onChange={e=>setNewGoal(v=>({...v,label:e.target.value}))} placeholder="Goal, e.g. 405 deadlift"/>
        <select value={newGoal.goal_type} onChange={e=>setNewGoal(v=>({...v,goal_type:e.target.value}))}><option>Strength</option><option>Bodyweight</option><option>Conditioning</option><option>Habit</option><option>Other</option></select>
        <input type="number" value={newGoal.target_value} onChange={e=>setNewGoal(v=>({...v,target_value:e.target.value}))} placeholder="Target"/>
        <input value={newGoal.unit} onChange={e=>setNewGoal(v=>({...v,unit:e.target.value}))} placeholder="Unit"/>
        <input type="date" value={newGoal.target_date} onChange={e=>setNewGoal(v=>({...v,target_date:e.target.value}))}/>
        <button className="primary-action">Add goal</button>
      </form>
      <div className="goal-list">{goals.map(g=>{
        const match=prs.find(p=>String(g.label||'').toLowerCase().includes(String(p.name||'').toLowerCase()))
        const current=match?.e1rm||null
        const pct=g.target_value&&current?Math.min(100,Math.round(current/Number(g.target_value)*100)):null
        return <div className="goal-row" key={g.id}>
          <div className="goal-main"><strong>{g.label}</strong><span>{g.target_value!=null?`${g.target_value} ${g.unit||''}`:g.goal_type}{g.target_date?` · target ${new Date(g.target_date+'T12:00:00').toLocaleDateString()}`:''}</span>{pct!=null&&<div className="goal-progress"><div style={{width:pct+'%'}}/><small>{pct}% · current e1RM {formatWeight(current)} lb</small></div>}</div>
          <button onClick={()=>completeGoal(g.id)}>Complete</button>
        </div>
      })}</div>
    </section>}

    {activeTab==='Measurements'&&<section className="measurement-workspace">
      <section className="simple-card">
        <div className="section-heading"><div><span className="card-label">BODY MEASUREMENTS</span><h3>{summaryMeasurement?('Latest · '+new Date(summaryMeasurement.measured_on+'T12:00:00').toLocaleDateString()):'Add a baseline'}</h3></div>{summaryMeasurement&&hasCompleteMeasurementSet(summaryMeasurement)&&<b className="measurement-total-badge">{totalInches(summaryMeasurement).toFixed(2)} in total</b>}</div>
        <div className={'measurement-today-state '+(todayMeasurementCount?'active':'')}>
          <strong>{todayMeasurementCount?("Today · "+todayMeasurementCount+" measurements saved"):'No measurements saved today'}</strong>
          <span>Tap a value to edit it.</span>
        </div>

        <div className="measurement-edit-grid">
          {editableMeasurementFields.map(([key,label,unit])=>{
            const todayRaw=measurementValue(todayMeasurement,key)
            const latestInfo=latestMeasurementFor(key)
            const shown=todayRaw??latestInfo?.value??null
            const isEditing=editingMeasurementKey===key
            const savedToday=todayRaw!==null&&todayRaw!==''&&Number(todayRaw)>0
            const context=savedToday
              ? ('Today · '+Number(todayRaw).toLocaleString(undefined,{maximumFractionDigits:2})+' '+unit)
              : latestInfo
                ? ('Last: '+Number(latestInfo.value).toLocaleString(undefined,{maximumFractionDigits:2})+' '+unit+' · '+new Date(latestInfo.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'}))
                : 'Tap to add'
            return <article className={'measurement-edit-card '+(isEditing?'editing':'')} key={key}>
              {isEditing?<form className="measurement-inline-form" onSubmit={e=>{e.preventDefault();saveInlineMeasurement(key)}}>
                <span className="measurement-inline-label">{label}</span>
                <div className="measurement-inline-row">
                  <div className="input-with-unit"><input aria-label={'Enter '+label+' in '+unit} autoFocus type="number" step={unit==='%'?'0.1':'0.01'} inputMode="decimal" value={inlineMeasurementValue} onChange={e=>{setInlineMeasurementValue(e.target.value);setInlineMeasurementStatus('')}}/><b>{unit}</b></div>
                  <button type="button" className="measurement-inline-icon cancel" aria-label={'Cancel '+label+' edit'} onClick={()=>{setEditingMeasurementKey('');setInlineMeasurementStatus('')}}>×</button>
                  <button type="submit" className="measurement-inline-icon save" aria-label={'Save '+label} disabled={inlineMeasurementStatus==='Saving…'}>{inlineMeasurementStatus==='Saving…'?'…':'✓'}</button>
                </div>
                <output className="measurement-entry-preview">{inlineMeasurementValue!==''?inlineMeasurementValue+' '+unit:'Enter '+label.toLowerCase()+' above'}</output>
                <small className={inlineMeasurementStatus&&inlineMeasurementStatus!=='Saving…'&&inlineMeasurementStatus!==key?'measurement-inline-error':'measurement-inline-context'}>
                  {inlineMeasurementStatus&&inlineMeasurementStatus!=='Saving…'&&inlineMeasurementStatus!==key?inlineMeasurementStatus:context}
                </small>
              </form>:<button type="button" className="measurement-edit-main" onClick={()=>startInlineMeasurement(key)}>
                <span>{label}</span>
                <strong>{shown!=null?(Number(shown).toLocaleString(undefined,{maximumFractionDigits:2})+' '+unit):'Add'}</strong>
                <small>{inlineMeasurementStatus===key?'✓ Saved today':context}</small>
              </button>}
            </article>
          })}
        </div>

        <details className="measurement-full-checkin">
          <summary><span><b>Full measurement check-in</b><small>Optional: update several body measurements at once</small></span></summary>
        <form className="measurement-form expanded-measurement-form" onSubmit={saveMeasurement}>
          <label className="measurement-date-field"><span>Date</span><input type="date" value={measurement.measured_on} onChange={e=>chooseMeasurementDate(e.target.value)}/></label>

          <p className="measurement-save-rule"><strong>Same date = same entry.</strong> Saving again updates only the fields you enter. Use the Bodyweight card above to log weight.</p>

          <fieldset className="measurement-group">
            <legend>Upper body</legend>
            <div className="measurement-field-grid">
              {[
                ['left_forearm','Left forearm'],['right_forearm','Right forearm'],['neck','Neck'],
                ['left_arm','Left arm'],['right_arm','Right arm'],['chest','Chest']
              ].map(([key,label])=><label key={key}><span>{label}</span><div className="input-with-unit"><input type="number" step="0.01" inputMode="decimal" value={measurement[key]} onChange={e=>setMeasurementField(key,e.target.value)}/><b>in</b></div></label>)}
            </div>
          </fieldset>

          <fieldset className="measurement-group">
            <legend>Midsection</legend>
            <div className="measurement-field-grid">
              {[['waist','Waist'],['hips','Hips']].map(([key,label])=><label key={key}><span>{label}</span><div className="input-with-unit"><input type="number" step="0.01" inputMode="decimal" value={measurement[key]} onChange={e=>setMeasurementField(key,e.target.value)}/><b>in</b></div></label>)}
            </div>
          </fieldset>

          <fieldset className="measurement-group">
            <legend>Legs</legend>
            <div className="measurement-field-grid">
              {[
                ['left_thigh','Left thigh'],['right_thigh','Right thigh'],
                ['left_calf','Left calf'],['right_calf','Right calf']
              ].map(([key,label])=><label key={key}><span>{label}</span><div className="input-with-unit"><input type="number" step="0.01" inputMode="decimal" value={measurement[key]} onChange={e=>setMeasurementField(key,e.target.value)}/><b>in</b></div></label>)}
            </div>
          </fieldset>

          <label><span>Body fat (optional)</span><div className="input-with-unit"><input type="number" step="0.1" inputMode="decimal" value={measurement.body_fat} onChange={e=>setMeasurementField('body_fat',e.target.value)}/><b>%</b></div></label>
          <label><span>Note</span><input value={measurement.note} onChange={e=>setMeasurementField('note',e.target.value)} placeholder="Optional note"/></label>

          <div className="measurement-total-preview">
            <span>Total inches</span>
            <strong>{hasCompleteMeasurementSet(measurement)?totalInches(measurement).toFixed(2):'—'}</strong>
            <small>{hasCompleteMeasurementSet(measurement)?'Forearms, neck, arms, waist, hips, thighs, calves and chest.':'Total inches appears after all circumference fields are filled.'}</small>
          </div>
          <button className="primary-action" disabled={measurementSaveStatus==='Saving…'}>{measurementSaveStatus==='Saving…'?'Saving…':measurementSaveStatus==='Saved'||measurementSaveStatus==='Saved offline'?`✓ Saved for ${new Date(measurement.measured_on+'T12:00:00').toLocaleDateString()}`:'Save measurements'}</button>
          {(measurementSaveStatus==='Saved'||measurementSaveStatus==='Saved offline')&&<div className="measurement-save-success">{measurementSaveStatus==='Saved offline'?'Saved on this device. It will sync when you are online.':'Saved values stay loaded so you can see or update this date.'}</div>}
        </form>
        </details>
      </section>

      <section className="simple-card">
        <div className="section-heading"><div><span className="card-label">MEASUREMENT HISTORY</span><h3>Your measurement log</h3></div></div>
        <div className="measurement-history-list">
          {measurements.map(row=><details className="measurement-history-row" key={row.id}>
            <summary>
              <div><strong>{new Date(row.measured_on+'T12:00:00').toLocaleDateString()}</strong><span>{row.bodyweight!=null?row.bodyweight+' lb':'No weight'}</span></div>
              <div><strong>{hasCompleteMeasurementSet(row)?totalInches(row).toFixed(2)+' in':'—'}</strong><span>Total inches</span></div>
            </summary>
            <div className="measurement-history-detail">
              {circumferenceFields.map(([key,label])=>{
                let value=row[key]
                if(value==null&&key==='left_arm')value=row.arm
                if(value==null&&key==='right_arm')value=row.arm
                if(value==null&&key==='left_thigh')value=row.thigh
                if(value==null&&key==='right_thigh')value=row.thigh
                return <div key={key}><span>{label}</span><strong>{value!=null?value+' in':'—'}</strong></div>
              })}
              {row.body_fat!=null&&<div><span>Body fat</span><strong>{row.body_fat}%</strong></div>}
              {row.note&&<p>{row.note}</p>}
            </div>
          </details>)}
          {!measurements.length&&<div className="empty-state">No measurements saved yet.</div>}
        </div>
      </section>
    </section>}

    {message&&<div className="status-message">{message}</div>}
  </section>
}

export function WorkoutTemplates({session}) {
  const [templates,setTemplates]=useState([])
  const [name,setName]=useState('')
  const [body,setBody]=useState('')
  const [scheduleDate,setScheduleDate]=useState(today())
  const [message,setMessage]=useState('')

  const load=async()=>{
    if(!session?.user)return
    const {data,error}=await supabase.from('workout_templates').select('*').eq('user_id',session.user.id).order('updated_at',{ascending:false})
    if(error){setMessage(error.message);return}
    setTemplates(data||[])
  }
  useEffect(()=>{load()},[session?.user?.id])

  const create=async e=>{
    e.preventDefault()
    const lines=body.split('\n').map(x=>x.trim()).filter(Boolean)
    if(!name.trim()||!lines.length)return
    const workout={version:2,type:'flexible',template:true,exercises:lines.map((line,i)=>({id:`e${i+1}`,name:line,prescription:'Log as performed',note:'',result:'',done:false})),sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:''}
    const {error}=await supabase.from('workout_templates').insert({user_id:session.user.id,name:name.trim(),workout})
    if(error){setMessage(error.message);return}
    setName('');setBody('');await load()
  }
  const schedule=async t=>{
    const {error}=await supabase.from('planned_workouts').insert({user_id:session.user.id,scheduled_date:scheduleDate,title:t.name,source_program_name:'Template',source_day:t.name,workout:t.workout,status:'planned'})
    setMessage(error?error.message:`${t.name} scheduled for ${scheduleDate}.`)
  }
  const remove=async id=>{await supabase.from('workout_templates').delete().eq('id',id);await load()}

  return <section className="simple-card">
    <div className="section-heading"><div><span className="card-label">WORKOUT TEMPLATES</span><h3>Reusable workouts</h3></div></div>
    <form className="template-form" onSubmit={create}>
      <input value={name} onChange={e=>setName(e.target.value)} placeholder="Template name"/>
      <textarea value={body} onChange={e=>setBody(e.target.value)} placeholder={"One exercise per line\nBench Press\nDB Row\nTriceps"}/>
      <button className="primary-action">Save template</button>
    </form>
    <label className="template-date">Schedule date<input type="date" value={scheduleDate} onChange={e=>setScheduleDate(e.target.value)}/></label>
    <div className="template-list">{templates.map(t=><div key={t.id}><div><strong>{t.name}</strong><span>{t.workout?.exercises?.length||0} exercises</span></div><div><button onClick={()=>schedule(t)}>Schedule</button><button className="danger-lite" onClick={()=>remove(t.id)}>Delete</button></div></div>)}</div>
    {message&&<div className="status-message">{message}</div>}
  </section>
}
