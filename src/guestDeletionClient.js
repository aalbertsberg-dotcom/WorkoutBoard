// Dev-only synthetic-account request preview. Neither a production nor retired
// staging URL can enable it. No receipt, worker, or local erasure is invoked.
export const guestDeletionPreviewEnabled=({dev,flag,url}={})=>dev===true&&flag==='true'&&url==='http://127.0.0.1:54321'
export const guestDeletionPreview=guestDeletionPreviewEnabled({dev:import.meta.env?.DEV,flag:import.meta.env?.VITE_WORKSET_GUEST_DELETION_LOCAL,url:import.meta.env?.VITE_SUPABASE_URL})
const localBridge='http://127.0.0.1:54329/guest-deletion'
export function createGuestDeletionClient({token,enabled=guestDeletionPreview,fetchImpl=globalThis.fetch,invoke=null}={}){
 return async(action,challenge)=>{
  if(!enabled||typeof token!=='string'||!token)throw Error('Local guest preview unavailable')
  if(!['status','guest_challenge','guest_delete_now'].includes(action))throw Error('Invalid guest action')
  const body=action==='guest_delete_now'?{action,confirmation:'DELETE',challenge}:{action}
  let value
  if(invoke){
   const result=await invoke('account-deletion',{body,headers:{Authorization:'Bearer '+token}})
   if(result.error)throw Error('Could not confirm request. Check status before retrying.')
   value=result.data
  }else{
   const res=await fetchImpl(localBridge,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'})
   if(!res.ok)throw Error('Could not confirm request. Check status before retrying.')
   value=await res.json()
  }
  if(action==='guest_challenge'){
   if(value.status!=='challenge_ready'||typeof value.challenge!=='string'||!/^[0-9a-f]{64}$/.test(value.challenge)||!Number.isFinite(Date.parse(value.expiresAt))||Date.parse(value.expiresAt)<=Date.now())throw Error('Invalid confirmation')
   return {challenge:value.challenge,expiresAt:value.expiresAt}
  }
  if(!['active','purging'].includes(value.status)||(action==='guest_delete_now'&&value.status!=='purging'))throw Error('Unknown request state')
  return {status:value.status,...(typeof value.intakeEnabled==='boolean'?{intakeEnabled:value.intakeEnabled}:{})}
 }
}
