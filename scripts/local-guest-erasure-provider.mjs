// Disposable CI ONLY. Existing canonical orchestration, real loopback GoTrue
// and Storage, and owner-scoped test SQL transport. Never deployed as an Edge
// adapter. No hosted URL, project credential or external network target.
import assert from 'node:assert/strict'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {processAccountErasure,PROGRESS_BUCKET} from '../supabase/functions/_shared/accountErasureWorker.mjs'
const base='http://127.0.0.1:54321'
const anon=process.env.WORKSET_LOCAL_ANON_KEY
const service=process.env.WORKSET_LOCAL_SERVICE_ROLE_KEY
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function assertLocal(){
 if(process.env.WORKSET_SYNTHETIC_ERASURE_TEST!=='true'||process.env.WORKSET_SYNTHETIC_GUEST_TEST!=='true'||!anon||!service)
  throw Error('Explicit disposable local erasure environment required')
 const role=JSON.parse(Buffer.from(service.split('.')[1],'base64url').toString()).role
 if(role!=='service_role')throw Error('Local service key required')
}
function ownerId(value){assert.match(value,uuid);return value}
async function api(path,{token=service,method='GET',body,raw=false}={}){
 assertLocal()
 if(!path.startsWith('/auth/v1/')&&!path.startsWith('/storage/v1/')&&!path.startsWith('/rest/v1/'))throw Error('Invalid loopback path')
 const r=await fetch(base+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{
  apikey:token===service?service:anon,Authorization:'Bearer '+token,
  ...(body===undefined?{}:{'Content-Type':raw?'text/plain':'application/json'})
 },...(body===undefined?{}:{body:raw?body:JSON.stringify(body)})})
 return {ok:r.ok,status:r.status,response:r}
}
const objectPath=id=>ownerId(id)+'/synthetic.txt'
const objectApi=id=>'/storage/v1/object/'+PROGRESS_BUCKET+'/'+objectPath(id)
const privateObjectApi=id=>'/storage/v1/object/authenticated/'+PROGRESS_BUCKET+'/'+objectPath(id)
const authPath=id=>'/auth/v1/admin/users/'+ownerId(id)
const hardDelete=id=>api(authPath(id),{method:'DELETE',body:{should_soft_delete:false}})
const count=(sql,table,column,id)=>Number(sql("select count(*) from "+table+" where "+column+"='"+ownerId(id)+"'"))
export async function prepareLocalErasure({a,b,c,sql}){
 assertLocal()
 const ids=[a,b,c].map(x=>ownerId(x.user.id))
 assert.equal(new Set(ids).size,3)
 const [target,survivor]=ids
 const planIds=[randomUUID(),randomUUID()],historyIds=[randomUUID(),randomUUID()]
 // No Auth IDs supplied by an outside caller; only the three fresh signups.
 for(let i=0;i<2;i++){
  const id=ids[i]
  sql("insert into public.profiles(id,display_name) values('"+id+"','Synthetic guest') on conflict(id) do nothing;")
  sql("insert into public.planned_workouts(id,user_id,scheduled_date,title,workout,status,created_at,updated_at) values('"+planIds[i]+"','"+id+"',current_date,'Synthetic plan','{}','planned',now(),now());")
  sql("insert into public.training_sessions(id,user_id,title,workout) values('"+historyIds[i]+"','"+id+"','Synthetic history','{}');")
  const upload=await api(objectApi(id),{token:[a,b][i].access_token,method:'POST',raw:true,body:'synthetic media '+i})
  assert.equal(upload.ok,true,'Local Storage upload failed: '+upload.status)
  assert.equal(sql("select count(*) from storage.objects where bucket_id='"+PROGRESS_BUCKET+"' and name='"+objectPath(id)+"' and owner_id='"+id+"'"),'1')
 }
 // Register a device capability through the existing canonical owner check.
 const secret=randomBytes(32).toString('hex'),digest=createHash('sha256').update(Buffer.from(secret,'hex')).digest('hex')
 const claims=JSON.stringify({sub:target,role:'authenticated',is_anonymous:a.user.is_anonymous===true,session_id:JSON.parse(Buffer.from(a.access_token.split('.')[1],'base64url').toString()).session_id})
 const claimLiteral=claims.replaceAll("'","''")
 sql("do $$begin perform set_config('request.jwt.claim.sub','"+target+"',true); perform set_config('request.jwt.claims','"+claimLiteral+"',true); if public.workset_register_device_erasure_receipt('"+digest+"','"+target+"') is distinct from true then raise exception 'Receipt registration failed'; end if; end$$;")
 assert.equal(sql("select public.workset_check_device_erasure_receipt('"+secret+"')"),'f')
 // Guard must independently deny an arbitrary hard delete, even by a local
 // service administrator. Use C (no Storage) so a storage FK can't mask it.
 const denied=await hardDelete(ids[2])
 assert.equal(denied.ok,false,'Unrequested local Auth delete was accepted')
 assert.equal(count(sql,'auth.users','id',ids[2]),1)
 return {target,survivor,ids,secret,planIds,historyIds}
}
export async function finishLocalErasure({a,b,c,sql,fixture}){
 assertLocal()
 const {target,survivor,ids,secret}=fixture
 assert.equal(sql("select count(*) from workset_deletion_private.requests where status='purging' and account_id='"+target+"'"),'1')
 // Only the exact known synthetic request is eligible. Fail before worker
 // operations if an unrelated request exists, rather than selecting a user.
 assert.equal(sql("select count(*) from workset_deletion_private.requests where status in ('scheduled','purging')"),'1')
 const call=(name,scope=null,action=null)=>{
  const allow=['workset_deletion_claim','workset_deletion_worker','workset_capture_deletion_receipt','workset_prepare_shared_erasure','workset_scrub_erasure_actor_refs','workset_erasure_inventory','workset_authorize_final_erasure','workset_verify_erasure_references','workset_complete_deletion_and_notice']
  if(!allow.includes(name))throw Error('Invalid test RPC')
  let args=''
  if(scope){
   if(scope.accountId!==target)throw Error('Unexpected fixture owner')
   args="'"+ownerId(scope.accountId)+"','"+ownerId(scope.leaseToken)+"'"
   if(action){if(!['renew','retry'].includes(action))throw Error('Invalid worker action');args+=",'"+action+"'"}
  }else if(name!=='workset_deletion_claim')throw Error('Missing scope')
  return JSON.parse(sql('select coalesce(to_jsonb(public.'+name+'('+args+'))::text,\'null\');'))
 }
 const inventory=s=>call('workset_erasure_inventory',s)
 let removed=0,deleted=0
 const diagnostics=[]
 // Test transport mirrors canonical adapter but does not relax its deployed
 // staging URL guard. Provider calls use real loopback API; no mock deletion.
 const deps={
  assertReady:async()=>{assertLocal();return true},
  claim:async()=>{const job=call('workset_deletion_claim');if(job?.accountId!==target)throw Error('Unexpected claim');return job},
  renew:async s=>call('workset_deletion_worker',s,'renew')?.status==='purging',
  ensureCompletionReceipt:async s=>call('workset_capture_deletion_receipt',s),
  prepareSharedErasure:async s=>{
   const p=call('workset_prepare_shared_erasure',s)
   return ['groupsTransferred','sessionsTransferred','chatsTransferred','directPairsScrubbed','actorNotificationsRemoved'].every(k=>Number.isSafeInteger(p?.[k])&&p[k]>=0)&&Number.isSafeInteger(call('workset_scrub_erasure_actor_refs',s))
  },
  listOwnedObjects:async s=>inventory(s).objects,
  removeObjects:async(s,{bucket,paths})=>{
   if(s.accountId!==target||bucket!==PROGRESS_BUCKET||paths.length!==1||paths[0]!==objectPath(target))return false
   if(!inventory(s).objects.some(o=>o.bucket===bucket&&o.path===paths[0]))return false
   const r=await api('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:paths}})
   if(r.ok)removed++
   return r.ok
  },
  authState:async s=>inventory(s).authPresent===true?'present':inventory(s).authPresent===false?'absent':null,
  authorizeFinalDeletion:async s=>{
   if(s.accountId!==target||!inventory(s).authPresent)return false
   const r=await api(authPath(target),{method:'PUT',body:{ban_duration:'8760h'}})
   if(!r.ok)return false
   const user=await r.response.json()
   if(user.id!==target)return false
   return call('workset_authorize_final_erasure',s)
  },
  hardDeleteAuth:async s=>{if(s.accountId!==target)return false;const r=await hardDelete(target);if(r.ok)deleted++;return r.ok},
  verifyErasure:async s=>call('workset_verify_erasure_references',s)?.ok===true,
  completeAndEnqueueNotice:async s=>call('workset_complete_deletion_and_notice',s),
  retry:async s=>Boolean(call('workset_deletion_worker',s,'retry')),
  reportDiagnostic:d=>diagnostics.push(d.stage)
 }
 const result=await processAccountErasure(deps)
 assert.equal(result.status,'completed','Local worker stopped at '+diagnostics.join(','))
 assert.equal(removed,1);assert.equal(deleted,1)
 assert.equal(count(sql,'auth.users','id',target),0)
 assert.equal(count(sql,'auth.sessions','user_id',target),0)
 for(const [table,column] of [['public.profiles','id'],['public.planned_workouts','user_id'],['public.training_sessions','user_id']]){
  assert.equal(count(sql,table,column,target),0)
  assert.equal(count(sql,table,column,survivor),1)
 }
 assert.equal(sql("select count(*) from storage.objects where bucket_id='"+PROGRESS_BUCKET+"' and name='"+objectPath(target)+"'"),'0')
 assert.equal(sql("select count(*) from storage.objects where bucket_id='"+PROGRESS_BUCKET+"' and name='"+objectPath(survivor)+"'"),'1')
 assert.equal((await api(privateObjectApi(target))).ok,false)
 const preserved=await api(privateObjectApi(survivor),{token:b.access_token})
 assert.equal(preserved.ok,true);assert.equal(await preserved.response.text(),'synthetic media 1')
 assert.equal((await api('/auth/v1/user',{token:a.access_token})).ok,false)
 assert.equal((await api('/auth/v1/user',{token:b.access_token})).ok,true)
 for(const id of ids.slice(1))assert.equal(count(sql,'auth.users','id',id),1)
 assert.equal(sql("select status from workset_deletion_private.requests where account_id='"+target+"'"),'deleted')
 const verified=a.user.is_anonymous===false
 assert.equal(sql("select state from workset_deletion_private.completion_notices where account_id='"+target+"'"),verified?'pending':'not_applicable')
 if(verified){
  const email=a.user.email
  assert.match(email,/^erasure-[a-f0-9-]+@example\.com$/)
  assert.equal(sql("select count(*) from workset_deletion_private.completion_notices where account_id='"+target+"' and recipient_email='"+email+"'"),'1')
 }
 assert.equal(sql("select public.workset_check_device_erasure_receipt('"+secret+"')"),'t')
 assert.equal(sql("select public.workset_check_device_erasure_receipt('"+randomBytes(32).toString('hex')+"')"),'f')
 // The old JWT may be syntactically valid until expiry, but must not be
 // allowed to recreate an erased user's data. RLS gate and FK both protect.
 const replay=await api('/rest/v1/planned_workouts',{token:a.access_token,method:'POST',body:{id:randomUUID(),user_id:target,scheduled_date:'2026-12-27',title:'Stale replay',workout:{},status:'planned',created_at:new Date().toISOString(),updated_at:new Date().toISOString()}})
 assert.equal(replay.ok,false)
 assert.equal(count(sql,'public.planned_workouts','user_id',target),0)
 assert.equal(count(sql,'public.planned_workouts','user_id',survivor),1)
 assert.equal(await deps.assertReady(),true)
 const again=call('workset_deletion_claim');assert.equal(again,null)
 console.log(verified?'PASS registered member Auth/Storage deletion, peer preservation, stale replay and pending completion notice':'PASS local real Auth hard delete, Storage API removal, guarded unauthorized deletion, owned workout cascades, surviving guest and media, stale replay denial and guest receipt')
}
