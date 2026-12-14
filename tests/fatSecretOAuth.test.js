import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac,webcrypto} from 'node:crypto'
import {oauthBaseString,signFatSecretSearch} from '../supabase/functions/nutrition-search/fatSecretOAuth.js'
if(!globalThis.crypto)globalThis.crypto=webcrypto
test('OAuth 1 base string follows documented provider example',()=>{
 assert.equal(oauthBaseString('https://platform.fatsecret.com/rest/server.api',{a:'foo',oauth_consumer_key:'demo',oauth_nonce:'abc',oauth_signature_method:'HMAC-SHA1',oauth_timestamp:'12345678',oauth_version:'1.0',z:'bar'},'POST'),'POST&https%3A%2F%2Fplatform.fatsecret.com%2Frest%2Fserver.api&a%3Dfoo%26oauth_consumer_key%3Ddemo%26oauth_nonce%3Dabc%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D12345678%26oauth_version%3D1.0%26z%3Dbar')
})
test('signatures include paging and special characters without disclosing the secret',async()=>{
 const options={consumerKey:'demo',consumerSecret:'a&b !',nonce:'abc',timestamp:12345678}
 const url=new URL(await signFatSecretSearch("Marco’s Pizza & fries",1,options))
 const signature=url.searchParams.get('oauth_signature')
 url.searchParams.delete('oauth_signature')
 const expected=createHmac('sha1','a%26b%20%21&').update(oauthBaseString(url,{})).digest('base64')
 assert.equal(signature,expected)
 assert.equal(url.searchParams.get('search_expression'),"Marco’s Pizza & fries")
 assert.equal(url.searchParams.get('page_number'),'1')
 assert.equal(url.pathname,'/rest/foods/search/v1')
 assert.ok(!url.toString().includes('a%26b'))
 const other=new URL(await signFatSecretSearch("Marco’s Pizza & fries",0,options))
 assert.notEqual(other.searchParams.get('oauth_signature'),signature)
})
