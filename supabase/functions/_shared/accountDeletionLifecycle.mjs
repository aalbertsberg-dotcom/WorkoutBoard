// Pure server-side transition rules for the account-deletion candidate.
// Do not expose these as an endpoint until database locking, identity checks,
// access revocation, safe shared-data cleanup and worker tests are in place.
export const RECOVERY_PERIOD_MS=30*24*60*60*1000
export function transitionDeletion(current,action,now){
 if(!Number.isFinite(now))throw Error('Server clock required')
 const status=current?.status||'active'
 if(!['active','scheduled','purging','deleted'].includes(status))throw Error('Invalid state')
 if(action==='schedule'){
  if(status==='scheduled')return current // never extend original deadline
  if(status!=='active')throw Error('Account cannot be scheduled')
  return {status:'scheduled',requestedAt:now,purgeAt:now+RECOVERY_PERIOD_MS}
 }
 if(action==='delete_now'){
  if(status==='deleted'||status==='purging')return current
  return {status:'purging',requestedAt:current?.requestedAt??now,purgeAt:now}
 }
 if(action==='restore'){
  if(status!=='scheduled'||now>=current.purgeAt)throw Error('Recovery period has ended or account is not scheduled')
  return {status:'active',requestedAt:null,purgeAt:null}
 }
 if(action==='claim_due'){
  if(status==='scheduled'&&now>=current.purgeAt)return {...current,status:'purging'}
  return current
 }
 if(action==='confirm_erased'){
  if(status!=='purging')throw Error('Deletion not in progress')
  return {...current,status:'deleted',completedAt:now}
 }
 throw Error('Unknown action')
}
