import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeFriendUsername,validFriendUsername,friendUsernameValidation,usernameFriendMessage,confirmedUsernameChange} from '../src/usernameFriends.js'
test('usernames are exact case-insensitive handles, not email addresses or guest labels',()=>{
 assert.equal(normalizeFriendUsername(' @Fit-Member '),'fit-member')
 for(const value of ['fit-member','member_2','alpha123'])assert.equal(validFriendUsername(value),true)
 for(const value of ['Guest-0208080A','guest-0208080a','guest','guest_123','admin','support','workset','a','ab','member@example.test','a b','abc%','abc*','éclair','abcdefghijklmnopqrstuvwxy'])assert.equal(validFriendUsername(value),false,value)
})
test('friend result states do not imply acceptance for pending or declined requests',()=>{
 assert.match(usernameFriendMessage('incoming','send','friend'),/Accept or decline/)
 assert.match(usernameFriendMessage('outgoing','send','friend'),/pending/)
 assert.match(usernameFriendMessage('accepted','lookup','friend'),/Already friends/)
 assert.match(usernameFriendMessage('declined','send','friend'),/declined/)
 assert.match(usernameFriendMessage('unavailable','lookup','friend'),/No available member/)
})

test('exact rename success never accepts a different or invalid server handle',()=>{
 assert.equal(confirmedUsernameChange({status:'changed',username:'test3'},'test3'),true)
 assert.equal(confirmedUsernameChange({status:'changed',username:'test5'},'test3'),false)
 assert.equal(confirmedUsernameChange({status:'conflict',username:'test3'},'test3'),false)
 assert.equal(confirmedUsernameChange({status:'changed',username:'guest'},'guest'),false)
 assert.match(usernameFriendMessage('conflict','change','test3'),/unchanged/)
 assert.match(usernameFriendMessage('stale','change','test3'),/another session/)
})

test('format, reserved name, conflict and cooldown errors are distinct',()=>{
 assert.match(friendUsernameValidation('test3.0'),/no dots/)
 assert.match(friendUsernameValidation('admin'),/reserved/)
 assert.equal(friendUsernameValidation('test3-0'),'')
 assert.match(usernameFriendMessage('change_rate_limited','change','test3-0'),/five minutes/)
 assert.match(usernameFriendMessage('conflict','change','test3-0'),/taken or temporarily reserved/)
 assert.match(usernameFriendMessage('unavailable','lookup','andy'),/not their display name or email/)
})
