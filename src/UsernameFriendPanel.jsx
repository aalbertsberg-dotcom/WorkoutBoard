import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {isVerifiedEmail} from './guestOnboarding.js'
import {normalizeFriendUsername,validFriendUsername,usernameFriendMessage} from './usernameFriends.js'

export default function UsernameFriendPanel({session,onChanged}){
 const user=session?.user
 const [mine,setMine]=useState(null)
 const [loaded,setLoaded]=useState(false)
 const [claim,setClaim]=useState('')
 const [search,setSearch]=useState('')
 const [result,setResult]=useState(null)
 const [message,setMessage]=useState('')
 const [busy,setBusy]=useState(false)
 const generation=useRef(0),lock=useRef(false)
 const verified=isVerifiedEmail(user)&&!session?.offline
 const owner=user?.id
 useEffect(()=>{
  const revision=++generation.current
  lock.current=false
  setMine(null);setLoaded(false);setResult(null);setClaim('');setSearch('');setMessage('');setBusy(false)
  if(!verified)return
  if(navigator.onLine===false){setMessage('Reconnect to manage usernames and friend requests.');return}
  const load=async()=>{
   try{
    const {data,error}=await supabase.rpc('workset_username_friend',{p_action:'mine',p_username:null})
    if(revision!==generation.current)return
    if(error||data?.status!=='ok'){setMessage('Username lookup is not available right now. Reopen Friends to try again.');return}
    setMine(data.username||null);setLoaded(true)
   }catch{if(revision===generation.current)setMessage('Username lookup is unavailable. Reconnect and try again.')}
  }
  void load()
  return()=>{generation.current++}
 },[owner,verified])
 const run=async(action,value)=>{
  if(!verified||!loaded||lock.current)return
  const name=normalizeFriendUsername(value)
  if(!validFriendUsername(name)){setMessage('Use 3–24 characters: start with a letter, then letters, numbers, hyphens or underscores. Guest names are reserved.');return}
  if(navigator.onLine===false){setMessage('Reconnect to manage usernames and friend requests.');return}
  lock.current=true;setBusy(true);setMessage('')
  const revision=generation.current
  if(action==='lookup')setResult(null)
  try{
   const {data,error}=await supabase.rpc('workset_username_friend',{p_action:action,p_username:name})
   if(revision!==generation.current)return
   if(error||!data?.status){setMessage('Could not confirm the request. Reopen Friends and try again.');return}
   if(action==='claim'&&data.status==='claimed'&&validFriendUsername(data.username)){
    setMine(data.username);setClaim('');setMessage('Your username is @'+data.username+'. Share it with friends.');return
   }
   if(action!=='claim'){
    const status=data.status
    setResult(data.username===name&&['found','outgoing','incoming','accepted','declined'].includes(status)?{username:name,status}:null)
    if(action==='send'||['outgoing','incoming','accepted'].includes(status))await onChanged?.()
    if(revision!==generation.current)return
   }
   setMessage(usernameFriendMessage(data.status,action,name))
  }catch{if(revision===generation.current)setMessage('Could not confirm the request. Reconnect and try again.')}
  finally{if(revision===generation.current){lock.current=false;setBusy(false)}}
 }
 if(!verified)return <p className="helper-text">Verify your email and reconnect to use usernames.</p>
 return <section className="username-friend-panel" aria-label="Find friends by username">
  <h4>Find by username</h4>
  {!loaded?<p className="helper-text">{message||'Loading your username…'}</p>:<>
   {!mine?<><p className="helper-text">Choose your unique username first. It is separate from your display name and sign-in email. Other verified members can find you by this exact username. It cannot be changed here.</p>
    <label><span>Your username</span><input value={claim} onChange={e=>setClaim(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={25} placeholder="your-name" disabled={busy}/></label>
    <button type="button" className="primary-action" disabled={busy||!validFriendUsername(normalizeFriendUsername(claim))} onClick={()=>run('claim',claim)}>Choose username</button>
   </>:<><p className="helper-text">Your username: <strong>@{mine}</strong></p>
    <label><span>Friend's exact username</span><input value={search} onChange={e=>{setSearch(e.target.value);setResult(null);setMessage('')}} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={25} placeholder="@friend-name" disabled={busy}/></label>
    <button type="button" className="secondary-action" disabled={busy||!validFriendUsername(normalizeFriendUsername(search))} onClick={()=>run('lookup',search)}>Find username</button>
    {result&&<div className="username-friend-result"><strong>@{result.username}</strong>
     {result.status==='found'?<button type="button" className="primary-action" disabled={busy} onClick={()=>run('send',result.username)}>Send friend request</button>:<span>{usernameFriendMessage(result.status,'lookup',result.username)}</span>}
    </div>}
   </>}
   {message&&<p className="helper-text" role="status">{message}</p>}
  </>}
 </section>
}
