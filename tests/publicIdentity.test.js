import test from 'node:test'
import assert from 'node:assert/strict'
import {isGeneratedHandle,publicDisplayName,publicHandle,profilePublicName,socialDisplayName,socialNotification} from '../src/publicIdentity.js'

test('social identity uses names or chosen public handles, never email or generated identifiers',()=>{
 assert.equal(isGeneratedHandle('@member-1ae4d9f1186844d5'),true)
 assert.equal(publicDisplayName('Andy'),'Andy')
 assert.equal(publicDisplayName('andy@example.test'),'')
 assert.equal(publicDisplayName('member-1ae4d9f1186844d5'),'')
 assert.equal(publicHandle('member-1ae4d9f1186844d5'),'')
 assert.equal(publicHandle('andy-fit'),'@andy-fit')
 assert.equal(socialDisplayName('@andy-fit'),'@andy-fit')
 assert.equal(socialDisplayName('andy@example.test'),'WorkSet member')
 assert.equal(profilePublicName({community_display_name:'private@example.test',display_name:'Andy'}),'Andy')
 assert.equal(profilePublicName({community_display_name:'Public athlete',display_name:'Andy'}),'Public athlete')
})
test('social notification presentation hides generated names and email without mutating history or arbitrary messages',()=>{
 const row={id:'n',actor_user_id:'peer',related_id:'f',kind:'friend_request',title:'Friend request',body:'member-1ae4d9f1186844d5 sent you a friend request.'}
 const view=socialNotification(row,[{user_id:'peer',display_name:'Andy'},{user_id:'other',display_name:'Other'}])
 assert.equal(view.body,'Andy sent you a friend request.')
 assert.equal(view.id,row.id)
 assert.equal(view.related_id,row.related_id)
 assert.match(row.body,/member-/)
 assert.equal(socialNotification(row,[{user_id:'other',display_name:'Andy'}]).body,'A WorkSet member sent you a friend request.')
 assert.equal(socialNotification({...row,body:'andy@example.test sent you a friend request.'}).body,'A WorkSet member sent you a friend request.')
 const message={...row,kind:'message'}
 assert.equal(socialNotification(message),message)
})
