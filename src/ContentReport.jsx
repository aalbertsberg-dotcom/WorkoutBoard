import {useRef,useState} from 'react'
import {supabase} from './supabase'

export function ContentReport({userId,kind,contentId}){
 const [open,setOpen]=useState(false),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[message,setMessage]=useState('')
 const pending=useRef(false)
 const submit=async()=>{
  if(pending.current||sent||!reason||!userId||!contentId)return
  pending.current=true;setBusy(true);setMessage('')
  try{
   const {data,error}=await supabase.rpc('workset_report_content',{p_kind:kind,p_target:contentId,p_reason:reason,p_expected_user:userId})
   if(error||typeof data!=='string'||!data)throw error||Error('Missing receipt')
   setSent(true);setOpen(false);setMessage('Report received for review.')
  }catch{setMessage('Report could not be confirmed. Try again or contact WorkSet support.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <div className="workset-content-report">
  {!open&&!sent&&<button type="button" className="danger-lite" onClick={()=>setOpen(true)} aria-label={kind==='message'?'Report message':'Report post'}>Report</button>}
  {open&&<div><p className="helper-text">Only this reported content and your selected reason are sent to moderation.</p><label>Reason<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}><option value="">Choose reason</option><option value="harassment">Harassment</option><option value="spam">Spam</option><option value="inappropriate">Inappropriate content</option><option value="other">Other</option></select></label>
   <button type="button" className="secondary-action" disabled={busy} onClick={()=>{setOpen(false);setMessage('')}}>Cancel</button><button type="button" className="danger-lite" disabled={busy||!reason} onClick={submit}>Submit report</button></div>}
  {message&&<p role="status">{message}</p>}
 </div>
}

export function AdminContentReports(){
 const [rows,setRows]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const load=async()=>{
  setBusy(true);setRows(null);setMessage('')
  try{
   const {data,error}=await supabase.from('workset_content_reports').select('id,reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence,created_at,status,resolved_at').order('created_at',{ascending:true}).limit(100)
   if(error||!Array.isArray(data))throw error||Error('Missing reports')
   setRows(data)
  }catch{setMessage('Unable to load reports. Check moderation access and database setup.')}
  finally{setBusy(false)}
 }
 const resolve=async(row,action)=>{
  if(busy||row.status!=='pending')return
  if(!window.confirm(action==='removed'?'Permanently remove only this reported content? The report evidence will remain.':'Dismiss this report without removing content?'))return
  setBusy(true);setMessage('')
  try{
   const {data:identity,error:identityError}=await supabase.auth.getUser()
   if(identityError||!identity?.user?.id)throw Error('Administrator session required')
   const {data,error}=await supabase.rpc('workset_resolve_content_report',{p_report:row.id,p_action:action,p_expected_user:identity.user.id})
   if(error||data!==action)throw error||Error('Unconfirmed decision')
   setRows(old=>(old||[]).map(r=>r.id===row.id?{...r,status:data}:r))
   setMessage(action==='removed'?'Reported content removed.':'Report dismissed.')
  }catch{setMessage('Could not confirm this decision. Reload reports before retrying.')}
  finally{setBusy(false)}
 }
 const restrict=async(row,days)=>{
  if(busy||row.status!=='removed')return
  if(!window.confirm(days?'Restrict this reported member from posting for '+days+' day(s)? Private fitness tracking remains available.':'Lift the current social posting restriction for this member?'))return
  setBusy(true);setMessage('')
  try{
   const {data:identity,error:identityError}=await supabase.auth.getUser()
   if(identityError||!identity?.user?.id)throw Error('Administrator session required')
   const {data,error}=await supabase.rpc('workset_restrict_reported_member',{p_report:row.id,p_days:days,p_expected_user:identity.user.id})
   if(error||typeof data!=='string'||!Number.isFinite(Date.parse(data)))throw Error('Unconfirmed restriction')
   setMessage(days?'Posting restricted until '+new Date(data).toLocaleString()+'.':'Posting restriction lifted.')
  }catch{setMessage('Restriction could not be confirmed. Reload reports before retrying.')}
  finally{setBusy(false)}
 }
 return <section className="simple-card" aria-label="Community moderation reports">
  <h3>Community reports</h3><p className="helper-text">Administrator-only review of submitted content, not unrestricted access to conversations.</p>
  <button type="button" className="secondary-action" disabled={busy} onClick={load}>{busy?'Loading…':'Load reports'}</button>
  {message&&<p role="status">{message}</p>}
  {rows&&<div>{rows.length?rows.map(r=><article key={r.id} className="simple-card"><strong>{r.content_kind==='message'?'Message':'Community post'} · {r.reason}</strong><p style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{r.evidence}</p><small>{new Date(r.created_at).toLocaleString()} · Report {r.id}</small><p className="helper-text">Reported account: {r.reported_user_id}</p><p>Status: {r.status}</p>{r.status==='removed'&&<div><button type="button" className="secondary-action" disabled={busy} onClick={()=>restrict(r,1)}>Restrict posting for 1 day</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>restrict(r,7)}>Restrict posting for 7 days</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>restrict(r,30)}>Restrict posting for 30 days</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>restrict(r,0)}>Lift posting restriction</button></div>}{r.status==='pending'&&<div><button type="button" className="secondary-action" disabled={busy} onClick={()=>resolve(r,'dismissed')}>Dismiss report</button><button type="button" className="danger-lite" disabled={busy} onClick={()=>resolve(r,'removed')}>Remove reported content</button></div>}</article>):<p>No reports.</p>}</div>}
 </section>
}
