import test from 'node:test'
import assert from 'node:assert/strict'
import {createVisiblePoll,createRefreshGuard} from '../src/visiblePoll.js'
test('automatic refresh does not overlap and stops while hidden or offline',async()=>{
 const win=new EventTarget(),doc=new EventTarget()
 doc.visibilityState='visible'
 let tick,cleared=false,calls=0,online=true,release
 win.setInterval=fn=>{tick=fn;return 1}
 win.clearInterval=()=>{cleared=true}
 const stop=createVisiblePoll(()=>{calls++;return new Promise(r=>release=r)},{win,doc,intervalMs:5000,online:()=>online})
 assert.equal(calls,1)
 await tick();assert.equal(calls,1)
 release();await Promise.resolve()
 doc.visibilityState='hidden';await tick();assert.equal(calls,1)
 doc.visibilityState='visible';online=false;await tick();assert.equal(calls,1)
 online=true;win.dispatchEvent(new Event('online'));assert.equal(calls,2)
 release();await Promise.resolve()
 stop();assert.equal(cleared,true)
 await tick();win.dispatchEvent(new Event('focus'));assert.equal(calls,2)
})
test('late refreshes cannot overwrite a newer selection, request or account',()=>{
 const g=createRefreshGuard()
 const old=g.begin('a','one')
 assert.equal(old('a','one'),true)
 assert.equal(old('b','one'),false)
 assert.equal(old('a','two'),false)
 const next=g.begin('a','one')
 assert.equal(old('a','one'),false)
 assert.equal(next('a','one'),true)
 g.invalidate();assert.equal(next('a','one'),false)
})
