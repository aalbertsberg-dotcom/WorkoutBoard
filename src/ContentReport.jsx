import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'
import {confirmWorkset} from './worksetDialogs'

export function ContentReport({userId,kind,contentId,initialOpen=false}){
 const [open,setOpen]=useState(initialOpen),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[message,setMessage]=useState('')
 const pending=useRef(false)
 const submit=async()=>{
  if(pending.current||sent||!reason||!userId||!contentId)return
  pending.current=true;setBusy(true);setMessage('')
  try{
   const {data,error}=await supabase.rpc('workset_report_content',{p_kind:kind,p_target:contentId,p_reason:reason,p_expected_user:userId})
   if(error||typeof data!=='string'||!data)throw error||Error('Missing receipt')
   setSent(true);setOpen(false);setMessage('Report received for review.')
   // Optional immediate email attempt; a stored receipt always succeeds even
   // if the provider is unavailable. The approved worker retries pending rows.
   if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data))void supabase.functions.invoke('workset-report-alert',{body:{report_id:data}}).catch(()=>{})
  }catch{setMessage('Report could not be confirmed. Try again or contact WorkSet support.')}
  finally{pending.current=false;setBusy(false)}
 }
 return <div className="workset-content-report">
  {!open&&!sent&&<button type="button" className="danger-lite" onClick={()=>setOpen(true)} aria-label={kind==='user'?'Report member':kind==='message'?'Report message':'Report post'}>{kind==='user'?'Report member':kind==='message'?'Report message':'Report post'}</button>}
  {open&&<div className="workset-report-form"><p className="helper-text">{kind==='user'?'Report this member separately from a specific post or message. Only the account reference and selected reason are sent to moderation.':'Only this reported content and your selected reason are sent to moderation.'}</p><label className="workset-report-reason">Reason<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}><option value="">Choose reason</option><option value="harassment">Harassment</option><option value="spam">Spam</option><option value="inappropriate">Inappropriate content</option><option value="other">Other</option></select></label>
   <div className="workset-report-actions"><button type="button" className="secondary-action" disabled={busy} onClick={()=>{setOpen(false);setMessage('')}}>Cancel</button><button type="button" className="danger-lite workset-report-submit" disabled={busy||!reason} onClick={submit}>Submit report</button></div></div>}
  {message&&<p role="status">{message}</p>}
 </div>
}

// Status access is self-only; the server authorizes report-scoped admin lookup.
export function PostingStatus({userId}){
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const running=useRef(false)
 const check=async()=>{
  if(!userId||running.current)return
  running.current=true;setBusy(true);setMessage('');setStatus(null)
  try{
   const {data,error}=await supabase.rpc('workset_posting_status',{p_report:null})
   if(error||typeof data?.restricted!=='boolean'||(data.restricted&&!Number.isFinite(Date.parse(data.expires_at))))throw error||Error('Status not confirmed')
   setStatus(data)
  }catch{setMessage('Posting status could not be confirmed. Reconnect or contact support.')}
  finally{running.current=false;setBusy(false)}
 }
 return <div className="me-inner-card" aria-label="Posting restriction and appeals">
  <h4>Posting status and appeals</h4>
  <p>Temporary posting restrictions do not disable private workout or nutrition tracking.</p>
  <button type="button" className="secondary-action" disabled={busy} onClick={check}>{busy?'Checking…':'Check posting status'}</button>
  {status&&<p role="status">{status.restricted?'Posting restricted until '+new Date(status.expires_at).toLocaleString()+'.':'No active posting restriction.'}</p>}
  {message&&<p role="status">{message}</p>}
  <p><a href="mailto:a.aalbertsberg@gmail.com?subject=WorkSet%20moderation%20appeal">Appeal a moderation decision</a>. Include your account email, approximate decision date and relevant context. Do not include unrelated private conversations or credentials.</p>
 </div>
}

