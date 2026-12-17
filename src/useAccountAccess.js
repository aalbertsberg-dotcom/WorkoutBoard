import {createClient} from '@supabase/supabase-js'
import {checkDeviceReceipt,registerDeviceReceipt,receiptOwners,receiptPrefix,erasedPrefix,erasedOnDevice,purgeKnownOwnerStorage,validErasureOwner,erasedOwners} from './deviceErasure.js'
import {purgeDeletedAccountOfflineQueue} from './offline.js'
import {purgeDeletedAccountDurableDrafts} from './durableStore.js'
import {useCallback,useEffect,useRef,useState} from 'react'
import {accountAccessRoute,accountGateEnabled} from './accountAccessRules.js'
import {createAccountDeletionClient} from './accountDeletionClient.js'
import {supabase} from './supabase'
export const deletionPreviewEnabled=accountGateEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,import.meta.env.VITE_SUPABASE_URL)
// A separate anonymous client can check a receipt after its Auth token is revoked.
const receiptClient=deletionPreviewEnabled?createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'workset-erasure-proof-anonymous'}}):null
const requestForToken=(token)=>createAccountDeletionClient({invoke:(name,options)=>supabase.functions.invoke(name,{...options,headers:{Authorization:'Bearer '+token}})})
export function useAccountAccess(session,{enabled=deletionPreviewEnabled,makeRequest=requestForToken}={}){
 const userId=session?.user?.id||null,token=session?.access_token||null
 const [verified,setVerified]=useState(null),[online,setOnline]=useState(()=>navigator.onLine!==false)
 const generation=useRef(0),identity=useRef({userId,token})
 identity.current={userId,token}
 const request=useCallback((...args)=>makeRequest(token)(...args),[token,makeRequest])
 const stillCurrent=()=>identity.current.userId===userId&&identity.current.token===token
 const refresh=useCallback(async()=>{
  if(!enabled||!userId||!token)return
  const revision=++generation.current
  if(navigator.onLine===false){setOnline(false);setVerified({userId,token,status:'unavailable'});return}
  setOnline(true)
  try{
   const result=await request('status')
   if(revision===generation.current&&identity.current.userId===userId&&identity.current.token===token)setVerified({userId,token,status:result.status})
  }catch{
   if(revision===generation.current&&identity.current.userId===userId&&identity.current.token===token)setVerified({userId,token,status:'unavailable'})
  }
 },[enabled,userId,token,request])
 const onStatusChange=useCallback(result=>{
  if(!enabled||!userId||!token||identity.current.userId!==userId||identity.current.token!==token)return
  ++generation.current
  setVerified({userId,token,status:result?.status||'unavailable'})
 },[enabled,userId,token])
 useEffect(()=>{
  if(!enabled||!userId||!token)return
  const lost=()=>{++generation.current;setOnline(false);setVerified({userId,token,status:'unavailable'})}
  const reconnect=()=>{setOnline(true);void refresh()}
  const visible=()=>{if(document.visibilityState==='visible')void refresh()}
  void refresh()
  window.addEventListener('offline',lost)
  window.addEventListener('online',reconnect)
  window.addEventListener('focus',visible)
  document.addEventListener('visibilitychange',visible)
  const timer=setInterval(visible,30000)
  return()=>{++generation.current;clearInterval(timer);window.removeEventListener('offline',lost);window.removeEventListener('online',reconnect);window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible)}
 },[enabled,userId,token,refresh])
 const route=accountAccessRoute({enabled,session,verified,online})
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
     purgeKnownOwnerStorage(id)
     if(!cleanedDurable.current.has(id)){
      const scope={userId:id,confirmedDeletedUserId:id}
      const [queue,drafts]=await Promise.all([purgeDeletedAccountOfflineQueue(scope),purgeDeletedAccountDurableDrafts(scope)])
      if(queue.complete&&drafts.complete){purgeKnownOwnerStorage(id);localStorage.removeItem(receiptPrefix+id);cleanedDurable.current.add(id)}
     }
    }catch{/* keep the proof and marker; retry on next scan */}
   }
  })()
  return()=>{live=false}
 },[enabled,route,erasureRevision])
 return {route,request,refresh,onStatusChange}
}
