import test from 'node:test';
import assert from 'node:assert/strict';
import {isRevisionGuarded,replayDiaryEdit} from '../src/offlineDiaryRevision.js';

const old='2026-12-14T17:00:00.000Z',now='2026-12-14T18:00:00.000Z',later='2026-12-14T19:00:00.000Z';
const op={table:'hydration_entries',userId:'owner',onConflict:'id',baseRevision:{kind:'update',updatedAt:old},payload:{id:'entry',user_id:'owner',updated_at:now,amount_oz:16}};
function client(initial,{race=false,readError=null}={}){
 let row=initial, writes=0;
 const queries=[];
 return {get row(){return row},get writes(){return writes},queries,from(table){
  let kind='read',body,options,filters={};
  const chain={
   select(fields){queries.push({kind,fields});return chain},
   eq(key,value){filters[key]=value;return chain},
   maybeSingle(){return Promise.resolve({data:row,error:readError})},
   update(payload){kind='update';body=payload;return chain},
   upsert(payload,opts){kind='insert';body=payload;options=opts;return chain},
   then(resolve,reject){
    writes++;
    if(race)row={...op.payload,amount_oz:40,updated_at:later};
    if(kind==='update'&&row&&Object.entries(filters).every(([k,v])=>row[k]===v)){
     row={...row,...body};return Promise.resolve({data:[row],error:null}).then(resolve,reject);
    }
    if(kind==='insert'&&!row){
     assert.equal(options.ignoreDuplicates,true);row={...body};
     return Promise.resolve({data:[row],error:null}).then(resolve,reject);
    }
    return Promise.resolve({data:[],error:null}).then(resolve,reject);
   }
  };
  assert.ok(['hydration_entries','planned_workouts','training_sessions'].includes(table));return chain;
 }};
}
test('older diary row is updated using account and timestamp filters',async()=>{
 const c=client({...op.payload,updated_at:old,amount_oz:8});
 assert.equal((await replayDiaryEdit(c,op)).error,null);
 assert.equal(c.row.amount_oz,16);assert.equal(c.writes,1);
});
test('newer server entry and same-time divergent entry retain pending edit without writing',async()=>{
 for(const updated_at of [later,now]){
  const c=client({...op.payload,updated_at,amount_oz:40});
  assert.equal((await replayDiaryEdit(c,op)).error.code,'WORKSET_REPLAY_CONFLICT');
  assert.equal(c.writes,0);assert.equal(c.row.amount_oz,40);
 }
});
test('identical already-applied record acknowledges a retry without duplication',async()=>{
 const c=client({...op.payload,updated_at:'2026-12-14T18:00:00+00:00'});
 const result=await replayDiaryEdit(c,op);
 assert.equal(result.alreadyApplied,true);assert.equal(c.writes,0);
});
test('new row inserts once and an intervening insert cannot be overwritten',async()=>{
 const insert={...op,baseRevision:{kind:'insert'}};
 const c=client(null);
 assert.equal((await replayDiaryEdit(c,insert)).error,null);assert.equal(c.row.amount_oz,16);
 assert.equal((await replayDiaryEdit(c,insert)).alreadyApplied,true);assert.equal(c.writes,1);
 const raced=client(null,{race:true});
 assert.equal((await replayDiaryEdit(raced,insert)).error.code,'WORKSET_REPLAY_CONFLICT');
 assert.equal(raced.row.amount_oz,40);
});
test('another device changing the row during replay does not lose its update',async()=>{
 const c=client({...op.payload,updated_at:old},{race:true});
 assert.equal((await replayDiaryEdit(c,op)).error.code,'WORKSET_REPLAY_CONFLICT');
 assert.equal(c.row.amount_oz,40);
});
test('account change, mismatched owner, invalid timestamp and failed read never write',async()=>{
 const c=client({...op.payload,updated_at:old});
 let checks=0;
 assert.ok((await replayDiaryEdit(c,op,{canWrite:()=>++checks===1})).error);
 assert.ok((await replayDiaryEdit(c,{...op,payload:{...op.payload,user_id:'other'}})).error);
 assert.ok((await replayDiaryEdit(c,{...op,payload:{...op.payload,updated_at:null}})).error);
 assert.equal(c.writes,0);
 const failed=client(null,{readError:Error('network')});
 assert.equal((await replayDiaryEdit(failed,op)).error.message,'network');
 assert.equal(failed.writes,0);
 assert.equal(isRevisionGuarded({...op,table:'training_sessions',baseRevision:null}),false);
 assert.equal(isRevisionGuarded({...op,table:'training_sessions'}),true);
});

