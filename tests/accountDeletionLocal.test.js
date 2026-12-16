import test from 'node:test';
import assert from 'node:assert/strict';
import {accountLocalDeletionKeys,purgeDeletedAccountLocalStorage} from '../src/accountDeletionLocal.js';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
function storage(rows,failKey=null){
 const map=new Map(Object.entries(rows));let fail=failKey;
 return {get length(){return map.size},key:i=>[...map.keys()][i]??null,getItem:k=>map.get(k)??null,
  removeItem:k=>{if(k===fail)throw Error('storage failure');map.delete(k)},allow:()=>{fail=null}};
}
test('deletion cleans only explicitly owned data, including FatSecret and legacy drafts',()=>{
 const own=['workset:device-nutrition:v1:'+a,'workset:nutrition:meal:'+a,'workset:random-wod:'+a,
 'workset-offline-state-v1:'+a+':app','workset-local-draft-v2:'+a+':plan','workset:completed-edit:'+a+':session','wb-draft-'+a+'-program-1-squat'];
 const keep=['workset:device-nutrition:v1:'+b,'workset-local-draft-v2:'+b+':plan','workset-offline-queue-v2','wb-planned-draft-unclaimed','wb-setting-wake-lock','workset-offline-state-v1:'+a+'x:app'];
 const s=storage({...Object.fromEntries([...own,...keep].map(k=>[k,'data'])),
 'wb-planned-draft-user-p':a,'wb-planned-draft-p':'draft','wb-planned-draft-ts-p':'time',
 'wb-planned-draft-user-q':b,'wb-planned-draft-q':'draft B','workset-offline-session-v1':JSON.stringify({user:{id:b}})});
 assert.equal(accountLocalDeletionKeys(s,a).length,10);
 assert.throws(()=>purgeDeletedAccountLocalStorage(s,{userId:a,confirmedDeletedUserId:b}),/confirmed/);
 assert.equal(s.getItem(own[0]),'data');
 assert.deepEqual(purgeDeletedAccountLocalStorage(s,{userId:a,confirmedDeletedUserId:a}),{removed:10,complete:true,failedCount:0});
 for(const k of own)assert.equal(s.getItem(k),null);
 for(const k of keep)assert.equal(s.getItem(k),'data');
 assert.equal(s.getItem('wb-planned-draft-q'),'draft B');
 assert.equal(JSON.parse(s.getItem('workset-offline-session-v1')).user.id,b);
});
test('failed legacy deletion retains ownership marker for safe retry',()=>{
 const s=storage({'wb-planned-draft-user-p':a,'wb-planned-draft-p':'draft','wb-planned-draft-ts-p':'time'},'wb-planned-draft-p');
 const result=purgeDeletedAccountLocalStorage(s,{userId:a,confirmedDeletedUserId:a});
 assert.equal(result.complete,false);
 assert.equal(s.getItem('wb-planned-draft-user-p'),a);
 s.allow();
 assert.equal(purgeDeletedAccountLocalStorage(s,{userId:a,confirmedDeletedUserId:a}).complete,true);
 assert.equal(s.length,0);
});
test('matching offline session removed; malformed sessions and missing owners not guessed',()=>{
 const s=storage({'workset-offline-session-v1':JSON.stringify({user:{id:a}})});
 assert.equal(purgeDeletedAccountLocalStorage(s,{userId:a,confirmedDeletedUserId:a}).removed,1);
 assert.throws(()=>accountLocalDeletionKeys(s,''),/Valid deleted account/);
 const unknown=storage({'workset-offline-session-v1':'bad JSON'});
 assert.equal(accountLocalDeletionKeys(unknown,a).length,0);
});
