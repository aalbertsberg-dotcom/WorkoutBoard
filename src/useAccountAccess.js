import {createClient} from '@supabase/supabase-js'
import {checkDeviceReceipt,registerDeviceReceipt,receiptOwners,erasedPrefix,erasedOnDevice,validErasureOwner,erasedOwners} from './deviceErasure.js'
import {cleanupVerifiedDeviceOwner} from './deviceErasureCleanup.js'
import {useCallback,useEffect,useRef,useState} from 'react'
import {accountAccessRoute,accountLifecycleEnabled} from './accountAccessRules.js'
import {readStartupBatch} from './startupDeadline.js'
import {hasLocalAccess,rememberLocalAccess,clearLocalAccess,grantRemoteAccess,revokeRemoteAccess,localAccessKey} from './localAccountAccess.js'
import {createAccountDeletionClient} from './accountDeletionClient.js'
import {createGuestDeletionClient} from './guestDeletionClient.js'
import {supabase,cleanupVerifiedErasedAuth} from './supabase'
export const deletionPreviewEnabled=accountLifecycleEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,import.meta.env.VITE_WORKSET_DELETION_PRODUCTION,import.meta.env.VITE_SUPABASE_URL)
// A separate anonymous client can check a receipt after its Auth token is revoked.
const receiptClient=deletionPreviewEnabled?createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'workset-erasure-proof-anonymous'}}):null
const requestForToken=(token)=>createAccountDeletionClient({invoke:(name,options)=>supabase.functions.invoke(name,{...options,headers:{Authorization:'Bearer '+token}})})
export function useAccountAccess(session,{enabled=deletionPreviewEnabled,makeRequest=requestForToken,statusTimeoutMs=8000}={}){
 const userId=session?.user?.id||null,token=session?.access_token||null
 const [verified,setVerified]=useState(null),[online,setOnline]=useState(()=>navigator.onLine!==false)
 const [,setLocalRevision]=useState(0)
 const generation=useRef(0),identity=useRef({userId,token})
 identity.current={userId,token}
 const request=useCallback((...args)=>makeRequest(token)(...args),[token,makeRequest])
 const guestRequest=useCallback((...args)=>createGuestDeletionClient({token,enabled,invoke:(...params)=>supabase.functions.invoke(...params)})(...args),[token,enabled])
 const stillCurrent=()=>identity.current.userId===userId&&identity.current.token===token
 const refresh=useCallback(async()=>{
  if(!enabled||!userId||!token)return
  const revision=++generation.current
  if(navigator.onLine===false){revokeRemoteAccess();setOnline(false);return}
  setOnline(true)
  try{
   // Bound verification; the existing identity/generation checks still
   // reject stale results, and a timed-out request cannot grant access later.
   const result=await readStartupBatch(()=>request('status'),{timeoutMs:statusTimeoutMs})
   if(revision===generation.current&&identity.current.userId===userId&&identity.current.token===token){
    if(result.status==='active'&&navigator.onLine!==false){rememberLocalAccess(session);grantRemoteAccess(session)}
    else {revokeRemoteAccess();clearLocalAccess()}
    setVerified({userId,token,status:result.status})
   }
  }catch{
   if(revision===generation.current&&identity.current.userId===userId&&identity.current.token===token){revokeRemoteAccess();setVerified({userId,token,status:'unavailable'})}
  }
 },[enabled,userId,token,request,statusTimeoutMs])
 const onStatusChange=useCallback(result=>{
  if(!enabled||!userId||!token||identity.current.userId!==userId||identity.current.token!==token)return
  ++generation.current
  if(result?.status==='active'&&navigator.onLine!==false){rememberLocalAccess(session);grantRemoteAccess(session)}
  else{revokeRemoteAccess();clearLocalAccess()}
  setVerified({userId,token,status:result?.status||'unavailable'})
 },[enabled,userId,token])
 useEffect(()=>{
  if(!enabled)return
  const lost=()=>{++generation.current;revokeRemoteAccess();setOnline(false)}
  const reconnect=()=>{revokeRemoteAccess();setVerified(null);setOnline(true);void refresh()}
  const localChanged=e=>{if(e.key===localAccessKey||e.key===null){setLocalRevision(v=>v+1);if(!hasLocalAccess(session)){revokeRemoteAccess();setVerified(null);void refresh()}}}
  const visible=()=>{if(document.visibilityState==='visible')void refresh()}
  void refresh()
  window.addEventListener('offline',lost)
  window.addEventListener('online',reconnect)
  window.addEventListener('focus',visible)
  window.addEventListener('storage',localChanged)
  document.addEventListener('visibilitychange',visible)
  const timer=setInterval(visible,30000)
  return()=>{++generation.current;clearInterval(timer);window.removeEventListener('offline',lost);window.removeEventListener('online',reconnect);window.removeEventListener('focus',visible);window.removeEventListener('storage',localChanged);document.removeEventListener('visibilitychange',visible)}
 },[enabled,userId,token,refresh])
 // A recovered tokenless session may briefly wait for Auth on reconnect.
 // If no real token arrives, offer recovery rather than an endless splash.
 useEffect(()=>{
  if(!enabled||!userId||token||!online)return
  const timer=setTimeout(()=>{
   if(identity.current.userId!==userId||identity.current.token!==null)return
   revokeRemoteAccess()
   setVerified(previous=>previous?.userId===userId&&['scheduled','purging','deleted'].includes(previous.status)?previous:{userId,token:null,status:'unavailable'})
  },statusTimeoutMs)
  return()=>clearTimeout(timer)
 },[enabled,userId,token,online,statusTimeoutMs])
 const route=accountAccessRoute({enabled,session,verified,online,localVerified:hasLocalAccess(session)})
 const [erasureRevision,setErasureRevision]=useState(0)
 const registered=useRef(null)
 const cleanedDurable=useRef(new Set())
 useEffect(()=>{
  if(!enabled||!receiptClient||route!=='active'||!userId||!token||registered.current===userId)return
  let live=true
  void registerDeviceReceipt({id:userId,client:supabase}).then(ok=>{if(live&&ok)registered.current=userId}).catch(()=>{})
  return()=>{live=false}
 },[enabled,route,userId,token])
 useEffect(()=>{
  if(!enabled||!receiptClient)return
  let live=true,busy=false
  const scan=async()=>{
   if(busy)return
   busy=true
   try{
    // Local cleanup can be retried without network access, including in tabs
    // which did not receive the original storage event.
    if(erasedOwners().length&&live)setErasureRevision(v=>v+1)
    if(navigator.onLine===false)return
    for(const id of receiptOwners()){
     if(!live)break
     try{if(await checkDeviceReceipt({id,client:receiptClient})&&live)setErasureRevision(v=>v+1)}catch{}
    }
   }finally{busy=false}
  }
  const changed=e=>{if(e.key?.startsWith(erasedPrefix))setErasureRevision(v=>v+1)}
  void scan()
  window.addEventListener('online',scan);window.addEventListener('focus',scan);window.addEventListener('storage',changed)
  const timer=setInterval(scan,30000)
  return()=>{live=false;clearInterval(timer);window.removeEventListener('online',scan);window.removeEventListener('focus',scan);window.removeEventListener('storage',changed)}
 },[enabled])
 useEffect(()=>{
  if(!enabled||!receiptClient)return
  let live=true
  // Run after the root layout effect stops replay for the confirmed account.
  void(async()=>{
   let ids=[]
   try{ids=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k?.startsWith(erasedPrefix)).map(k=>k.slice(erasedPrefix.length)).filter(validErasureOwner)}catch{return}
   for(const id of ids){
    if(!live||!erasedOnDevice(id))continue
    try{
     await cleanupVerifiedErasedAuth()
     const result=await cleanupVerifiedDeviceOwner(id,{durable:!cleanedDurable.current.has(id)})
     if(result.complete)cleanedDurable.current.add(id)
    }catch{/* keep the proof and marker; retry on next scan */}
   }
  })()
  return()=>{live=false}
 },[enabled,route,erasureRevision])
 return {route,request,guestRequest,refresh,onStatusChange}
}
