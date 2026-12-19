import {pendingWorkoutSet} from './workoutSetActions.js'
export function canSwapWorkoutExercise(item){
 if(!item)return false
 if(item.setProgress?.length)return item.setProgress.some(pendingWorkoutSet)
 return !item.done&&!String(item.result||'').trim()
}
export function swapWorkoutExercise(items,index,name,id){
 const item=items[index],clean=String(name||'').trim()
 if(!canSwapWorkoutExercise(item)||!clean||clean.toLowerCase()===String(item.name||'').trim().toLowerCase()||!id||items.some(x=>x.id===id))return null
 const sets=item.setProgress||[],recorded=sets.filter(set=>!pendingWorkoutSet(set)),pending=sets.filter(pendingWorkoutSet)
 // Completed/skipped rows keep their original movement identity and values.
 const {supersetGroupId,...original}=item
 const replacement={
  id,name:clean,done:false,result:'',load:'',swapped_from:item.name,
  ...(item.rest_seconds!=null?{rest_seconds:item.rest_seconds}:{}),
  ...(item.group?{group:item.group}:{}),
  ...(supersetGroupId?{supersetGroupId}:{}),
  prescription:pending.length?(pending.every(set=>set.reps!=null&&set.reps===pending[0].reps)&&!pending.some(set=>set.drop_set)?pending.length+'x'+pending[0].reps:pending.length+' sets'):item.prescription||'',
  setProgress:pending.map((set,i)=>({
   set:i+1,reps:set.reps??null,label:set.drop_set?'Drop '+set.drop_stage+' · AMRAP':set.reps!=null?set.reps+' reps':'Complete',
   done:false,skipped:false,weight:'',actual_reps:'',
   ...(set.extra?{extra:true}:{}),
   ...(set.drop_set?{drop_set:true,drop_stage:set.drop_stage,drop_set_group:set.drop_set_group}:{}),
  }))
 }
 const retained=recorded.length>0
 const next=retained?[{...original,done:true,setProgress:recorded},replacement]:[replacement]
 return {items:[...items.slice(0,index),...next,...items.slice(index+1)],replacementIndex:index+(retained?1:0),retained}
}
