import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import AccountDeletionPanel from '../../src/AccountDeletionPanel.jsx'
import '../../src/styles.css'
let status='active'
const request=async(action,password)=>{
 if(action==='status')return {status,purgeAt:status==='scheduled'?'2027-01-16T12:00:00Z':null}
 if(password!=='fixture-password')throw Error('Request not confirmed')
 if(action==='schedule')status='scheduled'
 else if(action==='restore')status='active'
 else if(action==='delete_now')status='purging'
 return {status,purgeAt:status==='scheduled'?'2027-01-16T12:00:00Z':status==='purging'?'2026-12-17T12:00:00Z':null}
}
function Fixture(){
 const [current,setCurrent]=useState(null)
 return <><AccountDeletionPanel request={request} onStatusChange={value=>setCurrent(value?.status||'unknown')}/><output aria-label="Confirmed account status">{current||'checking'}</output></>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
