import {useCallback,useEffect,useRef,useState} from 'react'
import {accountAccessRoute,accountGateEnabled} from './accountAccessRules.js'
import {createAccountDeletionClient} from './accountDeletionClient.js'
import {supabase} from './supabase'
export const deletionPreviewEnabled=accountGateEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,import.meta.env.VITE_SUPABASE_URL)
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
 return {route:accountAccessRoute({enabled,session,verified,online}),request,refresh,onStatusChange}
}
