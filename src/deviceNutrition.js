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
const empty=()=>({entries:[],foods:[]});
const defaultStorage=()=>{try{return globalThis.localStorage}catch{return null}};
export function readDeviceNutrition(userId,storage=defaultStorage()){
 if(!userId||!storage)return empty();
 try{
  const raw=JSON.parse(storage.getItem(key(userId))||'null');
  return Object.fromEntries(['entries','foods'].map(bucket=>[bucket,
   (Array.isArray(raw?.[bucket])?raw[bucket]:[]).filter(row=>row?.id&&row.user_id===userId&&isDeviceNutrition(row))]));
 }catch{return empty()}
}
// Single synchronous commit: a failed storage write must not be reported as saved.
// Do not silently replace a damaged diary with an empty one.
export function saveDeviceNutrition(userId,changes,storage=defaultStorage()){
 if(!userId||!storage)throw Error('Device nutrition storage is unavailable.');
 const existing=storage.getItem(key(userId));
 const state=existing?JSON.parse(existing):empty();
 if(!Array.isArray(state?.entries)||!Array.isArray(state?.foods))throw Error('Device nutrition history needs recovery before saving.');
 for(const {bucket,row} of changes){
  if(!['entries','foods'].includes(bucket)||!row?.id||row.user_id!==userId||!isDeviceNutrition(row))
   throw Error('Invalid device nutrition record.');
  state[bucket]=[row,...state[bucket].filter(item=>item.id!==row.id)];
 }
 storage.setItem(key(userId),JSON.stringify(state));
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
