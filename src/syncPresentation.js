export function syncPresentation(status={}){
 const count=Math.max(0,Number(status.pending)||0),changes=count+' change'+(count===1?'':'s')
 if(!status.online)return {title:'Offline',description:count?changes+' saved on this device. Reconnect to sync.':'You can keep logging. Check each save confirmation.'}
 if(status.syncing)return {title:'Syncing',description:'Sending saved changes to your account…'}
 if(status.error)return {title:'Sync needs attention',description:count?changes+' remain on this device. Retry when connected.':'Retry synchronization to check your account.'}
 if(count)return {title:'Saved on device',description:changes+' waiting to sync.'}
 return {title:'Synced',description:'No pending changes.'}
}
