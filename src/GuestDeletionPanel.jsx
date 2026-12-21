import {useEffect,useRef,useState,useMemo} from 'react'
import {createGuestDeletionClient,guestDeletionPreview} from './guestDeletionClient.js'
import './accountDeletion.css'
// This component is only mounted by MePage in an explicitly local DEV build.
// A fixture may inject a request function; the default never contacts hosted Auth.
export default function GuestDeletionPanel({session,request:injected}){
 const token=session?.access_token
 const request=useMemo(()=>injected||createGuestDeletionClient({token}),[injected,token])
 const [status,setStatus]=useState(null),[challenge,setChallenge]=useState(null),[word,setWord]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const epoch=useRef(0),lock=useRef(false)
 const clear=()=>{setChallenge(null);setWord('')}
 const run=async(action,proof)=>{
  if(lock.current)return
  lock.current=true;setBusy(true);setMessage('')
  const revision=epoch.current
  try{
   const value=await request(action,proof)
   if(revision!==epoch.current)return
   if(action==='guest_challenge'){setChallenge(value);setWord('')}
   else{setStatus(value.status);clear()}
  }catch{
   if(revision===epoch.current){setStatus(null);clear();setMessage('Request not confirmed. Check account status before trying again.')}
  }finally{if(revision===epoch.current){lock.current=false;setBusy(false)}}
 }
 useEffect(()=>{epoch.current++;lock.current=false;setBusy(false);setStatus(null);setMessage('');clear();void run('status');return()=>{epoch.current++}},[request])
 const confirm=event=>{
  event.preventDefault()
  if(status!=='active'||!challenge||word!=='DELETE'||busy)return
  if(Date.parse(challenge.expiresAt)<=Date.now()){clear();setMessage('Confirmation expired. Start a new confirmation.');return}
  const proof=challenge.challenge
  clear()
  void run('guest_delete_now',proof)
 }
 if(!injected&&(!guestDeletionPreview||session?.user?.is_anonymous!==true))return null
 return <section className="simple-card ws-deletion-panel" aria-label="Guest account deletion preview">
  <h3>Delete guest account</h3>
  <p>Local synthetic-account preview only. No account or workout data will be erased. Export anything you want to retain before permanent deletion is enabled.</p>
  {status==='purging'?<p role="status">Deletion request recorded in the isolated test database. No data has been erased.</p>:null}
  {status==='active'&&!challenge&&<button type="button" disabled={busy} onClick={()=>run('guest_challenge')}>Request permanent guest deletion</button>}
  {status==='active'&&challenge&&<form className="ws-deletion-confirm" onSubmit={confirm}>
   <p>Permanent deletion cannot be undone. No password or email is required. This confirmation expires in five minutes.</p>
   <label>Type DELETE to confirm<input autoComplete="off" value={word} onChange={e=>setWord(e.target.value)} disabled={busy}/></label>
   <button type="submit" disabled={busy||word!=='DELETE'}>Confirm guest deletion request</button>
   <button type="button" disabled={busy} onClick={clear}>Cancel</button>
  </form>}
  <button type="button" disabled={busy} onClick={()=>{clear();void run('status')}}>{busy?'Checking…':'Check guest account status'}</button>
  {message&&<p role="alert">{message}</p>}
 </section>
}