export function AdminContentReports(){
 const pageSize=25
 const [rows,setRows]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const [status,setStatus]=useState('pending'),[page,setPage]=useState(0),[total,setTotal]=useState(0)
 const [pendingCount,setPendingCount]=useState(null)
 const running=useRef(false)
 const query=async(filter,index)=>{
  const {data,error,count}=await supabase.from('workset_content_reports')
   .select('id,reported_user_id,content_kind,reason,evidence,created_at,status,resolved_at',{count:'exact'})
   .eq('status',filter).order('created_at',{ascending:filter==='pending'}).order('id',{ascending:true})
   .range(index*pageSize,(index+1)*pageSize-1)
  if(error||!Array.isArray(data)||!Number.isInteger(count))throw error||Error('Missing reports')
  if(index>0&&!data.length)return query(filter,index-1)
  setRows(data);setTotal(count);setStatus(filter);setPage(index)
  if(filter==='pending')setPendingCount(count)
 }
 const load=async(filter=status,index=page)=>{
  if(running.current)return
  running.current=true;setBusy(true);setRows(null);setMessage('')
  try{await query(filter,index)}
  catch{setMessage('Unable to load reports. Check moderation access and database setup.')}
  finally{running.current=false;setBusy(false)}
 }
 useEffect(()=>{void load('pending',0)},[])
 const checkRestriction=async row=>{
  if(running.current)return
  running.current=true;setBusy(true);setMessage('')
  try{
   const {data,error}=await supabase.rpc('workset_posting_status',{p_report:row.id})
   if(error||typeof data?.restricted!=='boolean'||(data.restricted&&!Number.isFinite(Date.parse(data.expires_at))))throw error||Error('Status not confirmed')
   setMessage(data.restricted?'Posting restricted until '+new Date(data.expires_at).toLocaleString()+'.':'No active posting restriction.')
  }catch{setMessage('Could not confirm the posting status.')}
  finally{running.current=false;setBusy(false)}
 }
 const decide=async(row,action,days=null)=>{
  if(running.current||(days===null?row.status!=='pending':!['removed','reviewed'].includes(row.status)))return
  running.current=true;setBusy(true);setMessage('')
  try{
   const prompt=days!==null?(days?'Restrict this reported member from posting for '+days+' day(s)? Confirm that the violation warrants this decision. Private fitness tracking remains available.':'Lift the current social posting restriction for this member?'):(action==='reviewed'?'Mark this member report reviewed without removing content or changing account access?':action==='removed'?'Permanently remove only this reported content? The report evidence will remain.':'Dismiss this report without removing content?')
   if(!await confirmWorkset(prompt,{title:'Confirm moderation decision',confirmLabel:'Confirm',cancelLabel:'Cancel'}))return
   const {data:identity,error:identityError}=await supabase.auth.getUser()
   if(identityError||!identity?.user?.id)throw Error('Administrator session required')
   const {data,error}=days===null
    ?await supabase.rpc('workset_resolve_content_report',{p_report:row.id,p_action:action,p_expected_user:identity.user.id})
    :await supabase.rpc('workset_restrict_reported_member',{p_report:row.id,p_days:days,p_expected_user:identity.user.id})
   if(error||(days===null?data!==action:typeof data!=='string'||!Number.isFinite(Date.parse(data))))throw error||Error('Unconfirmed decision')
   const result=days===null?(action==='reviewed'?'Member report reviewed.':action==='removed'?'Reported content removed.':'Report dismissed.'):(days?'Posting restricted until '+new Date(data).toLocaleString()+'.':'Posting restriction lifted.')
   if(days===null){
    setRows(null)
    try{await query(status,page)}catch{setMessage(result+' Reload reports to refresh the queue.');return}
   }
   setMessage(result)
  }catch{setMessage('Could not confirm this decision. Reload reports before retrying.');setRows(null)}
  finally{running.current=false;setBusy(false)}
 }
 return <section className="simple-card" aria-label="Community moderation reports">
  <div className="section-heading"><h3>Community reports</h3>{pendingCount!==null&&<b className="feedback-count" aria-label={pendingCount+' pending reports'}>{pendingCount}</b>}</div><p className="helper-text">Administrator-only review of submitted content, not unrestricted access to conversations. Pending reports are shown oldest first.</p>
  <label>Report status<select value={status} disabled={busy} onChange={e=>load(e.target.value,0)}><option value="pending">Pending review</option><option value="removed">Removed content</option><option value="reviewed">Reviewed member reports</option><option value="dismissed">Dismissed reports</option></select></label>
  <button type="button" className="secondary-action" disabled={busy} onClick={()=>load(status,0)}>{busy?'Working…':rows===null?'Load reports':'Refresh reports'}</button>
  {message&&<p role="status">{message}</p>}
  {rows!==null&&<div>
   <p className="helper-text">{total?('Showing '+(page*pageSize+1)+'–'+(page*pageSize+rows.length)+' of '+total):'No reports in this category.'}</p>
   {rows.map(r=><article key={r.id} className="simple-card"><strong>{r.content_kind==='user'?'Member':r.content_kind==='message'?'Message':'Community post'} · {r.reason}</strong><p style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{r.content_kind==='user'?'Account-level report; no content attached.':r.evidence}</p><small>{new Date(r.created_at).toLocaleString()} · Report {r.id}</small><p className="helper-text">Reported account: {r.reported_user_id}</p><p>Status: {r.status}{r.resolved_at?' · '+new Date(r.resolved_at).toLocaleString():''}</p>{['removed','reviewed'].includes(r.status)&&<div>{[1,7,30].map(days=><button key={days} type="button" className="secondary-action" disabled={busy} onClick={()=>decide(r,null,days)}>Restrict posting for {days} {days===1?'day':'days'}</button>)}<button type="button" className="secondary-action" disabled={busy} onClick={()=>decide(r,null,0)}>Lift posting restriction</button><button type="button" className="secondary-action" disabled={busy} onClick={()=>checkRestriction(r)}>Check current restriction</button></div>}{r.status==='pending'&&<div><button type="button" className="secondary-action" disabled={busy} onClick={()=>decide(r,'dismissed')}>Dismiss report</button>{r.content_kind==='user'?<button type="button" className="secondary-action" disabled={busy} onClick={()=>decide(r,'reviewed')}>Mark reviewed</button>:<button type="button" className="danger-lite" disabled={busy} onClick={()=>decide(r,'removed')}>Remove reported content</button>}</div>}</article>)}
   {total>pageSize&&<div><button type="button" className="secondary-action" disabled={busy||page===0} onClick={()=>load(status,page-1)}>Previous</button><button type="button" className="secondary-action" disabled={busy||(page+1)*pageSize>=total} onClick={()=>load(status,page+1)}>Next</button></div>}
  </div>}
 </section>
}
