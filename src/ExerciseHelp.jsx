import {useEffect,useRef,useState} from 'react'
import {installExerciseHelpHistory} from './exerciseHelpNavigation.js'
import {DialogPortal} from './worksetDialogs'
import {getExerciseHelp,exerciseHelpChoices,exerciseHelpInstructionKind} from './exerciseHelpCatalog.js'
import ExerciseMovementArt from './ExerciseMovementArt.jsx'
import {EXPERIENCE,EXPLANATIONS,COACHING,readExercisePreferences,writeExercisePreferences,claimWelcomePulse,highlightExerciseHelp} from './exerciseHelpPreferences.js'
import './exerciseHelp.css'
const eventName='workset:exercise-help-changed'
const storage=()=>{try{return window.localStorage}catch{return null}}
const read=id=>readExercisePreferences(id,storage())
function save(id,value){
 if(!writeExercisePreferences(id,value,storage()))return false
 window.dispatchEvent(new Event(eventName));return true
}
function useExercisePreferences(id){
 const [prefs,setPrefs]=useState(()=>read(id))
 useEffect(()=>{
  const refresh=()=>setPrefs(read(id))
  refresh()
  window.addEventListener(eventName,refresh);window.addEventListener('storage',refresh)
  return()=>{window.removeEventListener(eventName,refresh);window.removeEventListener('storage',refresh)}
 },[id])
 return prefs
}
const questions=[
 {key:'experience',heading:'How experienced are you?',description:'This changes only the guidance you see, never your weights or program.',options:EXPERIENCE},
 {key:'explanations',heading:'Would you like exercise explanations?',description:'The question mark remains available even if you choose No.',options:EXPLANATIONS},
 {key:'coaching',heading:'How much coaching detail do you prefer?',description:'Choose concise movement cues or additional technique information.',options:COACHING}
]
export function ExerciseHelpSettings({userId}){
 const prefs=useExercisePreferences(userId)
 const [error,setError]=useState('')
 return <div className="exercise-help-settings" aria-label="Exercise help preferences">
  <h4>Exercise help &amp; experience</h4>
  <p>Change anytime. These preferences are saved for your account on this device. Exercise help is always available; guidance never changes program rules.</p>
  {questions.map(q=><label key={q.key}>{q.heading}<select aria-label={q.heading} value={prefs[q.key]} onChange={e=>{if(save(userId,{...prefs,[q.key]:e.target.value}))setError('');else setError('Could not save preferences on this device.')}}>{q.options.map(x=><option key={x}>{x}</option>)}</select></label>)}
  {error&&<p role="alert">{error}</p>}
 </div>
}
export function WelcomeGuidanceQuestions({userId,onDone,onSkip}){
 const [draft,setDraft]=useState(()=>read(userId))
 const [step,setStep]=useState(0),[pulse,setPulse]=useState(false),[error,setError]=useState('')
 const q=questions[step]
 const next=()=>{
  if(step===2){if(save(userId,draft))onDone();else setError('Could not save preferences. Try again, or skip.');return}
  if(step===1)setPulse(claimWelcomePulse(userId,draft,storage()))
  else setPulse(false)
  setStep(n=>n+1)
 }
 return <div className="welcome-guidance-questions">
  <div className="welcome-tour-top"><span>OPTIONAL GUIDANCE · {step+1} OF 3</span><button type="button" className="welcome-tour-skip" onClick={onSkip}>Skip setup</button></div>
  <h3>{q.heading}</h3><p>{q.description}</p>
  <fieldset className="exercise-help-options"><legend className="sr-only">{q.heading}</legend>{q.options.map(value=><label key={value}><input type="radio" name={'guidance-'+q.key} checked={draft[q.key]===value} onChange={()=>setDraft(v=>({...v,[q.key]:value}))}/><span>{value}</span></label>)}</fieldset>
  {step===2&&<div className="exercise-help-welcome-example"><span><b>Deadlift</b><small>Exercise help is always here</small></span><span className={'exercise-help-icon '+(highlightExerciseHelp(draft)?'guidance-highlight ':'')+(pulse?'welcome-pulse':'')} aria-hidden="true">?</span></div>}
  {error&&<p role="alert">{error}</p>}
  <div className="welcome-tour-actions"><button type="button" className="secondary-action" onClick={()=>{setPulse(false);step?setStep(n=>n-1):onSkip()}}>Back</button><button type="button" className="primary-action" onClick={next}>{step===2?'Save preferences':'Next'}</button></div>
 </div>
}
export default function ExerciseHelp({userId,name,alternatives=[],prescription=''}){
 const prefs=useExercisePreferences(userId)
 const [open,setOpen]=useState(false),[view,setView]=useState('menu'),[choice,setChoice]=useState('')
 const guide=getExerciseHelp(choice||name)
 const options=exerciseHelpChoices(name)
 const instructionKind=exerciseHelpInstructionKind(name)
 const navigationRef=useRef(null),viewRef=useRef({view,choice,returnView:'menu'})
 const [returnView,setReturnView]=useState('menu')
 viewRef.current={view,choice,returnView}
 const reset=()=>{setOpen(false);setView('menu');setChoice('');setReturnView('menu')}
 const goUp=()=>{
  const current=viewRef.current
  if(current.view==='menu')return false
  const target=current.view==='demo'&&current.returnView==='alternatives'?'alternatives':'menu'
  setChoice('');setReturnView('menu');setView(target)
  viewRef.current={view:target,choice:'',returnView:'menu'}
  return true
 }
 useEffect(()=>{
  if(!open)return
  let navigation
  try{navigation=installExerciseHelpHistory(window,{onBack:goUp,onClose:reset});navigationRef.current=navigation}catch{}
  return()=>{navigation?.dispose();navigationRef.current=null}
 },[open])
 const close=()=>{if(navigationRef.current)navigationRef.current.close();else reset()}
 const back=()=>{if(!goUp())close()}
 // Existing program suggestions remain visible, but are explicitly suggestions.
 const alternativesList=[...new Set([...(guide?.alternatives||[]),...(Array.isArray(alternatives)?alternatives.filter(x=>typeof x==='string'):[]),...options])].filter(x=>x.toLowerCase()!==String(choice||name).toLowerCase()&&x.toLowerCase()!==guide?.title.toLowerCase()&&(!guide||getExerciseHelp(x)?.id!==guide.id))
 const more=prefs.coaching==='More guidance'
 return <span className="exercise-help-root" onClick={e=>e.stopPropagation()}>
  <button type="button" className={'exercise-help-icon '+(highlightExerciseHelp(prefs)?'guidance-highlight':'')} aria-label={'Exercise help for '+name} aria-haspopup="dialog" onClick={()=>{setView('menu');setChoice('');setReturnView('menu');setOpen(true)}}>?</button>
  {open&&<DialogPortal label={'Exercise help: '+name} role="dialog" onDismiss={close} onBack={back}>
   <div className="exercise-help-panel">
    <header><div><span className="card-label">EXERCISE HELP</span><h3>{name}</h3></div><button type="button" className="exercise-help-close" aria-label="Close exercise help" onClick={close}>×</button></header>
    {view==='menu'?<div className="exercise-help-menu">
     {[['about','About this exercise','Purpose, muscles worked and technique cues.','ⓘ'],['demo','Show me how','Illustrated movement guide.','↗'],['alternatives','Alternatives','Find a suitable replacement exercise.','⇄']].map(([key,title,description,icon])=><button type="button" key={key} onClick={()=>setView(key)}><span aria-hidden="true">{icon}</span><span><strong>{title}</strong><small>{description}</small></span><b aria-hidden="true">›</b></button>)}
    </div>:<>
     <button type="button" className="exercise-help-back" onClick={back}>{view==='demo'&&returnView==='alternatives'?'‹ Alternatives':'‹ Exercise help'}</button>
     {options.length>0&&view!=='alternatives'&&<div className="exercise-help-choices"><p>Choose the movement you are performing:</p>{options.map(x=><button type="button" key={x} aria-pressed={choice===x} onClick={()=>setChoice(x)}>{x}</button>)}</div>}
     {view==='about'&&guide&&<><h4>{guide.title}</h4><p>{guide.about}</p><p><strong>Muscles worked:</strong> {guide.muscles}</p><h4>Technique cues</h4><ol>{guide.steps.map(s=><li key={s}>{s}</li>)}</ol><details open={more||undefined}><summary>Common mistakes</summary><ul>{guide.mistakes.map(s=><li key={s}>{s}</li>)}</ul></details></>}
     {view==='demo'&&guide&&<><ExerciseMovementArt diagram={guide.diagram} title={guide.title}/><ol>{guide.steps.map(s=><li key={s}>{s}</li>)}</ol><p className="helper-text">Schematic base movement. Equipment, grip, load and range can vary. Start light, use appropriate safeties and seek qualified coaching for unfamiliar movements.</p></>}
     {(view==='demo'||view==='about')&&typeof prescription==='string'&&prescription.trim()&&<div className="exercise-help-program-instructions"><h4>Program instructions</h4><p style={{whiteSpace:'pre-wrap'}}>{prescription}</p></div>}
     {(view==='demo'||view==='about')&&!guide&&<p role="status">{options.length&&!choice?'Choose one of the movements above.':instructionKind?'This entry describes a workout instruction or group of movements, not one individual exercise. Follow the program instructions below or in the workout.':'An exact illustrated guide is not available for this exercise yet. Follow the program’s written instructions or ask a qualified coach; a different movement will not be substituted.'}</p>}
     {view==='alternatives'&&<><h4>Alternative movements</h4>{alternativesList.length?<ul className="exercise-help-alternatives">{alternativesList.map(x=><li key={x}><span>{x}</span>{getExerciseHelp(x)&&<button type="button" onClick={()=>{setChoice(x);setReturnView('alternatives');setView('demo')}}>Show how</button>}</li>)}</ul>:<p>No verified alternative listed for this movement yet.</p>}<p className="helper-text">Suggestions only. Choose equipment you have and adjust loads with your program or coach. Nothing here replaces an exercise or changes prescribed sets or weights.</p></>}
    </>}
   </div>
  </DialogPortal>}
 </span>
}
