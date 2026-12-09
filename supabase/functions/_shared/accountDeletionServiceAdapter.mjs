// Staging service adapter. authVerifier uses a publishable key with
// persistSession:false/autoRefreshToken:false/detectSessionInUrl:false.
// serviceClient is separate, server-only and never signs in as a user.
import {createPasswordReauthentication} from './accountDeletionRequest.mjs'
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const parseVerifiedSession=(jwt,id)=>{
 try{
  const parts=jwt.split('.')
  if(parts.length!==3)return null
  const payload=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')))
  return payload.sub===id&&UUID.test(payload.session_id||'')?payload.session_id:null
 }catch{return null}
}
export function createDeletionRequestDependencies({assertReady,authVerifier,serviceClient,createEphemeralClient}){
 const rpc=async(name,args)=>{
  const {data,error}=await serviceClient.rpc(name,args)
  if(error)throw Error('Deletion service unavailable')
  return data
 }
 return {
  assertReady,
  verifyUser:async jwt=>{
   const {data,error}=await authVerifier.auth.getUser(jwt)
   const user=data?.user
   if(error||!UUID.test(user?.id||''))return null
   // Decode only AFTER getUser has verified the exact token. The database
   // independently checks the signed session ID belongs to that user.
   const sessionId=parseVerifiedSession(jwt,user.id)
   if(!sessionId||await rpc('workset_deletion_session_valid',{p_account:user.id,p_session:sessionId})!==true)return null
   return {id:user.id,email:user.email,email_confirmed_at:user.email_confirmed_at,sessionId}
  },
  allowAttempt:async(accountId,sessionId)=>rpc('workset_deletion_allow_attempt',{p_account:accountId,p_session:sessionId}),
  reauthenticate:createPasswordReauthentication(createEphemeralClient),
  transition:async({accountId,sessionId,action})=>rpc('workset_deletion_request_for_session',{p_account:accountId,p_session:sessionId,p_action:action})
 }
}
