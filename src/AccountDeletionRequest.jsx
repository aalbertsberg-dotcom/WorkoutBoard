import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'

export function AccountDeletionRequest({userId}){
 const [open,setOpen]=useState(false),[confirmation,setConfirmation]=useState(''),[request,setRequest]=useState(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const generation=useRef(0),submitting=useRef(false)
 useEffect(()=>{
  const version=++generation.current
  setReady(false);setRequest(null);setConfirmation('');setMessage('')
  if(open&&userId)void(async()=>{
   try{
    const {data,error}=await supabase.from('account_deletion_requests').select('requested_at,status').eq('user_id',userId).maybeSingle()
    if(version!==generation.current)return
    if(error)throw error
    setRequest(data);setReady(true)
   }catch{if(version===generation.current)setMessage('Deletion request status is unavailable. Reconnect and try again.')}
  })()
  return()=>{generation.current++}
 },[open,userId])
 const submit=async()=>{
  if(submitting.current||confirmation!=='DELETE'||!ready||request||!userId)return
  const version=generation.current
  submitting.current=true;setBusy(true);setMessage('')
  try{
   const {data:identity,error:identityError}=await supabase.auth.getUser()
   if(identityError||identity?.user?.id!==userId)throw Error('Account changed')
   if(version!==generation.current)return
   const {data,error}=await supabase.rpc('workset_request_account_deletion',{p_confirmation:'DELETE',p_expected_user:userId})
   if(version!==generation.current)return
   if(error){
    setMessage(error.code==='42501'?'For your security, sign in again, return here, and submit the request within ten minutes. Save any unsynced work before signing out.':'Request could not be confirmed. Reopen this panel to check its status before retrying.')
    return
   }
   if(typeof data!=='string'||!Number.isFinite(Date.parse(data)))throw Error('Unconfirmed request')
   setRequest({requested_at:data,status:'requested'});setConfirmation('')
  }catch{if(version===generation.current)setMessage('Request could not be confirmed. Reopen this panel to check its status before retrying.')}
  finally{submitting.current=false;setBusy(false)}
 }
 return <section className="simple-card" aria-label="Account deletion">
  <h3>Delete account</h3>
  {!open?<button type="button" className="danger-lite" onClick={()=>setOpen(true)}>Request account deletion</button>:<>
   <p>Request permanent deletion of your WorkSet account, workouts, drafts, history, profile, and associated personal data. This is a request for processing, not an immediate deletion. Export anything you wish to keep before submitting.</p>
   {request?<p role="status">Deletion request {request.status==='processing'?'being processed':'received'} on {new Date(request.requested_at).toLocaleDateString()}. Your account has not yet been deleted.</p>:ready?<><label>Type DELETE to confirm<input autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy}/></label><button type="button" className="danger-action" disabled={busy||confirmation!=='DELETE'} onClick={submit}>{busy?'Submitting…':'Submit deletion request'}</button></>:!message?<p role="status">Checking request status…</p>:null}
   {message&&<p role="status">{message}</p>}
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>setOpen(false)}>Close deletion request</button>
  </>}
 </section>
}

export function AdminDeletionRequests(){
 const [rows,setRows]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[preflight,setPreflight]=useState(null)
 const load=async()=>{
  setBusy(true);setMessage('');setRows(null);setPreflight(null)
  try{
   const {data,error}=await supabase.from('account_deletion_requests').select('user_id,requested_at,status').order('requested_at',{ascending:true}).limit(100)
   if(error||!Array.isArray(data))throw error||Error('Invalid response')
   setRows(data)
  }catch{setMessage('Unable to load deletion requests. Check administrator access and database setup.')}
  finally{setBusy(false)}
 }
 const inspect=async row=>{
  setBusy(true);setMessage('');setPreflight(null)
  try{
   const {data:identity,error:identityError}=await supabase.auth.getUser()
   if(identityError||!identity?.user?.id)throw Error('Administrator session required')
   const {data,error}=await supabase.rpc('workset_admin_deletion_preflight',{p_target:row.user_id,p_expected_user:identity.user.id})
   if(error||!Array.isArray(data))throw error||Error('Invalid dependency response')
   setPreflight({userId:row.user_id,rows:data})
  }catch{setMessage('Unable to inspect dependencies. No account data has been removed.')}
  finally{setBusy(false)}
 }
 return <section className="simple-card" aria-label="Account deletion requests">
  <h3>Account deletion requests</h3>
  <p className="helper-text">Restricted review queue. No account is deleted from this screen. Use the approved preservation and fulfillment process.</p>
  <button type="button" className="secondary-action" disabled={busy} onClick={load}>{busy?'Loading…':'Load deletion requests'}</button>
  {message&&<p role="status">{message}</p>}
  {rows&&<div>{rows.length?rows.map(r=><article key={r.user_id}><strong>{r.status}</strong><p>{new Date(r.requested_at).toLocaleString()}</p><small>{r.user_id}</small><p><button type="button" className="secondary-action" disabled={busy} onClick={()=>inspect(r)}>Inspect deletion dependencies</button></p>{preflight?.userId===r.user_id&&<div><p className="helper-text">Read-only counts; not approval to delete.</p><dl>{preflight.rows.map(d=><div key={d.dependency}><dt>{d.dependency.replaceAll('_',' ')}</dt><dd>{d.affected}</dd></div>)}</dl></div>}</article>):<p>No pending requests.</p>}</div>}
 </section>
}
