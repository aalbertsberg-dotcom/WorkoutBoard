import test from 'node:test'
import assert from 'node:assert/strict'
import {queueUpsert,getPendingOfflineCount,purgeDeletedAccountOfflineQueue,setOfflineSyncOwner} from '../src/offline.js'
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002'
const map=new Map()
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)}})
test('confirmed deleted account queue is removed while another account retains its pending workout',async()=>{
 const legacy=[{userId:a,payload:{user_id:a},id:'legacy-a'},{userId:b,payload:{user_id:b},id:'legacy-b'}]
 map.set('workset-offline-queue-v1',JSON.stringify(legacy))
 await queueUpsert({userId:a,table:'training_sessions',payload:{id:'a1',user_id:a}})
 await queueUpsert({userId:b,table:'training_sessions',payload:{id:'b1',user_id:b}})
 await assert.rejects(purgeDeletedAccountOfflineQueue({userId:a,confirmedDeletedUserId:b}),/confirmed/)
 setOfflineSyncOwner(a)
 await assert.rejects(purgeDeletedAccountOfflineQueue({userId:a,confirmedDeletedUserId:a}),/Stop/)
 setOfflineSyncOwner(b)
 const count=getPendingOfflineCount(b)
 const result=await purgeDeletedAccountOfflineQueue({userId:a,confirmedDeletedUserId:a})
 assert.equal(result.complete,true)
 assert.equal(getPendingOfflineCount(a),0)
 assert.equal(getPendingOfflineCount(b),count)
 assert.deepEqual(JSON.parse(map.get('workset-offline-queue-v1')),legacy.slice(1))
 assert.equal((await purgeDeletedAccountOfflineQueue({userId:a,confirmedDeletedUserId:a})).removed,0)
})
