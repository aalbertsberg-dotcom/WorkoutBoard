// Optional deterministic programming, never modifies training maxes or current programs.
export const EQUIPMENT=['Bodyweight','Barbell','Squat rack','Bench','Dumbbells','Kettlebells','Resistance bands','Pull-up bar','Cable machine','Exercise machines']
export const GOALS=['Strength','Muscle growth','Strength & muscle','General fitness','Muscular endurance','Conditioning']
const aliases={
 bodyweight:'Bodyweight',barbell:'Barbell',barbells:'Barbell',rack:'Squat rack','squat rack':'Squat rack','power rack':'Squat rack',bench:'Bench','flat bench':'Bench','adjustable bench':'Bench',dumbbell:'Dumbbells',dumbbells:'Dumbbells',db:'Dumbbells',kettlebell:'Kettlebells',kettlebells:'Kettlebells',bands:'Resistance bands','resistance bands':'Resistance bands','pull up bar':'Pull-up bar','pull-up bar':'Pull-up bar',cable:'Cable machine','cable machine':'Cable machine',machines:'Exercise machines','exercise machines':'Exercise machines'
}
export function profileEquipment(raw){
 return [...new Set(['Bodyweight',...(Array.isArray(raw)?raw:[]).map(x=>aliases[String(x).trim().toLowerCase()]).filter(Boolean)])]
}
// Machine exercises require their particular machine to be selected/verified;
// generic "machines" does not imply a leg press or any specific apparatus.
const movement=(name,requires,maxLift=null)=>({name,requires,maxLift})
export const MOVEMENTS={
 squat:[movement('Squat',['Barbell','Squat rack'],'Squat'),movement('Goblet Squat',['Dumbbells']),movement('Kettlebell Goblet Squat',['Kettlebells']),movement('Bodyweight Squat',['Bodyweight'])],
 hinge:[movement('Deadlift',['Barbell'],'Deadlift'),movement('Dumbbell Romanian Deadlift',['Dumbbells']),movement('Kettlebell Deadlift',['Kettlebells']),movement('Glute Bridge',['Bodyweight'])],
 push:[movement('Bench',['Barbell','Bench','Squat rack'],'Bench'),movement('Dumbbell Bench Press',['Dumbbells','Bench']),movement('Dumbbell Floor Press',['Dumbbells']),movement('Cable Chest Press',['Cable machine']),movement('Push-up',['Bodyweight'])],
 pull:[movement('Barbell Row',['Barbell']),movement('One-Arm Dumbbell Row',['Dumbbells']),movement('Kettlebell Row',['Kettlebells']),movement('Cable Row',['Cable machine']),movement('Band Row',['Resistance bands']),movement('Pull-up',['Pull-up bar']),movement('Prone Y-T-W',['Bodyweight'])],
 overhead:[movement('Press',['Barbell','Squat rack'],'Press'),movement('Dumbbell Shoulder Press',['Dumbbells']),movement('Kettlebell Press',['Kettlebells']),movement('Pike Push-up',['Bodyweight'])],
 unilateral:[movement('Dumbbell Reverse Lunge',['Dumbbells']),movement('Reverse Lunge',['Bodyweight'])],
 core:[movement('Dead Bug',['Bodyweight']),movement('Bird Dog',['Bodyweight'])]
}
const GOAL_CONFIG={
 'Strength':[3,5,150],'Muscle growth':[3,10,90],'Strength & muscle':[3,8,120],'General fitness':[2,10,90],'Muscular endurance':[2,15,60],'Conditioning':[2,12,60]
}
const patterns={full:['squat','push','hinge','pull','core'],fullB:['hinge','overhead','unilateral','pull','core'],upper:['push','pull','overhead','core'],lower:['squat','hinge','unilateral','core']}
function schedule(days){
 if(days===1)return ['full']
 if(days===2)return ['full','fullB']
 if(days===3)return ['full','fullB','full']
 if(days===4)return ['upper','lower','upper','lower']
 if(days===5)return ['upper','lower','upper','lower','fullB']
 return ['upper','lower','upper','lower','upper','lower']
}
export function buildSmartProgram({weeks=4,days=3,minutes=45,goal='Strength & muscle',equipment=['Bodyweight'],maxes={}}={}){
 if(!Number.isInteger(weeks)||weeks<1||weeks>12||!Number.isInteger(days)||days<1||days>6||![20,35,45,60].includes(minutes)||!GOALS.includes(goal))throw Error('Choose valid program options.')
 const available=new Set(equipment.filter(x=>EQUIPMENT.includes(x)))
 if(!available.size)throw Error('Select available equipment.')
 // Bodyweight is explicit, rather than silently assigning absent equipment.
 const chosen=schedule(days),[baseSets,baseReps,rest]=GOAL_CONFIG[goal]
 const highFrequency=days>=5
 const sets=Math.min(baseSets,minutes===20||highFrequency?2:3)
 const cap=minutes===20?3:minutes===35?4:5
 const plan=Array.from({length:weeks},(_,wi)=>({week:wi+1,days:chosen.map((kind,di)=>{
  const movementGroups=(cap===3?(kind==='full'?['squat','push','pull']:kind==='fullB'?['hinge','overhead','pull']:patterns[kind]):patterns[kind]).slice(0,cap)
  const exercises=movementGroups.map(group=>{
   const options=MOVEMENTS[group].filter(x=>x.requires.every(e=>available.has(e)))
   if(!options.length)return null
   const m=options[0],max=Number(maxes[m.maxLift])
   // Only exact classic lifts with a recorded max; rounded DOWN, optional
   // conservative starter load, no new estimates or changes to maxes.
   const load=m.maxLift&&Number.isFinite(max)&&max>0?Math.floor(max*(goal==='Strength'?.55:.4)/5)*5:null
   const easyWeek=weeks>=4&&(wi+1)%4===0
   const n=easyWeek?Math.max(1,sets-1):sets
   const reps=group==='core'?8:baseReps
   const alternatives=options.slice(1).map(x=>x.name)
   return {name:m.name,prescription:n+'x'+reps,note:'Rest '+rest+' sec. '+(easyWeek?'Lighter recovery week. ':'Leave 2–3 reps in reserve. ')+(alternatives.length?'Alternatives: '+alternatives.join(', ')+'.':''),rest,rest_seconds:rest,requires:m.requires,alternatives,imported:{sets:n,reps:String(reps),pct:null,basis:null,maxLift:'',tm_offset:0,weight:load>0?load:null}}
  }).filter(Boolean)
  if(exercises.length<2)throw Error('Not enough compatible exercises. Select Bodyweight or more equipment.')
  return {title:'Day '+(di+1)+' · '+({full:'Full body A',fullB:'Full body B',upper:'Upper body',lower:'Lower body'}[kind]),exercises}
 })}))
 return {name:goal+' · '+(weeks===1&&days===1?'Single workout':weeks+' week'+(weeks===1?'':'s')),weeks:plan,goal,minutes,equipment:[...available],days}
}
export function standaloneSmartWorkout(day){
 if(!day?.exercises?.length)throw Error('Review a generated workout first.')
 return {version:2,type:'flexible',standalone:true,started_explicitly:true,quick_cardio:false,quick_cardio_kind:null,conditioningEnabled:false,conditioning_prescribed:false,
  source:'Smart Program Builder',notes:'Optional generated workout; choose comfortable loads and stop before failure.',
  exercises:day.exercises.map((e,i)=>({...e,id:'e'+(i+1),done:false,result:'',load:'',rest_seconds:e.rest,
   setProgress:Array.from({length:Number(e.imported.sets)},(_,j)=>({set:j+1,reps:Number(e.imported.reps),label:e.imported.reps,done:false,editable_reps:true,weight:e.imported.weight??''}))})),
  sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:''}
}
export function likelyEmailTypo(email){
 const domain=String(email||'').trim().toLowerCase().split('@').pop()
 return /^(gmail|yahoo|hotmail|outlook|icloud|aol)\.(con|cmo|comm)$/.test(domain)?domain.replace(/\.[^.]+$/,'.com'):null
}
