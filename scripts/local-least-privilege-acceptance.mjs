// Unlinked disposable local Auth/PostgREST only. No hosted credentials,
// account deletion, migration or service role API calls.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
assert.equal(process.env.WORKSET_SYNTHETIC_ACL_TEST,'true')
const key=process.env.WORKSET_LOCAL_ANON_KEY
assert.ok(key)
const base='http://127.0.0.1:54321'
const sql=q=>execFileSync('psql',['-X','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},stdio:['ignore','pipe','pipe']}).trim()
async function req(path,{token,method='GET',body,prefer,ok=true}={}){
 const r=await fetch(base+path,{method,headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})})
 const raw=await r.text()
 let data=null
 if(raw){try{data=JSON.parse(raw)}catch{}}
 assert.equal(r.ok,ok,path.split('?')[0]+' expected '+(ok?'success':'denial')+'; status '+r.status+' code '+(data?.code||data?.error_code||'none'))
 return data
}
const password='Synthetic-only-9Z!'+randomUUID()
async function member(label){
 const email='acl-'+label+'-'+randomUUID()+'@example.com'
 const created=await req('/auth/v1/signup',{method:'POST',body:{email,password}})
 assert.ok(created.user?.id)
 const signed=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}})
 assert.equal(signed.user.id,created.user.id)
 assert.equal(signed.user.is_anonymous,false)
 assert.ok(signed.user.email_confirmed_at)
 return {id:signed.user.id,token:signed.access_token}
}
const a=await member('a'),b=await member('b'),m=await member('moderator')
const guest=await req('/auth/v1/signup',{method:'POST',body:{data:{synthetic_acl:true}}})
assert.equal(guest.user.is_anonymous,true)
const g={id:guest.user.id,token:guest.access_token}
for(const x of [a,b,m,g])assert.match(x.id,/^[0-9a-f-]{36}$/i)
// Fixture has no production profile provisioning trigger. Seed only synthetic
// profiles/admin membership through the local migration owner; all application
// operations below use real caller tokens and the normal Data API.
sql("insert into public.profiles(id,display_name,community_opt_in) values ('"+a.id+"','Fixture A',true),('"+b.id+"','Fixture B',true),('"+m.id+"','Fixture moderator',false),('"+g.id+"','Fixture guest',false);insert into public.admin_users values ('"+m.id+"');notify pgrst,'reload schema';")
const rpc=(x,name,body,ok=true)=>req('/rest/v1/rpc/'+name,{method:'POST',token:x.token,body,ok})
const rows=(x,path)=>req('/rest/v1/'+path,{token:x.token})
const post=(x,path,body,prefer='return=minimal',ok=true)=>req('/rest/v1/'+path,{method:'POST',token:x.token,body,prefer,ok})
const handle=(x,p_action,p_username=null,ok=true)=>rpc(x,'workset_username_friend',{p_action,p_username},ok)
const aa=await handle(a,'ensure'),bb=await handle(b,'ensure')
assert.match(aa.username,/^member-[0-9a-f]{16}$/)
assert.match(bb.username,/^member-[0-9a-f]{16}$/)
const renamed='acl-'+randomUUID().slice(0,16)
assert.equal((await rpc(a,'workset_username_change',{p_username:renamed,p_expected_username:aa.username,p_expected_user:a.id})).username,renamed)
assert.equal((await rpc(b,'workset_username_change',{p_username:renamed,p_expected_username:bb.username,p_expected_user:b.id})).status,'conflict')
assert.equal((await handle(b,'lookup',renamed)).status,'found')
assert.equal((await handle(b,'send',renamed)).status,'outgoing')
assert.equal((await handle(b,'send',renamed)).status,'outgoing')
const incoming=await rows(a,'workset_friendships?select=id,status&requester_user_id=eq.'+b.id)
assert.equal(incoming.length,1)
assert.equal(await rpc(a,'respond_workset_friend_request',{target_friendship:incoming[0].id,response:'accepted'}),'accepted')
assert.equal((await handle(b,'send',renamed)).status,'accepted')
await handle(g,'ensure',null,false)
const date='2026-12-21',start=date+'T12:00:00Z',end=date+'T12:30:00Z'
async function finish(x){
 const p={id:randomUUID(),user_id:x.id,scheduled_date:date,title:'Fixture completion',workout:{},status:'completed',created_at:start,updated_at:end}
 const s={id:randomUUID(),user_id:x.id,planned_workout_id:p.id,title:p.title,session_date:date,workout:{},total_volume:100,created_at:start,updated_at:end,completed_at:end}
 const body={p_plan:p,p_plan_base:{kind:'insert'},p_session:s,p_shared:null}
 const receipt=await rpc(x,'workset_complete_workout',body)
 assert.equal(receipt.committed,true)
 assert.equal(receipt.session_id,s.id)
 assert.deepEqual(await rpc(x,'workset_complete_workout',body),receipt)
 assert.equal((await rows(x,'training_sessions?select=id&id=eq.'+s.id)).length,1)
 return s
}
const s=await finish(a)
const guestSession=await finish(g)
assert.equal((await rows(b,'training_sessions?select=id&id=eq.'+s.id)).length,0)
assert.equal((await rows(a,'training_sessions?select=id&id=eq.'+guestSession.id)).length,0)
const share={user_id:a.id,training_session_id:s.id,display_name:'Fixture A',activity_date:date,title:s.title,summary:{volume:100}}
const preference='resolution=ignore-duplicates,return=minimal'
await post(a,'community_activity?on_conflict=training_session_id',share,preference)
await post(a,'community_activity?on_conflict=training_session_id',share,preference)
assert.equal((await rows(a,'community_activity?select=id&training_session_id=eq.'+s.id)).length,1)
assert.equal((await rows(b,'community_activity?select=id&training_session_id=eq.'+s.id)).length,1)
assert.equal((await rows(g,'community_activity?select=id&training_session_id=eq.'+s.id)).length,0)
await post(g,'community_activity?on_conflict=training_session_id',{...share,user_id:g.id,training_session_id:guestSession.id},preference,false)
const wod={user_id:a.id,title:'Fixture private',format:'Other',steps:['10 squats'],status:'private'}
const [priv]=await post(a,'workset_wod_templates',wod,'return=representation')
assert.equal((await rows(a,'workset_wod_templates?select=id&id=eq.'+priv.id)).length,1)
assert.equal((await rows(b,'workset_wod_templates?select=id&id=eq.'+priv.id)).length,0)
const [pending]=await post(a,'workset_wod_templates',{...wod,title:'Fixture pending',status:'pending'},'return=representation')
assert.equal((await rows(b,'workset_wod_templates?select=id&id=eq.'+pending.id)).length,0)
await req('/rest/v1/workset_wod_templates?id=eq.'+pending.id,{method:'PATCH',token:m.token,body:{status:'approved'},prefer:'return=minimal'})
assert.equal((await rows(b,'workset_wod_templates?select=id,status&id=eq.'+pending.id))[0]?.status,'approved')
assert.equal(sql("select count(*) from auth.users where id in ('"+a.id+"','"+b.id+"','"+m.id+"','"+g.id+"')"),'4')
console.log('PASS real local verified and guest Auth, atomic workout/History, owner isolation, Community insert/dedupe/guest denial, username rename/collision and friend acceptance, private/pending/approved WOD through PostgREST')

 // Real local PostgREST acceptance of the new, post-bound Community RPCs.
