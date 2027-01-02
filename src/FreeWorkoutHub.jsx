import {useEffect,useRef,useState} from 'react'
import {WHITEBOARD_WORKOUTS,WORKOUT_TYPES,dailyWorkout,filterWorkouts,pickRandomWorkout,randomWorkoutState,utcDay} from './whiteboardWorkouts.js'
import './freeWorkoutHub.css'

const emptyFilters={query:'',equipment:'',duration:'',difficulty:'',mode:'',type:''}
const equipment=[...new Set(WHITEBOARD_WORKOUTS.flatMap(w=>w.equipment))].sort()
const durationLabel=w=>w.id==='wb-369'?'15–16 min':w.minutes==null?'Open duration':w.minutes+' min'
function Tags({workout:w}){
 return <div className="free-hub-tags"><span>{w.type[0]}</span><span>{w.equipment.length===1?w.equipment[0]:'Mixed equipment'}</span><span>{durationLabel(w)}</span></div>
}
export default function FreeWorkoutHub({userId,route,busyRef,onBack,onNavigate,onGenerate,onBuild,onManualBuild,onImport,onPublic,onStart}){
 const view=route.view
 const selected=WHITEBOARD_WORKOUTS.find(w=>w.id===route.workoutId)
 const [filters,setFilters]=useState(emptyFilters),[day,setDay]=useState(()=>utcDay()),[remaining,setRemaining]=useState(null),[randomIds,setRandomIds]=useState([])
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[scale,setScale]=useState('Rx')
 const lock=useRef(false),heading=useRef(null)
 const refresh=()=>{try{const state=randomWorkoutState(localStorage,userId);setRemaining(state.remaining);setRandomIds(state.ids)}catch{setRemaining(0);setRandomIds([])}}
 useEffect(()=>{refresh();const tick=()=>{setDay(utcDay());refresh()};const timer=setInterval(tick,30000);window.addEventListener('storage',tick);return()=>{clearInterval(timer);window.removeEventListener('storage',tick)}},[userId])
 useEffect(()=>{heading.current?.focus({preventScroll:true});const modal=heading.current?.closest('.smart-builder-overlay');if(modal)modal.scrollTop=0},[view,selected?.id])
 const wod=dailyWorkout(new Date(day+'T00:00:00Z'))
 const open=(w,from)=>{setScale('Rx');setMessage('');onNavigate('detail',{workoutId:w.id,origin:from})}
 const back=()=>{if(!busy){setMessage('');onBack()}}
 useEffect(()=>{setMessage('');setScale('Rx')},[view,selected?.id])
 useEffect(()=>{if(busyRef)busyRef.current=busy;return()=>{if(busyRef)busyRef.current=false}},[busyRef,busy])
 const random=()=>{
  try{const w=pickRandomWorkout(localStorage,userId);refresh();if(w)open(w,'home');else setMessage('Daily random limit reached. Browse workouts anytime.')}
  catch{setRemaining(0);setMessage('Random selection unavailable because this device cannot save its daily limit. Browse workouts instead.')}
 }
 const start=async()=>{
  if(lock.current||!selected)return
  lock.current=true;setBusy(true);setMessage('')
  try{const ok=await onStart({title:selected.title,libraryWorkout:selected,libraryScale:scale});if(ok===false)setMessage('Could not start. Finish or resume your current workout first, then try again.')}
  catch{setMessage('Could not start workout. Your existing workout has not been changed.')}
  finally{lock.current=false;setBusy(false)}
 }
 const setFilter=(key,value)=>setFilters(old=>({...old,[key]:value}))
 const filterSelect=(label,key,options)=><label>{label}<select aria-label={label} value={filters[key]} onChange={e=>setFilter(key,e.target.value)}><option value="">Any</option>{options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
 return <section className="simple-card free-workout-hub" aria-label="Free workout">
  <div className="free-hub-header">
   <div><span className="card-label">TRAIN YOUR WAY</span><h3 ref={heading} tabIndex={-1}>{view==='home'?'Free Workout':view==='build'?'Build a Workout':view==='browse'?'Browse Workouts':view==='replay'?"Today's random workouts":selected?.title}</h3></div>
   <button type="button" className="secondary-action workset-back-control" disabled={busy} onClick={event=>{event.preventDefault();event.stopPropagation();back()}}>← Back</button>
  </div>
  {view==='home'&&<>
   <p className="free-hub-intro">Choose one of three ways to start your workout.</p>
   <div className="free-hub-choices" role="group" aria-label="Three ways to start a workout">
    <button type="button" className="free-hub-featured" onClick={()=>open(wod,'home')}>
     <span className="free-hub-choice-label"><span className="free-hub-choice-number" aria-hidden="true">1</span>WORKOUT OF THE DAY</span>
     <strong>{wod.title}</strong><Tags workout={wod}/>
     <small>{wod.collection} · {wod.mode}</small><span className="free-hub-view">View Workout ›</span>
    </button>
    <button type="button" className="free-hub-action free-hub-generate" onClick={onGenerate}>
     <span className="free-hub-choice-label" aria-hidden="true"><span className="free-hub-choice-number">2</span>PERSONALIZED</span>
     <strong>Generate a Workout</strong><small>Personalized to your goals, equipment and time.</small>
     <span className="free-hub-choice-link" aria-hidden="true"><span>Generate</span><span>›</span></span>
    </button>
    <button type="button" className="free-hub-action free-hub-build" onClick={onBuild}>
     <span className="free-hub-choice-label" aria-hidden="true"><span className="free-hub-choice-number">3</span>YOUR OWN WORKOUT</span>
     <strong>Build a Workout</strong><small>Create your own workout or import written instructions.</small>
     <span className="free-hub-choice-link" aria-hidden="true"><span>Build</span><span>›</span></span>
    </button>
   </div>
   <div className="free-hub-library">
    <h4>Explore the workout library</h4>
    <div className="free-hub-bottom">
     <button type="button" className="secondary-action" onClick={()=>{setMessage('');onNavigate('browse')}}>Browse Workouts</button>
     <button type="button" className="secondary-action" disabled={remaining==null||remaining===0} onClick={random}>Random Workout<small>{remaining==null?'Checking limit…':remaining+' remaining today'}</small></button>
    </div>
   </div>
   {remaining===0&&<p className="helper-text">Random selections are limited daily. Browse and build as much as you like.</p>}
   {remaining===0&&randomIds.length>0&&<button type="button" className="secondary-action free-hub-replay" onClick={()=>onNavigate('replay')}>Replay today's picks ({randomIds.length})</button>}
  </>}
  {view==='build'&&<>
   <p className="free-hub-intro">Choose how to build your workout.</p>
   <div className="free-hub-choices">
    <button type="button" className="free-hub-action" onClick={onManualBuild}><strong>Start from scratch</strong><small>Add exercises and track them as you train.</small></button>
    <button type="button" className="free-hub-action" onClick={onImport}><strong>Import workout</strong><small>Paste written workout instructions and review them first.</small></button>
   </div>
  </>}
  {view==='replay'&&<>
   <p className="helper-text">Review your already drawn workouts without using another random selection.</p>
   <div className="free-hub-results">{randomIds.map(id=>WHITEBOARD_WORKOUTS.find(w=>w.id===id)).filter(Boolean).map((w,i)=><button type="button" key={w.id} className="free-hub-action" onClick={()=>open(w,'replay')}><small>Pick {i+1}</small><strong>{w.title}</strong><Tags workout={w}/></button>)}</div>
   {!randomIds.length&&<p role="status">No random workouts drawn today.</p>}
  </>}
  {view==='browse'&&<>
   <label>Search workouts<input type="search" aria-label="Search workouts" placeholder="Search workouts" value={filters.query} onChange={e=>setFilter('query',e.target.value)}/></label>
   <div className="free-hub-filters">
    {filterSelect('Equipment','equipment',equipment.map(x=>[x,x]))}
    {filterSelect('Duration','duration',[['15','15 min or less'],['20','20 min or less'],['30','30 min or less'],['unknown','Open duration']])}
    {filterSelect('Difficulty','difficulty',['Beginner','Intermediate','Advanced'].map(x=>[x,x]))}
    {filterSelect('Solo / Partner','mode',['Solo','Partner'].map(x=>[x,x]))}
    {filterSelect('Workout type','type',WORKOUT_TYPES.map(x=>[x,x]))}
   </div>
   <button type="button" className="secondary-action" onClick={()=>setFilters(emptyFilters)}>Clear filters</button>
   {onPublic&&<button type="button" className="secondary-action" onClick={onPublic}>Community / whiteboard workouts ›</button>}
   <div className="free-hub-results">{filterWorkouts(WHITEBOARD_WORKOUTS,filters).map(w=><button type="button" key={w.id} className="free-hub-action" onClick={()=>open(w,'browse')}><strong>{w.title}</strong><Tags workout={w}/><small>{w.collection} · {w.mode} · {w.difficulty}</small></button>)}</div>
   {!filterWorkouts(WHITEBOARD_WORKOUTS,filters).length&&<p role="status">No matching workouts. Try fewer filters.</p>}
  </>}
  {view==='detail'&&selected&&<>
   <Tags workout={selected}/><small>{selected.collection} · {selected.mode} · {selected.difficulty}</small>
   <section className="free-hub-detail"><h4>Workout</h4><ol>{selected.steps.map((step,i)=><li key={i}>{step}</li>)}</ol></section>
   <section className="free-hub-detail"><h4>Equipment & scaling alternatives</h4><p>{selected.equipment.join(', ')}</p><ul>{selected.alternatives.map((step,i)=><li key={i}>{step}</li>)}</ul><p className="helper-text">Choose comfortable loads and stop if technique deteriorates. Substitutions are WorkSet suggestions, not the original prescription.</p></section>
   <label>Workout version<select aria-label="Workout version" value={scale} onChange={e=>setScale(e.target.value)} disabled={busy}><option>Rx</option><option>Scaled</option><option>Modified</option></select></label>
   <small>Source: {selected.source} · {selected.date}<br/>{selected.author}</small>
   <button type="button" className="primary-action" onClick={start} disabled={busy}>{busy?'Starting…':'Start Workout'}</button>
  </>}
  {message&&<p role="status">{message}</p>}
 </section>
}
