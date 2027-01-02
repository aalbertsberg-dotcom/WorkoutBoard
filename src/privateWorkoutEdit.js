import {validateWod} from './reviewedWod.js'
export const privateWorkoutFields='id,user_id,title,format,minutes,steps,status,created_at,reviewed_at'
export function canEditPrivateWorkout(row,owner){
 return Boolean(owner&&row?.id&&row.user_id===owner&&row.status==='private'&&typeof row.title==='string'&&typeof row.format==='string'&&Array.isArray(row.steps)&&row.steps.every(step=>typeof step==='string'))
}
// PostgREST's equality filter for text[] uses a PostgreSQL array literal.
// Quote every entry, including punctuation, backslashes, commas and "NULL".
export const workoutStepsFilter=steps=>'{'+steps.map(step=>'"'+step.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'"').join(',')+'}'
export async function updatePrivateWorkout(client,{row,owner,draft,reviewed}){
 if(!canEditPrivateWorkout(row,owner)||reviewed!==true)throw Error('Review your own private workout before saving.')
 const checked=validateWod(draft)
 if(!checked.value)throw Error(checked.error||'Correct the workout first.')
 const value=checked.value
 let query=client.from('workset_wod_templates').update(value)
  .eq('id',row.id).eq('user_id',owner).eq('status','private')
  .eq('title',row.title).eq('format',row.format).eq('steps',workoutStepsFilter(row.steps))
 query=row.minutes==null?query.is('minutes',null):query.eq('minutes',row.minutes)
 const {data,error}=await query.select(privateWorkoutFields).maybeSingle()
 if(error||!data||data.id!==row.id||data.user_id!==owner||data.status!=='private'||
  data.title!==value.title||data.format!==value.format||data.minutes!==value.minutes||
  JSON.stringify(data.steps)!==JSON.stringify(value.steps)||
  data.created_at!==row.created_at||data.reviewed_at!==row.reviewed_at)
  throw Error('Workout update not confirmed. Reopen your saved workout to check for changes, then try again.')
 return data
}
