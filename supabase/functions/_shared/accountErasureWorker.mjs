// Server-only erasure orchestration. No HTTP handler or live adapter is
// enabled. All dependency methods must be trusted server-side, scoped to
// accountId and (for database mutations) fenced by leaseToken.
// Production requires full-schema staging, provider retention review and
// an atomic completion receipt/outbox implementation before activation.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const PROGRESS_BUCKET='workoutboard-progress'
const ownerPath=(path,accountId)=>{
 if(typeof path!=='string'||!path.startsWith(accountId+'/'))return false
 const parts=path.split('/')
 return parts.length>1&&parts.every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\\\u0000-\u001f\u007f]/.test(x))
}
export async function processAccountErasure(deps,{maxBatches=20}={}){
 if(!Number.isInteger(maxBatches)||maxBatches<1||maxBatches>100)throw Error('Invalid worker batch limit')
 // Fail closed if the deployed environment has not passed the entire gate.
 if(await deps.assertReady()!==true)throw Error('Erasure worker disabled')
 const job=await deps.claim()
 if(job===null)return {status:'idle'}
 if(!UUID.test(job?.accountId||'')||!UUID.test(job?.leaseToken||''))throw Error('Invalid worker claim')
 const scope=Object.freeze({accountId:job.accountId,leaseToken:job.leaseToken})
 const renew=async()=>{if(await deps.renew(scope)!==true)throw Error('Worker lease lost')}
 try{
  await renew()
  // Persist a minimal notification destination before deleting Auth.
  // On a retry after Auth deletion this must recover the existing receipt.
  if(await deps.ensureCompletionReceipt(scope)!==true)throw Error('Completion receipt unavailable')
  await renew()
  if(await deps.prepareSharedErasure(scope)!==true)throw Error('Shared data not prepared')
  // Always relist from the beginning, not an increasing offset: deletion
  // shrinks the list. Include orphaned objects even if metadata is missing.
  let cleared=false
  let previous=null
  for(let i=0;i<=maxBatches;i++){
   await renew()
   const objects=await deps.listOwnedObjects(scope,{limit:100})
   if(!Array.isArray(objects)||objects.length>100)throw Error('Incomplete or invalid object inventory')
   if(objects.length===0){cleared=true;break}
   // Reject the entire batch before any remove if an owner/path is ambiguous.
   if(objects.some(o=>o?.bucket!==PROGRESS_BUCKET||!ownerPath(o.path,scope.accountId)))throw Error('Unexpected storage ownership or path')
   const paths=[...new Set(objects.map(o=>o.path))].sort()
   const key=JSON.stringify(paths)
   if(previous===key)throw Error('Storage removal made no progress')
   if(i===maxBatches)break
   previous=key
   if(await deps.removeObjects(scope,{bucket:PROGRESS_BUCKET,paths})!==true)throw Error('Storage removal not confirmed')
  }
  if(!cleared)throw Error('Storage inventory remains; retry required')
  await renew()
  // Only an authoritative, explicit absence result counts. A network error,
  // malformed response, or failed Auth lookup must not be treated as gone.
  let auth=await deps.authState(scope)
  if(auth==='present'){
   await renew()
   if(await deps.authorizeFinalDeletion(scope)!==true)throw Error('Final erasure authorization unavailable')
   // Hard-delete only; no soft-delete masquerading as recoverable suspension.
   if(await deps.hardDeleteAuth(scope)!==true)throw Error('Auth deletion not confirmed')
   auth=await deps.authState(scope)
  }
  if(auth!=='absent')throw Error('Auth account absence not verified')
  await renew()
  if(await deps.verifyErasure(scope)!==true)throw Error('Remaining account data detected')
  // Atomic DB transaction marks erased and creates an idempotent completion
  // notification job. Delivery is a separate retryable worker, not part of
  // erasure success. No notification sent before verified erasure.
  if(await deps.completeAndEnqueueNotice(scope)!==true)throw Error('Completion not recorded')
  return {status:'completed'}
 }catch{
  // Do not expose identifiers, provider responses or private file names.
  // Retry must only release OUR live lease; a lost lease may be reclaimed
  // by the next worker. The scheduler is responsible for retry backoff.
  try{await deps.retry(scope)}catch{}
  return {status:'retry'}
 }
}
