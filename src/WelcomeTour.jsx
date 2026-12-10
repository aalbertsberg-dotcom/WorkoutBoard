import {useEffect,useRef,useState} from 'react'
import {DialogPortal} from './worksetDialogs'
import {supabase} from './supabase'
import {WelcomeGuidanceQuestions} from './ExerciseHelp.jsx'
import {WELCOME_TOUR_VERSION,tourPending,tourStorageKey,tourPages,helpTips} from './welcomeTourRules.js'

export function WelcomeTour({onClose,onExplorePrograms,userId,allowSetup=false}){
 const [step,setStep]=useState(0)
 const [setup,setSetup]=useState(false)
 const [setupDone,setSetupDone]=useState(false)
 const page=tourPages[step]
 const previous=()=>setup?setSetup(false):step>0?setStep(n=>n-1):onClose()
 return <DialogPortal label="WorkSet welcome tour" onDismiss={previous}>
  <div className="welcome-tour">
   {setup?<WelcomeGuidanceQuestions userId={userId} onSkip={()=>setSetup(false)} onDone={()=>{setSetupDone(true);setSetup(false)}}/>:<>
   <div className="welcome-tour-top"><span>GET TO KNOW WORKSET · {step+1} OF {tourPages.length}</span><button type="button" className="welcome-tour-skip" onClick={onClose}>Skip</button></div>
   <div className="welcome-tour-progress" aria-hidden="true">{tourPages.map((p,i)=><i key={p.name} className={i<=step?'filled':''}/>)}</div>
   <div className="welcome-tour-content" aria-live="polite">
    <div className="welcome-tour-icon" aria-hidden="true">{page.icon}</div>
    <span className="card-label">{page.name}</span><h3>{page.title}</h3><p>{page.description}</p>
    <p className="welcome-tour-tip">{page.tip}</p>
   </div>
   <div className="welcome-tour-nav" aria-hidden="true">{tourPages.map((p,i)=><span className={i===step?'active':''} key={p.name}><b>{p.icon}</b>{p.name}</span>)}</div>
   {allowSetup&&!setupDone&&(step===0||step===tourPages.length-1)&&<button type="button" className="secondary-action" onClick={()=>setSetup(true)}>Set up exercise guidance (optional)</button>}
   <div className="welcome-tour-actions"><button type="button" className="secondary-action" disabled={step===0} onClick={previous}>Back</button><button type="button" className="primary-action" onClick={()=>step===tourPages.length-1?onClose():setStep(n=>n+1)}>{step===tourPages.length-1?'Get started':'Next'}</button></div>
   {step===tourPages.length-1&&onExplorePrograms&&<button type="button" className="secondary-action welcome-explore" onClick={()=>{onClose();onExplorePrograms()}}>Explore training programs</button>}
   </>}
  </div>
 </DialogPortal>
}

// Keyed by signed-in user in App. Local dismissal is immediate even offline;
// an account metadata update synchronizes completion across devices.
export function WelcomeTourController({session,ready,replay,onReplayClosed,onExplorePrograms}){
 const user=session.user
 const id=user.id
 const eligible=tourPending(user)
 const [dismissed,setDismissed]=useState(()=>{try{return localStorage.getItem(tourStorageKey(id))==='done'}catch{return false}})
 const syncing=useRef(false)
 const sync=async()=>{
  if(!eligible||syncing.current||navigator.onLine===false)return
  syncing.current=true
  try{
   const {data}=await supabase.auth.getSession()
   if(data?.session?.user?.id!==id||!tourPending(data.session.user))return
   await supabase.auth.updateUser({data:{workset_welcome_completed:WELCOME_TOUR_VERSION}})
  }catch{/* Same-device dismissal persists; retry on focus or reconnection. */}
  finally{syncing.current=false}
 }
 useEffect(()=>{
  if(!eligible||!dismissed)return
  void sync()
  const retry=()=>void sync()
  window.addEventListener('online',retry);window.addEventListener('focus',retry)
  return()=>{window.removeEventListener('online',retry);window.removeEventListener('focus',retry)}
 },[id,eligible,dismissed])
 const close=()=>{
  if(eligible){
   try{localStorage.setItem(tourStorageKey(id),'done')}catch{}
   setDismissed(true)
  }
  onReplayClosed()
 }
 return (replay||(ready&&eligible&&!dismissed))?<WelcomeTour userId={id} allowSetup={!replay&&eligible} onClose={close} onExplorePrograms={!replay?onExplorePrograms:null}/>:null
}
export function HelpTips({onReplay}){
 return <section className="simple-card help-tips-card">
  <button type="button" className="primary-action" onClick={onReplay}>Replay welcome tour</button>
  <p className="helper-text">Quick answers whenever you need them.</p>
  {helpTips.map(([title,body])=><details key={title}><summary>{title}</summary><p>{body}</p></details>)}
 </section>
}
