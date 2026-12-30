import test from 'node:test'
import assert from 'node:assert/strict'
import {webcrypto} from 'node:crypto'
import {checkDeviceReceipt,registerDeviceReceipt,erasedOnDevice,purgeKnownOwnerStorage,receiptPrefix,isOwnerScopedStorageKey} from '../src/deviceErasure.js'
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

test('confirmed receipt clears newer account-scoped features and preserves peer and unknown keys',async()=>{
 const keys=id=>['workset:random-wod:'+id,'workset:guidance:v1:'+id,'workset:workout-feelings:v1:'+id,
  'workset:exercise-help:v1:'+id,'workset:exercise-help-welcome-cue:v1:'+id,'workset-board-current:'+id,
  'wb-workout-focus:'+id+':plan','workset-board-draft-v1:'+id+':unsaved','workset-offline-state-v1:'+id+':workout-conflict-recovery-v1']
 const keep=[...keys(B),'workset-board-draft-v1:'+A+'x:unsaved','wb-workout-focus:'+A+'x:plan','workset-board-current:'+A+'x','wb-program-favorites']
 const local=storage(Object.fromEntries([...keys(A),...keep].map(key=>[key,'synthetic'])))
 local.setItem(receiptPrefix+A,'ab'.repeat(32))
 assert.equal(await checkDeviceReceipt({id:A,local,client:{rpc:async()=>({data:true})}}),true)
 for(const key of keys(A))assert.equal(isOwnerScopedStorageKey(key,A),true)
 for(const key of keep)assert.equal(isOwnerScopedStorageKey(key,A),false)
 assert.equal(purgeKnownOwnerStorage(A,{local,session:storage()}),keys(A).length)
 for(const key of keys(A))assert.equal(local.getItem(key),null)
 for(const key of keep)assert.equal(local.getItem(key),'synthetic')
 const {saveWorkoutFocus,readWorkoutFocus}=await import('../src/workoutFocusState.js')
 const {saveBoardDraft,readBoardDraft}=await import('../src/whiteboardModel.js')
 const {writeExercisePreferences,claimWelcomePulse}=await import('../src/exerciseHelpPreferences.js')
 const {randomWorkoutState}=await import('../src/whiteboardWorkouts.js')
 assert.equal(saveWorkoutFocus(A,'plan',{id:'exercise'},0,local),false)
 assert.equal(readWorkoutFocus(A,'plan',local),null)
 assert.equal(saveBoardDraft(local,A,null,{items:[],title:'Synthetic'}),false)
 assert.equal(readBoardDraft(local,A,null),null)
 assert.equal(writeExercisePreferences(A,{},local),false)
 assert.equal(claimWelcomePulse(A,{experience:'Beginner',explanations:'Yes'},local),false)
 assert.throws(()=>randomWorkoutState(local,A),/unavailable/)
})
