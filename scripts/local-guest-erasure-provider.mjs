// Disposable CI ONLY. Existing canonical orchestration, real loopback GoTrue
// and Storage, and restricted PostgREST RPCs. Never deployed as an Edge
// adapter. No hosted URL, project credential or external network target.
import assert from 'node:assert/strict'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {registerDeviceReceipt,checkDeviceReceipt,receiptPrefix,erasedOnDevice} from '../src/deviceErasure.js'
import {createRestrictedErasureDependencies} from '../supabase/functions/_shared/restrictedErasureAdapter.mjs'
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
 // Exercise actual device receipt module through real Auth and PostgREST.
 // No owner SQL or forged request.jwt.claims for receipt operations.
 const records=new Map()
 const local={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)}
 const client=token=>({rpc:async(name,args)=>{
  if(!['workset_register_device_erasure_receipt','workset_check_device_erasure_receipt'].includes(name))throw Error('Unexpected device RPC')
  const r=await api('/rest/v1/rpc/'+name,{token,method:'POST',body:args})
  return r.ok?{data:await r.response.json(),error:null}:{data:null,error:{status:r.status}}
 }})
 const ownerClient=client(a.access_token),peerClient=client(b.access_token),proofClient=client(anon)
 assert.equal(await registerDeviceReceipt({id:target,client:ownerClient,local}),true,'Active owner receipt registration failed')
 assert.equal(await registerDeviceReceipt({id:survivor,client:peerClient,local}),true,'Peer receipt registration failed')
 const secret=local.getItem(receiptPrefix+target),peerSecret=local.getItem(receiptPrefix+survivor)
 assert.match(secret,/^[a-f0-9]{64}$/);assert.match(peerSecret,/^[a-f0-9]{64}$/);assert.notEqual(secret,peerSecret)
 const digest=createHash('sha256').update(Buffer.from(secret,'hex')).digest('hex')
 const deniedDigest=createHash('sha256').update(randomBytes(32)).digest('hex')
 assert.equal(await registerDeviceReceipt({id:target,client:ownerClient,local}),true,'Idempotent registration failed')
 assert.ok((await peerClient.rpc('workset_register_device_erasure_receipt',{p_digest:deniedDigest,p_expected_user:target})).error,'Foreign owner registration permitted')
 assert.ok((await proofClient.rpc('workset_register_device_erasure_receipt',{p_digest:deniedDigest,p_expected_user:target})).error,'Anonymous registration permitted')
 const collision=await peerClient.rpc('workset_register_device_erasure_receipt',{p_digest:digest,p_expected_user:survivor})
 assert.equal(collision.data,false,'Peer claimed an existing receipt digest')
 assert.ok((await ownerClient.rpc('workset_check_device_erasure_receipt',{p_secret:secret})).error,'Authenticated receipt-check RPC unexpectedly exposed')
 const before=await proofClient.rpc('workset_check_device_erasure_receipt',{p_secret:secret})
 assert.equal(before.error,null);assert.equal(before.data,false)
 assert.equal(await checkDeviceReceipt({id:target,client:proofClient,local}),false)
 assert.equal(erasedOnDevice(target,local),false)
 assert.equal(sql("select count(*) from workset_deletion_private.device_erasure_receipts where account_id='"+target+"'"),'1')
 // Guard must independently deny an arbitrary hard delete, even by a local
 // service administrator. Use C (no Storage) so a storage FK can't mask it.
 const denied=await hardDelete(ids[2])
 assert.equal(denied.ok,false,'Unrequested local Auth delete was accepted')
 assert.equal(count(sql,'auth.users','id',ids[2]),1)
 return {target,survivor,ids,secret,peerSecret,local,proofClient,ownerClient,planIds,historyIds}
}
export async function finishLocalErasure({a,b,c,sql,fixture}){
 assertLocal()
 const {target,survivor,ids,secret,peerSecret,local,proofClient,ownerClient}=fixture
 assert.equal(sql("select count(*) from workset_deletion_private.requests where status='purging' and account_id='"+target+"'"),'1')
 // Only the exact known synthetic request is eligible. Fail before worker
 // operations if an unrelated request exists, rather than selecting a user.
 assert.equal(sql("select count(*) from workset_deletion_private.requests where status in ('scheduled','purging')"),'1')
 // Real PostgREST service-role transport to the narrow candidate. No
 // direct table grants or owner SQL for the worker's canonical transitions.
 const endpoint='/rest/v1/rpc/workset_deletion_runtime'
 const invoke=(action,scope=null,token=service)=>api(endpoint,{method:'POST',token,body:{p_operation:'worker',p_args:{action,account:scope?.accountId??null,token:scope?.leaseToken??null}}})
 const unauthorized=await invoke('claim',null,a.access_token)
 assert.equal(unauthorized.ok,false,'Member could invoke erasure worker')
 assert.equal((await invoke('claim',null,anon)).ok,false,'Anon could invoke erasure worker')
 const wrongScope={accountId:target,leaseToken:randomUUID()}
 assert.equal((await invoke('claim',wrongScope)).ok,false,'Claim accepted a caller-selected account')
 assert.equal((await invoke('inventory',wrongScope)).ok,false,'Inventoried without live lease')
 assert.equal((await invoke('arbitrary',wrongScope)).ok,false,'Unknown operation accepted')
 assert.equal((await api('/rest/v1/rpc/workset_deletion_claim',{method:'POST',body:{}})).ok,false,'Raw canonical claim exposed')
 let removed=0,deleted=0,oldClaim=null
 // For the guest run, interrupt the completion RPC after real Auth/Storage
 // removal. Retry must resume with a fresh lease and no repeated hard delete.
 let interruptCompletion=a.user.is_anonymous===true
 const diagnostics=[]
 const client={supabaseUrl:base,rpc:async(name,args)=>{
  assert.equal(name,'workset_erasure_worker_dispatch')
  const action=args.p_action,scope=action==='claim'?null:{accountId:args.p_account,leaseToken:args.p_token}
  if(scope)assert.equal(scope.accountId,target)
  if(action==='complete'&&interruptCompletion){
   interruptCompletion=false
   return {data:null,error:{status:503}}
  }
  const r=await invoke(action,scope)
  if(!r.ok)return {data:null,error:{status:r.status}}
  const data=await r.response.json()
  if(action==='claim'&&data){
   assert.equal(data.accountId,target)
   if(oldClaim)assert.notEqual(data.leaseToken,oldClaim.leaseToken)
   oldClaim=data
  }
  return {data,error:null}
 },storage:{from:bucket=>({remove:async paths=>{
  assert.equal(bucket,PROGRESS_BUCKET)
  assert.deepEqual(paths,[objectPath(target)])
  const r=await api('/storage/v1/object/'+bucket,{method:'DELETE',body:{prefixes:paths}})
  if(r.ok)removed++
  return {error:r.ok?null:{status:r.status}}
 }})},auth:{admin:{
  updateUserById:async(id,attrs)=>{
   assert.equal(id,target)
   assert.deepEqual(attrs,{ban_duration:'8760h'})
   const r=await api(authPath(id),{method:'PUT',body:attrs})
   return r.ok?{data:{user:await r.response.json()},error:null}:{data:null,error:{status:r.status}}
  },
  deleteUser:async(id,soft)=>{
   assert.equal(id,target);assert.equal(soft,false)
   const r=await hardDelete(id)
   if(r.ok)deleted++
   return {error:r.ok?null:{status:r.status}}
  }
 }}}
 const deps=createRestrictedErasureDependencies({client,projectUrl:base,enabled:true,synthetic:true})
 const run=()=>processAccountErasure({...deps,reportDiagnostic:d=>diagnostics.push(d.stage)})
 let result=await run()
 if(a.user.is_anonymous===true){
  assert.equal(result.status,'retry','Expected interrupted finalization')
  assert.deepEqual(diagnostics,['record_completion'])
  assert.equal(removed,1);assert.equal(deleted,1)
  assert.equal(count(sql,'auth.users','id',target),0)
  assert.equal(sql("select status from workset_deletion_private.requests where account_id='"+target+"'"),'purging')
  assert.equal(sql("select state from workset_deletion_private.completion_notices where account_id='"+target+"'"),'awaiting_erasure')
  assert.equal(await checkDeviceReceipt({id:target,client:proofClient,local}),false)
  assert.equal((await invoke('inventory',oldClaim)).ok,false,'Prior lease reusable after retry')
  // Expire only this synthetic request's retry delay; no real timer/queue.
  sql("update workset_deletion_private.requests set lease_until=clock_timestamp()-interval '1 second' where account_id='"+target+"' and status='purging'")
  result=await run()
  console.log('PASS interrupted completion after real Auth removal, old lease rejected, safe fresh-lease resume without duplicate provider deletion')
 }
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
 // The registered device sees terminal proof without a valid Auth token.
 const completed=await proofClient.rpc('workset_check_device_erasure_receipt',{p_secret:secret})
 assert.equal(completed.error,null);assert.equal(completed.data,true)
 assert.equal(await checkDeviceReceipt({id:target,client:proofClient,local}),true)
 assert.equal(erasedOnDevice(target,local),true)
 assert.equal(await checkDeviceReceipt({id:survivor,client:proofClient,local}),false)
 assert.equal(erasedOnDevice(survivor,local),false)
 for(const p_secret of [peerSecret,randomBytes(32).toString('hex'),'invalid']){
  const check=await proofClient.rpc('workset_check_device_erasure_receipt',{p_secret})
  assert.equal(check.error,null);assert.equal(check.data,false)
 }
 assert.ok((await ownerClient.rpc('workset_register_device_erasure_receipt',{p_digest:'a'.repeat(64),p_expected_user:target})).error,'Erased owner registered new receipt')
 console.log('PASS actual device receipt client and PostgREST: owner registration, collision and foreign denial, pre-completion false, post-erasure proof, surviving owner untouched')
 // The old JWT may be syntactically valid until expiry, but must not be
 // allowed to recreate an erased user's data. RLS gate and FK both protect.
 const replay=await api('/rest/v1/planned_workouts',{token:a.access_token,method:'POST',body:{id:randomUUID(),user_id:target,scheduled_date:'2026-12-27',title:'Stale replay',workout:{},status:'planned',created_at:new Date().toISOString(),updated_at:new Date().toISOString()}})
 assert.equal(replay.ok,false)
 assert.equal(count(sql,'public.planned_workouts','user_id',target),0)
 assert.equal(count(sql,'public.planned_workouts','user_id',survivor),1)
 assert.equal(await deps.assertReady(),true)
 const again=await deps.claim();assert.equal(again,null)
 console.log('PASS real service-role dispatch, denied guest/member/anon/wrong lease and raw claim; no direct table grants')
 console.log(verified?'PASS registered member Auth/Storage deletion, peer preservation, stale replay and pending completion notice':'PASS local real Auth hard delete, Storage API removal, guarded unauthorized deletion, owned workout cascades, surviving guest and media, stale replay denial and guest receipt')
}
