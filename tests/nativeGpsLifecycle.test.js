import test from 'node:test'
import assert from 'node:assert/strict'
import {createNativeGpsWatcher,checkNativeGpsFix,nativeGpsError,createNativeGpsRecovery} from '../src/nativeGpsLifecycle.js'
const tick=()=>new Promise(resolve=>setImmediate(resolve))
test('native permission failure before watcher ID arrives closes failed watch and permits retry',async()=>{
  const removed=[],errors=[],positions=[]
  let count=0
  const w=createNativeGpsWatcher({start:async(onPosition,onError)=>{
    if(++count===1)onError({code:'NOT_AUTHORIZED'})
    else onPosition({coords:{latitude:1}})
    return String(count)
  },stop:async id=>removed.push(id)})
  await w.start(p=>positions.push(p),e=>errors.push(nativeGpsError(e)))
  await tick()
  assert.deepEqual(errors,[1]);assert.deepEqual(removed,['1']);assert.equal(w.busy,false)
  await w.start(p=>positions.push(p),e=>errors.push(e))
  assert.equal(positions.length,1);assert.equal(w.busy,true)
  w.stop();await tick();assert.deepEqual(removed,['1','2'])
})
test('late callbacks after stop cannot mutate a new workout',async()=>{
  let cb,resolve
  const stopped=[],received=[]
  const w=createNativeGpsWatcher({start:p=>{cb=p;return new Promise(r=>resolve=r)},stop:async id=>stopped.push(id)})
  const started=w.start(p=>received.push(p),()=>{})
  w.stop();cb(123);resolve('old');await started;await tick()
  assert.deepEqual(received,[]);assert.deepEqual(stopped,['old'])
})
test('native preflight receives a fix and closes its one-shot watcher even if callback comes first',async()=>{
  const removed=[]
  const pos={coords:{latitude:1}}
  const result=await checkNativeGpsFix({start:async p=>{p(pos);return 'check'},stop:async id=>removed.push(id)})
  await tick();assert.deepEqual(result,pos);assert.deepEqual(removed,['check'])
})
test('native preflight times out without leaking a watcher',async()=>{
  const removed=[]
  await assert.rejects(checkNativeGpsFix({start:async()=> 'check',stop:async id=>removed.push(id),timeoutMs:5}),e=>e.code===3)
  await tick();assert.deepEqual(removed,['check'])
})

test('foreground native watchdog restarts a stalled registered watcher only once until a fresh fix',()=>{
 let time=100000;const guard=createNativeGpsRecovery({now:()=>time})
 const visible={running:true,visible:true}
 guard.begin();time+=29000;assert.equal(guard.shouldRestart(visible),false)
 time+=2000;assert.equal(guard.shouldRestart({running:true,visible:false}),false)
 assert.equal(guard.shouldRestart(visible),true)
 time+=60000;assert.equal(guard.shouldRestart(visible),false)
 guard.received(time-40000);assert.equal(guard.shouldRestart(visible),false)
 guard.received(time);time+=31000;assert.equal(guard.shouldRestart(visible),true)
 guard.end();assert.equal(guard.shouldRestart(visible),false)
})
test('native permission denial never loops automatic requests and manual retry re-arms guard',()=>{
 let time=100000;const guard=createNativeGpsRecovery({now:()=>time});const visible={running:true,visible:true}
 guard.begin();guard.failed(1);time+=60000;assert.equal(guard.shouldRestart(visible),false)
 guard.begin();time+=31000;assert.equal(guard.shouldRestart({running:false,visible:true}),false)
 assert.equal(guard.shouldRestart(visible),true)
})
