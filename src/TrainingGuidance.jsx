import {useEffect,useRef,useState} from 'react'
import {durableRead,durableWrite} from './durableStore.js'
import {supabase} from './supabase'
import {DialogPortal} from './worksetDialogs'
import {DIFFICULTIES,GUIDANCE_DEFAULTS,guidancePreferences,guidanceKey,ratingKey,validRatings,workoutFeelSummary,progressionSuggestions,recommendPrograms,exerciseGuide} from './trainingGuidance.js'
const eventName='workset:guidance-changed'
const readLocal=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
const writeLocal=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
const announce=()=>window.dispatchEvent(new Event(eventName))
function usePreferences(owner){
 const [prefs,setPrefs]=useState(()=>guidancePreferences(owner?readLocal(guidanceKey(owner),null):null))
 useEffect(()=>{
  const update=()=>setPrefs(guidancePreferences(owner?readLocal(guidanceKey(owner),null):null))
  update();window.addEventListener(eventName,update);window.addEventListener('storage',update)
  return()=>{window.removeEventListener(eventName,update);window.removeEventListener('storage',update)}
 },[owner])
 return prefs
}
const loadRatings=async owner=>{
 if(!owner)return {}
 const key=ratingKey(owner),local=validRatings(readLocal(key,{})),durable=validRatings(await durableRead(key))
 const result={...durable}
 for(const [id,row] of Object.entries(local))if(!result[id]||row.recordedAt>=result[id].recordedAt)result[id]=row
 return result
}
const writes=new Map()
function saveRating(owner,id,feeling){
 const key=ratingKey(owner)
 const prior=writes.get(key)||Promise.resolve()
 const work=prior.catch(()=>{}).then(async()=>{
  if(!owner||!id||!DIFFICULTIES.includes(feeling))throw Error('Invalid feedback.')
  const rows=await loadRatings(owner)
  rows[id]={feeling,recordedAt:new Date().toISOString()}
  const durable=await durableWrite(key,rows)
  const local=writeLocal(key,rows)
  if(!durable&&!local)throw Error('Feedback could not be saved on this device.')
  announce()
  return rows
 })
 writes.set(key,work);work.finally(()=>{if(writes.get(key)===work)writes.delete(key)}).catch(()=>{})
 return work
}
function useRatings(owner){
 const [ratings,setRatings]=useState({})
 useEffect(()=>{
  let live=true,revision=0
  setRatings({})
  const update=async()=>{const seq=++revision;const rows=await loadRatings(owner);if(live&&seq===revision)setRatings(rows)}
  update();window.addEventListener(eventName,update);window.addEventListener('storage',update)
  return()=>{live=false;window.removeEventListener(eventName,update);window.removeEventListener('storage',update)}
 },[owner])
 return ratings
}
export function GuidanceSettings({userId}){
 const prefs=usePreferences(userId)
 const [error,setError]=useState('')
 const labels={feedback:'Workout difficulty feedback',progression:'Training progression suggestions',programs:'Program recommendations',exercises:'Exercise demonstrations'}
 const descriptions={feedback:'Optional after-workout rating. Skipping never affects your workout.',progression:'Review repeated logged performance. Never changes prescribed weights.',programs:'Explore programs based on your goals and completed programs.',exercises:'Show a technique guide link on supported exercises.'}
 return <section className="me-inner-card guidance-settings" aria-label="Training guidance"><h4>Optional training guidance</h4><p>Settings and difficulty ratings are saved for this account on this device. No changes to programs or training maxes.</p>
 {Object.keys(GUIDANCE_DEFAULTS).map(key=><label className="settings-row" key={key}><div><strong>{labels[key]}</strong><span>{descriptions[key]}</span></div><input type="checkbox" checked={prefs[key]} onChange={e=>{if(!writeLocal(guidanceKey(userId),{...prefs,[key]:e.target.checked})){setError('Could not save preferences.');return}setError('');announce()}}/></label>)}
 {error&&<p role="alert">{error}</p>}</section>
}
export function WorkoutFeeling({userId,sessionId,history=false}){
 const prefs=usePreferences(userId),ratings=useRatings(userId)
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('')
 const lock=useRef(false)
 if(!prefs.feedback||!userId||!sessionId)return null
 const chosen=ratings[sessionId]?.feeling
 const save=async feeling=>{
  if(lock.current)return
  lock.current=true;setBusy(true);setStatus('')
  try{await saveRating(userId,sessionId,feeling);setStatus('Feedback saved on this device.')}catch{setStatus('Feedback not saved. You can still finish reviewing your workout.')}
  finally{lock.current=false;setBusy(false)}
 }
 return <section className="completion-review-section guidance-section" aria-label="Workout difficulty feedback"><h3>{history?'How did this workout feel?':"How did today's workout feel?"}</h3><p className="helper-text">Optional · saved on this device</p><div className="guidance-feelings">{DIFFICULTIES.map(f=><button type="button" key={f} className={chosen===f?'selected':''} aria-pressed={chosen===f} disabled={busy} onClick={()=>save(f)}>{f}</button>)}</div>{status&&<p role="status">{status}</p>}</section>
}
export function WorkoutFeelingHistory({userId,sessionId}){
 const prefs=usePreferences(userId),ratings=useRatings(userId)
 const feeling=ratings[sessionId]?.feeling
 if(!prefs.feedback)return feeling?<p className="history-note">Workout felt: <strong>{feeling}</strong> · saved on this device</p>:null
 return <details className="guidance-history"><summary>{feeling?'Workout felt: '+feeling:'Add workout difficulty feedback'}</summary><WorkoutFeeling userId={userId} sessionId={sessionId} history/></details>
}
export function GuidanceProgress({userId,rows,onOpenWorkout}){
 const prefs=usePreferences(userId),ratings=useRatings(userId)
 const summary=workoutFeelSummary(rows,ratings,userId)
 const suggestions=prefs.progression?progressionSuggestions(rows,ratings,userId):[]
 if(!summary.total&&!suggestions.length)return null
 return <details className="simple-card guidance-section"><summary>Workout feedback &amp; optional guidance</summary>
 {summary.total>0&&<><h3>Workout difficulty</h3><p className="helper-text">{summary.total} rated workouts in loaded history · this device</p><div className="guidance-feelings">{DIFFICULTIES.map(f=><div key={f}>{f}<strong>{summary.counts[f]}</strong></div>)}</div></>}
 {suggestions.length>0&&<><h3>Training recommendations</h3>{suggestions.map(s=><div className="guidance-recommendation" key={s.name}><strong>{s.name}</strong><p>Three recent rated workouts recorded {s.weight} lb × {s.reps}, with Easy or About right feedback. Review whether your current target still suits your goals. Follow your existing program rules.</p><button type="button" className="secondary-action" onClick={()=>onOpenWorkout(s.historyId)}>View workout history</button></div>)}</>}
 </details>
}
export function ProgramSuggestions({userId,catalog,tracking,onPreview}){
 const prefs=usePreferences(userId)
 const [goals,setGoals]=useState([])
 const [goalStatus,setGoalStatus]=useState('idle')
 useEffect(()=>{
  let live=true,revision=0;setGoals([]);setGoalStatus('idle')
  if(!prefs.programs||!userId)return
  const refresh=async()=>{
   const seq=++revision
   if(navigator.onLine===false){setGoalStatus('offline');return}
   setGoalStatus('loading')
   try{const {data,error}=await supabase.from('training_goals').select('user_id,goal_type,status').eq('user_id',userId).eq('status','active');if(live&&seq===revision){if(!error)setGoals(data||[]);setGoalStatus(error?'error':'ready')}}catch{if(live&&seq===revision)setGoalStatus('error')}
  }
  refresh();window.addEventListener('online',refresh)
  return()=>{live=false;window.removeEventListener('online',refresh)}
 },[userId,prefs.programs])
 if(!prefs.programs)return null
 const recs=recommendPrograms(catalog,tracking,goals,userId)
 return <details className="simple-card guidance-section"><summary>Suggested programs</summary><p className="helper-text">Optional ideas based on existing goals and past completed programs. Active programs stay unchanged.</p>{!recs.length&&<p className="helper-text" role="status">{goalStatus==='loading'?'Checking your existing goals…':goalStatus==='offline'||goalStatus==='error'?'Goal-based suggestions are unavailable right now. You can still browse the library.':'Suggestions appear when your saved goals or completed programs match an available program.'}</p>}{recs.map(({program,reasons})=><div className="guidance-recommendation" key={program.key}><strong>{program.name}</strong><p>{reasons.join(' · ')}</p><button type="button" className="secondary-action" onClick={()=>onPreview(program.key)}>Preview {program.name}</button></div>)}</details>
}
export function ExerciseGuide({userId,name}){
 const prefs=usePreferences(userId)
 const [open,setOpen]=useState(false)
 const guide=exerciseGuide(name)
 if(!prefs.exercises||!guide)return null
 return <><button type="button" className="movement-alt-button" onClick={()=>setOpen(true)} aria-haspopup="dialog">Technique</button>{open&&<DialogPortal label={guide.title+' guide'} onDismiss={()=>setOpen(false)}><h3>{guide.title}</h3><p>Optional technique reference. Use a load and range you can control.</p><ul>{guide.cues.map(c=><li key={c}>{c}</li>)}</ul><a className="guidance-demo-link" href={guide.url} target="_blank" rel="noopener noreferrer">View illustrated demonstration (ACE)</a><p className="helper-text">Opens an external page; no workout data is sent.</p><button type="button" className="secondary-action" onClick={()=>setOpen(false)}>Back to workout</button></DialogPortal>}</>
}
