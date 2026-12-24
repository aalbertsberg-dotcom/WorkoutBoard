import test from 'node:test'
import assert from 'node:assert/strict'
import {readFriendIdentities,friendIdentity} from '../src/friendIdentities.js'
import {socialNotification} from '../src/publicIdentity.js'
const row={id:'f',requester_user_id:'owner',addressee_user_id:'peer',status:'accepted',addressee_display_name:'Old Name'}
test('new exact relationship identities supersede snapshots without renaming handles',async()=>{
 const ids=await readFriendIdentities({rpc:async(name,args)=>{assert.equal(name,'workset_friend_identities');assert.deepEqual(args,{p_friendships:['f']});return {data:[{friendship_id:'f',user_id:'peer',display_name:'New Name',username:'fit-peer'}]}}},[row])
 const identity=friendIdentity(row,'owner',ids)
 assert.deepEqual(identity,{display_name:'New Name',username:'fit-peer',identityCurrent:true})
 const note={kind:'friend_request',actor_user_id:'peer',title:'Friend request',body:'Old Name sent you a friend request.'}
 assert.equal(socialNotification(note,[{user_id:'peer',...identity}]).body,'New Name sent you a friend request.')
 assert.equal(note.body,'Old Name sent you a friend request.')
})
test('older server, denied identity, mismatched peer and email fallback',async()=>{
 const old=await readFriendIdentities({rpc:async()=>({error:{code:'PGRST202'}})},[row])
 assert.equal(friendIdentity(row,'owner',old).display_name,'Old Name')
 assert.equal(friendIdentity(row,'owner',new Map()).display_name,'WorkSet member')
 assert.equal(friendIdentity(row,'owner',new Map([['f',{user_id:'other',display_name:'Other'}]])).display_name,'WorkSet member')
 assert.equal(friendIdentity(row,'owner',new Map([['f',{user_id:'peer',display_name:'private@example.test',username:'fit-peer'}]])).display_name,'@fit-peer')
 assert.equal(friendIdentity({...row,addressee_display_name:'private@example.test'},'owner',null).display_name,'WorkSet member')
})
