import {exerciseFeedback} from './exerciseFeedback.js'
import {exerciseSetWeight,exerciseSetReps,isDistanceExercise} from './workoutMetrics.js'
export function completionExerciseRows(workout={}){
 // A screenshot recovery has verified aggregate results, not fabricated sets.
 const recovery=workout.recovered_summary
 if(recovery?.exact_set_details_available===false&&Array.isArray(recovery.exercises)){
  return recovery.exercises.map(ex=>({
   name:String(ex.name||'Exercise'),completed:Math.max(0,Math.floor(Number(ex.completed_sets)||0)),
   skipped:0,unfinished:0,volume:Math.max(0,Number(ex.volume)||0),
   best:Number(ex.heaviest?.weight)>0&&Number(ex.heaviest?.reps)>0?{weight:Number(ex.heaviest.weight),reps:Number(ex.heaviest.reps)}:null,
   sets:[],allSets:[],logged:true,recovered:true
  }))
 }
 const rows=[]
 const summarize=(name,sets,weight,reps,distance=false,feedback={})=>{
  const complete=sets.filter(s=>s.done!==false&&!s.skipped)
  const completed=complete.length,skipped=sets.filter(s=>s.skipped).length
  const unfinished=sets.length-completed-skipped
  const allSets=sets.map((s,i)=>({weight:weight(s),reps:reps(s),drop:Boolean(s.drop_set),label:s.drop_set?'Drop '+(s.drop_stage||i+1):'Set '+(i+1),status:s.skipped?'Skipped':s.done===false?'Not completed':'Completed'}))
  const logged=allSets.filter(s=>s.status==='Completed')
  const volume=distance?0:logged.reduce((n,s)=>n+s.weight*s.reps,0)
  const best=distance?null:logged.filter(s=>!s.drop&&s.weight>0&&s.reps>0).reduce((b,s)=>!b||s.weight>b.weight||(s.weight===b.weight&&s.reps>b.reps)?s:b,null)
  return {name,completed,skipped,unfinished,volume,best,distance,sets:logged,allSets,...exerciseFeedback(feedback)}
 }
 if(workout.main?.length)rows.push(summarize(workout.lift||'Main lift',workout.main,s=>Number(s.weight)||0,s=>Number(s.actualReps??s.actual_reps)||0,false,workout.main_feedback))
 if(workout.backoffSets?.length)rows.push(summarize('Back-off sets',workout.backoffSets,s=>Number(s.weight??workout.backoffWeight)||0,s=>Number(s.actualReps??s.reps)||0,false,workout.backoff_feedback))
 if(workout.jokerSets?.length)rows.push(summarize('Joker sets',workout.jokerSets,s=>Number(s.weight)||0,s=>Number(s.reps)||0,false,workout.joker_feedback))
 for(const ex of [...(workout.exercises||[]),...(workout.assistance||[])]){
  if(workout.mobility)continue
  const name=ex.name||ex.title||'Exercise'
  if(ex.setProgress?.length)rows.push(summarize(name,ex.setProgress.map(s=>({...s,done:s.done===true})),s=>exerciseSetWeight(ex,s),s=>exerciseSetReps(ex,s),isDistanceExercise(name),ex))
  else rows.push({name,completed:0,skipped:0,unfinished:0,volume:0,best:null,sets:[],result:ex.result||ex.prescription||'',logged:Boolean(ex.done||String(ex.result||'').trim()),...exerciseFeedback(ex)})
 }
 return rows
}
export function completionCounts(workout={}){
 const rows=completionExerciseRows(workout)
 return {rows,exercises:rows.filter(r=>r.completed||r.logged).length,sets:rows.reduce((n,r)=>n+r.completed,0),skipped:rows.reduce((n,r)=>n+r.skipped,0),unfinished:rows.reduce((n,r)=>n+r.unfinished,0)}
}
