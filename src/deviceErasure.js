// Device-local erasure only after a confirmed terminal server receipt.
// Never infer deletion from sign-out, auth failure, network failure or grace period.
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export const receiptPrefix='workset:device-erasure-receipt:v1:'
export const erasedPrefix='workset:erased-account:v1:'
const storage=()=>{try{return globalThis.localStorage}catch{return null}}
const parse=v=>{try{return JSON.parse(v)}catch{return null}}
export const validErasureOwner=id=>typeof id==='string'&&UUID.test(id)
export function erasedOnDevice(id,local=storage()){
 if(!validErasureOwner(id))return false
 try{return local?.getItem(erasedPrefix+id)==='confirmed'}catch{return false}
}
export function markErasedOnDevice(id,local=storage()){
 if(!validErasureOwner(id)||!local)throw Error('Device cleanup unavailable')
 local.setItem(erasedPrefix+id,'confirmed')
 if(!erasedOnDevice(id,local))throw Error('Device cleanup marker unavailable')
}
const exact=['workset:device-nutrition:v1:','workset-current-workout-v1:','workset-cancelled-workouts-v1:','workset-cancel-barrier-v1:','workset:me-shortcuts:','workset:welcome-tour:v1:','workset:message-drafts:','workset:nutrition:meal:','workset:random-wod:','workset:guidance:v1:','workset:workout-feelings:v1:','workset:exercise-help:v1:','workset:exercise-help-welcome-cue:v1:','workset-board-current:']
const scoped=[['workset-offline-state-v1:',':'],['workset-local-draft-v2:',':'],['workset:completed-edit:',':'],['wb-draft-','-'],['wb-workout-focus:',':'],['workset-board-draft-v1:',':']]
export function isOwnerScopedStorageKey(k,id){
 return validErasureOwner(id)&&typeof k==='string'&&(exact.some(prefix=>k===prefix+id)||scoped.some(([prefix,separator])=>k.startsWith(prefix+id+separator)))
}
const keys=s=>Array.from({length:s.length},(_,i)=>s.key(i)).filter(Boolean)
export function purgeKnownOwnerStorage(id,{local=storage(),session=globalThis.sessionStorage}={}){
 if(!validErasureOwner(id)||!erasedOnDevice(id,local))throw Error('Verified deletion required')
 const owned=k=>isOwnerScopedStorageKey(k,id)
 let removed=0
 for(const s of [local,session]){
  if(!s)continue
  const targets=new Set(keys(s).filter(owned))
  for(const k of keys(s)){
   if(k.startsWith('wb-planned-draft-user-')&&s.getItem(k)===id){
    const plan=k.slice('wb-planned-draft-user-'.length)
    for(const prefix of ['wb-planned-draft-','wb-planned-draft-ts-','wb-planned-draft-user-'])targets.add(prefix+plan)
   }
  }
  if(parse(s.getItem('workset-offline-session-v1'))?.user?.id===id)targets.add('workset-offline-session-v1')
  if(parse(s.getItem('workset:local-account-access:v1'))?.userId===id)targets.add('workset:local-account-access:v1')
  if(parse(s.getItem('workset:navigation-reload-v1'))?.owner===id)targets.add('workset:navigation-reload-v1')
  for(const k of targets){s.removeItem(k);if(s.getItem(k)!==null)throw Error('Device cleanup incomplete');removed++}
 }
 return removed
}
export function receiptOwners(local=storage()){
 if(!local)return []
 return keys(local).filter(k=>k.startsWith(receiptPrefix)).map(k=>k.slice(receiptPrefix.length)).filter(validErasureOwner)
}
export function erasedOwners(local=storage()){
 if(!local)return []
 return keys(local).filter(k=>k.startsWith(erasedPrefix)).map(k=>k.slice(erasedPrefix.length)).filter(id=>validErasureOwner(id)&&erasedOnDevice(id,local))
}
export async function registerDeviceReceipt({id,client,local=storage(),cryptoImpl=globalThis.crypto}){
 if(!validErasureOwner(id)||!local||erasedOnDevice(id,local))return false
 let secret=local.getItem(receiptPrefix+id)
 if(!/^[a-f0-9]{64}$/.test(secret||'')){
  secret=Array.from(cryptoImpl.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')
  local.setItem(receiptPrefix+id,secret)
 }
 const bytes=Uint8Array.from(secret.match(/../g),x=>parseInt(x,16))
 const digest=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
 const result=await client.rpc('workset_register_device_erasure_receipt',{p_digest:digest,p_expected_user:id})
 return !result.error&&result.data===true
}
export async function checkDeviceReceipt({id,client,local=storage()}){
 if(!validErasureOwner(id)||!local)return false
 if(erasedOnDevice(id,local))return true
 const secret=local.getItem(receiptPrefix+id)
 if(!/^[a-f0-9]{64}$/.test(secret||''))return false
 const result=await client.rpc('workset_check_device_erasure_receipt',{p_secret:secret})
 if(result.error||result.data!==true)return false
 markErasedOnDevice(id,local)
 return true
}
