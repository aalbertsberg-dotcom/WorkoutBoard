// One-use staging acceptance runner. No production execution, real email,
// real user data, caller-supplied user IDs or arbitrary URL requests.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {processAccountErasure,PROGRESS_BUCKET} from './accountErasureWorker.mjs'
const STAGE='https://wcycxkncsnfitsgkaycq.supabase.co'
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const reply=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
const png=Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jf4sAAAAASUVORK5CYII='),x=>x.charCodeAt(0))
Deno.serve(async req=>{
 if(req.method!=='POST')return reply(403,{code:'method'});
 if(Deno.env.get('SUPABASE_URL')!==STAGE)return reply(403,{code:'project_guard',matchesOrigin:(()=>{try{return new URL(Deno.env.get('SUPABASE_URL')||'').origin===STAGE}catch{return false}})()})
 const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||''
 if(!serviceKey||!anon)return reply(503,{code:'configuration'})
 const service=createClient(STAGE,serviceKey,opts)
 const rpc=async(name:string,args:Record<string,unknown>={})=>{const {data,error}=await service.rpc(name,args);if(error)throw Error(name+':'+String(error.code||error.name||'unknown'));return data}
 let ticket:string
 try{const body=await req.json();ticket=body.ticket;if(typeof ticket!=='string'||ticket.length!==72)return reply(403,{code:'ticket_format'});if(await rpc('workset_stage_consume_ticket',{p_ticket:ticket})!==true)return reply(403,{code:'ticket_rejected'})}catch(e){const msg=e instanceof Error?e.message:'';return reply(403,{code:'ticket_rpc_failed',detail:/^workset_stage_consume_ticket:[a-zA-Z0-9_]+$/.test(msg)?msg:'other'})}
 const checks:string[]=[]
 const check=(name:string,ok:boolean)=>{if(!ok)throw Error(name);checks.push(name)}
 let phase='create_accounts'
 const created:{id:string,path:string}[]=[]
 let failed=false
 try{
  const make=async()=>{
   const email='ws-stage-'+crypto.randomUUID()+'@example.invalid',password=crypto.randomUUID()+'Aa!9'+crypto.randomUUID().slice(0,16)
   const {data,error}=await service.auth.admin.createUser({email,password,email_confirm:true})
   if(error||!data.user?.id)throw Error('admin_create_user')
   const id=data.user.id,path=id+'/'+crypto.randomUUID()+'.png'
   created.push({id,path})
   const client=createClient(STAGE,anon,opts)
   const auth=await client.auth.signInWithPassword({email,password})
   if(auth.error||!auth.data.session||auth.data.user?.id!==id)throw Error('password_sign_in')
   return {id,path,client,email,password,token:auth.data.session.access_token}
  }
  const a=await make(),b=await make()
  check('actual_auth_admin_create_and_password_sign_in',true)
  phase='storage_upload'
  for(const u of [a,b]){
   const {error}=await u.client.storage.from(PROGRESS_BUCKET).upload(u.path,png,{contentType:'image/png'})
   if(error)throw Error('owner_storage_upload')
   const {error:rowError}=await u.client.from('training_sessions').insert({user_id:u.id,title:'Synthetic acceptance workout'})
   if(rowError)throw Error('owner_workout_insert')
  }
  check('two_owner_scoped_storage_uploads_and_workouts',true)
  phase='request_auth'
  const call=async(u:typeof a,body:unknown)=>{
   const res=await fetch(STAGE+'/functions/v1/account-deletion',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+u.token,'Content-Type':'application/json'},body:JSON.stringify(body)})
   return {status:res.status,body:await res.json()}
  }
  const status=await call(a,{action:'status'})
  check('actual_edge_verified_status',status.status===200&&status.body.status==='active')
  const wrong=await call(a,{action:'schedule',confirm:'schedule',password:'invalid-password'})
  check('wrong_password_rejected',wrong.status===403)
  const cross=await call(a,{action:'schedule',confirm:'schedule',password:a.password,accountId:b.id})
  check('account_substitution_rejected',cross.status===400)
  phase='schedule_restore'
  const scheduled=await call(a,{action:'schedule',confirm:'schedule',password:a.password})
  check('actual_password_confirmed_schedule',scheduled.status===200&&scheduled.body.status==='scheduled')
  const deadline=Date.parse(scheduled.body.purgeAt)-Date.parse(scheduled.body.requestedAt)
  check('exact_30_day_server_deadline',deadline===720*60*60*1000)
  const blocked=await a.client.from('training_sessions').select('id')
  check('existing_jwt_data_api_denied',Boolean(blocked.error))
  const privileged=await a.client.rpc('is_workout_admin')
  check('existing_jwt_privileged_rpc_denied',Boolean(privileged.error))
  const blockedPhoto=await a.client.storage.from(PROGRESS_BUCKET).download(a.path)
  check('existing_jwt_storage_denied',Boolean(blockedPhoto.error))
  const other=await b.client.from('training_sessions').select('id').eq('user_id',b.id)
  check('other_account_unaffected',!other.error&&other.data?.length===1)
  const restore=await call(a,{action:'restore',confirm:'restore',password:a.password})
  check('actual_explicit_password_restore',restore.status===200&&restore.body.status==='active')
  const restored=await a.client.from('training_sessions').select('id').eq('user_id',a.id)
  check('restored_data_access',!restored.error&&restored.data?.length===1)
  const immediate=await call(a,{action:'delete_now',confirm:'delete_now',password:a.password})
  check('actual_immediate_request',immediate.status===200&&immediate.body.status==='purging')
  phase='actual_erasure_worker'
  const scoped=(s:{accountId:string,leaseToken:string})=>{
   if(s.accountId!==a.id)throw Error('non_test_scope')
   return {p_account:s.accountId,p_token:s.leaseToken}
  }
  const state=async(s:{accountId:string,leaseToken:string})=>rpc('workset_stage_erasure_state',scoped(s))
  const result=await processAccountErasure({
   assertReady:async()=>true,
   claim:async()=>{const j=await rpc('workset_deletion_claim');if(j?.accountId!==a.id)throw Error('unexpected_job');return j},
   renew:async s=>(await rpc('workset_deletion_worker',{...scoped(s),p_action:'renew'})).status==='purging',
   ensureCompletionReceipt:async s=>rpc('workset_capture_deletion_receipt',scoped(s)),
   prepareSharedErasure:async s=>{await rpc('workset_prepare_shared_erasure',scoped(s));await rpc('workset_scrub_erasure_actor_refs',scoped(s));return true},
   listOwnedObjects:async s=>{scoped(s);const r=await service.storage.from(PROGRESS_BUCKET).list(a.id,{limit:100});if(r.error||!r.data)throw Error('storage_list');return r.data.map(o=>({bucket:PROGRESS_BUCKET,path:a.id+'/'+o.name}))},
   removeObjects:async(s,{bucket,paths})=>{scoped(s);const r=await service.storage.from(bucket).remove(paths);return !r.error},
   authState:async s=>(await state(s)).authPresent?'present':'absent',
   hardDeleteAuth:async s=>{scoped(s);const r=await service.auth.admin.deleteUser(a.id,false);return !r.error},
   verifyErasure:async s=>{const v=await rpc('workset_verify_erasure_references',scoped(s));if(v?.ok===true)checks.push('full_schema_uuid_json_reference_verification');return v?.ok===true},
   completeAndEnqueueNotice:async s=>rpc('workset_complete_deletion_and_notice',scoped(s)),
   retry:async s=>Boolean(await rpc('workset_deletion_worker',{...scoped(s),p_action:'retry'}))
  })
  check('actual_storage_remove_auth_hard_delete_and_outbox',result.status==='completed')
  const gone=await service.auth.admin.getUserById(a.id)
  check('auth_admin_confirms_deleted',Boolean(gone.error)&&!gone.data?.user)
  const retained=await b.client.storage.from(PROGRESS_BUCKET).download(b.path)
  const retainedWorkout=await b.client.from('training_sessions').select('id').eq('user_id',b.id)
  check('other_account_photo_and_workout_preserved',!retained.error&&!retainedWorkout.error&&retainedWorkout.data?.length===1)
  phase='session_revocation'
  const separate=createClient(STAGE,anon,opts)
  const login=await separate.auth.signInWithPassword({email:b.email,password:b.password})
  if(login.error||!login.data.session)throw Error('second_session_sign_in')
  const stale=login.data.session.access_token
  const signedOut=await separate.auth.signOut({scope:'local'})
  check('second_session_revoked',!signedOut.error)
  const headers={apikey:anon,Authorization:'Bearer '+stale}
  const deniedRest=await fetch(STAGE+'/rest/v1/training_sessions?select=id',{headers})
  check('revoked_jwt_data_api_denied',deniedRest.status===401||deniedRest.status===403)
  const deniedStorage=await fetch(STAGE+'/storage/v1/object/authenticated/'+PROGRESS_BUCKET+'/'+b.path,{headers})
  check('revoked_jwt_storage_denied',!deniedStorage.ok)
  const deniedEdge=await fetch(STAGE+'/functions/v1/account-deletion',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({action:'status'})})
  check('revoked_jwt_deletion_endpoint_denied',deniedEdge.status===401)
  const stillActive=await call(b,{action:'status'})
  const stillReadable=await b.client.from('training_sessions').select('id').eq('user_id',b.id)
  check('other_valid_session_preserved',stillActive.status===200&&stillActive.body.status==='active'&&!stillReadable.error&&stillReadable.data?.length===1)

 }catch(e){
  failed=true
  // Fixed check identifiers only; no raw provider errors or secrets.
  const name=e instanceof Error?e.message:'unknown'
  phase=phase+':'+(/^[a-z_]+$/.test(name)?name:'provider_error')
 }finally{
  // Delete only accounts created by THIS invocation, not arbitrary existing
  // records. Storage via supported API, never delete storage metadata SQL.
  let clean=true
  for(const u of created){
   const rm=await service.storage.from(PROGRESS_BUCKET).remove([u.path]);if(rm.error)clean=false
   const exists=await service.auth.admin.getUserById(u.id)
   if(exists.data?.user){const del=await service.auth.admin.deleteUser(u.id,false);if(del.error)clean=false}
   else if(!exists.error)clean=false
  }
  if(clean)checks.push('synthetic_accounts_cleanup')
  else failed=true
 }
 return reply(failed?500:200,{result:failed?'FAIL':'PASS',phase,checks})
})
