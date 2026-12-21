import {useEffect} from 'react'
import {isVerifiedEmail} from './guestOnboarding.js'
// Best effort only: no loading state, no startup dependency, no offline queue.
// The server derives ownership from its authenticated session and preserves
// any existing handle. A later online event or Friends screen can retry.
export function useInitialUsername(session,{enabled=true,client}={}){
 const owner=session?.user?.id,token=session?.access_token
 const verified=enabled&&isVerifiedEmail(session?.user)&&!session?.offline&&Boolean(token)
 useEffect(()=>{
  if(!owner||!verified||!client)return
  let live=true,pending=false
  const ensure=async()=>{
   if(!live||pending||navigator.onLine===false)return
   pending=true
   try{await client.rpc('workset_username_friend',{p_action:'ensure',p_username:null})}catch{/* provisioning never blocks training */}
   finally{pending=false}
  }
  void ensure()
  window.addEventListener('online',ensure)
  return()=>{live=false;window.removeEventListener('online',ensure)}
 },[owner,verified,client])
}
