import {erasedOnDevice} from './deviceErasure.js'
// IndexedDB is used for durable workout drafts and queued writes.
// localStorage remains a synchronous compatibility mirror for existing installs.
const DB_NAME='workset-recovery-v1'
const STORE='records'
let openPromise=null

const openDatabase=()=>{
  if(typeof indexedDB==='undefined')return Promise.resolve(null)
  if(!openPromise){
    openPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,1)
      let expired=false
      const timer=setTimeout(()=>{expired=true;reject(Error('IndexedDB open timed out'))},5000)
      request.onupgradeneeded=()=>{
        if(!request.result.objectStoreNames.contains(STORE))
          request.result.createObjectStore(STORE)
      }
      request.onsuccess=()=>{clearTimeout(timer);if(expired){request.result.close();return}resolve(request.result)}
      request.onerror=()=>{clearTimeout(timer);reject(request.error||new Error('IndexedDB unavailable'))}
      request.onblocked=()=>{expired=true;clearTimeout(timer);reject(new Error('IndexedDB upgrade blocked'))}
    }).catch(()=>{openPromise=null;return null})
  }
  return openPromise
}

const ratingPrefix='workset:workout-feelings:v1:'
const ratingOwner=key=>typeof key==='string'&&key.startsWith(ratingPrefix)?key.slice(ratingPrefix.length):null
const operate=async (mode,key,value)=>{
  const db=await openDatabase()
  if(!db)return {ok:false,value:null}
  const owner=ratingOwner(key)
  if(mode==='write'&&owner&&(deletedDraftOwners.has(owner)||erasedOnDevice(owner)))return {ok:false,value:null}
  try{
    return await new Promise(resolve=>{
      const tx=db.transaction(STORE,mode==='read'?'readonly':'readwrite')
      const store=tx.objectStore(STORE)
      const request=mode==='read'?store.get(key):mode==='delete'?store.delete(key):store.put(value,key)
      let result=null,readOK=false
      const done=value=>{clearTimeout(timer);resolve(value)}
      const timer=setTimeout(()=>{try{tx.abort()}catch{}done({ok:false,value:null})},5000)
      request.onsuccess=()=>{if(mode==='read'){result=request.result??null;readOK=true}}
      request.onerror=()=>{try{tx.abort()}catch{}}
      tx.oncomplete=()=>done({ok:mode!=='read'||readOK,value:result})
      tx.onerror=()=>done({ok:false,value:null})
      tx.onabort=()=>done({ok:false,value:null})
    })
  }catch{return {ok:false,value:null}}
}

export const durableRead=async key=>{
 const owner=ratingOwner(key)
 if(owner&&(deletedDraftOwners.has(owner)||erasedOnDevice(owner)))return null
 const result=await operate('read',key)
 return owner&&(deletedDraftOwners.has(owner)||erasedOnDevice(owner))?null:result.value
}
export const durableWrite=async(key,value)=>(await operate('write',key,value)).ok
export const durableDelete=async key=>(await operate('delete',key)).ok

const draftKey=(userId,plannedId)=>'draft:'+userId+':'+plannedId
const draftWrites=new Map()
// In this runtime, stop writes/recovery once server-confirmed deletion cleanup starts.
const deletedDraftOwners=new Set()
const enqueueDraftWrite=(key,action)=>{
  const prior=draftWrites.get(key)||Promise.resolve()
  const current=prior.catch(()=>{}).then(action)
  draftWrites.set(key,current)
  current.finally(()=>{if(draftWrites.get(key)===current)draftWrites.delete(key)}).catch(()=>{})
  return current
}
const legacyDraftKey=plannedId=>'wb-planned-draft-'+plannedId
const legacyDraftTime=plannedId=>'wb-planned-draft-ts-'+plannedId
const legacyDraftOwner=plannedId=>'wb-planned-draft-user-'+plannedId
const scopedDraftLocalKey=(userId,plannedId)=>'workset-local-draft-v2:'+userId+':'+plannedId
const canReadLegacyDraft=(userId,plannedId)=>{
  try{
    const owner=localStorage.getItem(legacyDraftOwner(plannedId))
    // Older ownerless drafts stay recoverable on the original device; every
    // draft written from this version onward is scoped to its account.
    return !owner||owner===String(userId)
  }catch{return false}
}

