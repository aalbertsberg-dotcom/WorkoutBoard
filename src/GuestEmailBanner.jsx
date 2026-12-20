import {useState,useRef} from 'react'
import {supabase} from './supabase.js'
import {canLinkGuestEmail,canSetGuestPassword,isGuestAccount,guestConfirmationError} from './guestOnboarding.js'
import {screenCompromisedPassword} from './passwordExposure.js'

const marker=id=>'workset:guest-upgrade:'+id
export function rememberGuest(id){try{if(id)localStorage.setItem(marker(id),'pending')}catch{}}
export function pendingGuestUpgrade(id){try{return Boolean(id&&localStorage.getItem(marker(id))==='pending')}catch{return false}}

// Candidate UI; the entry point remains disabled until the server access
// policy and mail delivery have been independently validated.
export default function GuestEmailBanner({session,appUrl}){
 const owner=session?.user?.id
 const guest=isGuestAccount(session?.user)
 const [email,setEmail]=useState(session?.user?.new_email||'')
 const [password,setPassword]=useState('')
 const [message,setMessage]=useState('')
 const [expanded,setExpanded]=useState(false)
 const [finished,setFinished]=useState(false)
 const [busy,setBusy]=useState(false)
 const lock=useRef(false)
 if(!owner||(!guest&&(!pendingGuestUpgrade(owner)||finished)))return null
 const run=async task=>{
  if(lock.current)return
  lock.current=true;setBusy(true);setMessage('')
  try{await task()}catch{setMessage('Could not complete that request. Your saved workouts have not changed.')}
  finally{lock.current=false;setBusy(false)}
 }
 const link=()=>run(async()=>{
  const address=email.trim()
  if(!address)return
  const {data,error}=await supabase.auth.getUser()
  if(error||!canLinkGuestEmail(owner,data?.user)){setMessage('Open your original guest session to verify its email.');return}
  const pending=String(data.user.new_email||'').trim().toLowerCase()
  const result=pending===address.toLowerCase()
   ?await supabase.auth.resend({type:'email_change',email:address,options:{emailRedirectTo:appUrl()}})
   :await supabase.auth.updateUser({email:address},{emailRedirectTo:appUrl()})
  if(result.error){setMessage(guestConfirmationError(result.error));return}
  setMessage('Confirmation requested. Open the newest email on this device. Check your junk folder if needed.')
 })
 const refresh=()=>run(async()=>{
  const {data,error}=await supabase.auth.refreshSession()
  if(error||data?.session?.user?.id!==owner){setMessage('Could not refresh this account.');return}
  setMessage(isGuestAccount(data.session.user)?'Email is not verified yet. Check your inbox.':'Email verified. Set a password to sign in on other devices.')
 })
 const setLoginPassword=()=>run(async()=>{
  if(password.length<10)return
  const {data,error}=await supabase.auth.getUser()
  if(error||!canSetGuestPassword(owner,data?.user)){setMessage('Verify your email first.');return}
  const screen=await screenCompromisedPassword(password)
  if(screen.status==='compromised'){setMessage('Choose a different password.');return}
  const current=await supabase.auth.getUser()
  if(current.error||!canSetGuestPassword(owner,current.data?.user)){setMessage('Account changed. Reopen the original account.');return}
  const result=await supabase.auth.updateUser({password})
  if(result.error){setMessage('Could not set password. Please try again.');return}
  if(result.data?.user?.id!==owner){setMessage('Account changed. Please reopen the original account.');return}
  try{localStorage.removeItem(marker(owner))}catch{}
  setPassword('');setFinished(true)
 })
 return <section className="simple-card guest-email-banner" aria-label="Finish account setup">
  <div className="section-heading"><div><span className="card-label">ACCOUNT SETUP</span><h3>{guest?'Add email to save your workouts':'Set your password'}</h3></div>{guest&&<button type="button" className="secondary-action" onClick={()=>setExpanded(v=>!v)}>{expanded?'Later':'Verify'}</button>}</div>
  <p className="helper-text">{guest?'Keep training. Verify your email to unlock community features and protect access to your saved workouts.':'Your workouts stay with this account. Set a password so you can sign in again.'}</p>
  {guest&&expanded&&<form className="guest-email-form" onSubmit={e=>{e.preventDefault();void link()}}>
   <label>Email<input type="email" autoComplete="email" required value={email} disabled={busy} onChange={e=>setEmail(e.target.value)}/></label>
   <button type="submit" className="primary-action" disabled={busy}>Send or resend confirmation</button>
   <button type="button" className="secondary-action" disabled={busy} onClick={refresh}>I've verified my email</button>
  </form>}
  {!guest&&<form className="guest-email-form" onSubmit={e=>{e.preventDefault();void setLoginPassword()}}>
   <label>New password<input type="password" autoComplete="new-password" required minLength={10} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
   <button type="submit" className="primary-action" disabled={busy}>Save password</button>
  </form>}
  {message&&<p role="status">{message}</p>}
 </section>
}
