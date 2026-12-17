import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {useAccountAccess} from '../../src/useAccountAccess.js'
import {createAccountGatedFetch} from '../../src/localAccountAccess.js'
const userId='00000000-0000-4000-8000-000000000001',sid='00000000-0000-4000-8000-000000000002'
const token='header.'+btoa(JSON.stringify({sub:userId,session_id:sid})).replace(/=+$/,'')+'.signature'
const active={user:{id:userId},access_token:token}
let held=false,releases=[],status='active',calls=0
const makeRequest=()=>async()=>{if(held)await new Promise(resolve=>{releases.push(resolve)});return {status}}
const fetcher=createAccountGatedFetch({origin:location.origin,fetchImpl:async()=>{calls++;return {ok:true}}})
function Fixture(){
 const [session,setSession]=useState(active),[result,setResult]=useState('')
 const access=useAccountAccess(session,{enabled:true,makeRequest})
 const send=async()=>{try{await fetcher(location.origin+'/rest/v1/test',{headers:{Authorization:'Bearer '+token}});setResult('sent '+calls)}catch{setResult('blocked '+calls)}}
 return <><output aria-label="Account route">{access.route}</output>
 <button onClick={()=>{held=true}}>Hold status</button><button onClick={()=>{held=false;for(const release of releases.splice(0))release()}}>Release status</button>
 <button onClick={()=>{status='scheduled';access.onStatusChange({status})}}>Suspend account</button>
 <button onClick={()=>setSession({user:active.user,offline:true,local_session_id:sid})}>Recover local session</button>
 <button onClick={send}>Try remote write</button><output aria-label="Remote result">{result}</output></>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
