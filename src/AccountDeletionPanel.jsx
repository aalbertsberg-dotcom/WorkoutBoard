import {useEffect,useRef,useState} from 'react'
import {createAccountDeletionClient,deletionChoices} from './accountDeletionClient.js'
import {supabase} from './supabase'
import './accountDeletion.css'
import {accountLifecycleEnabled} from './accountAccessRules.js'

// Not enabled in production. Requires server activation, app-wide sign-in
// gate, and offline/realtime integration tests before enabling this flag.
export const deletionPreviewEnabled=accountLifecycleEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,import.meta.env.VITE_WORKSET_DELETION_PRODUCTION,import.meta.env.VITE_SUPABASE_URL)
const labels={schedule:'Delete with 30-day recovery',delete_now:'Permanently delete now',restore:'Restore my account'}
const descriptions={
 schedule:'Your account will be unavailable. You can explicitly restore it within 30 days. After the displayed deadline, permanent deletion begins.',
 delete_now:'Your account will become unavailable immediately and permanent deletion begins. You cannot undo this choice.',
 restore:'Cancel scheduled deletion and regain account access. Your original recovery deadline will not be extended by signing in.'
}
const defaultRequest=createAccountDeletionClient({invoke:(...args)=>supabase.functions.invoke(...args)})
export default function AccountDeletionPanel({request=defaultRequest,onStatusChange=()=>{}}){
 const [current,setCurrent]=useState(null),[choice,setChoice]=useState(null)
 const [password,setPassword]=useState(''),[confirmed,setConfirmed]=useState(false)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const lock=useRef(false),mounted=useRef(false)
 const refresh=async()=>{
  if(lock.current)return
  lock.current=true;setBusy(true);setMessage('');setChoice(null);setPassword('');setConfirmed(false)
  try{const status=await request('status');if(mounted.current){setCurrent(status);onStatusChange(status)}}
  catch{if(mounted.current){setCurrent(null);setMessage('Account status is unavailable. Reconnect and check again.')}}
  finally{lock.current=false;if(mounted.current)setBusy(false)}
 }
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false}},[request])
 const select=action=>{setChoice(action);setPassword('');setConfirmed(false);setMessage('')}
 const submit=async event=>{
  event.preventDefault()
  if(lock.current||!choice||!confirmed||!password||!deletionChoices(current?.status,current?.intakeEnabled!==false).includes(choice))return
  lock.current=true;setBusy(true);setMessage('')
  try{
   const status=await request(choice,password)
   if(mounted.current){setCurrent(status);setChoice(null);onStatusChange(status)}
  }catch{
   // Ambiguous outcome: hide mutation controls until a fresh server status.
   if(mounted.current){setCurrent(null);setChoice(null);setMessage('The request could not be confirmed. Check your account status before taking another action.');onStatusChange(null)}
  }finally{lock.current=false;if(mounted.current){setPassword('');setConfirmed(false);setBusy(false)}}
 }
 return <section className="simple-card ws-deletion-panel" aria-label="Account deletion and recovery">
  <div className="section-heading"><div><span className="card-label">ACCOUNT MANAGEMENT</span><h3>Delete or recover account</h3></div></div>
  {current?.intakeEnabled===false&&<p>New deletion requests are temporarily paused. Contact support if needed.</p>}
  {current?.status==='active'&&current.intakeEnabled!==false&&<p>Choose recoverable deletion or permanent deletion. Download any training data you want to keep first.</p>}
  {current?.status==='scheduled'&&<div role="status"><strong>Account scheduled for deletion</strong><p>Recovery deadline: {new Date(current.purgeAt).toLocaleString()}. Sign-in alone does not restore your account.</p></div>}
  {current?.status==='purging'&&<div role="status"><strong>Permanent deletion in progress</strong><p>Recovery is no longer available. A confirmation will be sent to your confirmed email when processing completes, where possible.</p></div>}
  {current?.status==='deleted'&&<p role="status">Account deletion completed.</p>}
  {!choice&&<div className="ws-deletion-actions">{deletionChoices(current?.status,current?.intakeEnabled!==false).map(action=><button type="button" key={action} disabled={busy} onClick={()=>select(action)}>{labels[action]}</button>)}</div>}
  {choice&&<form className="ws-deletion-confirm" onSubmit={submit}>
   <h4>{labels[choice]}</h4><p>{descriptions[choice]}</p>
   <label>Confirm your current password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></label>
   <label className="ws-deletion-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={busy}/>I understand and want to {choice==='restore'?'restore my account':choice==='delete_now'?'permanently delete my account':'schedule account deletion'}.</label>
   <div className="ws-deletion-actions"><button type="submit" disabled={busy||!confirmed||!password}>{busy?'Processing…':labels[choice]}</button><button type="button" disabled={busy} onClick={()=>select(null)}>Cancel</button></div>
  </form>}
  <button type="button" disabled={busy} onClick={refresh}>{busy?'Checking…':'Check account status'}</button>
  {message&&<p role="alert">{message}</p>}
 </section>
}
