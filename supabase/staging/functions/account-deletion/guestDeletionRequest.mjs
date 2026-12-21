// Isolated candidate, not imported by any deployed endpoint. No worker or
// production capability is enabled. The trusted adapter must verify the exact
// bearer with Auth and atomically recheck the database identity/session.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const hex=/^[0-9a-f]{64}$/
const toHex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const response=(status,body)=>({status,body})
export async function handleGuestDeletionRequest(deps,{authorization,body}={}){
 try{
  if(await deps.assertReady()!==true)return response(503,{code:'unavailable'})
  const bearer=typeof authorization==='string'&&authorization.length<=8192&&/^Bearer ([A-Za-z0-9_.-]+)$/.exec(authorization)
  if(!bearer)return response(401,{code:'sign_in_required'})
  const action=body?.action
  if(!body||typeof body!=='object'||Array.isArray(body)||!['guest_challenge','guest_delete_now'].includes(action))return response(400,{code:'invalid_request'})
  if(action==='guest_challenge'?Object.keys(body).length!==1:
   (Object.keys(body).length!==3||Object.keys(body).some(k=>!['action','confirmation','challenge'].includes(k))||body.confirmation!=='DELETE'||typeof body.challenge!=='string'||!hex.test(body.challenge)))return response(400,{code:'confirmation_required'})
  const user=await deps.verifyUser(bearer[1])
  if(!uuid.test(user?.id||'')||!uuid.test(user?.sessionId||'')||user.isAnonymous!==true||user.email||user.email_confirmed_at)return response(403,{code:'guest_session_required'})
  const challenge=action==='guest_challenge'?toHex(globalThis.crypto.getRandomValues(new Uint8Array(32))):body.challenge
  const digest=toHex(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(challenge))))
  const value=await deps.guestTransition({accountId:user.id,sessionId:user.sessionId,action:action==='guest_challenge'?'challenge':'confirm',digest})
  if(value?.status==='denied')return response(403,{code:'confirmation_expired_or_invalid'})
  if(value?.status==='rate_limited')return response(429,{code:'try_again_later'})
  if(action==='guest_challenge'){
   if(value?.status!=='challenge_ready'||typeof value.expiresAt!=='string'||!Number.isFinite(Date.parse(value.expiresAt)))throw Error('Invalid confirmation state')
   return response(200,{status:'challenge_ready',challenge,expiresAt:value.expiresAt})
  }
  if(value?.status!=='purging'||typeof value.purgeAt!=='string'||!Number.isFinite(Date.parse(value.purgeAt)))throw Error('Unconfirmed request')
  return response(200,{status:'purging',purgeAt:value.purgeAt})
 }catch{
  // No token, raw challenge, provider error, lease or account ID in logs/reply.
  // UI must read authoritative status after an ambiguous mutation outcome.
  return response(503,{code:'check_status'})
 }
}
