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
      request.onupgradeneeded=()=>{
        if(!request.result.objectStoreNames.contains(STORE))
          request.result.createObjectStore(STORE)
      }
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error||new Error('IndexedDB unavailable'))
      request.onblocked=()=>reject(new Error('IndexedDB upgrade blocked'))
    }).catch(()=>{openPromise=null;return null})
  }
  return openPromise
}

const operate=async (mode,key,value)=>{
  const db=await openDatabase()
  if(!db)return {ok:false,value:null}
  try{
    return await new Promise(resolve=>{
      const tx=db.transaction(STORE,mode==='read'?'readonly':'readwrite')
      const store=tx.objectStore(STORE)
      const request=mode==='read'?store.get(key):mode==='delete'?store.delete(key):store.put(value,key)
      let result=null,readOK=false
      request.onsuccess=()=>{if(mode==='read'){result=request.result??null;readOK=true}}
      request.onerror=()=>{try{tx.abort()}catch{}}
      tx.oncomplete=()=>resolve({ok:mode!=='read'||readOK,value:result})
      tx.onerror=()=>resolve({ok:false,value:null})
      tx.onabort=()=>resolve({ok:false,value:null})
    })
  }catch{return {ok:false,value:null}}
}

export const durableRead=async key=>(await operate('read',key)).value
export const durableWrite=async(key,value)=>(await operate('write',key,value)).ok
export const durableDelete=async key=>(await operate('delete',key)).ok

const draftKey=(userId,plannedId)=>'draft:'+userId+':'+plannedId
const draftWrites=new Map()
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
  if(!userId||!plannedId)return null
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
  if(!userId||!plannedId)return false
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
  const indexedOK=await enqueueDraftWrite(key,()=>durableWrite(key,{savedAt,value:workout}))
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

// Read only the active owner's draft keys and the queue snapshot in one
// readonly transaction. No migration, deletion or cross-account draft export.
export async function readDurableRecoveryRecords(owner){
 if(typeof owner!=='string'||!owner||owner.includes(':'))throw Error('Missing recovery account')
 const db=await openDatabase()
 if(!db)return []
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,'readonly'),rows=[]
  const req=tx.objectStore(STORE).openCursor()
  req.onsuccess=()=>{
   const cursor=req.result;if(!cursor)return
   const key=cursor.key
   if(key==='offline-queue-v2'||(typeof key==='string'&&key.startsWith('draft:'+owner+':')))rows.push([key,cursor.value])
   cursor.continue()
  }
  req.onerror=()=>reject(req.error||Error('Could not read saved recovery data'))
  tx.oncomplete=()=>resolve(rows)
  tx.onabort=()=>reject(tx.error||Error('Recovery read was interrupted'))
  tx.onerror=()=>reject(tx.error||Error('Recovery read failed'))
 })
}