test('a server update older than the new edit but different from the observed revision cannot be overwritten',async()=>{
 const c=client({...op.payload,updated_at:'2026-12-14T17:30:00Z',amount_oz:40});
 assert.equal((await replayDiaryEdit(c,op)).error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(c.writes,0);
});
test('missing edited row is never resurrected, unknown base fails closed, and new inserts cannot overwrite',async()=>{
 const c=client(null);assert.equal((await replayDiaryEdit(c,op)).error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(c.writes,0);
 const existing=client({...op.payload,updated_at:old,amount_oz:40});
 for(const baseRevision of [{kind:'unknown'},{kind:'insert'}])assert.equal((await replayDiaryEdit(existing,{...op,baseRevision})).error.code,'WORKSET_REPLAY_CONFLICT');
 assert.equal(existing.writes,0);
});

test('distinct PostgreSQL microsecond revisions cannot collapse into the same millisecond',async()=>{
 const c=client({...op.payload,updated_at:'2026-12-14T17:00:00.000002Z',amount_oz:40});
 const attempt={...op,baseRevision:{kind:'update',updatedAt:'2026-12-14T17:00:00.000001Z'}};
 assert.equal((await replayDiaryEdit(c,attempt)).error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(c.writes,0);
});


test('equivalent server timestamp spellings use the same revision without weakening CAS',async()=>{
 const c=client({...op.payload,updated_at:'2026-12-14T17:00:00+00:00',amount_oz:8});
 assert.equal((await replayDiaryEdit(c,op)).error,null);assert.equal(c.row.amount_oz,16);assert.equal(c.writes,1);
});
test('lost acknowledgement does not consume a distinct microsecond revision',async()=>{
 const c=client({...op.payload,updated_at:'2026-12-14T18:00:00.000002Z'});
 const attempt={...op,payload:{...op.payload,updated_at:'2026-12-14T18:00:00.000001Z'}};
 assert.equal((await replayDiaryEdit(c,attempt)).error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(c.writes,0);
});


test('legacy diary records without base revision acknowledge exact retries only',async()=>{
 const legacy={...op};delete legacy.baseRevision;
 assert.equal(isRevisionGuarded(legacy),true);
 const identical=client({...op.payload});
 assert.equal((await replayDiaryEdit(identical,legacy)).alreadyApplied,true);
 for(const initial of [null,{...op.payload,updated_at:old,amount_oz:8}]){
  const c=client(initial);
  assert.equal((await replayDiaryEdit(c,legacy)).error.code,'WORKSET_REPLAY_CONFLICT');
  assert.equal(c.writes,0);
 }
});

test('explicit workout revisions protect autosaves, cancellation and completed plans from concurrent edits',async()=>{
 for(const status of ['started','skipped','completed']){
  const local={...op,table:'planned_workouts',payload:{id:'entry',user_id:'owner',status,updated_at:now,workout:{exercises:[{name:'Squat'}]}}};
  const remote={...local.payload,status:'completed',updated_at:later,workout:{exercises:[{name:'Bench'}]}};
  const c=client(remote);
  assert.equal(isRevisionGuarded(local),true);
  assert.equal((await replayDiaryEdit(c,local)).error.code,'WORKSET_REPLAY_CONFLICT');
  assert.equal(c.writes,0);assert.deepEqual(c.row,remote);
  const unchanged=client({...local.payload,updated_at:old});
  assert.equal((await replayDiaryEdit(unchanged,local)).error,null);
  assert.equal(unchanged.row.status,status);
 }
});
test('a newly created plan inserts only and cannot replace an existing plan with the same id',async()=>{
 const local={...op,table:'planned_workouts',baseRevision:{kind:'insert'},payload:{id:'entry',user_id:'owner',updated_at:now,status:'started'}};
 const c=client(null);
 assert.equal((await replayDiaryEdit(c,local)).error,null);
 assert.equal((await replayDiaryEdit(c,local)).alreadyApplied,true);
 const different=client({...local.payload,status:'completed',updated_at:later});
 assert.equal((await replayDiaryEdit(different,local)).error.code,'WORKSET_REPLAY_CONFLICT');
 assert.equal(different.writes,0);
});

test('another completed record for the same plan becomes a recoverable conflict rather than an overwrite',async()=>{
 const local={...op,table:'training_sessions',baseRevision:{kind:'insert'},
  payload:{id:'local-session',user_id:'owner',planned_workout_id:'same-plan',updated_at:now,completed_at:now}};
 let writes=0;
 const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null}),
  upsert:(payload,options)=>{assert.equal(options.ignoreDuplicates,true);assert.equal(payload.id,'local-session');writes++;return q},
  then:(resolve,reject)=>Promise.resolve({data:null,error:{code:'23505',message:'Duplicate owner-plan identity'}}).then(resolve,reject)};
 const result=await replayDiaryEdit({from:()=>q},local);
 assert.equal(result.error.code,'WORKSET_REPLAY_CONFLICT');assert.equal(writes,1);
});
