import test from 'node:test'
import assert from 'node:assert/strict'
import {tourPending,signupTourMetadata,tourStorageKey,tourPages,helpTips} from '../src/welcomeTourRules.js'
test('only confirmed new signups with pending metadata see auto tour',()=>{
 const u={id:'a',email_confirmed_at:'now',user_metadata:{}}
 assert.equal(tourPending(null),false)
 assert.equal(tourPending(u),false)
 const newUser={...u,user_metadata:signupTourMetadata()}
 assert.equal(tourPending(newUser),true)
 assert.equal(tourPending({...newUser,email_confirmed_at:null}),false)
 assert.equal(tourPending({...newUser,user_metadata:{...newUser.user_metadata,workset_welcome_completed:1}}),false)
 assert.notEqual(tourStorageKey('a'),tourStorageKey('b'))
 assert.deepEqual(tourPages.map(p=>p.name),['Today','Together','Plan','Board','Me'])
 assert.ok(helpTips.length>=5)
})
