import test from 'node:test'
import assert from 'node:assert/strict'
import {navigationTransition,navigationReloadSnapshot,navigationReloadFallback} from '../src/navigationHistory.js'

test('switching Progress sections replaces history instead of stacking',()=>{
  for(const targetSection of ['Strength','Cardio','Weight & Measurements','History','Overview']){
    assert.deepEqual(navigationTransition({
      fromTab:'progress',toTab:'progress',currentSection:'Overview',targetSection,depth:1,
    }),targetSection==='Overview'?{action:'none',depth:1}:{action:'replace',depth:1})
  }
})
test('opening Progress from Me gives exactly one Back step',()=>{
  assert.deepEqual(navigationTransition({fromTab:'me',toTab:'progress',depth:0}),{action:'push',depth:1})
})
test('switching bottom navigation does not add back entries',()=>{
  for(const toTab of ['today','together','program','whiteboard','me']){
    assert.deepEqual(navigationTransition({fromTab:'progress',toTab,depth:6}),{action:'replace',depth:0})
  }
})
test('opening History from Progress preserves one drill-in Back step',()=>{
  assert.deepEqual(navigationTransition({fromTab:'progress',toTab:'history',depth:1}),{action:'push',depth:2})
})
test('revisiting the same destination does not change history',()=>{
  assert.deepEqual(navigationTransition({fromTab:'today',toTab:'today',depth:0}),{action:'none',depth:0})
})
test('forced replacements reset to root for back navigation',()=>{
  assert.deepEqual(navigationTransition({fromTab:'history',toTab:'today',depth:3,replace:true}),{action:'replace',depth:0})
})


test('reload mirror is account and URL scoped and never overrides native history or a fresh visit',()=>{
 const owner='owner',url='https://example.test/WorkoutBoard/',state={worksetApp:true,tab:'me',meView:'inbox',meInbox:{userId:owner,chatId:'chat'},worksetDepth:1,unexpected:'not retained'}
 const saved=navigationReloadSnapshot(state,owner,url)
 const opts={owner,url,reload:true,nativeState:null}
 assert.equal(navigationReloadFallback(saved,opts).meView,'inbox')
 assert.equal(navigationReloadFallback(saved,opts).unexpected,undefined)
 assert.equal(navigationReloadFallback(saved,{...opts,owner:'other'}),null)
 assert.equal(navigationReloadFallback(saved,{...opts,url:url+'?join=ABC'}),null)
 assert.equal(navigationReloadFallback(saved,{...opts,reload:false}),null)
 assert.equal(navigationReloadFallback(saved,{...opts,nativeState:{worksetApp:true,tab:'today'}}),null)
})


test('misreported same-entry reload resumes only after a recent matching departure',()=>{
 const owner='owner',url='https://example.test/WorkoutBoard/',now=500000
 const saved={...navigationReloadSnapshot({worksetApp:true,tab:'me',meView:'settings'},owner,url),historyLength:3,departedAt:now-200}
 const opts={owner,url,reload:false,nativeState:null,navigationType:'navigate',historyLength:3,now,referrer:url}
 assert.equal(navigationReloadFallback(saved,opts).meView,'settings')
 for(const change of [{owner:'other'},{url:url+'?join=ABC'},{historyLength:4},{now:now+120001},{navigationType:'back_forward'},{referrer:'https://elsewhere.test/'},{nativeState:{worksetApp:true,tab:'today'}}])assert.equal(navigationReloadFallback(saved,{...opts,...change}),null)
 assert.equal(navigationReloadFallback({...saved,departedAt:null},opts),null)
 assert.equal(navigationReloadFallback(saved,{...opts,now:now-300}),null)
})
