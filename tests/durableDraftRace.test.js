import test from 'node:test'
import assert from 'node:assert/strict'
import {persistWorkoutDraft,recoverWorkoutDraft,clearWorkoutDraft} from '../src/durableStore.js'

// Deterministic fake IndexedDB. The write transaction is deliberately slower
// than delete, reproducing a completed-workout cleanup racing an autosave.
const disk=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  map:new Map(),
  getItem(key){return this.map.get(key)??null},
  setItem(key,value){this.map.set(key,String(value))},
  removeItem(key){this.map.delete(key)}
}})
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{
  open(){
    const db={
      objectStoreNames:{contains:()=>true},
      transaction(){
        const tx={objectStore:()=>({
          get:key=>request('read',key),
          put:(value,key)=>request('write',key,value),
          delete:key=>request('delete',key)
        })}
        const request=(action,key,value)=>{
          const req={}
          setTimeout(()=>{
            if(action==='write')disk.set(key,value)
            else if(action==='delete')disk.delete(key)
            else req.result=disk.get(key)
            req.onsuccess?.()
            tx.oncomplete?.()
          },action==='write'?55:1)
          return req
        }
        return tx
      }
    }
    const req={result:db}
    queueMicrotask(()=>req.onsuccess?.())
    return req
  }
}})

test('completing a workout cannot leave an older IndexedDB autosave behind',async()=>{
  const user='draft-race-user-a',workout='draft-race-workout'
  const saving=persistWorkoutDraft(user,workout,{sets:[{weight:135,reps:8}]})
  const clearing=clearWorkoutDraft(user,workout)
  await Promise.all([saving,clearing])
  const actual=await recoverWorkoutDraft(user,workout)
  assert.equal(actual,null,'A completed workout must not reopen an earlier draft')
  assert.equal(disk.has('draft:'+user+':'+workout),false)
})

test('a NEW save after cleanup remains recoverable, independently of another account',async()=>{
  const a='draft-race-user-b',b='draft-race-user-c',workout='shared-id'
  await persistWorkoutDraft(a,workout,{exercise:'Squat'})
  await clearWorkoutDraft(a,workout)
  await persistWorkoutDraft(b,workout,{exercise:'Deadlift'})
  assert.equal(await recoverWorkoutDraft(a,workout),null)
  assert.equal((await recoverWorkoutDraft(b,workout))?.value?.exercise,'Deadlift')
  await clearWorkoutDraft(b,workout)
})
