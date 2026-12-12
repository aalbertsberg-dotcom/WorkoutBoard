import test from 'node:test'
import assert from 'node:assert/strict'
import {fatSecretFailure,fatSecretErrorCode} from '../supabase/functions/nutrition-search/fatSecretDiagnostics.js'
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
