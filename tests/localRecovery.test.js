import test from 'node:test'
import assert from 'node:assert/strict'
import {buildLocalRecovery,setRecoveryOwner,recoveryOwner} from '../src/localRecovery.js'
const owner='account-a',other='account-b'
const store=entries=>{const m=new Map(Object.entries(entries));return {get length(){return m.size},key:i=>[...m.keys()][i],getItem:k=>m.get(k)??null}}
const session=JSON.stringify({user:{id:owner,email:'private@example.test'},access_token:'secret'})
const draft=(savedAt,value)=>JSON.stringify({savedAt,value})
const op=(userId,table='planned_workouts',payloadOwner=userId)=>({kind:'upsert',userId,table,payload:{user_id:payloadOwner,id:userId+'-id'}})
test('crash recovery includes only owned personal pending records and explicitly owned drafts',()=>{
 const storage=store({'workset-offline-session-v1':session,'workset-local-draft-v2:account-a:one':draft(1,{sets:[1]}),'workset-local-draft-v2:account-b:two':draft(2,{secret:'other draft'}),'wb-planned-draft-legacy':JSON.stringify({sets:[2]}),'wb-planned-draft-user-legacy':owner,'wb-planned-draft-ts-legacy':'5','wb-planned-draft-unclaimed':JSON.stringify({secret:'ownerless'}),'workset-offline-state-v1:account-a:app-core':'private social cache','workset-offline-queue-v2':'unfiltered queue'})
 const result=buildLocalRecovery({owner,storage,queue:[op(owner),op(other),op(owner,'workset_chat_messages'),op(owner,'planned_workouts',other)],durableDrafts:[{key:'draft:account-a:one',value:{savedAt:9,value:{sets:[9]}}},{key:'draft:account-b:two',value:{savedAt:10,value:{secret:'other'}}}]})
 assert.deepEqual(Object.keys(result.entries).sort(),['workset-local-draft-v2:account-a:legacy','workset-local-draft-v2:account-a:one','workset-offline-queue-v2'].sort())
 assert.equal(JSON.parse(result.entries['workset-local-draft-v2:account-a:one']).value.sets[0],9)
 assert.equal(JSON.parse(result.entries['workset-offline-queue-v2']).ops.length,1)
 assert.doesNotMatch(JSON.stringify(result),/private@example|secret|account-b|ownerless|social cache|unfiltered queue/)
})
test('unknown owner, signed-out state and changed cached account fail closed',()=>{
 const storage=store({'workset-offline-session-v1':session})
 assert.throws(()=>buildLocalRecovery({storage}),/Sign in/)
 assert.throws(()=>buildLocalRecovery({owner:other,storage}),/sign in/)
 assert.throws(()=>buildLocalRecovery({owner,storage:store({})}),/sign in/)
 setRecoveryOwner(owner);assert.equal(recoveryOwner(),owner)
 setRecoveryOwner(null);assert.equal(recoveryOwner(),null)
})
