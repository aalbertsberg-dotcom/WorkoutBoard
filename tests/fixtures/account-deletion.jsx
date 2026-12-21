import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import GuestDeletionPanel from '../../src/GuestDeletionPanel.jsx'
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
const guestRequest=async(action,proof)=>{
 if(action==='status')return {status}
 if(action==='guest_challenge')return {challenge:'a'.repeat(64),expiresAt:'2099-01-01T00:00:00Z'}
 if(action==='guest_delete_now'&&proof==='a'.repeat(64)){status='purging';return {status}}
 throw Error('Invalid fixture action')
}
function Fixture(){
 if(new URLSearchParams(location.search).get('guest')==='true')return <GuestDeletionPanel session={{user:{is_anonymous:true}}} request={guestRequest}/>
 return <MemberFixture/>
}
function MemberFixture(){
 const [current,setCurrent]=useState(null)
 return <><AccountDeletionPanel request={request} onStatusChange={value=>setCurrent(value?.status||'unknown')}/><output aria-label="Confirmed account status">{current||'checking'}</output></>
}
createRoot(document.getElementById('root')).render(<Fixture/>)
