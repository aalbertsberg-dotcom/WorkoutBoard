import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:54321', sink='http://127.0.0.1:18787', inbox='http://127.0.0.1:54324'
const anon=process.env.WORKSET_LOCAL_ANON_KEY,service=process.env.WORKSET_LOCAL_SERVICE_ROLE_KEY
assert.equal(process.env.WORKSET_SYNTHETIC_INVITE_TEST,'true')
assert.ok(anon&&service)
const password='Synthetic-only-Invite-2026!'
const sql=s=>execFileSync('psql',['-X','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-Atc',s],{env:{...process.env,PGPASSWORD:'postgres'},encoding:'utf8'}).trim()
const quote=s=>"'"+String(s).replaceAll("'","''")+"'"
async function api(path,{token=anon,method='POST',body}={}){
 const res=await fetch(base+path,{method,headers:{apikey:token===service?service:anon,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(35000)})
 const data=await res.json().catch(()=>null);return {ok:res.ok,http:res.status,data}
}
async function create(label){
 const email=label+'@example.invalid'
 const created=await api('/auth/v1/admin/users',{token:service,body:{email,password,email_confirm:true}})
 assert.equal(created.ok,true,'Synthetic user creation HTTP '+created.http)
 const login=await api('/auth/v1/token?grant_type=password',{body:{email,password}})
 assert.equal(login.ok,true,'Synthetic sign in HTTP '+login.http)
 const alg=JSON.parse(Buffer.from(login.data.access_token.split('.')[0],'base64url').toString()).alg
 console.log('Synthetic Auth JWT algorithm: '+alg)
 return {id:login.data.user.id,token:login.data.access_token}
}
const rpc=(name,body,token)=>api('/rest/v1/rpc/'+name,{token,body})
const edge=(kind,id,token)=>api('/functions/v1/workset-invite-email',{token,body:{kind,related_id:id}})
async function expect(kind,id,token,status,http=200){
 const r=await edge(kind,id,token)
 assert.equal(r.http,http,'Edge '+kind+' expected '+status+' actual '+JSON.stringify(r.data))
 assert.deepEqual(r.data,{status})
 return r
}
const state=async()=>{const r=await fetch(sink+'/state');assert.ok(r.ok);return r.json()}
async function setMode(mode){const r=await fetch(sink+'/mode',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode})});assert.ok(r.ok)}
const sender=await create('sender'), recipient=await create('recipient'), peer=await create('peer')
const guest=await api('/auth/v1/signup',{body:{}})
assert.ok(guest.ok&&guest.data.access_token,'Anonymous auth unavailable')
sql('insert into public.profiles(id) values '+[sender,recipient,peer].map(x=>'('+quote(x.id)+')').join(','))

