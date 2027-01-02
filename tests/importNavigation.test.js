import test from 'node:test'
import assert from 'node:assert/strict'
import {importNavigationState,importRouteFor} from '../src/importNavigation.js'
import {navigationReloadSnapshot,navigationReloadFallback} from '../src/navigationHistory.js'

test('contextual import drill-ins retain the original history entry and clear unrelated overlay state',()=>{
 const origin={worksetApp:true,tab:'me',meView:'settings-import',meSettingsParent:true,worksetDepth:2,worksetWorkout:true,worksetFreeRoute:{depth:2},worksetFreeWorkout:true,planPreviewKey:'old',todayOverlay:'baseline',workoutId:'old-id'}
 const before=structuredClone(origin)
 for(const [target,tab] of [['program-upload','program'],['program-manage','program'],['whiteboard-create','whiteboard'],['whiteboard-mine','whiteboard'],['history','history'],['options','me']]){
  const next=importNavigationState(origin,'owner-a',target)
  assert.equal(next.tab,tab)
  assert.equal(next.worksetDepth,3)
  assert.equal(importRouteFor(next,'owner-a'),target)
  assert.equal(importRouteFor(next,'owner-b'),null)
  assert.equal(importRouteFor({...next,tab:'today'},'owner-a'),null)
  assert.equal(next.worksetFreeRoute,undefined)
  assert.equal(next.planPreviewKey,undefined)
  assert.equal(next.worksetWorkout,undefined)
  assert.equal(next.todayOverlay,undefined)
  assert.equal(next.workoutId,null)
  assert.equal(next.meView,target==='options'?'settings-import':'home')
  assert.deepEqual(origin,before)
  const snapshot=navigationReloadSnapshot(next,'owner-a','https://workset.example/')
  const restored=navigationReloadFallback(snapshot,{owner:'owner-a',url:'https://workset.example/',reload:true,nativeState:null})
  assert.equal(importRouteFor(restored,'owner-a'),target)
  assert.equal(navigationReloadFallback(snapshot,{owner:'owner-b',url:'https://workset.example/',reload:true,nativeState:null}),null)
 }
 assert.throws(()=>importNavigationState(origin,'owner-a','admin'))
 assert.throws(()=>importNavigationState(origin,null,'program-upload'))
 assert.equal(importRouteFor({tab:'admin',worksetImportRoute:{owner:'owner-a',target:'admin'}},'owner-a'),null)
})
