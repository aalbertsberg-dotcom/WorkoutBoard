import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {ISSUER,AUDIENCE,REPOSITORY,REPOSITORY_ID,OWNER_ID,WORKFLOW_REF,verifyScheduledWorker,hasAnonGatewayRole} from '../supabase/functions/workset-deletion-worker/worker-oidc.mjs'
if(!globalThis.crypto)globalThis.crypto=webcrypto
const now=1809054000
const kp=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const jwk={...await crypto.subtle.exportKey('jwk',kp.publicKey),kid:'synthetic-key',alg:'RS256',use:'sig'}
const base={iss:ISSUER,aud:AUDIENCE,sub:'repo:'+REPOSITORY+':ref:refs/heads/main',repository:REPOSITORY,repository_id:REPOSITORY_ID,repository_owner_id:OWNER_ID,workflow_ref:WORKFLOW_REF,ref:'refs/heads/main',ref_type:'branch',runner_environment:'github-hosted',event_name:'schedule',jti:'synthetic-jti',iat:now-10,nbf:now-10,exp:now+290}
const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
async function sign(changes={},header={}){
 const input=b64({alg:'RS256',kid:jwk.kid,...header})+'.'+b64({...base,...changes})
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',kp.privateKey,new TextEncoder().encode(input))
 return input+'.'+Buffer.from(signature).toString('base64url')
}
const fetchImpl=async(url,opts)=>{assert.equal(url,ISSUER+'/.well-known/jwks');assert.equal(opts.redirect,'error');return {ok:true,json:async()=>({keys:[jwk]})}}
const verify=(token,extra={})=>verifyScheduledWorker(token,{fetchImpl,now,...extra})
test('trusted schedule and manual runs have scoped authorization; pushes denied',async()=>{
 for(const event_name of ['schedule','workflow_dispatch'])assert.equal(await verify(await sign({event_name})),true)
 assert.equal(await verify(await sign({sub:'repo:aalbertsberg-dotcom@'+OWNER_ID+'/WorkoutBoard@'+REPOSITORY_ID+':ref:refs/heads/main'})),true)
})
for(const [name,changes] of Object.entries({
 'push':{event_name:'push'},'report alert worker':{workflow_ref:REPOSITORY+'/.github/workflows/report-alert-retry.yml@refs/heads/main'},'wrong issuer':{iss:'https://evil.invalid'},'wrong audience':{aud:'other'},'wrong subject':{sub:'repo:other/other:ref:refs/heads/main'},
 'fork repository':{repository:'other/WorkoutBoard'},'recreated repository':{repository_id:'0'},'wrong owner':{repository_owner_id:'0'},
 'different workflow':{workflow_ref:REPOSITORY+'/.github/workflows/other.yml@refs/heads/main'},'pull request':{event_name:'pull_request'},'pull request target':{event_name:'pull_request_target'},'untrusted branch':{ref:'refs/heads/test'},'tag':{ref_type:'tag'},'self hosted':{runner_environment:'self-hosted'},'untrusted reusable job':{job_workflow_ref:'other/repo/.github/workflows/other.yml@refs/heads/main'},'PR refs':{head_ref:'feature'},'unexpected environment':{environment:'production'},
 'expired':{exp:now},'not yet valid':{nbf:now+60},'future issue':{iat:now+60},'overlong expiry':{exp:now+3600},'missing expiry':{exp:undefined},'missing jti':{jti:undefined}
})){
 test('denies '+name,async()=>assert.equal(await verify(await sign(changes)),false))
}
test('rejects wrong algorithms and attacker supplied key locations',async()=>{
 for(const h of [{alg:'none'},{alg:'HS256'},{jku:'https://evil.invalid'},{jwk},{x5u:'https://evil.invalid'},{crit:['other']},{kid:'unknown'}])assert.equal(await verify(await sign({},h)),false)
})
test('rejects modified signatures, malformed tokens and unavailable JWKS',async()=>{
 const token=await sign(),parts=token.split('.')
 const bad=parts[0]+'.'+parts[1]+'.'+(parts[2][0]==='A'?'B':'A')+parts[2].slice(1)
 assert.equal(await verify(bad),false)
 for(const x of ['',null,'a.b.c','a'.repeat(17000)])assert.equal(await verify(x),false)
 assert.equal(await verify(token,{fetchImpl:async()=>{throw Error('network')}}),false)
 assert.equal(await verify(token,{fetchImpl:async()=>({ok:false})}),false)
 assert.equal(await verify(token,{fetchImpl:async()=>({ok:true,json:async()=>({keys:[jwk,jwk]})})}),false)
})

test('rejection diagnostics contain only fixed reason codes, never token values',async()=>{
 const reasons=[]
 const token=await sign({repository_id:'not-the-repo'})
 assert.equal(await verify(token,{onReject:reason=>reasons.push(reason)}),false)
 assert.deepEqual(reasons,['claims_repository_id'])
})

test('gateway role filter allows only anon tokens, never service or user tokens',()=>{
 const jwt=(role,alg='HS256')=>'Bearer '+b64({alg})+'.'+b64({role})+'.signature'
 assert.equal(hasAnonGatewayRole(jwt('anon')),true)
 assert.equal(hasAnonGatewayRole(jwt('anon','RS256')),true)
 for(const v of [jwt('service_role'),jwt('authenticated'),jwt('anon','none'),'Bearer invalid','',null,undefined])assert.equal(hasAnonGatewayRole(v),false)
 // The helper is not the authorization authority. Hosted verify_jwt plus
 // verifyScheduledWorker must also succeed, even with an anon-shaped token.
})
