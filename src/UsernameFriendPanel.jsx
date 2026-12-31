import {isGeneratedHandle,publicDisplayName} from './publicIdentity.js'
import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {attemptWorksetInviteEmail} from './inviteDelivery.js'
import {sendPendingFriendEmail} from './friendInviteEmail.js'
import {isVerifiedEmail} from './guestOnboarding.js'
import {normalizeFriendUsername,validFriendUsername,friendUsernameValidation,usernameFriendMessage,confirmedUsernameChange} from './usernameFriends.js'

export default function UsernameFriendPanel({session,onChanged,displayName,manageOnly=false}){
 const user=session?.user,owner=user?.id
 const verified=isVerifiedEmail(user)&&!session?.offline&&Boolean(session?.access_token)
 const [mine,setMine]=useState(null),[loaded,setLoaded]=useState(false),[editing,setEditing]=useState(false),[loadState,setLoadState]=useState('loading')
 const [name,setName]=useState(''),[search,setSearch]=useState(''),[result,setResult]=useState(null)
 const [message,setMessage]=useState(''),[ownMessage,setOwnMessage]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0)
 const generation=useRef(0),lock=useRef(false)
 const activeOwner=useRef(owner);activeOwner.current=owner
 useEffect(()=>{
  const revision=++generation.current
  lock.current=false;setMine(null);setLoaded(false);setEditing(false);setName('');setSearch('');setResult(null);setMessage('');setOwnMessage('');setBusy(false);setLoadState('loading')
  if(!verified)return
  if(navigator.onLine===false){setOwnMessage('Reconnect to manage usernames.');setLoadState('error');return}
  const controller=new AbortController()
  let settled=false
  const current=()=>revision===generation.current&&activeOwner.current===owner
  const fail=message=>{
   if(!current()||settled)return
   settled=true;setOwnMessage(message);setLoadState('error')
  }
  const timeout=setTimeout(()=>{
   fail('The username check timed out. Retry when connected.')
   controller.abort()
  },12000)
  const load=async()=>{
   try{
    const {data,error}=await supabase.rpc('workset_username_friend',{p_action:'ensure',p_username:null}).abortSignal(controller.signal)
    if(!current()||settled)return
    if(error||data?.status!=='ok'||!validFriendUsername(data.username)){fail('Your username is not available yet. Retry when connected.');return}
    settled=true;setMine(data.username);setLoaded(true);setLoadState('ready')
   }catch{fail('Your username is unavailable. Reconnect and retry.')}
   finally{clearTimeout(timeout)}
  }
  void load()
  return()=>{generation.current++;clearTimeout(timeout);controller.abort()}
 },[owner,verified,retry])
 const change=async()=>{
  if(!verified||!loaded||!mine||lock.current)return
  const requested=normalizeFriendUsername(name)
  if(!validFriendUsername(requested)){setOwnMessage(friendUsernameValidation(requested));return}
  if(navigator.onLine===false){setOwnMessage('Reconnect to change your username.');return}
  lock.current=true;setBusy(true);setOwnMessage('')
  const revision=generation.current
  try{
   const {data,error}=await supabase.rpc('workset_username_change',{p_username:requested,p_expected_username:mine,p_expected_user:owner})
   if(revision!==generation.current||activeOwner.current!==owner)return
   if(error||!data?.status){setOwnMessage('Could not confirm the change. Refresh your username before trying again.');return}
   if(data.status==='changed'){
    if(!confirmedUsernameChange(data,requested)){setOwnMessage('The server returned a different username. Refresh before trying again.');return}
    setMine(requested);setEditing(false);setName('');setResult(null);setOwnMessage('Username changed to @'+requested+'.');window.dispatchEvent(new CustomEvent('workset:username-changed',{detail:{userId:owner}}))
   }else setOwnMessage(usernameFriendMessage(data.status,'change',requested))
  }catch{if(revision===generation.current&&activeOwner.current===owner)setOwnMessage('Could not confirm the change. Refresh before trying again.')}
  finally{if(revision===generation.current&&activeOwner.current===owner){lock.current=false;setBusy(false)}}
 }
 const run=async(action,value)=>{
  if(!verified||!loaded||lock.current)return
  const exact=normalizeFriendUsername(value)
  if(!validFriendUsername(exact)){setMessage(friendUsernameValidation(exact));return}
  if(navigator.onLine===false){setMessage('Reconnect to manage friend requests.');return}
  lock.current=true;setBusy(true);setMessage('');const revision=generation.current
  if(action==='lookup')setResult(null)
  try{
   const {data,error}=await supabase.rpc('workset_username_friend',{p_action:action,p_username:exact})
   if(revision!==generation.current||activeOwner.current!==owner)return
   if(error||!data?.status){setMessage('Could not confirm the request. Reopen Friends and try again.');return}
   const status=data.status,matched=['found','outgoing','incoming','accepted','declined'].includes(status)
   if(matched&&data.username!==exact){setResult(null);setMessage('Lookup returned a different username. Search again.');return}
   setResult(matched?{username:exact,status}:null)
   const current=()=>revision===generation.current&&activeOwner.current===owner
   const emailStatus=action==='send'&&status==='outgoing'
    ?await sendPendingFriendEmail({client:supabase,owner,result:data,username:exact,action,isCurrent:current,deliver:attemptWorksetInviteEmail})
    :null
   if(!current())return
   if(action==='send'||['outgoing','incoming','accepted'].includes(status))await onChanged?.()
   if(current())setMessage([usernameFriendMessage(status,action,exact),emailStatus].filter(Boolean).join(' '))
  }catch{if(revision===generation.current&&activeOwner.current===owner)setMessage('Could not confirm the request. Reconnect and try again.')}
  finally{if(revision===generation.current&&activeOwner.current===owner){lock.current=false;setBusy(false)}}
 }
 const copy=async()=>{try{await navigator.clipboard.writeText('@'+mine);setOwnMessage('Username copied.')}catch{setOwnMessage('Copy your displayed username to share it.')}}
 if(!verified)return <p className="helper-text">Verify your email and reconnect to use usernames.</p>
 return <section className="username-friend-panel" aria-label={manageOnly?"Manage public username":"Find friends by username"}>
  <section aria-label="Your username">
   <h4>Your username</h4>
   {!loaded?<><p className="helper-text" role="status">{loadState==='loading'?'Loading your username…':ownMessage}</p>{loadState==='error'&&<button type="button" className="secondary-action" onClick={()=>{setLoadState('loading');setRetry(v=>v+1)}}>Retry username</button>}</>:<>
    {publicDisplayName(displayName)&&<p className="helper-text">Display name: <strong>{publicDisplayName(displayName)}</strong></p>}
    {isGeneratedHandle(mine)?<><p className="helper-text">A temporary-looking username was assigned automatically. Choose a memorable username for friends to find you.</p><details className="username-generated-details"><summary>Current assigned username</summary><p className="helper-text"><strong>@{mine}</strong></p></details></>:<p className="helper-text"><strong>@{mine}</strong></p>}
    <p className="helper-text">Your display name is separate from your unique public username. Share the exact username, not your sign-in email. Changing it keeps your friends and workout history.</p>
    {!editing?<div className="username-compact-actions"><button type="button" className="secondary-action" disabled={busy} onClick={copy}>Copy username</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>{setName(mine);setEditing(true);setOwnMessage('')}}>Change</button></div>:<>
     <label><span>New username</span><input value={name} onChange={e=>{setName(e.target.value);setOwnMessage('')}} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} disabled={busy}/></label>
     <p className="helper-text">3–24 characters, starts with a letter. Letters, numbers, hyphens or underscores only. No dots.</p>
     <div className="username-compact-actions"><button type="button" className="primary-action" disabled={busy} onClick={change}>Save username</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>{setEditing(false);setName('');setOwnMessage('')}}>Cancel change</button></div>
    </>}
    {ownMessage&&<p role="status" className="helper-text">{ownMessage}</p>}
    {ownMessage&&/refresh|different username|could not confirm/i.test(ownMessage)&&<button type="button" className="secondary-action" disabled={busy} onClick={()=>setRetry(v=>v+1)}>Refresh username</button>}
   </>}
  </section>
  {!manageOnly&&<section aria-label="Search by exact username">
   <h4>Search by exact username</h4>
   <p className="helper-text">Use your friend’s shared handle, not their display name.</p>
   <label><span>Friend's exact username</span><input value={search} onChange={e=>{setSearch(e.target.value);setResult(null);setMessage('')}} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} placeholder="@friend-name" disabled={busy||!loaded}/></label>
   <button type="button" className="secondary-action" disabled={busy||!loaded||!search.trim()} onClick={()=>run('lookup',search)}>Find username</button>
   {result&&<div className="username-friend-result"><strong>@{result.username}</strong>
    {result.status==='found'?<button type="button" className="primary-action" disabled={busy} onClick={()=>run('send',result.username)}>Send friend request</button>:<span>{usernameFriendMessage(result.status,'lookup',result.username)}</span>}
   </div>}
   {message&&<p className="helper-text" role="status">{message}</p>}
  </section>}
 </section>
}
