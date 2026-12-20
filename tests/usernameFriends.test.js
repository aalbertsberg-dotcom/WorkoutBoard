import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeFriendUsername,validFriendUsername,usernameFriendMessage} from '../src/usernameFriends.js'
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