const [aPost]=await rows(b,'community_activity?select=id&training_session_id=eq.'+s.id)
const bs=await finish(b)
await post(b,'community_activity?on_conflict=training_session_id',{...share,user_id:b.id,training_session_id:bs.id,display_name:'Member'},preference)
const [bPost]=await rows(a,'community_activity?select=id&training_session_id=eq.'+bs.id)
const identities=await rpc(b,'workset_community_members',{p_posts:[aPost.id,bPost.id]})
assert.equal(identities.find(x=>x.post_id===aPost.id)?.username,renamed)
assert.equal(identities.find(x=>x.post_id===bPost.id)?.username,bb.username)
assert.ok(identities.every(x=>Object.keys(x).sort().join(',')==='post_id,status,user_id,username'))
const relationship=(x,p,peer,p_action)=>rpc(x,'workset_community_friend',{p_post:p.id,p_peer:peer.id,p_action})
assert.equal((await relationship(a,bPost,b,'status')).status,'accepted')
assert.equal((await relationship(a,bPost,b,'remove')).status,'none')
assert.equal((await relationship(a,bPost,b,'send')).status,'outgoing')
assert.equal((await relationship(a,bPost,b,'send')).status,'outgoing')
assert.equal((await relationship(b,aPost,a,'status')).status,'incoming')
assert.equal((await relationship(b,aPost,a,'cancel')).status,'incoming')
assert.equal((await relationship(a,bPost,b,'cancel')).status,'none')
assert.equal((await relationship(b,aPost,a,'send')).status,'outgoing')
assert.equal((await relationship(a,bPost,b,'accept')).status,'accepted')
assert.equal((await relationship(b,aPost,a,'status')).status,'accepted')
assert.equal((await relationship(b,bPost,a,'send')).status,'unavailable')
await rpc(g,'workset_community_members',{p_posts:[aPost.id]},false)
assert.equal((await rows(a,'workset_friendships?select=id,status&status=eq.accepted')).length,1)
console.log('PASS real local Community current-handle join and all four relationship states, post/author mismatch denial, cancel and request dedupe through PostgREST')