export async function recoverWorkoutDraft(userId,plannedId,serverTimestamp=0){
  if(!userId||!plannedId||(deletedDraftOwners.has(userId)||erasedOnDevice(userId)))return null
  let local=null,scoped=null
  try{
    const saved=localStorage.getItem(scopedDraftLocalKey(userId,plannedId))
    if(saved)scoped=JSON.parse(saved)
  }catch{}
  try{
    // Read old shared-key drafts only for their recorded owner. Ownerless
    // pre-upgrade drafts remain eligible for first-time recovery.
    const value=canReadLegacyDraft(userId,plannedId)?localStorage.getItem(legacyDraftKey(plannedId)):null
    if(value){
      local={value:JSON.parse(value),savedAt:Number(localStorage.getItem(legacyDraftTime(plannedId))||0)}
      // Claim a recoverable pre-upgrade ownerless draft on first use, so a
      // later sign-in cannot read the same legacy mirror under another user.
      if(!localStorage.getItem(legacyDraftOwner(plannedId)))
        localStorage.setItem(legacyDraftOwner(plannedId),String(userId))
    }
  }catch{}
  const persisted=await durableRead(draftKey(userId,plannedId))
  const choices=[scoped,local,persisted].filter(x=>x&&Number(x.savedAt)>Number(serverTimestamp||0))
  choices.sort((a,b)=>b.savedAt-a.savedAt)
  return choices[0]||null
}
export async function persistWorkoutDraft(userId,plannedId,workout){
  if(!userId||!plannedId||(deletedDraftOwners.has(userId)||erasedOnDevice(userId)))return false
  const savedAt=Date.now()
  let localOK=false
  try{
    // One atomic, user-scoped localStorage write avoids racing another
    // account's draft and keeps a full value+timestamp together.
    localStorage.setItem(scopedDraftLocalKey(userId,plannedId),
      JSON.stringify({savedAt,value:workout}))
    localOK=true
  }catch{}
  const key=draftKey(userId,plannedId)
  const indexedOK=await enqueueDraftWrite(key,()=>erasedOnDevice(userId)?false:durableWrite(key,{savedAt,value:workout}))
  return Boolean(localOK||indexedOK)
}
export async function clearWorkoutDraft(userId,plannedId){
  if(!userId||!plannedId)return
  try{
    localStorage.removeItem(scopedDraftLocalKey(userId,plannedId))
    if(canReadLegacyDraft(userId,plannedId)){
      localStorage.removeItem(legacyDraftKey(plannedId))
      localStorage.removeItem(legacyDraftTime(plannedId))
      localStorage.removeItem(legacyDraftOwner(plannedId))
    }
  }catch{}
  const key=draftKey(userId,plannedId)
  await enqueueDraftWrite(key,()=>durableDelete(key))
}

// Enumerate only keys explicitly scoped to the requested workout account.
export async function readOwnedDurableDrafts(userId){
 if(!userId)return []
 const db=await openDatabase()
 if(!db)return []
 const prefix='draft:'+userId+':'
 try{return await new Promise(resolve=>{
  const rows=[]
  const tx=db.transaction(STORE,'readonly')
  const request=tx.objectStore(STORE).openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'))
  request.onsuccess=()=>{const cursor=request.result;if(cursor){if(typeof cursor.key==='string'&&cursor.key.startsWith(prefix))rows.push({key:cursor.key,value:cursor.value});cursor.continue()}}
  tx.oncomplete=()=>resolve(rows)
  tx.onerror=()=>resolve([])
  tx.onabort=()=>resolve([])
 })}catch{return []}
}

/**
 * Post-server-deletion cleanup only. The root lifecycle must already have
 * stopped the deleted account, including other active tabs, before calling.
 * Report failure rather than treating an inaccessible database as empty.
 */
export async function purgeDeletedAccountDurableDrafts({userId,confirmedDeletedUserId}={}){
 if(typeof userId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)||confirmedDeletedUserId!==userId)
  throw Error('Account deletion must be confirmed by the server first')
 deletedDraftOwners.add(userId)
 const prefix='draft:'+userId+':'
 await Promise.allSettled([...draftWrites].filter(([key])=>key.startsWith(prefix)).map(([,pending])=>pending))
 if(typeof indexedDB==='undefined')return {removed:0,complete:true}
 const db=await openDatabase()
 if(!db)return {removed:0,complete:false}
 try{
  const drafts=await new Promise(resolve=>{
   let removed=0
   const tx=db.transaction(STORE,'readwrite')
   const request=tx.objectStore(STORE).openCursor(IDBKeyRange.bound(prefix,prefix+'\uffff'))
   request.onsuccess=()=>{
    const cursor=request.result
    if(!cursor)return
    if(typeof cursor.key==='string'&&cursor.key.startsWith(prefix)){
     const deletion=cursor.delete()
     deletion.onsuccess=()=>{removed++}
     deletion.onerror=()=>{try{tx.abort()}catch{}}
    }
    cursor.continue()
   }
   request.onerror=()=>{try{tx.abort()}catch{}}
   tx.oncomplete=()=>resolve({removed,complete:true})
   tx.onerror=()=>resolve({removed:0,complete:false})
   tx.onabort=()=>resolve({removed:0,complete:false})
  })
  if(!drafts.complete)return drafts
  // A single exact account rating record is stored beside workout drafts.
  // Read and delete through the raw internal operation; public reads are fenced.
  const key=ratingPrefix+userId
  const before=await operate('read',key)
  if(!before.ok)return {removed:drafts.removed,complete:false}
  const removed=await operate('delete',key)
  const after=await operate('read',key)
  return {removed:drafts.removed+(before.value!==null&&removed.ok?1:0),complete:removed.ok&&after.ok&&after.value===null}
 }catch{return {removed:0,complete:false}}
}
