import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
export function BlockMember({userId,peerId,peerName,onChanged,initialOpen=false}){
 const [open,setOpen]=useState(initialOpen),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const pending=useRef(false)
 if(!userId||!peerId||userId===peerId)return null
 const block=async()=>{
  if(pending.current)return
  pending.current=true;setBusy(true);setMessage('')
  try{
   const {data,error}=await supabase.rpc('workset_set_user_block',{p_peer:peerId,p_block:true,p_expected_user:userId,p_label:peerName||null})
   if(error||data!==true)throw error||Error('Unconfirmed block')
   setOpen(false);setMessage('Member blocked.')
   window.dispatchEvent(new CustomEvent('workset:block-changed',{detail:{userId,peerId,blocked:true}}))
   await onChanged?.(peerId)
  }catch{setMessage('Could not confirm the block. Reconnect and try again.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <div className="workset-block-member">{open?<><p className="helper-text">Block this member? Direct contact and their messages will be hidden. Shared groups remain intact. Manage blocks in Settings &amp; Account.</p><button type="button" className="secondary-action" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><button type="button" className="danger-lite" disabled={busy} onClick={block}>{busy?'Blocking…':'Confirm block'}</button></>:<button type="button" className="danger-lite" onClick={()=>{setMessage('');setOpen(true)}}>Block member</button>}{message&&<p role="status">{message}</p>}</div>
}
export function BlockedMembers({userId}){
 const [rows,setRows]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const pending=useRef(false)
 const load=async()=>{
  if(pending.current)return
  pending.current=true;setBusy(true);setMessage('');setRows(null)
  try{
   const {data,error}=await supabase.from('workset_user_blocks').select('blocked_user_id,blocked_display_name,created_at').eq('blocker_user_id',userId).order('created_at',{ascending:false})
   if(error||!Array.isArray(data))throw error||Error('Invalid list')
   setRows(data)
  }catch{setMessage('Unable to load blocked members.')}
  finally{pending.current=false;setBusy(false)}
 }
 useEffect(()=>{void load()},[userId])
 const unblock=async peerId=>{
  if(pending.current)return
  pending.current=true;setBusy(true);setMessage('')
  try{
   const {data,error}=await supabase.rpc('workset_set_user_block',{p_peer:peerId,p_block:false,p_expected_user:userId})
   if(error||data!==false)throw error||Error('Unconfirmed unblock')
   setRows(old=>(old||[]).filter(r=>r.blocked_user_id!==peerId));setMessage('Member unblocked.')
   window.dispatchEvent(new CustomEvent('workset:block-changed',{detail:{userId,peerId,blocked:false}}))
  }catch{setMessage('Could not confirm the unblock.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <section className="simple-card" aria-label="Blocked users"><h3>Blocked users</h3><p className="helper-text">Unblocking restores access to prior conversations and relationships if the other member has not also blocked you.</p><button type="button" className="secondary-action" disabled={busy} onClick={load}>{busy?'Loading…':'Refresh blocked users'}</button>{message&&<p role="status">{message}</p>}{rows&&<div>{rows.length?rows.map(r=><article key={r.blocked_user_id}><strong>{r.blocked_display_name||'WorkSet member'}</strong><p>Blocked {new Date(r.created_at).toLocaleDateString()}</p><button type="button" className="secondary-action" disabled={busy} onClick={()=>unblock(r.blocked_user_id)}>Unblock</button></article>):<p>No blocked members.</p>}</div>}</section>
}
