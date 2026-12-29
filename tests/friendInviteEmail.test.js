import test from 'node:test'
import assert from 'node:assert/strict'
import {sendPendingFriendEmail} from '../src/friendInviteEmail.js'
const owner='00000000-0000-4000-8000-000000000001'
const peer='00000000-0000-4000-8000-000000000002'
const id='00000000-0000-4000-8000-000000000003'
const row={id,requester_user_id:owner,addressee_user_id:peer,status:'pending',addressee_display_name:'@training-partner'}
function fixture({rows=[row],identity={friendship_id:id,user_id:peer,username:'training-partner'},error=null,identityError=null}={}){
 const filters=[],calls=[],identityCalls=[]
 const client={from(table){assert.equal(table,'workset_friendships');return {select(){return this},eq(k,v){filters.push([k,v]);return this},async limit(n){assert.equal(n,2);return {data:rows,error}}}},async rpc(name,args){identityCalls.push([name,args]);return {data:[identity],error:identityError}}}
 const deliver=async(...args)=>{calls.push(args);return 'sent'}
 return {client,deliver,filters,calls,identityCalls}
}
const run=(f,over={})=>sendPendingFriendEmail({client:f.client,owner,result:{status:'outgoing',username:'training-partner'},username:'training-partner',action:'send',isCurrent:()=>true,deliver:f.deliver,...over})
test('username sends only the unique current outgoing relationship',async()=>{
 const f=fixture();assert.equal(await run(f),'sent')
 assert.deepEqual(f.filters,[['requester_user_id',owner],['status','pending'],['addressee_display_name','@training-partner']])
 assert.deepEqual(f.identityCalls,[['workset_friend_identities',{p_friendships:[id]}]])
 assert.deepEqual(f.calls,[['friend_request',id]])
})
test('Community uses exact stable peer even without a username',async()=>{
 const f=fixture();assert.equal(await run(f,{username:undefined,peer,result:{status:'outgoing',user_id:peer}}),'sent')
 assert.deepEqual(f.filters,[['requester_user_id',owner],['status','pending'],['addressee_user_id',peer]])
 assert.deepEqual(f.identityCalls,[]);assert.deepEqual(f.calls,[['friend_request',id]])
})
test('lookup, crossing/accepted/declined, cancel, and stale session never send',async()=>{
 for(const over of [{action:'lookup'},{action:'cancel'},{result:{status:'incoming'}},{result:{status:'accepted'}},{result:{status:'declined'}},{isCurrent:()=>false}]){
  const f=fixture();assert.equal(await run(f,over),null);assert.deepEqual(f.calls,[]);assert.deepEqual(f.filters,[])
 }
})
test('missing, ambiguous, wrong-owner, wrong-status, invalid id and lookup errors fail closed',async()=>{
 for(const opts of [{rows:[]},{rows:[row,row]},{rows:[{...row,requester_user_id:peer}]},{rows:[{...row,status:'accepted'}]},{rows:[{...row,id:'bad'}]},{error:{message:'unavailable'}}]){
  const f=fixture(opts);assert.match(await run(f),/could not be confirmed/);assert.deepEqual(f.calls,[])
 }
})
test('renamed/mismatched or unavailable current identity never sends',async()=>{
 for(const opts of [{identity:{friendship_id:id,user_id:peer,username:'renamed'}},{identity:{friendship_id:id,user_id:owner,username:'training-partner'}},{identityError:{message:'unavailable'}}]){
  const f=fixture(opts);assert.match(await run(f),/could not be confirmed/);assert.deepEqual(f.calls,[])
 }
})
test('wrong Community peer never sends; account switch during read never sends',async()=>{
 const f=fixture();assert.match(await run(f,{username:undefined,peer,result:{status:'outgoing',user_id:peer},client:fixture({rows:[{...row,addressee_user_id:'00000000-0000-4000-8000-000000000004'}]}).client}),/could not be confirmed/)
 let checks=0;assert.equal(await run(f,{isCurrent:()=>++checks===1}),null);assert.deepEqual(f.calls,[])
})
