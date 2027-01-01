// OCR is only a transcription suggestion. These pure helpers do not persist or start anything.
export const WOD_FORMATS=['AMRAP','EMOM','For time','Strength','Intervals','Other']
export const emptyWod=()=>({title:'',format:'Other',minutes:'',steps:''})
const clean=value=>String(value??'').trim()
// Normalize only for metadata detection; never silently repair repetitions,
// weights, names or uncertain characters in the actual transcription.
const metadataLine=line=>line.normalize('NFKC').replace(/[–—−]/g,'-').replace(/[’′]/g,"'").replace(/\s+/g,' ').trim()
const minuteUnit="(?:min(?:ute)?s?\\.?\\b|'(?=\\s|$))"
const numberMinutes=String.raw`(?<![\d.,])(\d{1,3})\s*-?\s*${minuteUnit}`
const headerFormats=line=>{
 const found=[]
 if(/\ba\s*m\s*r\s*a\s*p\b/i.test(line)||/\bas many rounds (?:and reps )?as possible\b/i.test(line))found.push('AMRAP')
 if(/\be\s*m\s*o\s*m\b|\be\d{1,2}mom\b|\bevery\s+\d{1,2}\s*-?\s*min(?:ute)?s?\b/i.test(line))found.push('EMOM')
 if(/\b(?:for time|rounds for time|rft)\b/i.test(line))found.push('For time')
 if(/\bintervals?\b/i.test(line))found.push('Intervals')
 if(/^(?:wod\s*[:\-]\s*)?strength(?:\s*[:\-]|$|\s+work\b)/i.test(line))found.push('Strength')
 return found
}
function boardMetadata(lines){
 // Headers can follow a date or title. Scan only the initial six nonempty
 // lines for format; explicit later time caps may still be recognized.
 const normalized=lines.map(metadataLine),headers=normalized.slice(0,6)
 const formats=new Set(headers.flatMap(headerFormats))
 const format=formats.size===1?[...formats][0]:'Other'
 const caps=new Set(),duration=new Set()
 const repeated=normalized.some(line=>/\b(?:\d{1,2}\s*(?:x|×)\s*\d{1,3}\s*-?\s*min|\d{1,2}\s*rounds?\s*(?:of|:)\s*\d{1,3}\s*-?\s*min|(?:rest|recover)\s+\d{1,3}\s*-?\s*min|each\s+round)\b/i.test(line))
 const add=(set,n)=>{const v=Number(n);if(Number.isInteger(v)&&v>=1&&v<=240)set.add(v)}
 for(let i=0;i<normalized.length;i++){
  const line=normalized[i]
  // An explicit overall time cap/total is safe even if work and rest intervals exist.
  const cap=line.match(new RegExp(String.raw`\b(?:time\s*cap|cap|total(?:\s+time|\s+duration)?)\s*[:=-]?\s*${numberMinutes}`,'i'))
  if(cap)add(caps,cap[1])
  const capClock=line.match(/\b(?:time\s*cap|cap|total(?:\s+time|\s+duration)?)\s*[:=-]?\s*(\d{1,3}):00\b/i)
  if(capClock)add(caps,capClock[1])
  const reverseCap=line.match(new RegExp(String.raw`\b${numberMinutes}\s+(?:time\s*cap|cap|total)\b`,'i'))
  if(reverseCap)add(caps,reverseCap[1])
  // "Every 2 min for 20 min" gives a stated total, not the 2-minute interval.
  const every=line.match(new RegExp(String.raw`\bevery\s+\d{1,2}\s*-?\s*min(?:ute)?s?\s+for\s+${numberMinutes}`,'i'))
  if(every)add(caps,every[1])
  if(i>=6||format==='Other'||formats.size!==1||repeated)continue
  const label=format==='AMRAP'?'a\\s*m\\s*r\\s*a\\s*p':format==='EMOM'?'e\\s*m\\s*o\\s*m':null
  if(!label||headerFormats(line).length!==1)continue
  // Only a direct format/duration pair, not distances, reps, or a bare number.
  const before=line.match(new RegExp(String.raw`(?:^|[\s:])${numberMinutes}\s*[-:]?\s*${label}\b`,'i'))
  const after=line.match(new RegExp(String.raw`\b${label}\s*[:=-]?\s*${numberMinutes}`,'i'))
  const clock=line.match(new RegExp(String.raw`\b${label}\s*[:=-]?\s*(\d{1,3}):00\b`,'i'))
  if(before)add(duration,before[1]);if(after)add(duration,after[1]);if(clock)add(duration,clock[1])
 }
 const possible=caps.size?caps:duration
 const minutes=formats.size<=1&&possible.size===1?String([...possible][0]):''
 return {format,minutes}
}
export function draftFromBoardText(text,title=''){
 const lines=String(text??'').replace(/\r\n?/g,'\n').split('\n').map(s=>s.trim()).filter(Boolean)
 return {title:clean(title)||'Whiteboard workout',...boardMetadata(lines),steps:lines.join('\n')}
}
// Explicitly applied OCR replaces only instructions. Supply a neutral title when
// none exists; never copy uncertain scan metadata over the user's choices.
export function applyBoardTranscription(draft,suggestion){
 return {...draft,title:clean(draft.title)?draft.title:'Whiteboard workout',steps:suggestion.steps}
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
