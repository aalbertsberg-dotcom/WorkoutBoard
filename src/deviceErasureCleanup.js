import {erasedOnDevice,purgeKnownOwnerStorage,receiptPrefix} from './deviceErasure.js'
import {purgeDeletedAccountOfflineQueue} from './offline.js'
import {purgeDeletedAccountDurableDrafts} from './durableStore.js'
// Call only after the root account owner has been stopped. The marker
// persists across tabs; each tab must clear its own sessionStorage.
export async function cleanupVerifiedDeviceOwner(id,{durable=true}={}){
 if(!erasedOnDevice(id))throw Error('Verified deletion required')
 purgeKnownOwnerStorage(id)
 if(!durable)return {complete:true}
 const scope={userId:id,confirmedDeletedUserId:id}
 const [queue,drafts]=await Promise.all([purgeDeletedAccountOfflineQueue(scope),purgeDeletedAccountDurableDrafts(scope)])
 if(!queue.complete||!drafts.complete)return {complete:false}
 purgeKnownOwnerStorage(id)
 localStorage.removeItem(receiptPrefix+id)
 return {complete:true}
}
