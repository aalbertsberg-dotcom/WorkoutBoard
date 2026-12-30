// Real two-session CAS acceptance against disposable loopback PostgREST.
// Use actual production replay logic, with a minimal fetch-based client.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {replayDiaryEdit} from '../src/offlineDiaryRevision.js'
const base='http://127.0.0.1:54321'
const key=process.env.WORKSET_LOCAL_ANON_KEY
const uuid=/^[0-9a-f-]{36}$/i
const old='2026-12-14T17:00:00.000001Z',local='2026-12-14T18:00:00.000001Z',remote='2026-12-14T19:00:00.000002Z'
async function req(path,{token=key,method='GET',body,prefer}={}){
 const r=await fetch(base+path,{method,redirect:'error',signal:AbortSignal.timeout(15000),
 headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},
 ...(body===undefined?{}:{body:JSON.stringify(body)})})
 const raw=await r.text();let data=null;try{data=JSON.parse(raw)}catch{}
 return {ok:r.ok,status:r.status,data}
}
function realClient(token,{afterRead}={}){
 return {from(table){
  assert.ok(['hydration_entries','planned_workouts'].includes(table))
  const params=new URLSearchParams()
  let method='GET',payload,prefer
  const send=async()=>{
   const r=await req('/rest/v1/'+table+'?'+params,{token,method,body:payload,prefer})
   return r.ok?{data:r.data,error:null}:{data:null,error:{code:r.data?.code,status:r.status}}
  }
  const chain={
   select(fields){params.set('select',fields);return chain},
   eq(name,value){params.set(name,'eq.'+value);return chain},
   update(body){method='PATCH';payload=body;prefer='return=representation';return chain},
   upsert(body,opts){assert.equal(opts.ignoreDuplicates,true);method='POST';payload=body;params.set('on_conflict',opts.onConflict);prefer='resolution=ignore-duplicates,return=representation';return chain},
   async maybeSingle(){const r=await send();if(r.error)return r;assert.ok(Array.isArray(r.data)&&r.data.length<=1);await afterRead?.();return {data:r.data[0]||null,error:null}},
   then(resolve,reject){return send().then(resolve,reject)}
  }
  return chain
 }}
}
export async function testTwoDeviceReplay({owner,other}){
 assert.equal(process.env.WORKSET_SYNTHETIC_ERASURE_TEST,'true')
 assert.ok(key);assert.match(owner.user.id,uuid);assert.match(other.user.id,uuid)
 const signed=await req('/auth/v1/token?grant_type=password',{method:'POST',body:{email:owner.user.email,password:owner.password}})
 assert.equal(signed.ok,true);assert.equal(signed.data.user.id,owner.user.id)
 assert.notEqual(signed.data.access_token,owner.access_token)
 const firstSession=JSON.parse(Buffer.from(owner.access_token.split('.')[1],'base64url')).session_id
 const secondSession=JSON.parse(Buffer.from(signed.data.access_token.split('.')[1],'base64url')).session_id
 assert.match(firstSession,uuid);assert.match(secondSession,uuid);assert.notEqual(firstSession,secondSession)
 const first=realClient(owner.access_token),second=realClient(signed.data.access_token),outsider=realClient(other.access_token)
 for(const table of ['hydration_entries','planned_workouts']){
  const id=randomUUID(),baseRow=table==='hydration_entries'?
   {id,user_id:owner.user.id,entry_date:'2026-12-14',amount_oz:8,created_at:old,updated_at:old,deleted_at:null}:
   {id,user_id:owner.user.id,scheduled_date:'2026-12-14',title:'Synthetic offline plan',status:'started',workout:{exercises:[]},created_at:old,updated_at:old}
  const localRow={...baseRow,updated_at:local,...(table==='hydration_entries'?{amount_oz:16}:{workout:{exercises:[{name:'Squat'}]}})}
  const remoteRow={...baseRow,updated_at:remote,...(table==='hydration_entries'?{amount_oz:40}:{status:'completed',workout:{exercises:[{name:'Bench'}]}})}
  const insert={table,userId:owner.user.id,onConflict:'id',baseRevision:{kind:'insert'},payload:baseRow}
  assert.equal((await replayDiaryEdit(first,insert)).error,null)
  assert.equal((await replayDiaryEdit(first,insert)).alreadyApplied,true)
  const op={...insert,baseRevision:{kind:'update',updatedAt:old},payload:localRow}
  let writes=0
  // Second device commits after the first device's read, before its PATCH.
  const racing=realClient(owner.access_token,{afterRead:async()=>{
   if(writes++)return
   const changed=await second.from(table).update(remoteRow).eq('id',id).eq('user_id',owner.user.id).select('*')
   assert.equal(changed.error,null);assert.equal(changed.data.length,1)
  }})
  assert.equal((await replayDiaryEdit(racing,op)).error.code,'WORKSET_REPLAY_CONFLICT')
  const stored=(await second.from(table).select('*').eq('id',id).eq('user_id',owner.user.id).maybeSingle()).data
  assert.equal(table==='hydration_entries'?stored.amount_oz:stored.status,table==='hydration_entries'?40:'completed')
  const retry=await replayDiaryEdit(first,op);assert.equal(retry.error.code,'WORKSET_REPLAY_CONFLICT')
  const hidden=await outsider.from(table).select('*').eq('id',id).eq('user_id',owner.user.id).maybeSingle()
  assert.equal(hidden.error,null);assert.equal(hidden.data,null)
  const denied=await outsider.from(table).update(localRow).eq('id',id).eq('user_id',owner.user.id).select('*')
  assert.ok(denied.error||denied.data.length===0)
  assert.equal((await replayDiaryEdit(second,{...op,payload:remoteRow})).alreadyApplied,true)
 }
 const logout=await req('/auth/v1/logout?scope=local',{token:signed.data.access_token,method:'POST'})
 assert.equal(logout.ok,true)
 console.log('PASS real two-session hydration and workout CAS, lost-ack idempotency, foreign owner isolation and no newer-record overwrite')
}
