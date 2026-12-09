// Export only records explicitly belonging to the active account.
// Unowned legacy drafts remain on disk; never infer ownership for export.
const parse=value=>{try{return JSON.parse(value)}catch{return null}}
const ownedOp=(op,owner)=>op?.userId===owner&&(!op.payload?.user_id||op.payload.user_id===owner)
export function buildLocalRecovery({owner,storage,durableRecords=[],exportedAt=new Date().toISOString()}){
 if(typeof owner!=='string'||!owner||owner.includes(':'))throw Error('Sign in to identify the account before exporting recovery data.')
 const entries=Object.create(null),durable=Object.create(null)
 const keys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(Boolean)
 const scopedDraft='workset-local-draft-v2:'+owner+':',state='workset-offline-state-v1:'+owner+':'
 for(const key of keys){
  if(key.startsWith(scopedDraft)||key.startsWith(state))entries[key]=storage.getItem(key)
  else if(key.startsWith('wb-planned-draft-')&&!key.startsWith('wb-planned-draft-ts-')&&!key.startsWith('wb-planned-draft-user-')){
   const id=key.slice('wb-planned-draft-'.length)
   if(storage.getItem('wb-planned-draft-user-'+id)!==owner)continue
   for(const k of [key,'wb-planned-draft-ts-'+id,'wb-planned-draft-user-'+id]){
    const val=storage.getItem(k);if(val!==null)entries[k]=val
   }
  }
 }
 // Export the newest authoritative queue snapshot, never a stale legacy mirror.
 const local=parse(storage.getItem('workset-offline-queue-v2'))
 const indexed=durableRecords.find(([key])=>key==='offline-queue-v2')?.[1]
 const snapshots=[local,indexed].filter(x=>x&&Number.isFinite(x.rev)&&Array.isArray(x.ops))
 const latest=snapshots.sort((a,b)=>b.rev-a.rev)[0]
 if(latest)entries['workset-offline-queue-v2']=JSON.stringify({rev:latest.rev,ops:latest.ops.filter(op=>ownedOp(op,owner))})
 else{
  const legacy=parse(storage.getItem('workset-offline-queue-v1'))
  if(Array.isArray(legacy))entries['workset-offline-queue-v1']=JSON.stringify(legacy.filter(op=>ownedOp(op,owner)))
 }
 for(const [key,value] of durableRecords){
  if(typeof key==='string'&&key.startsWith('draft:'+owner+':'))durable[key]=value
 }
 return {format:'WorkSet local recovery',version:2,exported_at:exportedAt,entries,durable}
}
