import test from 'node:test'
import assert from 'node:assert/strict'
import {RECOVERY_PERIOD_MS,transitionDeletion as t} from '../supabase/functions/_shared/accountDeletionLifecycle.mjs'
const start=Date.UTC(2026,11,9),due=start+30*86400000
test('30 day recovery is exact, explicit, and duplicate requests never extend it',()=>{
 const scheduled=t(null,'schedule',start)
 assert.equal(RECOVERY_PERIOD_MS,30*86400000)
 assert.equal(scheduled.purgeAt,due)
 assert.equal(t(scheduled,'schedule',start+86400000),scheduled)
 assert.equal(t(scheduled,'restore',due-1).status,'active')
 assert.throws(()=>t(scheduled,'restore',due))
 assert.equal(t(scheduled,'claim_due',due-1),scheduled)
 assert.equal(t(scheduled,'claim_due',due).status,'purging')
})
test('immediate deletion bypasses recovery and cannot be cancelled',()=>{
 const scheduled=t(null,'schedule',start)
 const purging=t(scheduled,'delete_now',start+1000)
 assert.equal(purging.status,'purging')
 assert.equal(purging.purgeAt,start+1000)
 assert.throws(()=>t(purging,'restore',start+1001))
 assert.equal(t(purging,'delete_now',start+2000),purging)
 assert.equal(t(purging,'confirm_erased',start+2000).status,'deleted')
 assert.throws(()=>t(scheduled,'confirm_erased',start+1000))
})
