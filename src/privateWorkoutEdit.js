import {validateWod} from './reviewedWod.js'
export const privateWorkoutFields='id,user_id,title,format,minutes,steps,status,created_at,reviewed_at'
export function canEditPrivateWorkout(row,owner){
 return Boolean(owner&&row?.id&&row.user_id===owner&&row.status==='private'&&typeof row.title==='string'&&typeof row.format==='string'&&Array.isArray(row.steps)&&row.steps.every(step=>typeof step==='string'))
}
export async function updatePrivateWorkout(client,{row,owner,draft,reviewed}){
 if(!canEditPrivateWorkout(row,owner)||reviewed!==true)throw Error('Review your own private workout before saving.')
 const checked=validateWod(draft)
 if(!checked.value)throw Error(checked.error||'Correct the workout first.')
 const value=checked.value
 const {data,error}=await client.rpc('workset_update_private_workout',{
  p_id:row.id,p_original_title:row.title,p_original_format:row.format,p_original_minutes:row.minutes??null,p_original_steps:row.steps,
  p_title:value.title,p_format:value.format,p_minutes:value.minutes,p_steps:value.steps
 }).maybeSingle()
 if(error||!data||data.id!==row.id||data.user_id!==owner||data.status!=='private'||
  data.title!==value.title||data.format!==value.format||data.minutes!==value.minutes||
  JSON.stringify(data.steps)!==JSON.stringify(value.steps)||
  data.created_at!==row.created_at||data.reviewed_at!==row.reviewed_at)
  throw Error('Workout update not confirmed. Reopen your saved workout to check for changes, then try again.')
 return data
}
