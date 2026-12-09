import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {DialogPortal} from '../../src/worksetDialogs.jsx'
import PocketMode from '../../src/PocketMode.jsx'
import AccountAccessScreen from '../../src/AccountAccessScreen.jsx'
import {useAccountAccess} from '../../src/useAccountAccess.js'
import AccountDeletionPanel from '../../src/AccountDeletionPanel.jsx'
import SmartProgramBuilder from '../../src/SmartProgramBuilder.jsx'
import '../../src/styles.css'

// Synthetic-only account lifecycle; never contacts the actual service.
let deletionState={status:'active',purgeAt:null}
const deletionRequest=async(action,password)=>{
 if(action==='status')return deletionState
 if(password!=='fixture-password')throw Error('Verification failed')
 if(action==='schedule')deletionState={status:'scheduled',purgeAt:'2027-01-08T14:00:00.000Z'}
 if(action==='restore')deletionState={status:'active',purgeAt:null}
 if(action==='delete_now')deletionState={status:'purging',purgeAt:'2026-12-09T14:00:00.000Z'}
 return deletionState
}
const mockAccessRequest=()=>deletionRequest
function AccessFixture(){
 const [session,setSession]=useState({user:{id:'a'},access_token:'test-token'})
 const access=useAccountAccess(session,{enabled:true,makeRequest:mockAccessRequest})
 if(access.route==='signin')return <p>Signed out</p>
 if(access.route!=='active')return <AccountAccessScreen access={access} onSignOut={async()=>setSession(null)}/>
 return <section aria-label="Active workout app"><h2>Workout data visible</h2><AccountDeletionPanel request={access.request} onStatusChange={access.onStatusChange}/></section>
}
function TestFixture(){
  const [confirming,setConfirming]=useState(false)
  const [pocket,setPocket]=useState(false)
  const [templateRemoved,setTemplateRemoved]=useState(false)
  const [generated,setGenerated]=useState('')
  if(new URLSearchParams(window.location.search).has('access'))return <AccessFixture/>
  return <>
    <main style={{minHeight:'150vh',padding:20}}>
      <h1>WorkSet mobile test fixture</h1>
      <div style={{height:'105vh'}} aria-hidden="true"/>
      <button type="button" onClick={()=>setConfirming(true)}>Delete workout</button>
      <button type="button" onClick={()=>setPocket(true)}>Open Pocket Mode</button>
      <button type="button" className="danger-lite" onClick={()=>setTemplateRemoved(true)}>Remove template</button>
      {templateRemoved&&<span role="status">Template removal action reached</span>}
      {new URLSearchParams(window.location.search).has('builder')&&<SmartProgramBuilder session={{user:{id:'00000000-0000-4000-8000-000000000001'}}} single onStart={async day=>{setGenerated(day.title);return true}}/>}
      {generated&&<span role="status">Started {generated}</span>}
      {new URLSearchParams(window.location.search).has('deletion')&&<AccountDeletionPanel request={deletionRequest}/>}
    </main>
    {confirming&&<DialogPortal label="Delete this workout?" onDismiss={()=>setConfirming(false)}>
      <h3>Delete this workout?</h3>
      <p>Only this workout will be removed.</p>
      <div className="workset-dialog-actions">
        <button type="button" className="secondary-action" onClick={()=>setConfirming(false)}>Keep workout</button>
        <button type="button" className="danger-action" onClick={()=>setConfirming(false)}>Delete workout permanently</button>
      </div>
    </DialogPortal>}
    {pocket&&<PocketMode activity="walk" elapsed="12:34" distance="0.85 mi" gps="GPS recording" wakeStatus="active" onUnlock={()=>setPocket(false)}/>}
  </>
}
createRoot(document.getElementById('root')).render(<TestFixture/>)
