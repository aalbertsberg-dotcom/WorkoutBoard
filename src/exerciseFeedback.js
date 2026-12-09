// User observations are separate from programmed cues and progression.
export function exerciseFeedback(value={}){
 const raw=value?.exercise_rpe
 const rpe=raw==null||raw===''?null:Number(raw)
 return {exercise_note:typeof value?.exercise_note==='string'?value.exercise_note.slice(0,2000):'',exercise_rpe:Number.isInteger(rpe)&&rpe>=1&&rpe<=10?rpe:null}
}
export const exerciseAccent=index=>Number(index)%2===0?'exercise-accent-a':'exercise-accent-b'
// Strip new personal observations from shared session results, even when
// nested in a template. Existing program cue/note and session data unchanged.
export function withoutExerciseFeedback(value){
 if(Array.isArray(value))return value.map(withoutExerciseFeedback)
 if(!value||typeof value!=='object')return value
 return Object.fromEntries(Object.entries(value).filter(([key])=>!['exercise_note','exercise_rpe','main_feedback','backoff_feedback','joker_feedback'].includes(key)).map(([key,item])=>[key,withoutExerciseFeedback(item)]))
}
