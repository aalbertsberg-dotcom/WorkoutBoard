import {deviceNutritionDailyPending,acknowledgeDeviceNutritionDay,localDeviceNutritionId} from './deviceNutrition.js';
import {readOfflineState,writeOfflineState,isOnline} from './offline.js';
const CACHE='nutrition-device-daily-v1';
const fields=['calories','protein_g','carbs_g','fat_g'];
const inFlight=new Map();
export function otherDeviceNutritionRows(userId,rows=[]){
 const deviceId=localDeviceNutritionId(userId);
 return rows.filter(row=>row?.user_id===userId&&row.device_id&&row.device_id!==deviceId&&
  /^\d{4}-\d{2}-\d{2}$/.test(row.entry_date||'')&&Number(row.entry_count)>0&&
  fields.every(field=>row[field]!==null&&row[field]!==undefined&&Number.isFinite(Number(row[field]))&&Number(row[field])>=0));
}
export function cachedOtherDeviceNutrition(userId){
 return otherDeviceNutritionRows(userId,readOfflineState(userId,CACHE,[]));
}
export function syncDeviceNutrition(client,userId,{canWrite=()=>true}={}){
 if(!userId||!client||!isOnline()||!canWrite())return Promise.resolve({remote:cachedOtherDeviceNutrition(userId),offline:true});
 if(inFlight.has(userId))return inFlight.get(userId);
 const run=(async()=>{
  let error=null;
  try{
   for(const payload of deviceNutritionDailyPending(userId)){
    if(!canWrite())return {remote:cachedOtherDeviceNutrition(userId),cancelled:true};
    const response=await client.rpc('workset_sync_device_nutrition',payload);
    if(response.error||response.data!==true){error=response.error||Error('Daily summary changed; local nutrition remains saved.');break}
    if(!canWrite())return {remote:cachedOtherDeviceNutrition(userId),cancelled:true};
    acknowledgeDeviceNutritionDay(userId,payload.p_device_id,payload.p_entry_date,payload.p_revision);
   }
  }catch(e){error=e}
  try{
   const rows=[];
   for(let offset=0;offset<100000;offset+=500){
    if(!canWrite())return {remote:cachedOtherDeviceNutrition(userId),cancelled:true};
    const response=await client.from('nutrition_device_daily').select('user_id,device_id,entry_date,revision,entry_count,food_ids,calories,protein_g,carbs_g,fat_g')
      .eq('user_id',userId).order('entry_date',{ascending:false}).order('device_id').range(offset,offset+499);
    if(response.error)throw response.error;
    if(!Array.isArray(response.data))throw Error('Invalid daily nutrition response.');
    rows.push(...response.data.filter(row=>row.user_id===userId));
    if(response.data.length<500)break;
    if(offset+500>=100000)throw Error('Daily nutrition history is too large.');
   }
   if(!canWrite())return {remote:cachedOtherDeviceNutrition(userId),cancelled:true};
   writeOfflineState(userId,CACHE,rows);
   return {remote:otherDeviceNutritionRows(userId,rows),error};
  }catch(e){return {remote:cachedOtherDeviceNutrition(userId),error:error||e}}
 })();
 inFlight.set(userId,run);
 run.finally(()=>{if(inFlight.get(userId)===run)inFlight.delete(userId)}).catch(()=>{});
 return run;
}
