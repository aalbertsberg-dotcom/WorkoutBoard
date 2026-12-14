import test from 'node:test'
import assert from 'node:assert/strict'
import {fatSecretFailure,fatSecretErrorCode,fatSecretTokenFailure} from '../supabase/functions/nutrition-search/fatSecretDiagnostics.js'
test('classifies documented FatSecret errors without exposing raw response messages',()=>{
 for(const [code,expected] of [[13,'authentication_failed'],[14,'access_denied'],[21,'access_denied'],[11,'rate_limited'],[12,'rate_limited'],[24,'network_error'],[20,'unavailable'],[23,'unavailable']])assert.equal(fatSecretFailure(code),expected)
 assert.equal(fatSecretFailure(null,401),'authentication_failed')
 assert.equal(fatSecretFailure(null,403),'access_denied')
 assert.equal(fatSecretFailure(null,429),'rate_limited')
 assert.equal(fatSecretFailure(null,504),'network_error')
 assert.equal(fatSecretErrorCode('21'),21)
 assert.equal(fatSecretErrorCode('secret data'),null)
 assert.equal(fatSecretErrorCode(123456),null)
})

test('explicit provider codes override ambiguous transport status',()=>{
 assert.equal(fatSecretFailure(14,401),'access_denied')
 assert.equal(fatSecretFailure(21,401),'access_denied')
 assert.equal(fatSecretFailure(13,403),'authentication_failed')
 assert.equal(fatSecretFailure(11,403),'rate_limited')
})
test('token exchange identifies access and throttling errors without leaking arbitrary descriptions',()=>{
 assert.equal(fatSecretTokenFailure('invalid_client',400),'authentication_failed')
 assert.equal(fatSecretTokenFailure('invalid_scope',400),'access_denied')
 assert.equal(fatSecretTokenFailure('unauthorized_client',400),'access_denied')
 assert.equal(fatSecretTokenFailure('temporarily_unavailable',503),'unavailable')
 assert.equal(fatSecretTokenFailure(null,429),'rate_limited')
 assert.equal(fatSecretTokenFailure('arbitrary secret-bearing text',400),'unavailable')
})

test('OAuth 1 signature and credential errors are classified without leaking response details',()=>{for(const code of [2,3,4,5,6,7,8,9])assert.equal(fatSecretFailure(code,200),'authentication_failed')})
