// One-use staging acceptance runner. No production execution, real email,
// real user data, caller-supplied user IDs or arbitrary URL requests.
import {createClient} from 'npm:@supabase/supabase-js@2.95.0'
import {processAccountErasure,PROGRESS_BUCKET} from './accountErasureWorker.mjs'
import {createCanonicalErasureDependencies} from './canonicalErasureAdapter.mjs'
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
  phase='community_acceptance'
  const c=await make()
  const socialRpc=async(u:typeof a,name:string,args:Record<string,unknown>)=>{
   const result=await u.client.rpc(name,args)
   if(result.error)throw Error('social_rpc_'+name)
   return result.data
  }
  for(const [u,label] of [[a,'Synthetic A'],[b,'Synthetic B'],[c,'Synthetic C']] as const){
   const profile=await u.client.from('profiles').upsert({id:u.id,display_name:label,community_opt_in:true})
   check('profile_opt_in_'+label.slice(-1).toLowerCase(),!profile.error)
  }
  const postB=crypto.randomUUID(),postC=crypto.randomUUID()
  for(const [u,id] of [[b,postB],[c,postC]] as const){
   const post=await u.client.from('community_activity').insert({id,user_id:u.id,display_name:'Synthetic member',title:'Synthetic completed workout'})
   if(post.error)throw Error('owner_community_insert')
  }
  const feed=async(u:typeof a)=>{
   const result=await u.client.from('community_activity').select('id').in('id',[postB,postC])
   if(result.error)throw Error('community_feed_read')
   return new Set((result.data||[]).map(row=>row.id))
  }
  let visible=await feed(a)
  check('opted_in_feed_visible',visible.has(postB)&&visible.has(postC))
  const profiles=await a.client.from('profiles').select('id').in('id',[a.id,b.id,c.id])
  check('other_profiles_remain_private',!profiles.error&&profiles.data?.length===1&&profiles.data[0].id===a.id)
  const optOut=await c.client.from('profiles').update({community_opt_in:false}).eq('id',c.id)
  check('owner_opt_out',!optOut.error)
  visible=await feed(a)
  check('opted_out_post_hidden',visible.has(postB)&&!visible.has(postC))
  const hiddenReport=await a.client.rpc('workset_report_content',{p_kind:'community_post',p_target:postC,p_reason:'spam',p_expected_user:a.id})
  check('opted_out_post_report_denied',!!hiddenReport.error)
  const receipt=await socialRpc(a,'workset_report_content',{p_kind:'community_post',p_target:postB,p_reason:'spam',p_expected_user:a.id})
  check('visible_post_report_receipt',typeof receipt==='string')
  const retry=await socialRpc(a,'workset_report_content',{p_kind:'community_post',p_target:postB,p_reason:'spam',p_expected_user:a.id})
  check('report_retry_idempotent',receipt===retry)
  const evidence=await a.client.from('workset_content_reports').select('id').eq('id',receipt)
  check('nonadmin_report_evidence_private',!evidence.error&&evidence.data?.length===0)
  const resolve=await a.client.rpc('workset_resolve_content_report',{p_report:receipt,p_action:'removed',p_expected_user:a.id})
  check('nonadmin_resolution_denied',!!resolve.error)
  const request=await socialRpc(a,'request_workset_friend_by_email',{target_email:b.email})
  check('synthetic_friend_request',Array.isArray(request)&&request[0]?.friendship_status==='pending')
  const accept=await socialRpc(b,'request_workset_friend_by_email',{target_email:a.email})
  check('synthetic_friend_accept',Array.isArray(accept)&&accept[0]?.friendship_status==='accepted')
  const chat=await socialRpc(a,'start_workset_direct_chat',{friend_user_id:b.id})
  check('direct_chat_created',typeof chat==='string')
  const message=await socialRpc(b,'send_workset_message',{target_chat:chat,message_body:'Synthetic acceptance message'})
  check('direct_message_sent',typeof message==='string')
  const readMessage=async(u:typeof a)=>{
   const result=await u.client.from('workset_chat_messages').select('id').eq('id',message)
   if(result.error)throw Error('message_read')
   return result.data?.length===1
  }
  check('participant_can_read_message',await readMessage(a))
  check('unrelated_member_cannot_read_message',!(await readMessage(c)))
  const privateReport=await c.client.rpc('workset_report_content',{p_kind:'message',p_target:message,p_reason:'spam',p_expected_user:c.id})
  check('unrelated_message_report_denied',!!privateReport.error)
  const messageReport=await socialRpc(a,'workset_report_content',{p_kind:'message',p_target:message,p_reason:'spam',p_expected_user:a.id})
  check('participant_can_report_message',typeof messageReport==='string')
  await socialRpc(a,'workset_set_user_block',{p_peer:b.id,p_block:true,p_expected_user:a.id,p_label:'Synthetic B'})
  check('block_hides_post_and_message',!(await feed(a)).has(postB)&&!(await readMessage(a)))
  const reverseBlock=await b.client.from('workset_user_blocks').select('blocker_user_id').eq('blocked_user_id',b.id)
  check('incoming_block_list_private',!reverseBlock.error&&reverseBlock.data?.length===0)
  const blockedSend=await b.client.rpc('send_workset_message',{target_chat:chat,message_body:'Synthetic blocked message'})
  check('blocked_direct_send_denied',!!blockedSend.error)
  const blockedLookup=await b.client.rpc('request_workset_friend_by_email',{target_email:a.email})
  check('blocked_legacy_friend_lookup_denied',!!blockedLookup.error)
  await socialRpc(a,'workset_set_user_block',{p_peer:b.id,p_block:false,p_expected_user:a.id})
  check('unblock_restores_existing_history',(await feed(a)).has(postB)&&await readMessage(a))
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
  await socialRpc(a,'workset_set_user_block',{p_peer:b.id,p_block:true,p_expected_user:a.id,p_label:'Synthetic B'})
  check('active_block_at_erasure',!(await feed(a)).has(postB))
  const immediate=await call(a,{action:'delete_now',confirm:'delete_now',password:a.password})
  check('actual_immediate_request',immediate.status===200&&immediate.body.status==='purging')
  phase='actual_erasure_worker'
  const deps=createCanonicalErasureDependencies({client:service,projectUrl:STAGE,enabled:true})
  const result=await processAccountErasure({...deps,claim:async()=>{const job=await deps.claim();if(job?.accountId!==a.id)throw Error('unexpected_job');return job}})
  check('actual_storage_remove_auth_hard_delete_and_outbox',result.status==='completed')
  const gone=await service.auth.admin.getUserById(a.id)
  check('auth_admin_confirms_deleted',gone.error?.code==='user_not_found'&&!gone.data?.user)
  const retained=await b.client.storage.from(PROGRESS_BUCKET).download(b.path)
  const retainedWorkout=await b.client.from('training_sessions').select('id').eq('user_id',b.id)
  check('other_account_photo_and_workout_preserved',!retained.error&&!retainedWorkout.error&&retainedWorkout.data?.length===1)
  check('surviving_member_history_preserved',await readMessage(b))
  const retiredSend=await b.client.rpc('send_workset_message',{target_chat:chat,message_body:'Synthetic retired conversation'})
  check('retired_chat_send_denied',!!retiredSend.error)
  const erasedReports=await service.from('workset_content_reports').select('id').in('id',[receipt,messageReport])
  check('departing_account_report_evidence_removed',!erasedReports.error&&erasedReports.data?.length===0)
  const erasedBlocks=await service.from('workset_user_blocks').select('blocker_user_id').eq('blocker_user_id',a.id)
  check('departing_account_blocks_removed',!erasedBlocks.error&&erasedBlocks.data?.length===0)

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
   try{
    const existing=await service.auth.admin.getUserById(u.id)
    if(existing.error?.code==='user_not_found')continue
    if(existing.error||existing.data?.user?.id!==u.id){clean=false;continue}
    // Cleanup uses the same guarded worker, never a bypass. If an earlier
    // attempt still holds a lease, leave it for restricted reconciliation.
    await rpc('workset_deletion_request',{p_account:u.id,p_action:'delete_now'})
    const deps=createCanonicalErasureDependencies({client:service,projectUrl:STAGE,enabled:true})
    const result=await processAccountErasure({...deps,claim:async()=>{const job=await deps.claim();if(job?.accountId!==u.id)throw Error('unexpected_cleanup_job');return job}})
    if(result.status!=='completed')clean=false
   }catch{clean=false}
  }
  if(clean)checks.push('synthetic_accounts_cleanup')
  else failed=true
 }
 return reply(failed?500:200,{result:failed?'FAIL':'PASS',phase,checks})
})
