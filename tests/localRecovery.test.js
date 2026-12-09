import test from 'node:test'
import assert from 'node:assert/strict'
import {buildLocalRecovery} from '../src/localRecovery.js'
const store=items=>({length:Object.keys(items).length,key:i=>Object.keys(items)[i],getItem:k=>items[k]??null})
const op=(id,userId,payloadOwner=userId)=>({id,userId,payload:{user_id:payloadOwner}})
test('emergency recovery exports only explicit owner; leaves legacy and other users intact',()=>{
 const items={'workset-offline-state-v1:A:core':'A state','workset-offline-state-v1:B:core':'B state','workset-local-draft-v2:A:1':'A draft','workset-local-draft-v2:B:1':'B draft','wb-planned-draft-1':'A old','wb-planned-draft-user-1':'A','wb-planned-draft-ts-1':'10','wb-planned-draft-2':'unowned','wb-planned-draft-3':'B old','wb-planned-draft-user-3':'B','sb-token':'secret','workset-offline-queue-v2':JSON.stringify({rev:2,ops:[op('old','A'),op('B','B')]})}
 const prior=JSON.stringify(items)
 const result=buildLocalRecovery({owner:'A',storage:store(items),durableRecords:[['offline-queue-v2',{rev:3,ops:[op('new','A'),op('bad','A','B'),op('B','B')]}],['draft:A:1',{value:'A durable'}],['draft:B:1',{value:'B durable'}]]})
 assert.deepEqual(JSON.parse(result.entries['workset-offline-queue-v2']).ops.map(x=>x.id),['new'])
 assert.equal(result.entries['wb-planned-draft-1'],'A old')
 assert.equal(result.entries['workset-local-draft-v2:A:1'],'A draft')
 assert.equal(result.entries['workset-offline-state-v1:A:core'],'A state')
 assert.deepEqual(Object.keys(result.durable),['draft:A:1'])
 assert.doesNotMatch(JSON.stringify(result),/B state|B draft|B old|B durable|unowned|secret/)
 assert.equal(JSON.stringify(items),prior)
})
test('empty newest queue cannot resurrect old pending writes',()=>{
 const result=buildLocalRecovery({owner:'A',storage:store({'workset-offline-queue-v2':JSON.stringify({rev:2,ops:[op('old','A')]})}),durableRecords:[['offline-queue-v2',{rev:3,ops:[]}]]})
 assert.deepEqual(JSON.parse(result.entries['workset-offline-queue-v2']).ops,[])
})
test('missing identity fails closed and legacy queue is filtered',()=>{
 assert.throws(()=>buildLocalRecovery({owner:null,storage:store({})}))
 const result=buildLocalRecovery({owner:'A',storage:store({'workset-offline-queue-v1':JSON.stringify([op('a','A'),op('b','B')])})})
 assert.deepEqual(JSON.parse(result.entries['workset-offline-queue-v1']).map(x=>x.id),['a'])
})
