// Account-deletion lifecycle helper. Never call on sign-out or before
// successful server-side deletion. Only explicitly owned keys are eligible.
// The shared offline queue and IndexedDB drafts require separate cleanup.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const requireOwner=id=>{if(typeof id!=='string'||!uuid.test(id))throw Error('Valid deleted account required');};
const keys=storage=>Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>typeof k==='string');
export function accountLocalDeletionKeys(storage,userId){
 requireOwner(userId);
 if(!storage)throw Error('Local storage unavailable');
 const exact=new Set([
  'workset:device-nutrition:v1:'+userId,
  'workset:nutrition:meal:'+userId,
  'workset:random-wod:'+userId,
  'workset:me-shortcuts:'+userId
 ]);
 const prefixes=[
  'workset-offline-state-v1:'+userId+':',
  'workset-local-draft-v2:'+userId+':',
  'workset:completed-edit:'+userId+':',
  'wb-draft-'+userId+'-'
 ];
 const result=new Set();
 for(const key of keys(storage)){
  if(exact.has(key)||prefixes.some(prefix=>key.startsWith(prefix)))result.add(key);
  const marker='wb-planned-draft-user-';
  if(key.startsWith(marker)&&storage.getItem(key)===userId){
   const plan=key.slice(marker.length);
   if(plan){
    for(const owned of ['wb-planned-draft-'+plan,'wb-planned-draft-ts-'+plan,key])
     if(storage.getItem(owned)!==null)result.add(owned);
   }
  }
 }
 // Session cache belongs to the account recorded in its payload, not to
 // whichever account happens to be mounted in the UI.
 const sessionKey='workset-offline-session-v1';
 const session=storage.getItem(sessionKey);
 if(session){
  try{if(JSON.parse(session)?.user?.id===userId)result.add(sessionKey)}catch{}
 }
 return [...result];
}
export function purgeDeletedAccountLocalStorage(storage,{userId,confirmedDeletedUserId}={}){
 requireOwner(userId);
 if(confirmedDeletedUserId!==userId)throw Error('Account deletion must be confirmed by the server first');
 let removed=0;
 const failures=[];
 for(const key of accountLocalDeletionKeys(storage,userId)){
  try{
   // Revalidate ownership before deleting a legacy marker or session that
   // may have changed since the inventory was captured.
   if(!accountLocalDeletionKeys(storage,userId).includes(key))continue;
   if(key.startsWith('wb-planned-draft-user-')){
    const plan=key.slice('wb-planned-draft-user-'.length);
    if(storage.getItem('wb-planned-draft-'+plan)!==null||storage.getItem('wb-planned-draft-ts-'+plan)!==null)throw Error('Legacy draft cleanup incomplete');
   }
   storage.removeItem(key);
   if(storage.getItem(key)!==null)throw Error('Removal not confirmed');
   removed++;
  }catch{failures.push(key)}
 }
 return {removed,complete:failures.length===0,failedCount:failures.length};
}
