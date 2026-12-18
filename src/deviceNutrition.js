import {erasedOnDevice} from './deviceErasure.js'
// FatSecret's written permission allows raw historic nutrition on the device,
// not indefinite storage of individual nutrient values in the server database.
// This module is deliberately independent of Supabase and the cloud queue.
export const isDeviceNutrition=row=>Boolean(row&&(row.source==='fatsecret'||row.device_only===true||
 (Array.isArray(row.ingredients)&&row.ingredients.some(isDeviceNutrition))));
export function assertCloudNutrition(table,row){
 if(['nutrition_entries','nutrition_foods'].includes(table)&&isDeviceNutrition(row))
  throw Error('FatSecret nutrition is device-only. Individual nutrient values cannot be sent to cloud storage.');
}
const key=userId=>'workset:device-nutrition:v1:'+userId;
const empty=()=>({entries:[],foods:[],deviceId:null,revision:0,pendingDays:{}});
const defaultStorage=()=>{try{return globalThis.localStorage}catch{return null}};
function readState(userId,storage){
 if(!userId||!storage||erasedOnDevice(userId,storage))return empty();
 const raw=JSON.parse(storage.getItem(key(userId))||'null');
 return raw||empty();
}
export function readDeviceNutrition(userId,storage=defaultStorage()){
 if(!userId||!storage)return empty();
 try{
  const raw=readState(userId,storage);
  return Object.fromEntries(['entries','foods'].map(bucket=>[bucket,
   (Array.isArray(raw?.[bucket])?raw[bucket]:[]).filter(row=>row?.id&&row.user_id===userId&&isDeviceNutrition(row))]));
 }catch{return empty()}
}
// Single synchronous commit: a failed storage write must not be reported as saved.
// Do not silently replace a damaged diary with an empty one.
export function saveDeviceNutrition(userId,changes,storage=defaultStorage()){
 if(!userId||!storage||erasedOnDevice(userId,storage))throw Error('Device nutrition storage is unavailable.');
 const state=readState(userId,storage);
 if(!Array.isArray(state?.entries)||!Array.isArray(state?.foods))throw Error('Device nutrition history needs recovery before saving.');
 const changedDays=new Set();
 for(const {bucket,row} of changes){
  if(!['entries','foods'].includes(bucket)||!row?.id||row.user_id!==userId||!isDeviceNutrition(row))
   throw Error('Invalid device nutrition record.');
  if(bucket==='entries'){
   const previous=state.entries.find(item=>item.id===row.id);
   for(const date of [previous?.entry_date,row.entry_date])if(/^\d{4}-\d{2}-\d{2}$/.test(date||''))changedDays.add(date);
  }
  state[bucket]=[row,...state[bucket].filter(item=>item.id!==row.id)];
 }
 if(changedDays.size){
  state.deviceId=state.deviceId||crypto.randomUUID();
  state.revision=Math.max(0,Number(state.revision)||0)+1;
  state.pendingDays={...state.pendingDays};
  for(const day of changedDays)state.pendingDays[day]=state.revision;
 }
 storage.setItem(key(userId),JSON.stringify(state));
 try{window.dispatchEvent(new Event('workset:device-nutrition-change'))}catch{}
 return readDeviceNutrition(userId,storage);
}
export function withDeviceNutrition(state,userId,storage=defaultStorage()){
 const local=readDeviceNutrition(userId,storage);
 return {...state,...Object.fromEntries(['entries','foods'].map(bucket=>[bucket,
  [...new Map([...(state?.[bucket]||[]).filter(row=>!isDeviceNutrition(row)),...local[bucket]].map(row=>[row.id,row])).values()]]))};
}
export function withoutDeviceNutrition(state){
 return {...state,entries:(state.entries||[]).filter(row=>!isDeviceNutrition(row)),foods:(state.foods||[]).filter(row=>!isDeviceNutrition(row))};
}

const fields=['calories','protein_g','carbs_g','fat_g'];
const numericId=value=>/^\d{1,18}$/.test(String(value||''));
export function localDeviceNutritionId(userId,storage=defaultStorage()){
 try{return readState(userId,storage).deviceId||null}catch{return null}
}
export function deviceNutritionDailyPending(userId,storage=defaultStorage()){
 const state=readState(userId,storage);
 if(!state.deviceId)return [];
 return Object.entries(state.pendingDays||{}).map(([date,revision])=>{
  const rows=state.entries.filter(row=>row.user_id===userId&&isDeviceNutrition(row)&&row.entry_date===date&&!row.deleted_at);
  // Explicit allowlist: no names, brands, portions, raw nutrient values,
  // serialized item objects or recipe ingredients cross the network.
  const totals=Object.fromEntries(fields.map(field=>[field,Math.round(rows.reduce((sum,row)=>{
    const value=Number(row[field]);if(!Number.isFinite(value)||value<0)throw Error('Invalid local nutrient total');
    return sum+value;
  },0)*10)/10]));
  const foodIds=[...new Set(rows.filter(row=>row.source==='fatsecret'&&numericId(row.source_id)).map(row=>String(row.source_id)))].sort();
  return {p_user_id:userId,p_device_id:state.deviceId,p_entry_date:date,p_revision:revision,p_entry_count:rows.length,
   p_food_ids:foodIds,...Object.fromEntries(fields.map(field=>['p_'+field,totals[field]]))};
 });
}
export function acknowledgeDeviceNutritionDay(userId,deviceId,day,revision,storage=defaultStorage()){
 const state=readState(userId,storage);
 if(state.deviceId!==deviceId||state.pendingDays?.[day]!==revision)return false;
 delete state.pendingDays[day];storage.setItem(key(userId),JSON.stringify(state));return true;
}
