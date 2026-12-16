import {useEffect,useState} from 'react'
import {supabase} from './supabase'
import {achievementBadges,loadAchievementSessions} from './achievements.js'
import './communityPeople.css'
const icons={flame:'🔥',dumbbell:'◆',users:'⇄',calendar:'▦'}
export default function AchievementsPage({userId}){
 const [state,setState]=useState({owner:null,rows:null,error:false}),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let live=true;setState({owner:userId,rows:null,error:false})
  loadAchievementSessions(supabase,userId,{isCurrent:()=>live}).then(rows=>{
   if(live)setState({owner:userId,rows,error:false})
  }).catch(()=>{if(live)setState({owner:userId,rows:null,error:true})})
  return()=>{live=false}
 },[userId,retry])
 if(state.owner!==userId||(!state.rows&&!state.error))return <p role="status">Loading achievements…</p>
 if(state.error)return <section className="simple-card"><p>Achievements could not load. Connect to refresh your completed workout history.</p><button type="button" className="secondary-action" onClick={()=>setRetry(v=>v+1)}>Retry</button></section>
 const badges=achievementBadges(state.rows,userId)
 return <section className="simple-card achievement-page" aria-label="Your achievements">
  <p className="helper-text">{badges.filter(b=>b.earned).length} of {badges.length} milestones earned from synced workouts. Scaled WODs count, rest days are welcome, and each daily challenge counts once.</p>
  <div className="achievement-grid">{badges.map(b=><article className={'achievement-card'+(b.earned?' earned':'')} key={b.id}><span aria-hidden="true" className="achievement-emblem">{icons[b.icon]}</span><strong>{b.title}</strong><small>{b.description}</small><progress aria-label={b.title+' progress'} max={b.target} value={Math.min(b.target,b.value)}/><small>{b.earned?'Earned':b.value+' / '+b.target}</small></article>)}</div>
  <p className="helper-text">Private by default. You can opt in to showing earned badges on your contact card in Community. Progress reflects your saved history; removing a workout may change a milestone.</p>
 </section>
}
