import test from 'node:test'
import assert from 'node:assert/strict'
import {guestOnboardingEnabled,isGuestAccount,isVerifiedEmail,canLinkGuestEmail,canSetGuestPassword,signupNextStep,guestConfirmationError} from '../src/guestOnboarding.js'
const guest={id:'guest',is_anonymous:true,email:'guest@example.invalid'}
const verified={id:'guest',is_anonymous:false,email:'guest@example.invalid',email_confirmed_at:'2026-12-19T12:00:00Z'}
test('guest entry requires explicit release flag',()=>{for(const value of [undefined,false,true,'false',''])assert.equal(guestOnboardingEnabled(value),false);assert.equal(guestOnboardingEnabled('true'),true)})
test('guest email can only be linked to the original anonymous owner',()=>{assert.equal(canLinkGuestEmail('guest',guest),true);assert.equal(canLinkGuestEmail('other',guest),false);assert.equal(canLinkGuestEmail('guest',verified),false)})
test('password setup requires actual verified email and original owner',()=>{assert.equal(canSetGuestPassword('guest',verified),true);assert.equal(canSetGuestPassword('other',verified),false);assert.equal(canSetGuestPassword('guest',guest),false);assert.equal(canSetGuestPassword('guest',{...verified,email_confirmed_at:null}),false)})
test('signup outcomes never infer delivery from a successful response',()=>{assert.equal(signupNextStep({user:{id:'test'},session:null}), 'check-email');assert.equal(signupNextStep({session:{}},null),'signed-in');assert.equal(signupNextStep(null,{code:'user_already_exists'}),'existing');assert.equal(signupNextStep(null,{code:'over_email_send_rate_limit'}),'error')})

test('guest confirmation distinguishes existing email, throttling and delivery errors',()=>{
 for(const code of ['email_exists','user_already_exists'])assert.match(guestConfirmationError({code}),/already registered/)
 assert.match(guestConfirmationError({code:'over_email_send_rate_limit'}),/Too many requests/)
 assert.doesNotMatch(guestConfirmationError({code:'unexpected_failure',status:500}),/already registered/)
 assert.doesNotMatch(guestConfirmationError({message:'already exists'}),/already registered/)
})
