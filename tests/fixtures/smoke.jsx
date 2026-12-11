import ExerciseHelp,{ExerciseHelpSettings,WelcomeGuidanceQuestions} from '../../src/ExerciseHelp.jsx'
import ExerciseMovementArt from '../../src/ExerciseMovementArt.jsx'
import {EXERCISE_HELP} from '../../src/exerciseHelpCatalog.js'
import WorkoutSetTile from '../../src/WorkoutSetTile.jsx'
import ExerciseFeedback from '../../src/ExerciseFeedback.jsx'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {DialogPortal} from '../../src/worksetDialogs.jsx'
import PocketMode from '../../src/PocketMode.jsx'
import SmartProgramBuilder from '../../src/SmartProgramBuilder.jsx'
import '../../src/styles.css'

function FeedbackFixture(){
 const [values,setValues]=useState([{},{}])
 return <section aria-label="Exercise feedback fixture">{['Deadlift','Press'].map((name,i)=><article key={name} className={'flex-exercise exercise-accent-'+(i?'b':'a')}><h2>{name}</h2><ExerciseFeedback name={name} value={values[i]} onChange={patch=>setValues(v=>v.map((x,j)=>j===i?{...x,...patch}:x))}/></article>)}</section>
}
function TileFixture(){
 const [deleted,setDeleted]=useState([]),[selected,setSelected]=useState(null)
 return <main style={{padding:12}}><section className="flex-exercise"><div className="set-progress-grid compact flexible-set-progress">{Array.from({length:6},(_,i)=>i).filter(i=>!deleted.includes(i)).map(i=><WorkoutSetTile key={i} label={i===5?'Extra set':'Set '+(i+1)} description={i===5?'12–15 reps · 135 lb':'10 reps · 180 lb'} status={i===0?'done':i===1?'skipped':'pending'} current={selected===i} onSelect={()=>setSelected(i)} onDelete={()=>setDeleted(v=>[...v,i])} deleteLabel={'Delete set '+(i+1)}/>)}</div></section></main>
}
function BuilderModalFixture(){
 const [open,setOpen]=useState(true)
 return <main><div style={{height:'150vh'}}/>{open&&<div className="same-day-sheet-backdrop smart-builder-backdrop"><section className="smart-builder-overlay" role="dialog" aria-label="Free workout builder"><SmartProgramBuilder single session={{user:{id:'00000000-0000-4000-8000-000000000001'}}} onClose={()=>setOpen(false)} onManual={()=>setOpen(false)} onStart={async()=>{setOpen(false);return true}}/></section></div>}</main>
}
function ExerciseHelpFixture(){
 const [setup,setSetup]=useState(false),[clicks,setClicks]=useState(0),[exitRequests,setExitRequests]=useState(0)
 useEffect(()=>{
  if(!new URLSearchParams(location.search).has('workoutBack'))return
  history.replaceState({worksetApp:true,tab:'today'},'',location.href)
  history.pushState({worksetApp:true,tab:'today',worksetWorkout:true,workoutId:'fixture'},'',location.href)
  const pop=e=>{if(!e.state?.worksetWorkout)setExitRequests(v=>v+1)}
  window.addEventListener('popstate',pop)
  return()=>window.removeEventListener('popstate',pop)
 },[])
 return <main style={{padding:12}}><span>Workout exit requests: {exitRequests}</span><ExerciseHelpSettings userId="help-fixture"/><button type="button" onClick={()=>setSetup(true)}>Open optional setup</button>
  {setup&&<DialogPortal label="Guidance setup" onDismiss={()=>setSetup(false)}><WelcomeGuidanceQuestions userId="help-fixture" onDone={()=>setSetup(false)} onSkip={()=>setSetup(false)}/></DialogPortal>}
  <article onClick={()=>setClicks(n=>n+1)}><h3>Deadlift <ExerciseHelp userId="help-fixture" name="Deadlift"/></h3><span>Workout changes: {clicks}</span></article>
  <h3>Unknown <ExerciseHelp userId="help-fixture" name="Unknown machine variant" prescription="3 sets of 8 controlled repetitions"/></h3>
  <h3>Leg Press <ExerciseHelp userId="help-fixture" name="Leg Press"/></h3>
 </main>
}
function TestFixture(){
  const [confirming,setConfirming]=useState(false)
  const [pocket,setPocket]=useState(false)
  const [templateRemoved,setTemplateRemoved]=useState(false)
  const [generated,setGenerated]=useState('')
  if(new URLSearchParams(window.location.search).has('exerciseGallery'))return <main aria-label="Exercise illustration review gallery" style={{padding:12,maxWidth:700,margin:'auto'}}>{EXERCISE_HELP.map(g=><ExerciseMovementArt key={g.id} diagram={g.diagram} title={g.title}/>)}</main>
  if(new URLSearchParams(window.location.search).has('exerciseHelp'))return <ExerciseHelpFixture/>
  if(new URLSearchParams(window.location.search).has('setTiles'))return <TileFixture/>
  if(new URLSearchParams(window.location.search).has('builderModal'))return <BuilderModalFixture/>
  if(new URLSearchParams(window.location.search).has('exerciseFeedback'))return <FeedbackFixture/>
  return <>
    <main style={{minHeight:'150vh',padding:20}}>
      <h1>WorkSet mobile test fixture</h1>
      <div style={{height:'105vh'}} aria-hidden="true"/>
      <button type="button" onClick={()=>setConfirming(true)}>Delete workout</button>
      <button type="button" onClick={()=>setPocket(true)}>Open Pocket Mode</button>
      <button type="button" className="danger-lite" onClick={()=>setTemplateRemoved(true)}>Remove template</button>
      {templateRemoved&&<span role="status">Template removal action reached</span>}
      {new URLSearchParams(window.location.search).has('planBuilder')&&<SmartProgramBuilder session={{user:{id:'00000000-0000-4000-8000-000000000001'}}}/>}
      {new URLSearchParams(window.location.search).has('builder')&&<SmartProgramBuilder session={{user:{id:'00000000-0000-4000-8000-000000000001'}}} single onStart={async day=>{setGenerated(day.title);return true}}/>}
      {generated&&<span role="status">Started {generated}</span>}
    </main>
    {confirming&&<DialogPortal label="Delete this workout?" onDismiss={()=>setConfirming(false)}>
      <h3>Delete this workout?</h3>
      <p>Only this workout will be removed.</p>
      <div className="workset-dialog-actions">
        <button type="button" className="secondary-action" onClick={()=>setConfirming(false)}>Keep workout</button>
        <button type="button" className="danger-action" onClick={()=>setConfirming(false)}>Delete workout permanently</button>
      </div>
    </DialogPortal>}
    {pocket&&<PocketMode activity="walk" elapsed="12:34" distance="0.85 mi" gps="GPS recording" wakeStatus="active" onUnlock={()=>setPocket(false)}/>}
  </>
}
createRoot(document.getElementById('root')).render(<TestFixture/>)
