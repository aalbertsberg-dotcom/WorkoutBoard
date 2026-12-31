import test from 'node:test'
import assert from 'node:assert/strict'
import {accountAccessRoute,accountGateEnabled,accountLifecycleEnabled,PRODUCTION_URL,STAGING_URL} from '../src/accountAccessRules.js'
const session={user:{id:'a'},access_token:'token-a'}
const verified={userId:'a',token:'token-a',status:'active'}
test('production and ordinary browser fixtures cannot enable staging gate',()=>{
 assert.equal(accountGateEnabled('true','https://lplybuzlgowxeszkvtqe.supabase.co'),false)
 assert.equal(accountGateEnabled('false',STAGING_URL),false)
 assert.equal(accountGateEnabled('true',STAGING_URL),true)
 assert.equal(accountAccessRoute({enabled:false,session,online:false}),'active')
})
test('staging blocks offline, unverified, suspended and deleted sessions',()=>{
 for(const status of ['scheduled','purging','deleted'])assert.equal(accountAccessRoute({enabled:true,session,verified:{...verified,status}}),'recovery')
 assert.equal(accountAccessRoute({enabled:true,session,verified,online:false}),'unavailable')
 assert.equal(accountAccessRoute({enabled:true,session,verified:null}),'checking')
 assert.equal(accountAccessRoute({enabled:true,session,verified:{...verified,status:'unavailable'}}),'unavailable')
 assert.equal(accountAccessRoute({enabled:true,session,verified}),'active')
})
test('old session or account status cannot unlock a different account',()=>{
 assert.equal(accountAccessRoute({enabled:true,session:{...session,access_token:'new-token'},verified}),'checking')
 assert.equal(accountAccessRoute({enabled:true,session:{...session,user:{id:'b'}},verified}),'checking')
 assert.equal(accountAccessRoute({enabled:true,session:null,verified}),'signin')
})

test('a previous verified owner can use local-only mode without unlocking remote replay',()=>{
 assert.equal(accountAccessRoute({enabled:true,session,verified,online:false,localVerified:true}),'local-only')
 assert.equal(accountAccessRoute({enabled:true,session:{user:session.user,offline:true},verified:null,online:false,localVerified:true}),'local-only')
 assert.equal(accountAccessRoute({enabled:true,session,verified:null,online:true,localVerified:true}),'checking')
 for(const status of ['scheduled','purging','deleted'])assert.equal(accountAccessRoute({enabled:true,session,verified:{...verified,status},online:false,localVerified:true}),'recovery')
})

test('production lifecycle is separately gated and cannot unlock staging controls',()=>{
 assert.equal(accountLifecycleEnabled('false','true',PRODUCTION_URL),true)
 assert.equal(accountLifecycleEnabled('true','false',PRODUCTION_URL),false)
 assert.equal(accountLifecycleEnabled('false','false',PRODUCTION_URL),false)
 assert.equal(accountLifecycleEnabled('false','true',PRODUCTION_URL+'.evil.invalid'),false)
 assert.equal(accountGateEnabled('true',PRODUCTION_URL),false)
})


test('tokenless online recovery waits without access, then exposes retry on timeout',()=>{
 const tokenless={user:session.user,offline:true}
 assert.equal(accountAccessRoute({enabled:true,session:tokenless,verified:null}),'checking')
 assert.equal(accountAccessRoute({enabled:true,session:tokenless,verified:{userId:'a',token:null,status:'unavailable'}}),'unavailable')
 assert.equal(accountAccessRoute({enabled:true,session:tokenless,verified:{userId:'b',token:null,status:'unavailable'}}),'checking')
 assert.equal(accountAccessRoute({enabled:true,session:tokenless,verified:{userId:'a',token:null,status:'scheduled'}}),'recovery')
 assert.equal(accountAccessRoute({enabled:true,session:tokenless,verified:null,online:false,localVerified:true}),'local-only')
})
