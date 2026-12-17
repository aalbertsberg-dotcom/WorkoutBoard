import test from 'node:test'
import assert from 'node:assert/strict'
import {createErasureAwareAuthStorage} from '../src/erasureAwareAuthStorage.js'
import {createAndroidAuthStorage} from '../src/androidAuthStorage.js'
const A='f4000000-0000-4000-8000-000000000001',B='f4000000-0000-4000-8000-000000000002',key='sb-staging-auth-token'
const session=id=>JSON.stringify({user:{id},access_token:'synthetic',refresh_token:'synthetic'})
const memory=(rows={})=>{const m=new Map(Object.entries(rows));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
test('confirmed deletion clears only exact matching persisted Auth session',async()=>{
 const m=memory({[key]:session(A),'other-project':session(A)})
 let deleted=false
 const s=createErasureAwareAuthStorage(m,{sessionKey:key,isErased:id=>deleted&&id===A})
 assert.equal(await s.getItem(key),session(A))
 deleted=true
 assert.equal(await s.getItem(key),null)
 assert.equal(m.getItem(key),null)
 assert.equal(m.getItem('other-project'),session(A))
 await s.setItem(key,session(B))
 await assert.rejects(s.setItem(key,session(A)),/Deleted account/)
 assert.equal(await s.getItem(key),session(B))
})
test('confirmed deletion clears Keystore-backed session and plaintext migration mirror',async()=>{
 const native=memory({[key]:session(A)}),legacy=memory({[key]:session(A)})
 const bridge={getItem:async({key})=>({value:native.getItem(key)}),setItem:async({key,value})=>native.setItem(key,value),removeItem:async({key})=>native.removeItem(key)}
 const adapter=createAndroidAuthStorage(bridge,{legacyStorage:legacy})
 const s=createErasureAwareAuthStorage(adapter,{sessionKey:key,isErased:id=>id===A})
 assert.equal(await s.getItem(key),null)
 assert.equal(native.getItem(key),null);assert.equal(legacy.getItem(key),null)
 await s.setItem(key,session(B))
 assert.equal(await s.getItem(key),session(B))
})
test('account switch during cleanup preserves the newly stored credentials',async()=>{
 let reads=0,removed=false
 const storage={getItem:async()=>++reads===1?session(A):session(B),removeItem:async()=>{removed=true}}
 const s=createErasureAwareAuthStorage(storage,{sessionKey:key,isErased:id=>id===A})
 assert.equal(await s.getItem(key),session(B));assert.equal(removed,false)
})
