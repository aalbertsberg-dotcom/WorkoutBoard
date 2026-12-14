// Guard replay of account-owned diary records. No privileged RPC or schema change.
const guardedTables=new Set(['nutrition_entries','hydration_entries','nutrition_foods']);
export const isGuardedNutritionReplay=op=>guardedTables.has(op?.table)&&op?.onConflict==='id';
const conflict=()=>Object.assign(new Error('A food or water entry changed on another device. Your offline edit is still saved.'),{code:'WORKSET_REPLAY_CONFLICT'});
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
function equivalent(a,b){
 if(a===b)return true;
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
  if(Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&equivalent(a[key],b[key]));
 }
 return false;
}
function alreadyApplied(row,payload){
 return Object.entries(payload).every(([key,value])=>{
  if(value===undefined)return true;
  if(['updated_at','created_at','deleted_at'].includes(key)&&validTime(value)&&validTime(row[key]))
   return Date.parse(value)===Date.parse(row[key]);
  return equivalent(row[key],value);
 });
}
// Retain the operation on any ambiguity. A conditional UPDATE protects against
// changes occurring between our read and write; INSERT never overwrites a row
// created by another device during that same window.
export async function replayNutritionEdit(supabase,op,{canWrite=()=>true}={}){
 const {table,userId,payload}=op;
 if(!isGuardedNutritionReplay(op)||!payload?.id||payload.user_id!==userId||!validTime(payload.updated_at))
  return {error:conflict()};
 const ownerError=()=>new Error('Account or queued edit changed. Pending edits remain saved.');
 if(!canWrite())return {error:ownerError()};
 const read=await supabase.from(table).select('*').eq('id',payload.id).eq('user_id',userId).maybeSingle();
 if(read.error)return {error:read.error};
 if(!canWrite())return {error:ownerError()};
 if(read.data){
  const row=read.data;
  if(row.id!==payload.id||row.user_id!==userId)return {error:conflict()};
  if(alreadyApplied(row,payload))return {error:null,alreadyApplied:true};
  if(!validTime(row.updated_at)||Date.parse(row.updated_at)>=Date.parse(payload.updated_at))return {error:conflict()};
  const result=await supabase.from(table).update(payload).eq('id',payload.id).eq('user_id',userId).eq('updated_at',row.updated_at).select('id');
  if(result.error)return {error:result.error};
  return result.data?.length===1&&result.data[0].id===payload.id?{error:null}:{error:conflict()};
 }
 const result=await supabase.from(table).upsert(payload,{onConflict:'id',ignoreDuplicates:true}).select('id');
 if(result.error)return {error:result.error};
 return result.data?.length===1&&result.data[0].id===payload.id?{error:null}:{error:conflict()};
}
