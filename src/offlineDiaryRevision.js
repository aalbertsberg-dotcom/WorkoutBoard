// Optimistic concurrency for diary edits, including legacy queued records.
// Never infer an observed server revision from the timestamp of the new edit.
const tables=new Set(['nutrition_entries','hydration_entries','nutrition_foods'])
export const isStrengthMaxTable=table=>['one_rep_maxes','training_maxes'].includes(table)
const workoutTables=new Set(['planned_workouts','training_sessions','session_results','one_rep_maxes','training_maxes'])
const identityKey=table=>isStrengthMaxTable(table)?'user_id':table==='session_results'?'session_id':'id'
const conflictKey=table=>isStrengthMaxTable(table)?'user_id':table==='session_results'?'session_id,user_id':'id'
export const isRevisionGuarded=op=>op?.onConflict===conflictKey(op?.table)&&(tables.has(op.table)||(workoutTables.has(op.table)&&op.baseRevision!=null))
// Old persisted workout writes did not record the observed revision. Never
// promote them to a new insert or an unconditional update during recovery.
export const isGuardedQueuedWorkout=op=>workoutTables.has(op?.table)
export const guardedQueueOperation=op=>isGuardedQueuedWorkout(op)?{...op,onConflict:op.onConflict??conflictKey(op.table),baseRevision:op.baseRevision??{kind:'unknown'}}:op
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))
// PostgreSQL timestamps can carry six fractional digits. Date.parse alone
// truncates to milliseconds; preserve the remaining precision when comparing.
function timestampKey(value){
 if(!validTime(value))return null
 const fraction=value.match(/\.(\d+)(?=Z$|[+-]\d{2}(?::?\d{2})?$)/i)?.[1]||''
 return `${Date.parse(value)}:${fraction.padEnd(6,'0').slice(3)}`
}
const sameTime=(a,b)=>timestampKey(a)!==null&&timestampKey(a)===timestampKey(b)
export const diaryBaseRevision=row=>!row?{kind:'insert'}:validTime(row.updated_at)?{kind:'update',updatedAt:row.updated_at}:{kind:'unknown'}
export const replayConflict=table=>Object.assign(new Error((workoutTables.has(table)?'A workout record':'A food or water record')+' changed on another device. Your offline edit is preserved for review.'),{code:'WORKSET_REPLAY_CONFLICT'})
function equal(a,b){
 if(a===b)return true
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
  if(Array.isArray(a)!==Array.isArray(b))return false
  const keys=Object.keys(a)
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
 }
 return false
}
export const sameReviewedDiaryRow=(a,b)=>equal(a,b)
export function matchesAppliedDiaryPayload(row,payload){
 if(!row||!payload)return false
 return Object.entries(payload).every(([key,value])=>value===undefined||
  (['created_at','updated_at','deleted_at'].includes(key)&&validTime(value)&&validTime(row[key])
   ?sameTime(value,row[key]):equal(row[key],value)))
}
// An edit may have been written before the network acknowledgement was lost.
// Accept only an exact match; otherwise a changed/deleted row is a conflict.
export async function replayDiaryEdit(client,op,{canWrite=()=>true}={}){
 const {table,userId,payload,baseRevision}=op
 const base=baseRevision||{kind:'unknown'}
 const key=identityKey(table)
 const matches=row=>row?.[key]===payload?.[key]&&row?.user_id===userId
 const fail=()=>({data:null,error:replayConflict(table)})
 const ownerError=()=>({data:null,error:new Error('Account or queued edit changed. Pending edits remain saved.')})
 if(!isRevisionGuarded(op)||!payload?.[key]||payload.user_id!==userId||!validTime(payload.updated_at))return fail()
 if(!canWrite())return ownerError()
 const read=await client.from(table).select('*').eq(key,payload[key]).eq('user_id',userId).maybeSingle()
 if(read.error)return read
 if(!canWrite())return ownerError()
 const row=read.data
 if(row){
  if(!matches(row))return fail()
  if(matchesAppliedDiaryPayload(row,payload))return {data:row,error:null,alreadyApplied:true}
  // Completed history corrections must use the audited correction RPC.
  if(table==='training_sessions'||table==='session_results'||isStrengthMaxTable(table))return fail()
  if(base.kind!=='update'||!validTime(base.updatedAt)||!validTime(row.updated_at)||!sameTime(base.updatedAt,row.updated_at))return fail()
  const result=await client.from(table).update(payload).eq('id',payload.id).eq('user_id',userId).eq('updated_at',row.updated_at).select('*')
  if(result.error)return result
  return result.data?.length===1&&matches(result.data[0])?{data:result.data[0],error:null}:fail()
 }
 if(base.kind!=='insert'||isStrengthMaxTable(table))return fail()
 const result=await client.from(table).upsert(payload,{onConflict:conflictKey(table),ignoreDuplicates:true}).select('*')
 if(result.error)return table==='training_sessions'&&result.error.code==='23505'?fail():result
 return result.data?.length===1&&matches(result.data[0])?{data:result.data[0],error:null}:fail()
}