const aid=quote(sender.id), rid=quote(recipient.id)
const kinds=['friend_request','live_invite','program_invite']
function seed(kind){
 const id=randomUUID(), q=quote(id)
 if(kind==='friend_request')sql('insert into public.workset_friendships(id,requester_user_id,addressee_user_id,status) values('+[q,aid,rid,"'pending'"].join(',')+')')
 else if(kind==='live_invite')sql('insert into public.together_invites(id,sender_user_id,recipient_user_id,status) values('+[q,aid,rid,"'pending'"].join(',')+')')
 else {const group=quote(randomUUID());sql("insert into public.program_groups values("+group+",'Synthetic group');insert into public.program_group_invites(id,inviter_user_id,recipient_user_id,status,group_id) values("+[q,aid,rid,"'pending'",group].join(',')+")")}
 const n=sql('select id from public.workset_notifications where related_id='+q+" and kind="+quote(kind))
 assert.match(n,/^[0-9a-f-]{36}$/)
 return {kind,id,n}
}
const status=n=>sql("select (email_sent_at is not null)::text||':'||(email_claimed_at is not null)::text from public.workset_notifications where id="+quote(n))
const first=seed(kinds[0]), claimArgs={p_actor:sender.id,p_kind:first.kind,p_related:first.id}
const invalid=await edge(first.kind,first.id,'invalid.jwt.signature')
assert.equal(invalid.http,401,'Invalid token must fail in handler')
const noHeader=await fetch(base+'/functions/v1/workset-invite-email',{method:'POST',headers:{apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({kind:first.kind,related_id:first.id})})
assert.equal(noHeader.status,401,'Missing authorization must fail')
for(const account of [sender,peer]){
 const verified=await api('/auth/v1/user',{method:'GET',token:account.token})
 assert.ok(verified.ok&&verified.data.id===account.id,'Real Auth must validate signed user token')
}
console.log('PASS local handler denies missing/invalid authorization; real Auth verifies signed sessions; hosted legacy gateway compatibility separately pending')
for(const token of [anon,sender.token,peer.token,guest.data.access_token]){
 const r=await rpc('workset_invite_email_claim',claimArgs,token);assert.ok(!r.ok,'Nonservice claim accepted')
 const f=await rpc('workset_invite_email_finish',{p_actor:sender.id,p_id:first.n,p_claim:new Date().toISOString()},token);assert.ok(!f.ok,'Nonservice finish accepted')
}
for(const table of ['profiles','workset_notifications']){
 const r=await api('/rest/v1/'+table+'?select=id',{token:service,method:'GET'});assert.ok(!r.ok,'Broad read allowed')
 const u=await api('/rest/v1/'+table+'?id=eq.'+first.n,{token:service,method:'PATCH',body:table==='profiles'?{workset_email_invites:false}:{email_sent_at:new Date().toISOString()}});assert.ok(!u.ok,'Broad update allowed')
}
const wrong=await rpc('workset_invite_email_claim',{...claimArgs,p_actor:peer.id},service);assert.equal(wrong.data.status,'not_found')
await expect(first.kind,first.id,peer.token,'not_found',404)
await expect(first.kind,first.id,guest.data.access_token,'email_verification_required',403)
assert.equal((await state()).records.length,0)
console.log('PASS real signed Auth JWTs, scoped PostgREST ACLs, foreign actor and guest denial, no table DML')
const both=await Promise.all([edge(first.kind,first.id,sender.token),edge(first.kind,first.id,sender.token)])
assert.equal(both.filter(x=>x.data?.status==='sent').length,1,JSON.stringify(both.map(x=>x.data)))
assert.ok(both.every(x=>x.ok&&['sent','already_processing','already_sent'].includes(x.data?.status)))
assert.equal(status(first.n),'true:false');assert.equal((await state()).records.length,1)
await expect(first.kind,first.id,sender.token,'already_sent')
console.log('PASS concurrent Edge requests deliver one email and confirm exact DB finalization')
const second=seed(kinds[1])
sql('update public.profiles set workset_email_invites=false where id='+rid)
await expect(second.kind,second.id,sender.token,'opted_out')
sql('delete from public.profiles where id='+rid)
await expect(second.kind,second.id,sender.token,'opted_out')
sql('insert into public.profiles(id) values('+rid+')')
sql('alter table public.profiles rename column workset_email_invites to synthetic_broken_preference')
await expect(second.kind,second.id,sender.token,'unavailable',503)
sql('alter table public.profiles rename column synthetic_broken_preference to workset_email_invites')
assert.equal((await state()).records.length,1)
assert.equal(status(second.n),'false:false')
await expect(second.kind,second.id,sender.token,'sent')
assert.equal(status(second.n),'true:false')
console.log('PASS opt-out, missing preference and actual database lookup error fail closed; restored lookup delivers')
const third=seed(kinds[2])
sql("insert into workset_deletion_private.requests values("+aid+",'scheduled')")
await expect(third.kind,third.id,sender.token,'account_unavailable',403)
sql('delete from workset_deletion_private.requests where account_id='+aid)
sql('insert into public.workset_user_blocks values('+rid+','+aid+')')
await expect(third.kind,third.id,sender.token,'not_found',404)
sql('delete from public.workset_user_blocks')
sql("update public.program_group_invites set status='declined' where id="+quote(third.id))
await expect(third.kind,third.id,sender.token,'not_found',404)
sql("update public.program_group_invites set status='pending' where id="+quote(third.id))
await expect(third.kind,third.id,sender.token,'sent')
assert.equal(status(third.n),'true:false')
console.log('PASS actual account gate, block and resolved-invite rejection; all three kinds received')
const uncertain=seed(kinds[0])
await setMode('ambiguous')
await expect(uncertain.kind,uncertain.id,sender.token,'unavailable',503)
assert.equal(status(uncertain.n),'false:true')
const pre=await state();assert.equal(pre.records.length,4)
await expect(uncertain.kind,uncertain.id,sender.token,'already_processing')
sql("update public.workset_notifications set email_claimed_at=now()-interval '11 minutes',created_at=now()-interval '12 minutes' where id="+quote(uncertain.n))
await setMode('ok')
await expect(uncertain.kind,uncertain.id,sender.token,'sent')
assert.equal(status(uncertain.n),'true:false')
const post=await state();assert.equal(post.records.length,4)
assert.equal(post.calls.filter(k=>k==='workset-invite/'+uncertain.n).length,2)
console.log('PASS provider acceptance with lost response, stable key prevents second SMTP delivery on retry')
const finishFail=seed(kinds[1])
sql("create function public.synthetic_fail_finish() returns trigger language plpgsql set search_path='' as $$ begin if new.email_sent_at is not null and old.email_sent_at is null then raise exception 'Synthetic finalization failure';end if;return new;end $$;create trigger synthetic_fail_finish before update on public.workset_notifications for each row execute function public.synthetic_fail_finish()")
await expect(finishFail.kind,finishFail.id,sender.token,'delivery_unconfirmed',503)
assert.equal(status(finishFail.n),'false:true')
assert.equal((await state()).records.length,5)
await expect(finishFail.kind,finishFail.id,sender.token,'already_processing')
sql("drop trigger synthetic_fail_finish on public.workset_notifications;drop function public.synthetic_fail_finish();update public.workset_notifications set email_claimed_at=now()-interval '11 minutes',created_at=now()-interval '12 minutes' where id="+quote(finishFail.n))
await expect(finishFail.kind,finishFail.id,sender.token,'sent')
assert.equal(status(finishFail.n),'true:false')
assert.equal((await state()).records.length,5)
console.log('PASS actual finalization SQL exception, no false sent, safe retry with one delivery')
const mail=await fetch(inbox+'/api/v1/messages')
assert.ok(mail.ok,'Mailpit inbox HTTP '+mail.status)
const messages=await mail.json()
assert.equal(messages.total,5,'Mailpit must contain exactly five synthetic invitations')
assert.equal(messages.messages.length,5)
for(const m of messages.messages){
 assert.equal(m.To[0].Address,'recipient@example.invalid')
 assert.ok(m.Subject.startsWith('WorkSet: '))
}
assert.equal(sql("select count(*) from public.workset_notifications where email_sent_at is not null and email_claimed_at is null"),'5')
console.log('PASS controlled SMTP mailbox received exactly five messages; all five finalized, no duplicate delivery')
