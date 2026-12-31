import test from 'node:test'
import assert from 'node:assert/strict'
import {persistWorkoutDraft,recoverWorkoutDraft,purgeDeletedAccountDurableDrafts,durableRead,durableWrite} from '../src/durableStore.js'
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002'
const disk=new Map(),local=new Map()
let failCursor=false
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,String(v)),removeItem:k=>local.delete(k)}})
Object.defineProperty(globalThis,'IDBKeyRange',{configurable:true,value:{bound:(lower,upper)=>({lower,upper})}})
Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{
 open(){
  const req={result:{objectStoreNames:{contains:()=>true},transaction(){
   let aborted=false
   const tx={abort(){aborted=true;queueMicrotask(()=>tx.onabort?.())}}
   const op=(action,key,value)=>{
    const req={}
    setTimeout(()=>{
     if(aborted)return
     if(action==='write')disk.set(key,value)
     else if(action==='delete')disk.delete(key)
     else req.result=disk.get(key)
     req.onsuccess?.();tx.oncomplete?.()
    },action==='write'?25:1)
    return req
   }
   tx.objectStore=()=>({
    get:key=>op('read',key),put:(value,key)=>op('write',key,value),delete:key=>op('delete',key),
    openCursor(range){
     const req={},keys=[...disk.keys()].filter(k=>k>=range.lower&&k<=range.upper).sort();let index=0
     const next=()=>{
      if(aborted)return
      if(failCursor){req.onerror?.();return}
      const key=keys[index++]
      if(key===undefined){req.result=null;req.onsuccess?.();tx.oncomplete?.();return}
      req.result={key,delete(){const d={};disk.delete(key);queueMicrotask(()=>d.onsuccess?.());return d},continue(){queueMicrotask(next)}}
      req.onsuccess?.()
     }
     queueMicrotask(next);return req
    }
   })
   return tx
  }}}
  queueMicrotask(()=>req.onsuccess?.());return req
 }
}})
test('confirmed deletion waits for a pending IndexedDB autosave and removes only that account',async()=>{
 await persistWorkoutDraft(b,'same-plan',{exercise:'Bench'})
 const pending=persistWorkoutDraft(a,'same-plan',{exercise:'Squat'})
 await assert.rejects(purgeDeletedAccountDurableDrafts({userId:a,confirmedDeletedUserId:b}),/confirmed/)
 const cleanup=purgeDeletedAccountDurableDrafts({userId:a,confirmedDeletedUserId:a})
 await pending
 assert.deepEqual(await cleanup,{removed:1,complete:true})
 assert.equal(disk.has('draft:'+a+':same-plan'),false)
 assert.equal(disk.has('draft:'+b+':same-plan'),true)
 assert.equal(await persistWorkoutDraft(a,'new',{exercise:'Squat'}),false)
 assert.equal(await recoverWorkoutDraft(a,'same-plan'),null)
 assert.equal((await recoverWorkoutDraft(b,'same-plan'))?.value?.exercise,'Bench')
 assert.deepEqual(await purgeDeletedAccountDurableDrafts({userId:a,confirmedDeletedUserId:a}),{removed:0,complete:true})
})
test('database errors are reported as incomplete, not as successful deletion',async()=>{
 failCursor=true
 assert.deepEqual(await purgeDeletedAccountDurableDrafts({userId:a,confirmedDeletedUserId:a}),{removed:0,complete:false})
 failCursor=false
 assert.equal((await purgeDeletedAccountDurableDrafts({userId:a,confirmedDeletedUserId:a})).complete,true)
})

test('confirmed cleanup removes exact IndexedDB workout ratings and rejects subsequent writes',async()=>{
 const owner='00000000-0000-4000-8000-000000000003'
 const key='workset:workout-feelings:v1:'+owner,peer='workset:workout-feelings:v1:'+b
 assert.equal(await durableWrite(key,{synthetic:'Hard'}),true)
 assert.equal(await durableWrite(peer,{synthetic:'Easy'}),true)
 assert.deepEqual(await purgeDeletedAccountDurableDrafts({userId:owner,confirmedDeletedUserId:owner}),{removed:1,complete:true})
 assert.equal(disk.has(key),false)
 assert.equal(await durableRead(key),null)
 assert.equal(await durableWrite(key,{synthetic:'About right'}),false)
 assert.deepEqual(await durableRead(peer),{synthetic:'Easy'})
})
