import {erasedOnDevice} from './deviceErasure.js'
// Reusable prescriptions, not athlete-specific results. Original board references
// are retained; substitutions are WorkSet suggestions, not source transcriptions.
const board=(id,title,type,minutes,difficulty,mode,equipment,steps,alternatives,format,source,date,extra={})=>({
 id,title,type,minutes,difficulty,mode,equipment,steps,alternatives,format,source,date,
 collection:'Whiteboard Workouts',author:'Whiteboard archive (original author unconfirmed)',...extra
});
export const WHITEBOARD_WORKOUTS=[
 board('wb-369','3–6–9 Conditioning',['AMRAP','Bodyweight','HIIT'],16,'Intermediate','Solo',['Bodyweight'],
 ['4 rounds: 3 minutes AMRAP each','3 pushups','6 down-ups','9 air squats','Rest 1 minute after each AMRAP'],
 ['Incline pushups','Step-back down-ups','Squat to a chair; shorten work intervals if needed'],'AMRAP','IMG_000581.jpg','2022-03-25',{duration:'4 × 3 min',restTime:'1 min'}),
 board('wb-snatch-box','Snatch & Box Jump Overs',['AMRAP','Partner / Team'],20,'Intermediate','Partner',['Dumbbells','Box'],
 ['Team of two: I go, you go, 20-minute AMRAP','8 alternating dumbbell snatches','6 box jump overs'],
 ['Light dumbbell or unloaded practice','Step-ups over a low stable platform; solo alternate work and rest'],'AMRAP','IMG_000533.jpg','2022-01-21',{duration:'20 min'}),
 board('wb-wallball-intervals','Wallball Intervals',['EMOM','HIIT'],20,'Intermediate','Solo',['Medicine ball'],
 ['Every 2 minutes for 20 minutes, alternate A and B (5 intervals each)','A: 20 alternating lunges + 15 unbroken wallballs','B: 15 pushups + 15 unbroken wallballs'],
 ['Supported reverse lunges','Incline pushups','Light medicine-ball thruster or bodyweight squat to reach; reduce reps to fit interval'],'EMOM','IMG_000540.jpg','2022-01-27',{duration:'20 min',interval:'Every 2 min'}),
 board('wb-hop-squat','Hop, Squat & Core',['AMRAP'],12,'Intermediate','Solo',['Dumbbells','Jump rope','Pull-up bar'],
 ['12-minute AMRAP','21 hopovers or double-unders','7 front squats (DB, barbell or sandbag)','21 hopovers or double-unders','7 toes-to-bar or V-ups'],
 ['Step over a line instead of hopping','Air squat or goblet squat','Bent-knee reverse crunch'],'AMRAP','IMG_000588.jpg','2022-04-13',{duration:'12 min'}),
 board('wb-team-three','Team Triple',['For Time','Partner / Team'],null,'Intermediate','Partner',['Medicine ball'],
 ['Team of two, 4 rounds','Partner 1: 60 hopovers, partner 2 rests; switch','Repeat alternating pattern for 18 slamballs, then 18 wallballs'],
 ['Step over a line','Squat to reach instead of wallballs; use a suitable slam ball or substitute controlled squats','Solo: use reduced reps and rest between movements'],'For time','IMG_000574.jpg','2022-03-10'),
 board('wb-carry-snatch','Carry, Snatch & Tap',['EMOM','Strength'],null,'Advanced','Solo',['Dumbbells'],
 ['Every 3 minutes: 100 m farmer carry, 20 alternating DB snatches, max-rep pushups with taps','Continue until 100 pushups with taps'],
 ['Light carry or unloaded walk','Light dumbbell or unloaded practice','Incline pushup with taps; choose a lower personal rep target'],'EMOM','IMG_000613.jpg','2022-06-23',{interval:'Every 3 min'}),
 board('wb-run-wallball','Run & Wallballs',['For Time','Partner / Team','Endurance'],null,'Advanced','Partner',['Medicine ball'],
 ['Partner 1: 200 m run; partner 2: max effort wallballs','Continue to 250 wallballs. Rotation timing not stated on board; agree on switches before starting.'],
 ['Walk instead of run','Light thruster or squat to reach','Reduce team target; solo alternate work/rest'],'For time','IMG_000620.jpg','2022-07-12'),
 board('wb-he-aint-heavy',"He Ain’t Heavy",['Strongman','Strength','For Time'],null,'Advanced','Solo',['Dumbbells','Yoke','Sandbag'],
 ['5 rounds: 150 ft farmer carry, back to start; 100 ft yoke walk, back to start; 50 ft sandbag carry, back to start','Select comfortable loads; historical athlete weights are not prescribed here.'],
 ['Light dumbbell carry','Substitute a light suitcase carry for yoke','Light backpack or bear-hug carry; shorten distance'],'For time','IMG_000780.jpg','2023-01-20'),
 board('wb-run-sandbag','Run, Row & Sandbag',['Partner / Team','Endurance','HIIT'],null,'Intermediate','Partner',['Sandbag'],
 ['4 rounds: partner 1 runs 400 m or rows 0.5 km; partner 2 does 10 sandbag ground-to-overhead and max effort down-ups','Rest 1 minute; rotation not explicit on board. Agree on switches before starting.'],
 ['Walk instead of running','Light dumbbell or unloaded movement','Step-back down-ups; solo alternate stations with rest'],'Intervals','IMG_000287.jpg','2021-11-19')
];
export const WORKOUT_TYPES=['AMRAP','EMOM','For Time','Strength','Strongman','Bodyweight','Partner / Team','Endurance','HIIT'];
export const DAILY_RANDOM_LIMIT=5;
// Stable global calendar; deliberately fixed initial rotation so a new library
// entry cannot unexpectedly change the shared daily challenge.
const dailyIds=['wb-369','wb-wallball-intervals','wb-hop-squat','wb-snatch-box','wb-he-aint-heavy','wb-team-three','wb-carry-snatch','wb-run-wallball','wb-run-sandbag'];
export const utcDay=(now=new Date())=>now.toISOString().slice(0,10);
export function dailyWorkout(now=new Date()){
 const index=Math.floor(Date.parse(utcDay(now)+'T00:00:00Z')/86400000);
 return WHITEBOARD_WORKOUTS.find(w=>w.id===dailyIds[((index%dailyIds.length)+dailyIds.length)%dailyIds.length]);
}
export function filterWorkouts(rows,{query='',type='',equipment='',duration='',difficulty='',mode=''}={}){
 const q=query.trim().toLowerCase();
 return rows.filter(w=>(!q||[w.title,w.collection,w.author,...w.type,...w.steps].join(' ').toLowerCase().includes(q))&&
  (!type||w.type.includes(type))&&(!equipment||w.equipment.includes(equipment))&&
  (!duration||(duration==='unknown'?w.minutes==null:w.minutes!=null&&w.minutes<=Number(duration)))&&
  (!difficulty||w.difficulty===difficulty)&&(!mode||w.mode===mode));
}
export function randomWorkoutState(storage,userId,now=new Date()){
 if(!userId||!storage||erasedOnDevice(userId,storage))throw Error('Random workout history is unavailable.');
 const key='workset:random-wod:'+userId,day=utcDay(now);
 const parsed=JSON.parse(storage.getItem(key)||'null');
 const ids=parsed?.day===day&&Array.isArray(parsed.ids)?[...new Set(parsed.ids.filter(id=>typeof id==='string'))]:[];
 return {key,day,ids,remaining:Math.max(0,DAILY_RANDOM_LIMIT-ids.length)};
}
export function pickRandomWorkout(storage,userId,now=new Date(),random=Math.random){
 const state=randomWorkoutState(storage,userId,now);
 if(!state.remaining)return null;
 const options=WHITEBOARD_WORKOUTS.filter(w=>w.id!==dailyWorkout(now).id&&!state.ids.includes(w.id));
 if(!options.length)return null;
 const selected=options[Math.min(options.length-1,Math.max(0,Math.floor(random()*options.length)))];
 storage.setItem(state.key,JSON.stringify({day:state.day,ids:[...state.ids,selected.id]}));
 return selected;
}
export function standaloneLibraryWorkout(day){
 const w=day?.libraryWorkout;
 if(!w||!WHITEBOARD_WORKOUTS.some(x=>x.id===w.id))throw Error('Select a workout from the library.');
 return {version:2,type:'flexible',standalone:true,started_explicitly:true,quick_cardio:false,quick_cardio_kind:null,
  source:w.collection,library_workout_id:w.id,library_workout_author:w.author,library_workout_source:w.source,
  library_workout_steps:[...w.steps],library_workout_alternatives:[...w.alternatives],
  notes:w.steps.join('\n'),exercises:[],conditioningEnabled:true,conditioning_prescribed:true,
  library_timer:{started_at:null,elapsed_seconds:0},
  metcon:{name:w.title+' — '+w.steps.join('; '),format:w.format,activity:w.title,duration:w.duration||'',workTime:'',restTime:w.restTime||'',interval:w.interval||'',rounds:'',reps:'',time:'',distance:'',calories:'',scale:['Rx','Scaled','Modified'].includes(day.libraryScale)?day.libraryScale:'Rx',intensity:'Moderate'},
  sleep:'',energy:'',pain:'',rpe:'',bodyweight:'',note:''};
}
