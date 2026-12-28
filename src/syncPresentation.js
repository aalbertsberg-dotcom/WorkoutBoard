// Never expose raw server payloads, identifiers or exception details in the banner.
export function syncErrorKind(code,error){
 if(!error&&!code)return null
 if(code==='WORKSET_REPLAY_CONFLICT')return 'conflict'
 if(['PGRST202','PGRST204','42883','42P01','42703'].includes(code))return 'service'
 if(['401','403','42501','PGRST301','PGRST303'].includes(code))return 'permission'
 if(/failed to fetch|network|load failed|connection|offline/i.test(String(error||'')))return 'network'
 if(/receipt|not confirmed/i.test(String(error||'')))return 'receipt'
 return 'other'
}
export function syncPresentation(status={}){
 const count=Math.max(0,Number(status.pending)||0),changes=count+' change'+(count===1?'':'s')
 if(!status.online)return {title:'Offline',description:count?changes+' saved on this device. Reconnect to sync.':'You can keep logging. Check each save confirmation.'}
 if(status.syncing)return {title:'Syncing',description:'Sending saved changes to your account…'}
 if(status.error||status.review){
  const kind=syncErrorKind(status.errorCode,status.error)
  const detail=status.review?'Review required; newer account changes are protected.':kind==='service'?'Sync service rejected the request.':kind==='permission'?'Account permission or session needs attention.':kind==='network'?'Connection failed. Retry when connected.':kind==='receipt'?'Server receipt was not confirmed.':kind==='conflict'?'Review required before replay.':'Retry synchronization or inspect saved changes.'
  return {title:'Sync needs attention',description:count?changes+' saved on this device. '+detail:detail}
 }
 if(count)return {title:'Saved on device',description:changes+' waiting to sync.'}
 return {title:'Synced',description:'No pending changes.'}
}
