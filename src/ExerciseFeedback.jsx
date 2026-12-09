import {exerciseFeedback} from './exerciseFeedback.js'
import './exerciseFeedback.css'
export default function ExerciseFeedback({value,onChange,name='Exercise',disabled=false}){
 const feedback=exerciseFeedback(value)
 const summary=[feedback.exercise_note.trim()?'Note added':null,feedback.exercise_rpe?'RPE '+feedback.exercise_rpe+'/10':null].filter(Boolean).join(' · ')
 return <details className="exercise-feedback" onClick={e=>e.stopPropagation()}>
  <summary><span>Notes & RPE (1–10)</span><small>{summary||'Not rated'}</small></summary>
  <label>Notes for {name}<textarea value={feedback.exercise_note} maxLength={2000} rows={2} disabled={disabled} placeholder="e.g. Last set: all reps dead-stop" onChange={e=>onChange({exercise_note:e.target.value})}/></label>
  <label>{name} RPE (1–10)<select aria-label={name+' RPE (1–10)'} value={feedback.exercise_rpe??''} disabled={disabled} onChange={e=>onChange({exercise_rpe:e.target.value===''?null:Number(e.target.value)})}><option value="">Not rated</option>{Array.from({length:10},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}{n===1?' – very easy':n===10?' – maximum effort':''}</option>)}</select></label>
  <small>Personal training observations. Does not change your program or training max.</small>
 </details>
}
