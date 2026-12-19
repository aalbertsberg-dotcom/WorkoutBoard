// OCR is only a transcription suggestion. These pure helpers do not persist or start anything.
export const WOD_FORMATS=['AMRAP','EMOM','For time','Strength','Intervals','Other']
export const emptyWod=()=>({title:'',format:'Other',minutes:'',steps:''})
const clean=value=>String(value??'').trim()
export function draftFromBoardText(text,title=''){
 const lines=String(text??'').replace(/\r/g,'').split('\n').map(s=>s.trim()).filter(Boolean)
 const first=lines[0]||''
 const format=/\bamrap\b/i.test(first)?'AMRAP':/\bemom\b/i.test(first)?'EMOM':/\bfor time\b/i.test(first)?'For time':/\bintervals?\b/i.test(first)?'Intervals':/\bstrength\b/i.test(first)?'Strength':'Other'
 const duration=first.match(/\b(\d{1,3})\s*(?:min(?:ute)?s?|[- ]minute)\b/i)
 const minutes=duration&&Number(duration[1])<=240&&Number(duration[1])>=1?duration[1]:''
 return {title:clean(title)||'Whiteboard workout',format,minutes,steps:lines.join('\n')}
}
export function validateWod(draft){
 if(typeof draft?.title!=='string'||(!Array.isArray(draft.steps)&&typeof draft.steps!=='string')||(Array.isArray(draft.steps)&&draft.steps.some(step=>typeof step!=='string')))return {error:'Enter readable workout instructions and a name.'}
 const title=clean(draft?.title),format=draft?.format,minutes=clean(draft?.minutes),steps=Array.isArray(draft?.steps)?draft.steps.map(clean).filter(Boolean):String(draft?.steps??'').split(/\r?\n/).map(clean).filter(Boolean)
 if(!title||title.length>100)return {error:'Enter a workout name (1–100 characters).'}
 if(!WOD_FORMATS.includes(format))return {error:'Choose a workout format.'}
 if(minutes&&(!/^\d+$/.test(minutes)||Number(minutes)<1||Number(minutes)>240))return {error:'Duration must be a whole number from 1 to 240 minutes, or blank.'}
 if(!steps.length||steps.length>40||steps.some(s=>s.length>200)||steps.join('\n').length>6000)return {error:'Enter 1–40 readable instructions, at most 200 characters per line and 6,000 total.'}
 return {value:{title,format,minutes:minutes?Number(minutes):null,steps}}
}
export function standaloneReviewedWod(input){
 const checked=validateWod(input)
 if(!checked.value)throw Error(checked.error)
 const w=checked.value
 return {version:2,type:'flexible',standalone:true,started_explicitly:true,quick_cardio:false,quick_cardio_kind:null,
  source:'Whiteboard workout',library_workout_id:'reviewed-whiteboard',library_workout_source:'Reviewed user workout',
  library_workout_steps:w.steps,library_workout_alternatives:[],notes:w.steps.join('\n'),exercises:[],
  conditioningEnabled:true,conditioning_prescribed:true,library_timer:{started_at:null,elapsed_seconds:0},
  metcon:{name:w.title,format:w.format,activity:w.title,duration:w.minutes?w.minutes+' min':'',workTime:'',restTime:'',interval:'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:'Modified',intensity:'Moderate'},
  sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:''}
}
