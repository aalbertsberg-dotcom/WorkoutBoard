import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestDisplayLabel,visibleAdminUsers,workoutCountLabel} from '../src/guestOnboarding.js'
test('guest display label is stable and not an account claim',()=>{assert.equal(guestDisplayLabel('abcd1234-0000-0000-0000-000000000000'),'Guest-ABCD1234')})
test('hide only confirmed zero-workout anonymous rows',()=>{const rows=[{is_anonymous:true,workout_count:0},{is_anonymous:true,workout_count:1},{is_anonymous:false,workout_count:0},{workout_count:0}];assert.deepEqual(visibleAdminUsers(rows,false),rows.slice(1));assert.deepEqual(visibleAdminUsers(rows,true),rows)})
test('workout count grammar',()=>{assert.equal(workoutCountLabel(1),'1 workout');assert.equal(workoutCountLabel(0),'0 workouts');assert.equal(workoutCountLabel(2),'2 workouts')})
