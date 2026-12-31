// Server-only review candidate. No deployed entry point. Hosted execution
// remains unconditionally disabled until a separately reviewed activation.
// The same adapter is exercised against disposable loopback Supabase in CI.
import {PROGRESS_BUCKET} from './accountErasureWorker.mjs'
const LOCAL='http://127.0.0.1:54321'
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const validScope=s=>UUID.test(s?.accountId||'')&&UUID.test(s?.leaseToken||'')
const count=v=>Number.isSafeInteger(v)&&v>=0
const fields=['groupsTransferred','sessionsTransferred','chatsTransferred','directPairsScrubbed','actorNotificationsRemoved']
const ownerPath=(path,id)=>typeof path==='string'&&path.startsWith(id+'/')&&path.split('/').every(x=>x&&x!=='.'&&x!=='..'&&!/[\\\u0000-\u001f\u007f]/.test(x))
export function createRestrictedErasureDependencies({client,projectUrl,enabled=false,synthetic=false}={}){
 // Existing loopback contract stays unchanged.
 const ready=()=>enabled===true&&synthetic===true&&projectUrl===LOCAL&&client?.supabaseUrl===LOCAL
 return createLeaseScopedErasureDependencies({client,ready})
}
// Reuse the same lease/path/inventory checks, never the local readiness flag.
function createLeaseScopedErasureDependencies({client,ready}){
 let active=null,authorized=false,claiming=false
 const matches=s=>validScope(s)&&active!==null&&active.accountId===s.accountId&&active.leaseToken===s.leaseToken
 const rpc=async(action,s=null)=>{
  if(!ready())throw Error('Erasure disabled')
  if(action==='claim'?s!==null:!matches(s))throw Error('Unclaimed worker scope')
  const {data,error}=await client.rpc('workset_erasure_worker_dispatch',{p_action:action,p_account:s?.accountId??null,p_token:s?.leaseToken??null})
  if(error)throw Error('Erasure dispatcher failed')
  return data
 }
 const inventory=async s=>{
  const v=await rpc('inventory',s)
  if(typeof v?.authPresent!=='boolean'||!Array.isArray(v.objects)||v.objects.length>100)throw Error('Invalid erasure inventory')
  return v
 }
 return {
  assertReady:async()=>ready(),
  claim:async()=>{
   if(claiming||active)throw Error('Worker already holds a claim')
   claiming=true
   try{
    const job=await rpc('claim')
    if(job===null)return null
    if(!validScope(job))throw Error('Invalid worker claim')
    active=Object.freeze({accountId:job.accountId,leaseToken:job.leaseToken})
    authorized=false
    return job
   }finally{claiming=false}
  },
  renew:async s=>{authorized=false;return (await rpc('renew',s))?.status==='purging'},
  ensureCompletionReceipt:s=>rpc('receipt',s),
  prepareSharedErasure:async s=>{
   const result=await rpc('prepare',s)
   if(!result||typeof result!=='object'||Array.isArray(result)||!fields.every(k=>Object.hasOwn(result,k)&&count(result[k])))return false
   return count(await rpc('scrub',s))
  },
  listOwnedObjects:async s=>(await inventory(s)).objects,
  removeObjects:async(s,{bucket,paths}={})=>{
   if(!ready()||!matches(s)||bucket!==PROGRESS_BUCKET||!Array.isArray(paths)||paths.length<1||paths.length>100||new Set(paths).size!==paths.length||!paths.every(p=>ownerPath(p,s.accountId)))return false
   const current=await inventory(s)
   if(!paths.every(p=>current.objects.some(o=>o?.bucket===bucket&&o?.path===p)))return false
   return !(await client.storage.from(bucket).remove(paths)).error
  },
  authState:async s=>(await inventory(s)).authPresent?'present':'absent',
  authorizeFinalDeletion:async s=>{
   authorized=false
   const current=await inventory(s)
   if(!current.authPresent||current.objects.length!==0)return false
   const ban=await client.auth.admin.updateUserById(s.accountId,{ban_duration:'8760h'})
   if(ban.error||ban.data?.user?.id!==s.accountId)return false
   authorized=await rpc('authorize',s)===true
   return authorized
  },
  hardDeleteAuth:async s=>{
   if(!ready()||!matches(s)||!authorized)return false
   // A successful authorization is single-use in this adapter. A fresh
   // inventory rechecks the lease; the database Auth-delete guard remains
   // authoritative across the provider request. Never retry blindly here.
   authorized=false
   const current=await inventory(s)
   if(!current.authPresent||current.objects.length!==0)return false
   return !(await client.auth.admin.deleteUser(s.accountId,false)).error
  },
  verifyErasure:async s=>(await rpc('verify',s))?.ok===true,
  completeAndEnqueueNotice:async s=>{
   const done=await rpc('complete',s)===true
   if(done){active=null;authorized=false}
   return done
  },
  retry:async s=>{
   try{return (await rpc('retry',s))?.status==='purging'}
   finally{if(matches(s)){active=null;authorized=false}}
  }
 }
}

export const PRODUCTION='https://lplybuzlgowxeszkvtqe.supabase.co'
export function createHostedErasureDependencies({client,projectUrl,enabled=false,runtimeCall}={}){
 const ready=()=>enabled===true&&projectUrl===PRODUCTION&&client?.supabaseUrl===PRODUCTION&&typeof runtimeCall==='function'
 const scoped={auth:client?.auth,storage:client?.storage,rpc:async(name,args)=>{
  if(!ready()||name!=='workset_erasure_worker_dispatch')return {error:true}
  try{return {data:await runtimeCall('worker',{action:args.p_action,account:args.p_account,token:args.p_token}),error:null}}
  catch{return {error:true}}
 }}
 const deps=createLeaseScopedErasureDependencies({client:scoped,ready})
 return {...deps,assertReady:async()=>{
  if(!ready())return false
  try{const gate=await runtimeCall('readiness',{});return gate?.ready===true&&gate?.fulfillment===true}catch{return false}
 }}
}
