// Staging-only local access and remote authorization are distinct capabilities.
// The persisted marker is a local UI hint, never server authorization.
import {erasedOnDevice,validErasureOwner} from './deviceErasure.js'
export const localAccessKey='workset:local-account-access:v1'
const local=()=>{try{return globalThis.localStorage}catch{return null}}
export function sessionLineage(session){
 const id=session?.user?.id
 if(!validErasureOwner(id))return null
 if(session.offline===true&&!session.access_token)
  return validErasureOwner(session.local_session_id)?{userId:id,sessionId:session.local_session_id}:null
 try{
  const payload=JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))
  return payload.sub===id&&validErasureOwner(payload.session_id)?{userId:id,sessionId:payload.session_id}:null
 }catch{return null}
}
export function clearLocalAccess(storage=local()){
 try{storage?.removeItem(localAccessKey)}catch{}
}
export function rememberLocalAccess(session,storage=local()){
 const identity=sessionLineage(session)
 if(!identity||!session?.access_token||erasedOnDevice(identity.userId,storage))return false
 try{storage?.setItem(localAccessKey,JSON.stringify(identity));return hasLocalAccess(session,storage)}catch{return false}
}
export function hasLocalAccess(session,storage=local()){
 const identity=sessionLineage(session)
 if(!identity||erasedOnDevice(identity.userId,storage))return false
 try{
  const marker=JSON.parse(storage?.getItem(localAccessKey)||'null')
  return marker?.userId===identity.userId&&marker?.sessionId===identity.sessionId
 }catch{return false}
}

// Enforce remote access independently of React effects and queue checks.
// Only the currently server-verified access token can send normal API requests.
let authorized=null
export function revokeRemoteAccess(){authorized=null}
export function grantRemoteAccess(session){
 const userId=session?.user?.id,token=session?.access_token
 authorized=userId&&token&&!erasedOnDevice(userId)?{userId,token}:null
}
export function remoteAccessAllowed(userId,token){
 return Boolean(authorized&&authorized.userId===userId&&authorized.token===token&&!erasedOnDevice(userId)&&globalThis.navigator?.onLine!==false)
}
export function createAccountGatedFetch({origin,fetchImpl=(...args)=>fetch(...args)}){
 return async(input,init)=>{
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url)
  if(url.origin!==origin)throw new TypeError('Unexpected API origin')
  const headers=new Headers(init?.headers??(typeof Request!=='undefined'&&input instanceof Request?input.headers:undefined))
  const token=headers.get('authorization')
  // Auth lifecycle and account-deletion endpoint have their own server-side
  // authentication. The status/recovery endpoint must remain reachable while locked.
  const lifecycle=url.pathname.startsWith('/auth/v1/')||url.pathname==='/functions/v1/account-deletion'
  if(!lifecycle&&(!authorized||token!=='Bearer '+authorized.token||!remoteAccessAllowed(authorized.userId,authorized.token))){
   // Use a network-style failure so existing offline-first persistence retains drafts.
   throw new TypeError('Network access unavailable until account status is verified')
  }
  return fetchImpl(input,init)
 }
}
