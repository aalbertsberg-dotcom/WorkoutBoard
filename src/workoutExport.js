import {completionCounts} from './completionReview.js'
import {effectiveCardioDurationSeconds,workoutDistancePresentation} from './trackingRules.js'

// An intentionally narrow, portable document. Never include account IDs,
// auth metadata, GPS coordinates, private notes or another athlete's records.
export function buildWorkoutExport(row){
 if(!row||typeof row!=='object')throw Error('No completed workout selected.')
 const w=row.workout||{},counts=completionCounts(w),recovered=w.recovered_summary
 const positive=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):null
 const actualTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():null
 const duration=positive(w.mobility?.duration_seconds)||positive(effectiveCardioDurationSeconds(w))
 const distance=workoutDistancePresentation(w)
 const exerciseRows=counts.rows.map(ex=>({
   name:ex.name,completed_sets:ex.completed,skipped_sets:ex.skipped,unfinished_sets:ex.unfinished,
   distance_exercise:Boolean(ex.distance),
   volume_lb:ex.volume,details_available:!ex.recovered&&Array.isArray(ex.allSets)&&ex.allSets.length>0,
   sets:(ex.allSets||[]).map(set=>({label:set.label,status:set.status,
      weight_lb:set.status==='Completed'&&!ex.distance?positive(set.weight):null,
      reps:set.status==='Completed'&&!ex.distance?positive(set.reps):null,drop_set:Boolean(set.drop)}))
 }))
 return {format:'WorkSet Workout',version:1,title:String(row.title||'Workout'),
   program:row.program?String(row.program):null,
   session_date:row.session_date||row.sessionDate||null,
   completed_at:recovered?.completion_time_known===false?null:actualTime(row.completed_at||row.completedAt),
   activity:w.mobility?'mobility':w.quick_cardio?String(w.outdoor?.kind||w.quick_cardio_kind||'cardio'):'strength',
   duration_seconds:duration,distance_meters:positive(distance.meters),distance_estimated:Boolean(distance.estimated),
   completed_sets:counts.sets,total_volume_lb:positive(row.total_volume??row.volume),
   exact_set_details_available:recovered?.exact_set_details_available!==false,
   exercises:exerciseRows}
}
const csvCell=value=>{
 let text=String(value??'')
 // Protect against spreadsheet formula execution from user-entered names.
 if(/^[\s]*[=+@-]/.test(text))text="'"+text
 return '"'+text.replace(/"/g,'""')+'"'
}
export function workoutExportCsv(doc){
 const head=['workout','program','date','completed_at','activity','duration_seconds','distance_meters','distance_estimated','total_volume_lb','exercise','set','status','weight_lb','reps','drop_set','exercise_completed_sets','exercise_volume_lb','details_available']
 const common=[doc.title,doc.program,doc.session_date,doc.completed_at,doc.activity,doc.duration_seconds,doc.distance_meters,doc.distance_estimated,doc.total_volume_lb]
 const rows=doc.exercises.flatMap(e=>e.sets.length?e.sets.map(s=>[...common,e.name,s.label,s.status,s.weight_lb,s.reps,s.drop_set,e.completed_sets,e.volume_lb,e.details_available]):[[...common,e.name,null,e.details_available?'No recorded sets':'Set details unavailable',null,null,null,e.completed_sets,e.volume_lb,e.details_available]])
 return [head,...(rows.length?rows:[common])].map(row=>row.map(csvCell).join(',')).join('\r\n')
}
export function workoutExportText(doc){
 const lines=[doc.title,doc.program,doc.session_date,doc.duration_seconds?Math.round(doc.duration_seconds/60)+' min':null,doc.total_volume_lb?doc.total_volume_lb+' lb total volume':null].filter(Boolean)
 for(const e of doc.exercises){
  lines.push('',e.name)
  for(const s of e.sets)if(s.status==='Completed')lines.push([s.label,s.weight_lb!==null?s.weight_lb+' lb':null,s.reps!==null?s.reps+' reps':null].filter(Boolean).join(' · '))
  if(!e.sets.length)lines.push(e.details_available?'No completed sets':doc.exact_set_details_available===false?e.completed_sets+' recorded sets · individual details unavailable':'No individual sets recorded')
 }
 return lines.join('\n')
}
export const workoutExportFilename=(doc,extension)=>'WorkSet-workout-'+(String(doc.session_date||doc.completed_at||'export').slice(0,10).replace(/[^0-9a-z-]/gi,'')||'export')+'.'+extension

// WHOOP Coach accepts natural-language workout information where its AI import is available.
// This is plain text for manual paste, not an official WHOOP API or file format.
export function workoutExportWhoop(doc){
 if(doc.activity!=='strength'||doc.exact_set_details_available===false)return ''
 const clean=name=>String(name||'Exercise').replace(/\s+/g,' ').trim()
 const groups=[]
 for(const exercise of doc.exercises){
  if(exercise.distance_exercise||!exercise.details_available)continue
  const sets=exercise.sets.filter(s=>s.status==='Completed'&&Number.isInteger(s.reps)&&s.reps>0)
  if(!sets.length)continue
  // Classic supplemental and joker sets use the main movement, not separate exercise names.
  const main=doc.exercises[0]?.name
  const name=/^(Back-off sets|Joker sets)$/.test(exercise.name)&&main?clean(main)+' ('+exercise.name+')':clean(exercise.name)
  groups.push(name+':\n'+sets.map((s,i)=>'  Set '+(i+1)+': '+s.reps+' reps'+(s.weight_lb!==null?' at '+s.weight_lb+' lb':' (load not recorded)')+(s.drop_set?' (drop set)':'')).join('\n'))
 }
 if(!groups.length)return ''
 return ['Completed strength workout',doc.session_date?'Date: '+doc.session_date:null,'Weights are in pounds (lb). Do not infer unrecorded loads or sets.',...groups].filter(Boolean).join('\n\n')
}
