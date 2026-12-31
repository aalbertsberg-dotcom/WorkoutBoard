import React from 'react'
import {createRoot} from 'react-dom/client'
import {useAccountAccess} from '../../src/useAccountAccess.js'
import AccountAccessScreen from '../../src/AccountAccessScreen.jsx'
import {createAccountGatedFetch} from '../../src/localAccountAccess.js'
import '../../src/styles.css'
const userId='00000000-0000-4000-8000-000000000021',sid='00000000-0000-4000-8000-000000000022'
const token='header.'+btoa(JSON.stringify({sub:userId,session_id:sid})).replace(/=+$/,'')+'.signature'
const session={user:{id:userId},access_token:token}
const mode=new URLSearchParams(location.search).get('mode')
let hold=true
const releases=[]
const makeRequest=()=>async()=>{
 if(hold)await new Promise(resolve=>releases.push(resolve))
 return mode==='blocked'?{status:'scheduled',purgeAt:'2099-01-01T00:00:00Z'}:{status:'active',intakeEnabled:true}
}
const gated=createAccountGatedFetch({origin:location.origin,fetchImpl:async()=>({ok:true})})
window.finishAccountCheck=()=>{hold=false;for(const release of releases.splice(0))release()}
window.tryAccountRemote=async()=>{try{await gated(location.origin+'/rest/v1/test',{headers:{Authorization:'Bearer '+token}});return 'allowed'}catch{return 'blocked'}}
function Fixture(){
 const access=useAccountAccess(session,{enabled:true,makeRequest,statusTimeoutMs:mode==='timeout'?3000:8000})
 return access.route==='active'?<main><h1>Today</h1></main>:<AccountAccessScreen access={access} session={session} onSignOut={async()=>{}}/>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
