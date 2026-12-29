import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {DialogPortal} from './worksetDialogs'
import {ContentReport} from './ContentReport.jsx'
import {BlockMember} from './BlockMember.jsx'
import {socialDisplayName,secondaryPublicHandle} from './publicIdentity.js'

export default function MemberProfileSheet({userId,peer,isFriend=false,chatId=null,messageId=null,onMessage,onClose,onFriendChanged}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmRemove,setConfirmRemove]=useState(false)
 const mounted=useRef(true),running=useRef(false)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 if(!peer?.user_id||!userId||peer.user_id===userId)return null
 const name=socialDisplayName(peer.display_name),handle=secondaryPublicHandle(name,peer.username)
 const message=async()=>{
  if(running.current||(!isFriend&&!chatId)||!onMessage)return
  running.current=true;setBusy(true);setError('')
  try{
   let id=chatId
   if(!id){const {data,error}=await supabase.rpc('start_workset_direct_chat',{friend_user_id:peer.user_id});if(error||typeof data!=='string'||!data)throw error||Error('Conversation not confirmed');id=data}
   if(mounted.current)onMessage(id)
  }catch{if(mounted.current)setError('Could not open this conversation.')}
  finally{running.current=false;if(mounted.current)setBusy(false)}
 }
 const remove=async()=>{
  if(running.current||!isFriend)return
  running.current=true;setBusy(true);setError('')
  try{
   const {error}=await supabase.rpc('remove_workset_friend',{target_friend:peer.user_id})
   if(error)throw error
   if(mounted.current){window.dispatchEvent(new CustomEvent('workset:friends-changed',{detail:{userId,peerId:peer.user_id,removed:true}}));onFriendChanged?.();onClose()}
  }catch{if(mounted.current)setError('Could not confirm friend removal.')}
  finally{running.current=false;if(mounted.current)setBusy(false)}
 }
 return <DialogPortal role="dialog" label="Member profile" onDismiss={()=>{if(!running.current)onClose()}}>
  <div className="member-profile-heading"><div><span className="card-label">MEMBER PROFILE</span><h3>{name}</h3>{handle&&<p>{handle}</p>}<p className="helper-text">{isFriend?'Friend':'WorkSet member'}</p></div><button type="button" className="member-menu-trigger" aria-label="Close member profile" onClick={onClose} disabled={busy}>×</button></div>
  <div className="member-profile-actions">
   <button type="button" className="secondary-action" disabled={busy||(!isFriend&&!chatId)} onClick={message}>Message</button>
   {isFriend&&(!confirmRemove?<button type="button" className="secondary-action" disabled={busy} onClick={()=>setConfirmRemove(true)}>Remove friend</button>:<div className="simple-card"><p>Remove {name} from your friends?</p><button type="button" className="secondary-action" disabled={busy} onClick={()=>setConfirmRemove(false)}>Cancel</button><button type="button" className="danger-lite" disabled={busy} onClick={remove}>Confirm remove friend</button></div>)}
   {messageId&&<ContentReport key={'message:'+messageId} userId={userId} kind="message" contentId={messageId}/>}
   <ContentReport key={'member:'+peer.user_id} userId={userId} kind="user" contentId={peer.user_id}/>
   <BlockMember userId={userId} peerId={peer.user_id} peerName={name} onChanged={onClose}/>
  </div>{error&&<p role="status">{error}</p>}
 </DialogPortal>
}
