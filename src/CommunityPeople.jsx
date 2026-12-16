import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import './communityPeople.css'
import {ACHIEVEMENTS} from './achievements.js'
const labels={friends:'Friends',pending:'Request sent',incoming:'Request received',unavailable:'Unavailable'}
export default function CommunityPeople({userId,optedIn,onFriendsChanged}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[people,setPeople]=useState([]),[loading,setLoading]=useState(false),[message,setMessage]=useState(''),[busy,setBusy]=useState(null)
 const generation=useRef(0),activeOwner=useRef(userId),request=useRef(false)
 activeOwner.current=userId
 useEffect(()=>{setPeople([]);setOpen(false);setMessage('');setQuery('');setBusy(null);generation.current++},[userId,optedIn])
 useEffect(()=>{
  if(!open||!optedIn||!userId)return
  const version=++generation.current;let live=true
  setLoading(true);setPeople([]);setMessage('')
  const timer=setTimeout(async()=>{
   try{
    const {data,error}=await supabase.rpc('workset_community_people',{p_query:query.trim(),p_limit:50})
    if(!live||version!==generation.current||activeOwner.current!==userId)return
    if(error)throw error
    setPeople((Array.isArray(data)?data:[]).filter(p=>p.user_id&&p.user_id!==userId))
   }catch{if(live&&version===generation.current)setMessage('Community members could not load. Try again.')}
   finally{if(live&&version===generation.current)setLoading(false)}
  },query?250:0)
  return()=>{live=false;clearTimeout(timer)}
 },[open,optedIn,userId,query])
 const add=async person=>{
  if(request.current||person.relationship!=='none'||!optedIn)return
  request.current=true;setBusy(person.user_id);setMessage('')
  const owner=userId,version=generation.current
  try{
   const {data,error}=await supabase.rpc('workset_request_community_friend',{p_target:person.user_id})
   if(activeOwner.current!==owner||generation.current!==version)return
   if(error||!Object.hasOwn(labels,data))throw error||Error('Unexpected request result')
   setPeople(old=>old.map(p=>p.user_id===person.user_id?{...p,relationship:data}:p))
   setMessage(data==='pending'?'Friend request sent. They can accept it in Together.':labels[data])
   await onFriendsChanged?.()
  }catch{if(activeOwner.current===owner&&generation.current===version)setMessage('Could not send the request. The member may no longer be available.')}
  finally{request.current=false;if(activeOwner.current===owner)setBusy(null)}
 }
 if(!optedIn)return null
 return <section className="simple-card community-people" aria-label="Community members">
  <div className="section-heading"><div><h3>Find friends</h3><p className="helper-text">Connect with members without exchanging email addresses.</p></div><button type="button" className="secondary-action" onClick={()=>{setOpen(v=>!v);setMessage('')}}>{open?'Close':'Browse people'}</button></div>
  {open&&<><label>Search names<input type="search" aria-label="Search community members" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)}/></label>
   {loading?<p role="status">Loading members…</p>:<div className="community-people-list">{people.map(p=><article key={p.user_id} className="community-person"><div><strong>{p.display_name}</strong><small>{Number(p.completed_workouts).toLocaleString()} shared completed workouts</small>{Array.isArray(p.badge_ids)&&p.badge_ids.length>0&&<div className="community-badges" aria-label="Earned badges">{ACHIEVEMENTS.filter(b=>p.badge_ids.includes(b.id)).map(b=><span key={b.id} title={b.description}>★ {b.title}</span>)}</div>}</div><button type="button" className="secondary-action" disabled={busy!==null||p.relationship!=='none'} onClick={()=>add(p)}>{busy===p.user_id?'Sending…':labels[p.relationship]||'Add friend'}</button></article>)}
   {!people.length&&!message&&<p>No matching members.</p>}</div>}
   {message&&<p role="status">{message}</p>}</>}
 </section>
}
