import test from 'node:test'
import assert from 'node:assert/strict'
import {communityMemberLabel,communityMemberHandle,communityRelationshipActions,joinCommunityMembers,communityActionMessage} from '../src/communityMembers.js'
test('four relationship states have only appropriate actions',()=>{
 assert.deepEqual(communityRelationshipActions('none'),{primary:['send'],menu:['report','reportUser','block']})
 assert.deepEqual(communityRelationshipActions('outgoing'),{primary:['pending','cancel'],menu:['report','reportUser','block']})
 assert.deepEqual(communityRelationshipActions('incoming'),{primary:['accept','decline'],menu:['reportUser','block']})
 assert.deepEqual(communityRelationshipActions('accepted'),{primary:['friends'],menu:['remove','report','reportUser','block']})
 assert.deepEqual(communityRelationshipActions('self'),{primary:[],menu:[]})
})
test('safe exact post/author join, current handle and no invented username',()=>{
 const row={id:'p',user_id:'u',display_name:'Member'}
 const member={post_id:'p',user_id:'u',username:'fit-a',status:'none'}
 assert.equal(communityMemberLabel(row,member),'@fit-a')
 assert.equal(communityMemberLabel(row,null),'Username not set')
 assert.equal(communityMemberLabel({display_name:'private@example.test'},null),'Username not set')
 assert.equal(communityMemberLabel({display_name:'Published athlete'},null),'Published athlete')
 assert.deepEqual(joinCommunityMembers([row],[member])[0].member,member)
 assert.deepEqual(joinCommunityMembers([row],[{...member,user_id:'other'}]),[])
 assert.deepEqual(joinCommunityMembers([row],[]),[])
 assert.equal(communityActionMessage('send',{status:'outgoing'},'@fit-a'),'Request sent to @fit-a.')
})

test('generated handles do not hide a consented name or disclose an email',()=>{
 const generated={username:'member-1ae4d9f1186844d5'}
 assert.equal(communityMemberLabel({display_name:'Andy'},generated),'Andy')
 assert.equal(communityMemberLabel({display_name:'private@example.test'},generated),'Username not set')
 assert.equal(communityMemberLabel({display_name:'Member'},generated),'Username not set')
 assert.equal(communityMemberLabel({display_name:'Andy'},{username:'andy-fitness'}),'Andy')
})

test('current server display name supersedes historic snapshot without hiding chosen handle',()=>{
 const post={display_name:'Old athlete'}
 const member={username:'fit-athlete',display_name:'New athlete'}
 assert.equal(communityMemberLabel(post,member),'New athlete')
 assert.equal(communityMemberHandle(post,member),'@fit-athlete')
 assert.equal(communityMemberLabel(post,{...member,display_name:null}),'@fit-athlete')
 assert.equal(communityMemberHandle(post,{...member,display_name:null}),'')
 assert.equal(communityMemberLabel(post,{...member,display_name:'private@example.test'}),'@fit-athlete')
 assert.equal(communityMemberLabel(post,{username:'fit-athlete'}),'Old athlete')
})
