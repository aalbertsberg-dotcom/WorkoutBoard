import {completionCounts} from './completionReview.js'
export const DIFFICULTIES=['Easy','About right','Hard','Too heavy']
export const GUIDANCE_DEFAULTS=Object.freeze({feedback:true,progression:false,programs:false,exercises:false})
export function guidancePreferences(raw){return Object.fromEntries(Object.entries(GUIDANCE_DEFAULTS).map(([key,value])=>[key,typeof raw?.[key]==='boolean'?raw[key]:value]))}
export const guidanceKey=(owner)=>'workset:guidance:v1:'+owner
export const ratingKey=(owner)=>'workset:workout-feelings:v1:'+owner
export function validRatings(raw){return Object.fromEntries(Object.entries(raw||{}).filter(([id,r])=>id&&DIFFICULTIES.includes(r?.feeling)&&typeof r?.recordedAt==='string').map(([id,r])=>[id,{feeling:r.feeling,recordedAt:r.recordedAt}]))}
export function workoutFeelSummary(rows,ratings,owner){
 const unique=new Map((rows||[]).filter(r=>r?.id&&r.user_id===owner&&r.completed_at&&!r.__legacy).map(r=>[r.id,r]))
 const counts=Object.fromEntries(DIFFICULTIES.map(f=>[f,0]))
 for(const id of unique.keys()){const f=ratings?.[id]?.feeling;if(DIFFICULTIES.includes(f))counts[f]++}
 return {counts,total:Object.values(counts).reduce((a,b)=>a+b,0)}
}
const nameKey=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ')
export function progressionSuggestions(rows,ratings,owner){
 const sessions=[...new Map((rows||[]).filter(r=>r?.id&&r.user_id===owner&&r.completed_at&&!r.__legacy).map(r=>[r.id,r])).values()].sort((a,b)=>String(b.completed_at).localeCompare(String(a.completed_at)))
 const groups=new Map()
 for(const session of sessions){
  const w=session.workout||{}
  if(w.recovered_summary||w.mobility||w.quick_cardio)continue
  const counts=completionCounts(w)
  // No inference from skipped, incomplete, recovered or unrecorded sets.
  const seen=new Set()
  for(const row of counts.rows){
   const key=nameKey(row.name)
   if(seen.has(key)||row.distance)continue
   seen.add(key)
   if(!groups.has(key))groups.set(key,[])
   // Retain incomplete recent sessions as blockers instead of cherry-picking older successes.
   const comparable=Boolean(row.best&&!row.skipped&&!row.unfinished&&!row.recovered)
   groups.get(key).push({name:row.name,id:session.id,feeling:ratings?.[session.id]?.feeling,weight:row.best?.weight,reps:row.best?.reps,comparable})
  }
 }
 return [...groups.values()].map(group=>{
  const recent=group.slice(0,3),last=recent[0]
  if(recent.length!==3||!recent.every(x=>x.comparable&&(x.feeling==='Easy'||x.feeling==='About right'))||!recent.every(x=>x.weight===last.weight&&x.reps===last.reps))return null
  return {name:last.name,weight:last.weight,reps:last.reps,historyId:last.id}
 }).filter(Boolean).slice(0,3)
}
export function recommendPrograms(catalog,tracking,goals,owner){
 const tracks=(tracking||[]).filter(t=>t.user_id===owner)
 const blocked=new Set(tracks.filter(t=>['tracking','paused'].includes(t.status)).map(t=>t.program_key))
 const recent=tracks.filter(t=>t.status==='completed').sort((a,b)=>String(b.completed_at||'').localeCompare(String(a.completed_at||'')))[0]
 const prior=(catalog||[]).find(p=>p.key===recent?.program_key)
 const goalTypes=new Set((goals||[]).filter(g=>g.user_id===owner&&g.status==='active').map(g=>g.goal_type))
 return (catalog||[]).filter(p=>p.getWeek&&p.transcriptionStatus==='full'&&!blocked.has(p.key)).map(p=>{
  const cat=String(p.category||'').toLowerCase()
  const reasons=[]
  if(goalTypes.has('Strength')&&/strength|powerbuilding|powerlifting/.test(cat))reasons.push('Matches your strength goal')
  if(goalTypes.has('Conditioning')&&/conditioning|endurance|cardio|hybrid/.test(cat))reasons.push('Matches your conditioning goal')
  if(prior&&p.category===prior.category)reasons.push('Similar focus to '+prior.name)
  return {program:p,reasons,score:reasons.length*2+(p.key!==prior?.key?1:0)+(reasons.some(r=>r.startsWith('Matches your'))?1:0)}
 }).filter(x=>x.reasons.length).sort((a,b)=>b.score-a.score||a.program.name.localeCompare(b.program.name)).slice(0,3)
}
const ace='https://www.acefitness.org/resources/everyone/exercise-library/'
const guides={
 squat:{title:'Barbell back squat',path:'11/back-squat/',cues:['Set the rack safeties and brace before unracking.','Keep your feet planted and control the descent.','Use a comfortable range of motion and stand under control.']},
 bench:{title:'Barbell bench press',path:'5/chest-press/',cues:['Use a spotter or correctly positioned safeties.','Plant your feet and keep your upper back supported.','Lower under control and press without bouncing.']},
 deadlift:{title:'Barbell deadlift',path:'6/deadlift/',cues:['Set up close to the bar and brace before lifting.','Keep the load close and extend hips and knees together.','Lower with control; reset if your position changes.']},
 row:{title:'Barbell bent-over row',path:'12/bent-over-row/',cues:['Hinge at the hips and maintain a stable torso.','Pull without jerking or swinging.','Control the return.']}
}
export function exerciseGuide(name){
 const n=nameKey(name)
 const key=['squat','back squat','barbell squat','barbell back squat'].includes(n)?'squat':['bench','bench press','barbell bench press','flat barbell bench press'].includes(n)?'bench':['deadlift','barbell deadlift','conventional deadlift'].includes(n)?'deadlift':['barbell row','bent-over row','bent over row','barbell bent-over row'].includes(n)?'row':null
 return key?{...guides[key],url:ace+guides[key].path}:null
}
