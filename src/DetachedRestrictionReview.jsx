import {useEffect,useRef,useState} from 'react'
import {supabase} from './supabase'

export default function DetachedRestrictionReview({userId}){
 const [result,setResult]=useState(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const mounted=useRef(true),running=useRef(false)
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
 const run=async(action)=>{
  if(running.current)return
  running.current=true;setBusy(true);setMessage('')
  try{
   const {data:auth,error:authError}=await supabase.auth.getUser()
   if(authError||!auth?.user?.id)throw Error('Administrator session unavailable')
   const {data,error}=await supabase.rpc('workset_admin_review_detached_restriction',{p_target:userId,p_expected_user:auth.user.id,p_action:action,p_expected_expiry:action==='lift'?result?.expires_at:null})
   if(error||!['active','none','changed','lifted'].includes(data?.status))throw Error('Review unavailable')
   if(!mounted.current)return
   setConfirm(false);setResult(data)
   if(data.status==='lifted')setMessage('Posting restriction lifted.')
   if(data.status==='changed')setMessage('Restriction changed. Review again before lifting.')
  }catch{if(mounted.current){setResult(null);setConfirm(false);setMessage('Restriction review unavailable. No change confirmed.')}}
  finally{running.current=false;if(mounted.current)setBusy(false)}
 }
 return <section className="simple-card" aria-label="Detached posting restriction"><h3>Detached posting restriction</h3>
  <p className="helper-text">Review a posting restriction whose original report no longer exists. The report and reporter are not restored.</p>
  <button type="button" className="secondary-action" disabled={busy} onClick={()=>{setConfirm(false);void run('inspect')}}>Check restriction</button>
  {result?.status==='none'&&<p>No active detached restriction.</p>}
  {result?.status==='active'&&<><p>Restricted until {new Date(result.expires_at).toLocaleString()}.</p>{confirm?<><p>Lift this posting restriction now?</p><button type="button" className="secondary-action" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button><button type="button" className="danger-lite" disabled={busy} onClick={()=>void run('lift')}>Confirm lift</button></>:<button type="button" className="secondary-action" disabled={busy} onClick={()=>setConfirm(true)}>Lift restriction</button>}</>}
  {message&&<p role="status">{message}</p>}
 </section>
}
