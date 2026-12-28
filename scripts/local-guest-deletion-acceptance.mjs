// Real local GoTrue signups and verified tokens, plus the actual private SQL
// candidate through the loopback bridge. Real erasure only in disposable CI; no hosted Auth.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {startGuestBridge} from './local-guest-deletion-bridge.mjs'
import {prepareLocalErasure,finishLocalErasure} from './local-guest-erasure-provider.mjs'
import {testRegisteredMemberErasure} from './local-member-erasure-acceptance.mjs'
const key=process.env.WORKSET_LOCAL_ANON_KEY
const base='http://127.0.0.1:54321'
const headers={apikey:key,'Content-Type':'application/json'}
const signup=async()=>{
 const r=await fetch(base+'/auth/v1/signup',{method:'POST',headers,body:JSON.stringify({data:{synthetic_guest_test:true}})})
 const d=await r.json();assert.equal(r.ok,true,'Local anonymous signup failed: '+r.status);assert.equal(d.user?.is_anonymous,true);assert.ok(d.access_token);return d
}
const call=async(token,body)=>{
 const r=await fetch('http://127.0.0.1:54329/guest-deletion',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)})
 return {code:r.status,body:await r.json()}
}
const sql=q=>execFileSync('psql',['-X','-h','127.0.0.1','-p','54322','-U','postgres','-d','postgres','-At','-v','ON_ERROR_STOP=1','-c',q],{encoding:'utf8',env:{...process.env,PGPASSWORD:'postgres'},stdio:['ignore','pipe','pipe']}).trim()
const server=await startGuestBridge()
try{
 const a=await signup(),b=await signup(),c=await signup()
 for(const x of [a,b,c])assert.match(x.user.id,/^[0-9a-f-]{36}$/i)
 const fixture=await prepareLocalErasure({a,b,c,sql})
 const tok=a.access_token,other=b.access_token
 assert.equal((await call(tok,{action:'status'})).body.status,'active')
 assert.equal((await call('invalid',{action:'guest_challenge'})).code,403)
 assert.equal((await call(tok,{action:'guest_challenge',accountId:b.user.id})).code,400)
 const {code,body:proof}=await call(tok,{action:'guest_challenge'})
 assert.equal(code,200);assert.match(proof.challenge,/^[0-9a-f]{64}$/)
 const confirm={action:'guest_delete_now',confirmation:'DELETE',challenge:proof.challenge}
 assert.equal((await call(other,confirm)).code,403)
 assert.equal((await call(tok,confirm)).body.status,'purging')
 assert.equal((await call(tok,confirm)).code,403)
 assert.equal((await call(tok,{action:'status'})).body.status,'purging')
 assert.equal((await call(other,{action:'status'})).body.status,'active')
 const cproof=await call(c.access_token,{action:'guest_challenge'})
 assert.equal(cproof.code,200)
 const out=await fetch(base+'/auth/v1/logout?scope=local',{method:'POST',headers:{...headers,Authorization:'Bearer '+c.access_token}})
 assert.ok(out.ok)
 assert.equal((await call(c.access_token,{...confirm,challenge:cproof.body.challenge})).code,403)
 assert.equal(sql("select count(*) from auth.users where id in ('"+a.user.id+"','"+b.user.id+"','"+c.user.id+"');"),'3')
 assert.equal(sql("select count(*) from workset_deletion_private.requests where status='purging';"),'1')
 assert.equal(sql('select count(*) from workset_deletion_private.final_erasure_authorizations;'),'0')
 console.log('PASS actual local anonymous Auth signup, exact token verification, owner-bound confirmation, replay and revoked session rejection; all synthetic Auth users retained before fulfillment')
 await finishLocalErasure({a,b,c,sql,fixture})
 await testRegisteredMemberErasure({sql})
}finally{await new Promise(resolve=>server.close(resolve))}
