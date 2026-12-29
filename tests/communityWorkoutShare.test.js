import test from 'node:test'
import assert from 'node:assert/strict'
import {communityCompletionConsent,communityCompletionPost,publishConfirmedCommunityWorkout,communityErrorDiagnostic,communityDiagnosticMessage} from '../src/communityWorkoutShare.js'
import {queueUpserts,syncOfflineQueue,setOfflineSyncOwner,readOwnedRecoveryQueue} from '../src/offline.js'
const owner='00000000-0000-4000-8000-000000000111',id='00000000-0000-4000-8000-000000000112'
const user={id:owner,is_anonymous:false,email:'member@example.test',email_confirmed_at:'2026-12-01T00:00:00Z'}
const profile={id:owner,display_name:'Member',community_opt_in:true,community_share_bodyweight:false}
const stamp='2026-12-20T15:00:00Z'
const workout={quick_cardio_kind:'walk',quick_timer_elapsed_seconds:3600,bodyweight:180,note:'private note',outdoor:{distance_m:3.59*1609.344,points:[{lat:30,lng:-89,t:100},{lat:31,lng:-89,t:200}]}}
const row={id,user_id:owner,planned_workout_id:id,title:'Walk',session_date:'2026-12-20',completed_at:stamp,updated_at:stamp,workout,bodyweight:180,total_volume:0}
const consent=communityCompletionConsent(user,profile)
test('community requires verified same-owner opt-in, bodyweight is false unless explicitly true',()=>{
 assert.deepEqual(consent,{bodyweight:false})
 assert.equal(communityCompletionConsent(user,profile,false),null)
 assert.equal(profile.community_opt_in,true)
 assert.deepEqual(communityCompletionConsent(user,profile,true),{bodyweight:false})
 assert.equal(communityCompletionConsent({...user,is_anonymous:true},profile),null)
 assert.equal(communityCompletionConsent({...user,email_confirmed_at:null},profile),null)
 assert.equal(communityCompletionConsent(user,{...profile,id:'other'}),null)
 assert.equal(communityCompletionConsent(user,{...profile,community_opt_in:false}),null)
 assert.equal(communityCompletionPost(row,profile,null),null)
 assert.equal(communityCompletionPost({...row,completed_at:null},profile,consent),null)
 assert.equal(communityCompletionPost(row,{...profile,community_opt_in:false},consent),null)
})
test('walk summary includes distance and time but never private GPS geometry or notes',()=>{
 const post=communityCompletionPost(row,profile,consent)
 assert.equal(post.summary.distance_miles,3.59)
 assert.equal(post.summary.distance_source,'gps')
 assert.equal(post.summary.duration_seconds,3600)
 assert.equal(post.summary.bodyweight,null)
 assert.doesNotMatch(JSON.stringify(post),/points|private note|latitude|longitude|"lat"|"lng"/)
 const manual=communityCompletionPost({...row,workout:{quick_cardio_kind:'walk',metcon:{distance:'2 mi',distance_source:'manual',duration:'30 min'}}},profile,consent)
 assert.equal(manual.summary.distance_miles,2);assert.equal(manual.summary.distance_source,'manual')
 const enabled={...profile,community_share_bodyweight:true}
 assert.equal(communityCompletionPost(row,enabled,consent).summary.bodyweight,null)
 assert.equal(communityCompletionPost(row,profile,{bodyweight:true}).summary.bodyweight,null)
 assert.equal(communityCompletionPost(row,enabled,{bodyweight:true}).summary.bodyweight,180)
})
function mockClient({currentUser=user,currentProfile=profile,postError=null,writes=[]}={}){
 return {auth:{getUser:async()=>({data:{user:currentUser}})},from(table){
  if(table==='profiles'){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:currentProfile,error:null})};return q}
  assert.equal(table,'community_activity')
  return {upsert:async(post,options)=>{writes.push({post,options});return {error:postError}}}
 }}
}
test('confirmed community publish rechecks current account/consent and never overwrites a post',async()=>{
 const writes=[]
 const args={row,consent,canWrite:()=>true}
 assert.equal(await publishConfirmedCommunityWorkout(mockClient({currentUser:{...user,id:'other'},writes}),args),'skipped')
 assert.equal(await publishConfirmedCommunityWorkout(mockClient({currentProfile:{...profile,community_opt_in:false},writes}),args),'skipped')
 assert.equal(writes.length,0)
 assert.equal(await publishConfirmedCommunityWorkout(mockClient({writes}),args),'shared')
 assert.deepEqual(writes[0].options,{onConflict:'training_session_id',ignoreDuplicates:true})
 assert.equal(await publishConfirmedCommunityWorkout(mockClient({postError:{message:'network'}}),args),'unconfirmed')
})
test('offline completion only publishes after confirmed cloud receipt, not for old batches or failed saves',async()=>{
 const storage=new Map()
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}})
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}})
 setOfflineSyncOwner(owner)
 const plan={id,user_id:owner,status:'completed',updated_at:stamp,workout}
 const operations=[{userId:owner,table:'planned_workouts',payload:plan,completionGroup:id,baseRevision:{kind:'insert'}},{userId:owner,table:'training_sessions',payload:row,completionGroup:id,baseRevision:{kind:'insert'},communityConsent:consent}]
 await queueUpserts(operations)
 const writes=[]
 const client=mockClient({writes})
 let confirmed=false
 client.rpc=async(name,args)=>{assert.equal(name,'workset_complete_workout');return confirmed?{data:{committed:true,session_id:args.p_session.id},error:null}:{error:{message:'offline'}}}
 assert.equal((await syncOfflineQueue(client,owner)).pending,2)
 assert.equal(writes.length,0)
 navigator.onLine=true
 assert.equal((await syncOfflineQueue(client,owner)).pending,2)
 assert.equal(writes.length,0)
 confirmed=true
 assert.equal((await syncOfflineQueue(client,owner)).pending,0)
 assert.equal(writes.length,1)
 assert.equal(writes[0].post.summary.distance_miles,3.59)
 assert.equal((await readOwnedRecoveryQueue(owner)).length,0)
 await syncOfflineQueue(client,owner)
 assert.equal(writes.length,1)
 const oldId='00000000-0000-4000-8000-000000000113'
 await queueUpserts([{...operations[0],completionGroup:oldId,payload:{...plan,id:oldId}},{...operations[1],completionGroup:oldId,payload:{...row,id:oldId,planned_workout_id:oldId},communityConsent:communityCompletionConsent(user,profile,false)}])
 await syncOfflineQueue(client,owner)
 assert.equal(writes.length,1)
})

test('policy failure is surfaced with sanitized stage/code without changing private completion outcome',async()=>{
 const seen=[],writes=[]
 const args={row,consent,canWrite:()=>true,onDiagnostic:d=>seen.push(d)}
 assert.equal(await publishConfirmedCommunityWorkout(mockClient({writes,postError:{code:'42501',message:'private title / email / token'}}),args),'unconfirmed')
 assert.deepEqual(seen,[{stage:'publish',code:'42501',category:'access'}])
 assert.match(communityDiagnosticMessage(seen[0]),/publish \/ 42501/)
 assert.doesNotMatch(JSON.stringify(seen),/private title|email|token/)
 assert.deepEqual(communityErrorDiagnostic('feed',{code:'PGRST301',message:'secret'}),{stage:'feed',code:'PGRST301',category:'session'})
 assert.equal(communityErrorDiagnostic('bad',{code:'sensitive'}).code,'UNKNOWN')
})
