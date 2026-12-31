import PrivacyPolicyLink from './PrivacyPolicyLink.jsx'
import {useState} from 'react'
import AccountDeletionPanel from './AccountDeletionPanel.jsx'
import GuestDeletionPanel from './GuestDeletionPanel.jsx'
export default function AccountAccessScreen({access,onSignOut,session}){
 const [error,setError]=useState(''),[busy,setBusy]=useState(false)
 const signOut=async()=>{if(busy)return;setBusy(true);setError('');try{await onSignOut()}catch{setError('Could not sign out. Reconnect and try again.')}finally{setBusy(false)}}
 // Normal in-flight verification is not an account problem. Keep the
 // fail-closed gate mounted without exposing workouts or recovery controls.
 if(access.route==='checking')return <main className="loading-screen ws-account-loading"><img src={import.meta.env.BASE_URL+'icon.svg'} alt="" width="64" height="64"/><div role="status">Opening WorkSet…</div></main>
 return <main className="app"><section className="simple-card ws-deletion-panel" aria-label="Account access">
  <h2>{access.route==='deleted'?'Account deleted':access.route==='recovery'?'Account recovery':'Reconnect to verify account access'}</h2>
  {access.route==='deleted'?<p>Deletion has been confirmed. WorkSet is removing the local data for this account. You can sign out of this device.</p>:access.route==='recovery'?(session?.user?.is_anonymous===true?<GuestDeletionPanel session={session} hosted request={access.guestRequest} onStatusChange={access.onStatusChange}/>:<AccountDeletionPanel request={access.request} onStatusChange={access.onStatusChange}/>):<><p>WorkSet must verify your account before opening your workouts. Saved drafts and pending changes are not cleared.</p><button type="button" className="wide-button" onClick={session?.access_token?access.refresh:()=>window.location.reload()}>Check account status</button></>}
  <PrivacyPolicyLink/>
  <button type="button" className="secondary-action" onClick={signOut} disabled={busy}>Sign out</button>
  {error&&<p role="alert">{error}</p>}
 </section></main>
}
