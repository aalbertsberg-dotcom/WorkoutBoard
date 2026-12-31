import {handleDeletionRequest,createPasswordReauthentication} from '../../staging/functions/account-deletion/accountDeletionRequest.mjs'
import {handleGuestDeletionRequest} from '../../staging/functions/account-deletion/guestDeletionRequest.mjs'
import {readRuntime} from './deletionRuntime.mjs'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function createHostedRequestDependencies({runtimeCall,authVerifier,createEphemeralClient}){
 const verifyUser=async jwt=>{
  try{
   const {data,error}=await authVerifier.auth.getUser(jwt)
   const user=data?.user
   if(error||!uuid.test(user?.id||''))return null
   const p=jwt.split('.');if(p.length!==3)return null
   const encoded=p[1].replace(/-/g,'+').replace(/_/g,'/')
   const claims=JSON.parse(atob(encoded+'='.repeat((4-encoded.length%4)%4)))
   if(claims.sub!==user.id||!uuid.test(claims.session_id||''))return null
   if(await runtimeCall('session',{account:user.id,session:claims.session_id})!==true)return null
   return {id:user.id,sessionId:claims.session_id,email:user.email,email_confirmed_at:user.email_confirmed_at,isAnonymous:user.is_anonymous===true}
  }catch{return null}
 }
 return {
  assertReady:async()=>(await readRuntime(runtimeCall)).ready===true,
  verifyUser,
  allowAttempt:(account,session)=>runtimeCall('attempt',{account,session}),
  reauthenticate:createPasswordReauthentication(createEphemeralClient),
  transition:({accountId,sessionId,action})=>runtimeCall('request',{account:accountId,session:sessionId,action}),
  readGate:()=>readRuntime(runtimeCall),
  guestTransition:({accountId,sessionId,action,digest})=>runtimeCall('guest',{account:accountId,session:sessionId,action,digest})
 }
}
export async function dispatchHostedRequest(deps,request){
 const action=request?.body?.action
 const result=await (action==='guest_challenge'||action==='guest_delete_now'?handleGuestDeletionRequest(deps,request):handleDeletionRequest(deps,request))
 if(result.status===200&&action==='status'){
  const gate=await deps.readGate()
  return {...result,body:{...result.body,intakeEnabled:gate.intake}}
 }
 return result
}
