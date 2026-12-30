// Candidate client contract. Keep behind explicit staging-only flag.
export function deletionStatus(value){
 if(!value||!['active','scheduled','purging','deleted'].includes(value.status))throw Error('Account status unavailable.')
 if(['scheduled','purging'].includes(value.status)&&(!value.purgeAt||!Number.isFinite(Date.parse(value.purgeAt))))throw Error('Account deadline unavailable.')
 return {status:value.status,purgeAt:value.purgeAt||null,...(typeof value.intakeEnabled==='boolean'?{intakeEnabled:value.intakeEnabled}:{})}
}
export function deletionChoices(status,intakeEnabled=true){
 if(!intakeEnabled)return status==='scheduled'?['restore']:[]
 if(status==='active')return ['schedule','delete_now']
 if(status==='scheduled')return ['restore','delete_now']
 return []
}
export function createAccountDeletionClient({invoke}){
 return async(action,password)=>{
  if(!['status','schedule','restore','delete_now'].includes(action))throw Error('Invalid account action.')
  const body=action==='status'?{action}:{action,confirm:action,password}
  const {data,error}=await invoke('account-deletion',{body})
  if(error)throw Error('Could not confirm your request. Check account status before trying again.')
  return deletionStatus(data)
 }
}
