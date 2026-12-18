// Server-only adapter for the canonical leased deletion lifecycle.
// Do not use against production until the full release gate is approved.
import {PROGRESS_BUCKET} from './accountErasureWorker.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
export function createCanonicalErasureDependencies({client,projectUrl,enabled=false}){
 const ready=()=>enabled===true&&projectUrl===STAGE
 const rpc=async(name,args={})=>{
  if(!ready())throw Error('Erasure disabled')
  const {data,error}=await client.rpc(name,args)
  if(error)throw Error('Erasure RPC failed')
  return data
 }
 const scoped=s=>({p_account:s.accountId,p_token:s.leaseToken})
 const inventory=s=>rpc('workset_erasure_inventory',scoped(s))
 return {
  assertReady:async()=>ready(),
  claim:()=>rpc('workset_deletion_claim'),
  renew:async s=>(await rpc('workset_deletion_worker',{...scoped(s),p_action:'renew'}))?.status==='purging',
  ensureCompletionReceipt:s=>rpc('workset_capture_deletion_receipt',scoped(s)),
  prepareSharedErasure:async s=>{
   // A transport-level success is insufficient: require the canonical SQL
   // preservation result and a nonnegative actor-reference update count.
   const prepared=await rpc('workset_prepare_shared_erasure',scoped(s))
   const count=value=>Number.isSafeInteger(value)&&value>=0
   const fields=['groupsTransferred','sessionsTransferred','chatsTransferred','directPairsScrubbed','actorNotificationsRemoved']
   if(!prepared||typeof prepared!=='object'||Array.isArray(prepared)||!fields.every(key=>Object.hasOwn(prepared,key)&&count(prepared[key])))return false
   const scrubbed=await rpc('workset_scrub_erasure_actor_refs',scoped(s))
   return count(scrubbed)
  },
  listOwnedObjects:async s=>(await inventory(s))?.objects,
  removeObjects:async(s,{bucket,paths})=>{
   if(!ready()||bucket!==PROGRESS_BUCKET||!paths.every(p=>typeof p==='string'&&p.startsWith(s.accountId+'/')))return false
   const current=await inventory(s)
   if(!Array.isArray(current?.objects)||paths.some(p=>!current.objects.some(o=>o.path===p&&o.bucket===bucket)))return false
   const result=await client.storage.from(bucket).remove(paths)
   return !result.error
  },
  authState:async s=>{
   const state=await inventory(s)
   return state?.authPresent===true?'present':state?.authPresent===false?'absent':null
  },
  authorizeFinalDeletion:async s=>{
   if((await inventory(s))?.authPresent!==true)return false
   const ban=await client.auth.admin.updateUserById(s.accountId,{ban_duration:'8760h'})
   if(ban.error||ban.data?.user?.id!==s.accountId)return false
   return rpc('workset_authorize_final_erasure',scoped(s))
  },
  hardDeleteAuth:async s=>{
   if(!ready())return false
   const result=await client.auth.admin.deleteUser(s.accountId,false)
   return !result.error
  },
  verifyErasure:async s=>(await rpc('workset_verify_erasure_references',scoped(s)))?.ok===true,
  completeAndEnqueueNotice:s=>rpc('workset_complete_deletion_and_notice',scoped(s)),
  retry:async s=>Boolean(await rpc('workset_deletion_worker',{...scoped(s),p_action:'retry'}))
 }
}
