import {localDeletionRPC,requireLocalDeletionRPC,requireLocalRuntime,localRuntime} from './local-deletion-service-rpc.mjs'
import {testTwoDeviceReplay} from './local-two-device-replay-acceptance.mjs'
import {processDeletionNotice,createResendDeletionSender} from '../supabase/functions/_shared/accountDeletionNotice.mjs'
// Registered account lifecycle, ONLY after the disposable guest gate passes.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createHostedRequestDependencies,dispatchHostedRequest} from '../supabase/functions/_shared/hostedDeletionRequest.mjs'
import {prepareLocalErasure,finishLocalErasure} from './local-guest-erasure-provider.mjs'
const base='http://127.0.0.1:54321'
const key=process.env.WORKSET_LOCAL_ANON_KEY
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const q=id=>{assert.match(id,uuid);return "'"+id+"'"}
async function req(path,{token=key,method='GET',body,prefer}={}){
 const r=await fetch(base+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),
  headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})})
 const raw=await r.text();let data=null
 try{data=JSON.parse(raw)}catch{}
 return {ok:r.ok,status:r.status,data}
}
async function member(){
 const email='erasure-'+randomUUID()+'@example.com',password='Synthetic-only-9Z!'+randomUUID()
 const result=await req('/auth/v1/signup',{method:'POST',body:{email,password}})
 assert.equal(result.ok,true,'Synthetic member signup failed: '+result.status)
 assert.match(result.data.user.id,uuid);assert.equal(result.data.user.is_anonymous,false)
 assert.ok(result.data.user.email_confirmed_at);assert.ok(result.data.access_token)
 return {...result.data,password}
}
export async function testRegisteredMemberErasure({sql}){
 assert.equal(process.env.WORKSET_SYNTHETIC_ERASURE_TEST,'true')
 assert.equal(process.env.WORKSET_SYNTHETIC_GUEST_TEST,'true')
 assert.ok(key)
 const a=await member(),b=await member(),c=await member()
 const target=a.user.id,peer=b.user.id
 const fixture=await prepareLocalErasure({a,b,c,sql})
 const group=randomUUID(),post=randomUUID(),session=randomUUID()
 // Selected shared graph: A owns group/session, B is an existing member
 // with independently owned history/results; no new membership on erasure.
 sql("insert into public.program_groups(id,owner_user_id,name,program_name) values("+q(group)+","+q(target)+",'Synthetic group','Synthetic program');"+
 "insert into public.program_group_members(group_id,user_id,joined_at) values("+q(group)+","+q(target)+",now()),("+q(group)+","+q(peer)+",now());"+
 "insert into public.program_group_posts(id,group_id,title) values("+q(post)+","+q(group)+",'Synthetic workout');"+
 "insert into public.program_group_results(post_id,training_session_id,user_id) values("+q(post)+","+q(fixture.historyIds[0])+","+q(target)+"),("+q(post)+","+q(fixture.historyIds[1])+","+q(peer)+");"+
 "insert into public.shared_sessions(id,host_user_id,status) values("+q(session)+","+q(target)+",'completed');"+
 "insert into public.session_participants(session_id,user_id,joined_at) values("+q(session)+","+q(target)+",now()),("+q(session)+","+q(peer)+",now());"+
 "insert into public.session_results(session_id,user_id,workout,total_volume) values("+q(session)+","+q(target)+",'{}',10),("+q(session)+","+q(peer)+",'{}',25);"+
 "update public.training_sessions set shared_session_id="+q(session)+" where id in ("+fixture.historyIds.map(q).join(',')+");")
 // Real parent cascades for a group chat and a direct conversation.
 // The production retirement trigger requires the trusted service-role path.
 const direct=randomUUID(),groupChat=randomUUID(),peerMessage=randomUUID(),targetMessage=randomUUID(),groupPeerMessage=randomUUID(),groupTargetMessage=randomUUID(),maxHistory=randomUUID()
 const pair=[target,peer].sort().join(':')
 sql("insert into public.workset_chats(id,kind,created_by,direct_pair,program_group_id) values("+q(direct)+",'direct',"+q(target)+",'"+pair+"',null),("+q(groupChat)+",'group',"+q(target)+",null,"+q(group)+");"+
 "insert into public.workset_chat_members(chat_id,user_id,joined_at) values("+q(direct)+","+q(target)+",now()),("+q(direct)+","+q(peer)+",now()),("+q(groupChat)+","+q(target)+",now()),("+q(groupChat)+","+q(peer)+",now());"+
 "insert into public.workset_chat_messages(id,chat_id,sender_user_id,body) values("+q(peerMessage)+","+q(direct)+","+q(peer)+",'Synthetic peer direct message'),("+q(targetMessage)+","+q(direct)+","+q(target)+",'Synthetic departing direct message'),("+q(groupPeerMessage)+","+q(groupChat)+","+q(peer)+",'Synthetic peer group message'),("+q(groupTargetMessage)+","+q(groupChat)+","+q(target)+",'Synthetic departing group message');"+
 "insert into public.one_rep_max_history(id,user_id,changed_by) values("+q(maxHistory)+","+q(peer)+","+q(target)+");")
 const wodIds=[]
 for(const x of [a,b]){
  const handle=await req('/rest/v1/rpc/workset_username_friend',{token:x.access_token,method:'POST',body:{p_action:'ensure',p_username:null}})
  assert.equal(handle.ok,true,'Handle setup failed: '+handle.status);assert.match(handle.data.username,/^member-[a-f0-9]{16}$/)
  const wod=await req('/rest/v1/workset_wod_templates',{token:x.access_token,method:'POST',prefer:'return=representation',body:{user_id:x.user.id,title:'Synthetic private WOD',format:'Other',steps:['10 squats'],status:'private'}})
  assert.equal(wod.ok,true,'WOD setup failed: '+wod.status);assert.match(wod.data[0].id,uuid);wodIds.push(wod.data[0].id)
 }
 // Establish existing usernames and private WODs while both members are
 // unrestricted. Their later restrictions must not prevent self-erasure.
 // Current production moderation FK behavior, using synthetic owner fixtures.
 // No report email is sent by these rows; the alert timestamps are explicit.
 // A's reports and blocks disappear. B/C independent evidence and an existing
 // B sanction survive; only the reference to A's cascaded report is nulled.
 // This validates current behavior, not a retention-policy approval.
 const reportAB=randomUUID(),reportBA=randomUUID(),reportCB=randomUUID()
 const sanctionUntil='2099-01-01T00:00:00Z'
 sql("insert into public.workset_content_reports(id,reporter_user_id,reported_user_id,content_kind,content_id,reason,evidence,status,admin_email_requested_at,admin_email_claimed_at,admin_email_claim_id) values("+
  q(reportAB)+","+q(target)+","+q(peer)+",'user',"+q(peer)+",'other','','reviewed',now(),now(),"+q(randomUUID())+"),("+
  q(reportBA)+","+q(peer)+","+q(target)+",'user',"+q(target)+",'other','','reviewed',null,null,null),("+
  q(reportCB)+","+q(c.user.id)+","+q(peer)+",'user',"+q(peer)+",'other','','pending',null,null,null);"+
  "insert into workset_moderation_private.social_restrictions(user_id,report_id,expires_at,imposed_by) values("+q(target)+","+q(reportBA)+",'"+sanctionUntil+"',null),("+q(peer)+","+q(reportAB)+",'"+sanctionUntil+"',null);"+
  "insert into public.workset_user_blocks(blocker_user_id,blocked_user_id) values("+q(target)+","+q(peer)+"),("+q(peer)+","+q(target)+"),("+q(c.user.id)+","+q(peer)+");")
 for(const x of [a,b]){
  const denied=await req('/rest/v1/rpc/workset_username_friend',{token:x.access_token,method:'POST',body:{p_action:'ensure',p_username:null}})
  assert.equal(denied.status,403,'Restricted member username action must be denied')
  assert.equal(denied.data?.code,'42501','Restriction must deny at the database authorization boundary')
 }
 console.log('PASS username actions denied after moderation restriction; existing handles retained for erasure checks')
 // C is a synthetic, verified administrator solely for the scoped review.
 sql("insert into public.admin_users(user_id) values("+q(c.user.id)+");")
 const review=async(x,action,expiry=null,expected=x.user.id)=>req('/rest/v1/rpc/workset_admin_review_detached_restriction',{token:x.access_token,method:'POST',body:{p_target:peer,p_expected_user:expected,p_action:action,p_expected_expiry:expiry}})
 assert.equal((await review(b,'inspect')).status,403)
 assert.equal((await review(c,'inspect',null,b.user.id)).status,403)
 const attached=await review(c,'inspect')
 assert.equal(attached.ok,true);assert.deepEqual(attached.data,{status:'none'})
 const attachedLift=await review(c,'lift',sanctionUntil)
 assert.equal(attachedLift.ok,true);assert.deepEqual(attachedLift.data,{status:'none'})
 assert.equal(sql("select count(*) from workset_moderation_private.social_restrictions where user_id="+q(peer)+" and report_id="+q(reportAB)),'1')
 // Reuse the real server request adapter with a test-only owner SQL transport.
 // Explicit allowlist, exact validated UUIDs, fixed actions. No grants needed.
 // Actual service-role PostgREST request transport. Raw private tables remain inaccessible.
 const sessionId=JSON.parse(Buffer.from(a.access_token.split('.')[1],'base64url').toString()).session_id
 assert.match(sessionId,uuid)
 for(const token of [a.access_token,key]){
  for(const [name,args] of [
   ['workset_deletion_session_valid',{p_account:target,p_session:sessionId}],
   ['workset_deletion_allow_attempt',{p_account:target,p_session:sessionId}],
   ['workset_deletion_request_for_session',{p_account:target,p_session:sessionId,p_action:'delete_now'}],
   ['workset_guest_deletion_dispatch',{p_account:target,p_session:sessionId,p_action:'challenge',p_digest:'0'.repeat(64)}],
   ['workset_claim_deletion_notice',{}],
   ['workset_finish_deletion_notice',{p_notice:randomUUID(),p_token:randomUUID(),p_outcome:'sent'}]
  ])assert.ok((await localDeletionRPC(name,args,token)).error,'Client accessed server-only RPC '+name)
 }
 assert.equal(await requireLocalDeletionRPC('workset_deletion_session_valid',{p_account:peer,p_session:sessionId}),false)
 assert.ok((await localDeletionRPC('workset_deletion_request_for_session',{p_account:peer,p_session:sessionId,p_action:'delete_now'})).error)
 console.log('PASS request/notice server RPC boundary and foreign session rejection through PostgREST')
 const authVerifier={auth:{getUser:async token=>{
  const r=await req('/auth/v1/user',{token})
  return r.ok?{data:{user:r.data},error:null}:{data:null,error:true}
 }}}
 const createEphemeralClient=()=>{
  let accessToken=null
  return {auth:{
   signInWithPassword:async({email,password})=>{
    const r=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}})
    if(!r.ok)return {data:null,error:true}
    accessToken=r.data.access_token
    return {data:{user:r.data.user,session:{access_token:accessToken,user:r.data.user}},error:null}
   },
   signOut:async({scope})=>{
    assert.equal(scope,'local')
    const r=await req('/auth/v1/logout?scope=local',{method:'POST',token:accessToken})
    return {error:!r.ok}
   }
  }}
 }
 const deps=createHostedRequestDependencies({runtimeCall:requireLocalRuntime,authVerifier,createEphemeralClient})
 const call=(x,body)=>dispatchHostedRequest(deps,{authorization:'Bearer '+x.access_token,body})
 const action=(x,action,password=x.password)=>call(x,{action,confirm:action,password})
 assert.equal((await call(a,{action:'status'})).body.intakeEnabled,true)
 for(const x of [a,b])assert.ok((await localRuntime('readiness',{},x.access_token)).error)
 sql('update workset_deletion_private.runtime_control set intake_enabled=false')
 assert.equal((await call(a,{action:'status'})).body.intakeEnabled,false)
 assert.ok((await call(a,{action:'delete_now',confirm:'delete_now',password:a.password})).status>=400)
 sql('update workset_deletion_private.runtime_control set intake_enabled=true')
 assert.equal((await call(a,{action:'status'})).body.status,'active')
 assert.equal((await call(a,{action:'delete_now',confirm:'delete_now',password:a.password,accountId:peer})).status,400)
 assert.equal((await action(a,'delete_now',b.password)).status,403)
 assert.equal((await call(a,{action:'status'})).body.status,'active')
 const scheduled=await action(a,'schedule')
 assert.equal(scheduled.status,200);assert.equal(scheduled.body.status,'scheduled')
 assert.ok(Date.parse(scheduled.body.purgeAt)-Date.parse(scheduled.body.requestedAt)>=29*86400000)
 assert.equal((await call(b,{action:'status'})).body.status,'active')
 assert.equal(sql("select count(*) from public.training_sessions where user_id="+q(target)),'1')
 const restored=await action(a,'restore')
 assert.equal(restored.status,200);assert.equal(restored.body.status,'active')
 assert.equal((await req('/auth/v1/user',{token:a.access_token})).ok,true)
 const requested=await action(a,'delete_now')
 assert.equal(requested.status,200);assert.equal(requested.body.status,'purging')
 assert.equal((await call(b,{action:'status'})).body.status,'active')
 await finishLocalErasure({a,b,c,sql,fixture})
 assert.equal(sql("select count(*) from public.program_groups where id="+q(group)+" and owner_user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.program_group_members where group_id="+q(group)+" and user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.program_group_results where post_id="+q(post)+" and user_id="+q(peer)+" and training_session_id="+q(fixture.historyIds[1])),'1')
 assert.equal(sql("select count(*) from public.shared_sessions where id="+q(session)+" and host_user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.session_participants where session_id="+q(session)+" and user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.session_results where session_id="+q(session)+" and user_id="+q(peer)+" and total_volume=25"),'1')
 assert.equal(sql("select count(*) from public.training_sessions where id="+q(fixture.historyIds[1])+" and shared_session_id="+q(session)),'1')
 assert.equal(sql("select count(*) from workset_username_private.handles where user_id="+q(target)),'0')
 assert.equal(sql("select count(*) from workset_username_private.handles where user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.workset_wod_templates where id="+q(wodIds[0])),'0')
 assert.equal(sql("select count(*) from public.workset_wod_templates where id="+q(wodIds[1])+" and user_id="+q(peer)),'1')
 assert.equal(sql("select count(*) from public.workset_chats where id="+q(direct)+" and created_by="+q(peer)+" and direct_pair='deleted:'||id::text"),'1')
 assert.equal(sql("select count(*) from public.workset_chats where id="+q(groupChat)+" and created_by="+q(peer)+" and program_group_id="+q(group)),'1')
 assert.equal(sql("select count(*) from public.workset_chat_members where chat_id in ("+q(direct)+","+q(groupChat)+") and user_id="+q(peer)),'2')
 assert.equal(sql("select count(*) from public.workset_chat_messages where id="+q(peerMessage)+" and sender_user_id="+q(peer)+" and body='Synthetic peer direct message'"),'1')
 assert.equal(sql("select count(*) from public.workset_chat_messages where id="+q(groupPeerMessage)+" and sender_user_id="+q(peer)+" and body='Synthetic peer group message'"),'1')
 assert.equal(sql("select count(*) from public.workset_chat_messages where id in ("+q(targetMessage)+","+q(groupTargetMessage)+")"),'0')
 assert.equal(sql("select count(*) from public.one_rep_max_history where id="+q(maxHistory)+" and user_id="+q(peer)+" and changed_by is null"),'1')
 assert.equal(sql("select count(*) from public.workset_content_reports where id in ("+q(reportAB)+","+q(reportBA)+")"),'0')
 assert.equal(sql("select count(*) from public.workset_content_reports where id="+q(reportCB)+" and reporter_user_id="+q(c.user.id)+" and reported_user_id="+q(peer)+" and status='pending' and admin_email_requested_at is null"),'1')
 assert.equal(sql("select count(*) from workset_moderation_private.social_restrictions where user_id="+q(target)),'0')
 assert.equal(sql("select count(*) from workset_moderation_private.social_restrictions where user_id="+q(peer)+" and report_id is null and expires_at='"+sanctionUntil+"'"),'1')
 assert.equal(sql("select count(*) from public.workset_user_blocks where blocker_user_id="+q(target)+" or blocked_user_id="+q(target)),'0')
 assert.equal(sql("select count(*) from public.workset_user_blocks where blocker_user_id="+q(c.user.id)+" and blocked_user_id="+q(peer)),'1')
 console.log('PASS current moderation cascades, pending alert metadata removal, independent peer report/block preservation and existing restriction expiry retained')
 const detached=await review(c,'inspect')
 assert.equal(detached.ok,true);assert.equal(detached.data.status,'active')
 assert.equal(Date.parse(detached.data.expires_at),Date.parse(sanctionUntil))
 assert.equal((await review(b,'lift',detached.data.expires_at)).status,403)
 const stale=await review(c,'lift','2098-01-01T00:00:00Z')
 assert.equal(stale.ok,true);assert.deepEqual(stale.data,{status:'changed'})
 const lifted=await review(c,'lift',detached.data.expires_at)
 assert.equal(lifted.ok,true);assert.deepEqual(lifted.data,{status:'lifted'})
 assert.deepEqual((await review(c,'inspect')).data,{status:'none'})
 assert.equal(sql("select count(*) from public.workset_content_reports where id="+q(reportCB)),'1')
 assert.equal(sql("select count(*) from public.workset_user_blocks where blocker_user_id="+q(c.user.id)+" and blocked_user_id="+q(peer)),'1')
 console.log('PASS detached restriction admin-only review, stale expiry rejection and lift; independent evidence and blocks preserved')
 await testTwoDeviceReplay({owner:b,other:c})
 // A retired direct conversation must not accept new contact, even from
 // the surviving member. Test trigger itself via synthetic owner SQL.
 sql("do $retired$ begin begin insert into public.workset_chat_messages(id,chat_id,sender_user_id,body) values(gen_random_uuid(),"+q(direct)+","+q(peer)+",'Synthetic later message'); raise exception 'Retired conversation accepted new message'; exception when insufficient_privilege then null; end; end $retired$;")
 assert.equal((await call(b,{action:'status'})).body.status,'active')
 console.log('PASS group and retired direct chat preservation, departing message removal, peer max actor scrubbing, retired contact denial')
 console.log('PASS real verified member password reauthentication, schedule/restore/immediate request, shared group/session transfer, peer history/results/username/WOD preservation, pending completion email')
 // Exercise the real SQL notice leases and the actual mail adapter together.
 // Provider transport is intentionally injected: no live mail or credentials.
 assert.equal(sql("select count(*) from workset_deletion_private.completion_notices where state='pending'"),'1')
 const noticeId=sql("select notice_id from workset_deletion_private.completion_notices where account_id="+q(target))
 assert.match(noticeId,uuid)
 const calls=[]
 const sender=createResendDeletionSender({apiKey:'synthetic-only',from:'WorkSet <fixture@example.invalid>',fetchImpl:async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails')
  assert.equal(options.redirect,'error')
  assert.equal(options.headers['Idempotency-Key'],'workset-account-deleted/'+noticeId)
  const body=JSON.parse(options.body)
  assert.deepEqual(body.to,[a.user.email])
  calls.push(options.headers['Idempotency-Key'])
  return calls.length===1?{ok:false}:{ok:true,json:async()=>({id:'synthetic-provider-acceptance'})}
 }})
 const noticeDeps={
  assertReady:async()=>process.env.WORKSET_SYNTHETIC_ERASURE_TEST==='true',
  claim:async()=>{
   const job=await requireLocalDeletionRPC('workset_claim_deletion_notice')
   if(job!==null&&job.noticeId!==noticeId)throw Error('Unexpected synthetic notice')
   return job
  },
  send:sender,
  finish:async x=>{
   assert.equal(x.noticeId,noticeId)
   assert.ok(['sent','retry','undelivered'].includes(x.outcome))
   return requireLocalDeletionRPC('workset_finish_deletion_notice',{p_notice:x.noticeId,p_token:x.leaseToken,p_outcome:x.outcome})
  }
 }
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'retry'})
 assert.equal(sql("select count(*) from workset_deletion_private.completion_notices where account_id="+q(target)+" and state='pending' and recipient_email is not null and lease_token is null"),'1')
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'idle'})
 // Move only the known synthetic notice's retry deadline, not the provider clock.
 sql("update workset_deletion_private.completion_notices set next_attempt_at=clock_timestamp()-interval '1 second' where notice_id="+q(noticeId)+" and state='pending'")
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'sent'})
 assert.equal(calls.length,2);assert.equal(calls[0],calls[1])
 assert.equal(sql("select count(*) from workset_deletion_private.completion_notices where account_id="+q(target)+" and state='sent' and recipient_email is null and lease_token is null and finished_at is not null"),'1')
 assert.deepEqual(await processDeletionNotice(noticeDeps),{status:'idle'})
 console.log('PASS canonical notice service-role API lease, retry, stable provider key, synthetic acceptance, recipient removal and no repeat claim')
}
