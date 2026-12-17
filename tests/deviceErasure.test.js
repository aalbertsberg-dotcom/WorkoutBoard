import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {checkDeviceReceipt,registerDeviceReceipt,erasedOnDevice,purgeKnownOwnerStorage,receiptPrefix} from '../src/deviceErasure.js'
const A='f4000000-0000-4000-8000-000000000001',B='f4000000-0000-4000-8000-000000000002'
function storage(values={}){
 const data=new Map(Object.entries(values))
 return {get length(){return data.size},key:i=>[...data.keys()][i]??null,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}
}
test('receipt registration binds account and never sends the raw secret',async()=>{
 const local=storage()
 const client={rpc:async(name,args)=>{
  assert.equal(name,'workset_register_device_erasure_receipt')
  assert.equal(args.p_expected_user,A)
  assert.match(args.p_digest,/^[a-f0-9]{64}$/)
  assert.notEqual(args.p_digest,local.getItem(receiptPrefix+A))
  return {data:true,error:null}
 }}
 assert.equal(await registerDeviceReceipt({id:A,client,local,cryptoImpl:webcrypto}),true)
})
test('offline, failed or negative responses never trigger local erasure',async()=>{
 const local=storage({[receiptPrefix+A]:'ab'.repeat(32),['workset:device-nutrition:v1:'+A]:'raw history'})
 for(const result of [{data:false},{data:null,error:{message:'network'}},{data:'true'}]){
  assert.equal(await checkDeviceReceipt({id:A,local,client:{rpc:async()=>result}}),false)
  assert.equal(erasedOnDevice(A,local),false)
 }
 assert.throws(()=>purgeKnownOwnerStorage(A,{local,session:storage()}),/Verified deletion/)
 assert.equal(local.getItem('workset:device-nutrition:v1:'+A),'raw history')
})
test('verified deletion removes only the original account caches and owner-tagged legacy drafts',async()=>{
 const local=storage({[receiptPrefix+A]:'ab'.repeat(32),['workset:device-nutrition:v1:'+A]:'raw history',['workset:device-nutrition:v1:'+B]:'other history',
 ['workset-offline-state-v1:'+A+':app-core']:'cache',['wb-draft-'+A+'-p-1-Squat']:'classic',
 'wb-planned-draft-user-plan-a':A,'wb-planned-draft-plan-a':'draft','wb-planned-draft-ts-plan-a':'1',
 'wb-planned-draft-user-plan-b':B,'wb-planned-draft-plan-b':'other',
 'wb-planned-draft-unknown':'ownerless','workset-offline-session-v1':JSON.stringify({user:{id:B}})})
 const session=storage({['workset:message-drafts:'+A]:'message',['workset:message-drafts:'+B]:'other'})
 assert.equal(await checkDeviceReceipt({id:A,local,client:{rpc:async()=>({data:true})}}),true)
 purgeKnownOwnerStorage(A,{local,session})
 assert.equal(local.getItem('workset:device-nutrition:v1:'+A),null)
 assert.equal(local.getItem('workset:device-nutrition:v1:'+B),'other history')
 assert.equal(local.getItem('wb-planned-draft-plan-a'),null)
 assert.equal(local.getItem('wb-planned-draft-plan-b'),'other')
 assert.equal(local.getItem('wb-planned-draft-unknown'),'ownerless')
 assert.equal(JSON.parse(local.getItem('workset-offline-session-v1')).user.id,B)
 assert.equal(session.getItem('workset:message-drafts:'+A),null)
 assert.equal(session.getItem('workset:message-drafts:'+B),'other')
 assert.equal(erasedOnDevice(A,local),true)
})

test('confirmed deletion clears only its own offline access marker',async()=>{
 const key='workset:local-account-access:v1'
 const local=storage({[receiptPrefix+A]:'ab'.repeat(32),[key]:JSON.stringify({userId:B,sessionId:B})})
 assert.equal(await checkDeviceReceipt({id:A,local,client:{rpc:async()=>({data:true})}}),true)
 purgeKnownOwnerStorage(A,{local,session:storage()})
 assert.equal(JSON.parse(local.getItem(key)).userId,B)
 local.setItem(key,JSON.stringify({userId:A,sessionId:A}))
 purgeKnownOwnerStorage(A,{local,session:storage()})
 assert.equal(local.getItem(key),null)
})
