import test from 'node:test'
import assert from 'node:assert/strict'
import {classicDraft,classicDraftEnvelope} from '../src/classicDraftRevision.js'
const row={id:'server-row',updated_at:'2026-12-15T10:00:00.000001Z',workout:{note:'server'}}
test('classic dirty drafts survive a newer account snapshot with their original revision',()=>{
 const original={kind:'update',updatedAt:'2026-12-15T09:00:00Z',id:row.id}
 const raw=classicDraftEnvelope(original,{note:'device'},true)
 const draft=classicDraft(raw,row,true)
 assert.deepEqual(draft,{base:original,workout:{note:'device'},dirty:true})
})
test('legacy raw edits are preserved but have no implicit write authority',()=>{
 assert.deepEqual(classicDraft({note:'old device'},row,true),{base:{kind:'unknown'},workout:{note:'old device'},dirty:true})
 assert.equal(classicDraft(row.workout,row,true).dirty,false)
})
test('a missing record is insert intent only after a successful account read',()=>{
 assert.deepEqual(classicDraft(null,null,false).base,{kind:'unknown'})
 assert.deepEqual(classicDraft(null,null,true).base,{kind:'insert'})
 const clean=classicDraftEnvelope({kind:'unknown'},{note:'old'},false)
 assert.deepEqual(classicDraft(clean,row,true).base,{kind:'update',updatedAt:row.updated_at,id:row.id})
})
