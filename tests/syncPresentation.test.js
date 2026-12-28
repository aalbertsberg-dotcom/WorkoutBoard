import test from 'node:test'
import assert from 'node:assert/strict'
import {syncErrorKind,syncPresentation} from '../src/syncPresentation.js'
test('sync guidance distinguishes conflicts, service failures and missing receipts without raw errors',()=>{
 assert.equal(syncErrorKind('WORKSET_REPLAY_CONFLICT','private payload'),'conflict')
 assert.equal(syncErrorKind('PGRST202','private payload'),'service')
 assert.equal(syncErrorKind('42501','private payload'),'permission')
 assert.equal(syncErrorKind(null,'Server receipt was not confirmed'),'receipt')
 const status=syncPresentation({online:true,pending:2,error:'private payload',errorCode:'PGRST202'})
 assert.match(status.description,/2 changes saved on this device/)
 assert.match(status.description,/Sync service rejected/)
 assert.doesNotMatch(status.description,/private payload/)
 assert.match(syncPresentation({online:true,pending:1,review:1}).description,/Review required/)
 assert.equal(syncPresentation({online:true,pending:0}).title,'Synced')
})
