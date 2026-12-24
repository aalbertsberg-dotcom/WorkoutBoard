import {useEffect,useRef,useState} from 'react'

// Permission checks are independent of workout loading. Never trust cached roles.
export function useAdminAccess(session,{client,enabled=true}={}){
 const owner=enabled?session?.user?.id||null:null
 const token=owner?session?.access_token||null:null
 const [result,setResult]=useState(null),[online,setOnline]=useState(()=>navigator.onLine!==false)
 const identity=useRef({owner,token})
 identity.current={owner,token}
 const retryRef=useRef(()=>{})
 useEffect(()=>{
  let live=true,revision=0,request=null,retryTimer=null,retries=0
  const current=()=>live&&identity.current.owner===owner&&identity.current.token===token
  const cancel=()=>{
   ++revision;request?.abort();request=null
   clearTimeout(retryTimer);retryTimer=null
  }
  const refresh=async()=>{
   if(!current()||!owner||!token||navigator.onLine===false||request)return
   clearTimeout(retryTimer);retryTimer=null
   const controller=new AbortController(),id=++revision
   request=controller
   try{
    const {data,error}=await client.rpc('is_workout_admin').abortSignal(controller.signal)
    if(!current()||revision!==id||controller.signal.aborted||navigator.onLine===false)return
    if(error||typeof data!=='boolean')throw error||Error('Invalid permission response')
    retries=0
    setResult({owner,token,status:data===true?'verified':'denied'})
   }catch{
    if(!current()||revision!==id||controller.signal.aborted||navigator.onLine===false)return
    setResult({owner,token,status:'unavailable'})
    if(retries<2){
     const delay=[3000,10000][retries++]
     retryTimer=setTimeout(()=>{retryTimer=null;void refresh()},delay)
    }
   }finally{if(request===controller)request=null}
  }
  const lost=()=>{cancel();if(current()){setOnline(false);setResult(null)}}
  const reconnect=()=>{
   if(!current())return
   cancel();retries=0;setOnline(navigator.onLine!==false);setResult(null);void refresh()
  }
  const visible=()=>{if(document.visibilityState!=='hidden'&&navigator.onLine!==false)void refresh()}
  const retry=()=>{retries=0;void refresh()}
  retryRef.current=retry
  setOnline(navigator.onLine!==false);setResult(null)
  if(owner&&token){
   void refresh()
   window.addEventListener('offline',lost)
   window.addEventListener('online',reconnect)
   window.addEventListener('focus',visible)
   document.addEventListener('visibilitychange',visible)
  }
  return()=>{
   live=false;cancel()
   if(retryRef.current===retry)retryRef.current=()=>{}
   window.removeEventListener('offline',lost)
   window.removeEventListener('online',reconnect)
   window.removeEventListener('focus',visible)
   document.removeEventListener('visibilitychange',visible)
  }
 },[owner,token,client])
 const status=!owner?'denied':!online||navigator.onLine===false||!token?'offline':result?.owner===owner&&result?.token===token?result.status:'checking'
 return {isAdmin:status==='verified',status,retry:()=>retryRef.current()}
}
