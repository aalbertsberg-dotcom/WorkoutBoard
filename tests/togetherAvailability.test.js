import test from 'node:test'
import assert from 'node:assert/strict'
import {togetherReadFailure} from '../src/togetherAvailability.js'

test('Together separates connectivity from actual missing tables and other failures',()=>{
 assert.equal(togetherReadFailure({message:'Failed to fetch'},{online:true}),'offline')
 assert.equal(togetherReadFailure({message:'request timed out'},{online:true}),'offline')
 assert.equal(togetherReadFailure({code:'42P01'},{online:false}),'offline')
 assert.equal(togetherReadFailure({code:'42P01'},{online:true}),'schema')
 assert.equal(togetherReadFailure({code:'PGRST205'},{online:true}),'schema')
 assert.equal(togetherReadFailure({code:'42501',message:'Permission denied'},{online:true}),'unavailable')
 assert.equal(togetherReadFailure({code:'XX000',message:'Server error'},{online:true}),'unavailable')
})
