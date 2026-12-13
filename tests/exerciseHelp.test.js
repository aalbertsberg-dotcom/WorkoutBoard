import test from 'node:test'
import assert from 'node:assert/strict'
import {MOVEMENTS} from '../src/smartProgramBuilder.js'
import {EXERCISE_HELP,exerciseHelpKey,getExerciseHelp,exerciseHelpChoices,exerciseHelpInstructionKind} from '../src/exerciseHelpCatalog.js'
import {EXERCISE_DIAGRAMS} from '../src/exerciseDiagramData.js'
import {DEFAULT_EXERCISE_PREFS,normalizeExercisePreferences,readExercisePreferences,writeExercisePreferences,exercisePreferencesKey,claimWelcomePulse,highlightExerciseHelp,welcomePulseKey} from '../src/exerciseHelpPreferences.js'
const memory=()=>{const rows=new Map();return {getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v))}}
test('every generated workout movement has exact instructions and original art',()=>{
 const names=Object.values(MOVEMENTS).flat().map(x=>x.name)
 assert.equal(names.length,28)
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name)}
})
test('all curated guides have distinct identity, complete text and two to four illustrated positions',()=>{
 const ids=new Set(),aliases=new Map()
 for(const g of EXERCISE_HELP){
  assert.ok(!ids.has(g.id));ids.add(g.id)
  assert.ok(g.muscles&&g.about&&g.steps.length>=3&&g.mistakes.length>=2&&g.alternatives.length>=1,g.id)
  const frames=EXERCISE_DIAGRAMS[g.diagram]
  assert.ok(frames?.length>=2&&frames.length<=4,g.id)
  for(const frame of frames){assert.ok(frame.cue&&frame.label);for(const key of ['h','s','p','k','a','e','w'])assert.ok(frame.pose[key]?.length===2&&frame.pose[key].every(Number.isFinite),g.id+' '+key)}
  for(const alias of g.aliases){const key=exerciseHelpKey(alias);assert.ok(!aliases.has(key)||aliases.get(key)===g.id,'duplicate alias '+key);aliases.set(key,g.id);assert.equal(getExerciseHelp(alias)?.id,g.id)}
 }
 assert.ok(ids.size>=226)
})
test('unknown and compound movements do not silently receive another exercise demonstration',()=>{
 for(const name of ['Snatch + Front Squat','Unknown machine row','DB Bench Press Variation','Kipping Pullup','Leg Press','Throws','Jumps','Source step 2'])assert.equal(getExerciseHelp(name),null,name)
 for(const name of ['Pushups or Dips','Chinups or Pullups','Situps or Back Extensions','Jumps','Throws','Leg Press','Leg Curl','Shoulder Press','Biceps Curl','Pullup / Inverted Row'])for(const choice of exerciseHelpChoices(name))assert.ok(getExerciseHelp(choice),choice)
 assert.equal(getExerciseHelp('DB Split Squat 3x8/leg').id,'db-split')
 assert.equal(getExerciseHelp('RDL 3x8').id,'rdl')
 assert.deepEqual(exerciseHelpChoices('Curl + Pushdown 3x12'),['Dumbbell curl','Cable Triceps Pushdown'])
 assert.equal(getExerciseHelp('Squat + Bench 3x5'),null)
 assert.notEqual(getExerciseHelp('DB Bench Press').diagram,getExerciseHelp('Bench').diagram)
 assert.notEqual(getExerciseHelp('DB RDL').diagram,getExerciseHelp('Deadlift').diagram)
})
test('preferences validate independently and preserve legacy enabled guidance',()=>{
 const storage=memory()
 assert.deepEqual(readExercisePreferences('a',storage),DEFAULT_EXERCISE_PREFS)
 storage.setItem('workset:guidance:v1:a',JSON.stringify({exercises:true}))
 assert.equal(readExercisePreferences('a',storage).explanations,'Yes')
 const prefs={experience:'Beginner',explanations:'Yes',coaching:'More guidance'}
 assert.equal(writeExercisePreferences('a',prefs,storage),true)
 assert.deepEqual(readExercisePreferences('a',storage),prefs)
 assert.deepEqual(readExercisePreferences('b',storage),DEFAULT_EXERCISE_PREFS)
 assert.deepEqual(normalizeExercisePreferences({experience:'bad',explanations:'bad',coaching:'bad'}),DEFAULT_EXERCISE_PREFS)
 assert.equal(highlightExerciseHelp(prefs),true);assert.equal(highlightExerciseHelp({...prefs,explanations:'No'}),false)
 assert.equal(writeExercisePreferences('a',prefs,null),false)
})
test('welcome pulse is consumed once for beginner opt-in and cannot be rearmed by settings edits',()=>{
 const storage=memory(),prefs={experience:'Beginner',explanations:'Yes',coaching:'Simple'}
 assert.equal(claimWelcomePulse('a',{...prefs,experience:'Advanced'},storage),false)
 assert.equal(claimWelcomePulse('a',{...prefs,explanations:'No'},storage),false)
 assert.equal(claimWelcomePulse('a',prefs,storage),true)
 assert.equal(storage.getItem(welcomePulseKey('a')),'seen')
 writeExercisePreferences('a',{...prefs,experience:'Advanced'},storage)
 writeExercisePreferences('a',prefs,storage)
 assert.equal(claimWelcomePulse('a',prefs,storage),false)
 assert.equal(claimWelcomePulse('b',prefs,storage),true)
 assert.equal(claimWelcomePulse('a',prefs,null),false)
})

test('custom exercise names cannot resolve inherited choice properties',()=>{for(const name of ['constructor','__proto__','toString','hasOwnProperty'])assert.deepEqual(exerciseHelpChoices(name),[])})

test('archive assistance additions have exact instructions and distinct diagrams',()=>{
 const names=['Walking Lunge','Box Squat','DB Kickback','Preacher Curl','Upright Row','DB Pullover','Cable Crossover']
 const diagrams=new Set()
 for(const name of names){const guide=getExerciseHelp(name);assert.ok(guide,name);assert.ok(EXERCISE_DIAGRAMS[guide.diagram]?.length>=2,name);diagrams.add(guide.diagram)}
 assert.equal(diagrams.size,names.length)
 assert.notEqual(getExerciseHelp('DB Upright Row').diagram,getExerciseHelp('Upright Row').diagram)
 assert.equal(getExerciseHelp('Unspecified upright row machine variant'),null)
 assert.equal(getExerciseHelp('OH or Front Squat'),null)
 assert.deepEqual(exerciseHelpChoices('OH or Front Squat'),['Overhead Squat','Front Squat'])
})

test('second archive expansion provides exact guides and distinct art',()=>{
 const names=['Pendlay Row','DB Rear-Delt Fly','DB Chest Fly','Machine Chest Press','Standing Straight-Bar Cable Curl','Concentration Curl','Reverse Curl','Burpee']
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.notEqual(getExerciseHelp('Incline DB Fly').diagram,getExerciseHelp('DB Chest Fly').diagram)
 assert.deepEqual(exerciseHelpChoices('Bent-Over or Pendlay Row'),['Bent-over barbell row','Pendlay Row'])
})

test('equipment-specific archive guides distinguish machines and free weights',()=>{
 const names=['Hack Squat','Pec Deck','Incline DB Fly','Standing Arnold Press','Cable Kickback','Stiff-Leg Deadlift','DB Stiff-Leg Deadlift','Machine Shrug']
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.notEqual(getExerciseHelp('Seated Arnold Press').diagram,getExerciseHelp('Standing Arnold Press').diagram)
 assert.deepEqual(exerciseHelpChoices('Pec Deck / Cable Crossover'),['Pec Deck','Cable Crossover'])
})

test('additional archive variants have separate illustrations and exact lookup',()=>{
 const names=['Seated Arnold Press','DB Upright Row','Rope Cable Curl','Straight-Arm Pushdown','Bodyweight Donkey Calf Raise','DB Spider Curl','Back-Rack Walking Lunge','Single-Arm DB Overhead Press']
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.equal(getExerciseHelp('DB Arnold Press'),null)
 assert.deepEqual(exerciseHelpChoices('DB Arnold Press'),['Standing Dumbbell Arnold Press','Seated Dumbbell Arnold Press'])
})

test('new equipment-specific archive guides resolve to distinct illustrated records',()=>{
 const names=["Rack Chin","Chest-Supported Machine Row","Close-Grip Neutral Lat Pulldown","Incline Cable Fly","Seated Dumbbell Curl","Seated Dumbbell Overhead Triceps Extension","Plank Shoulder Tap","Supported Single-Leg Romanian Deadlift","EZ-Bar Curl","Dumbbell Step-Up"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.deepEqual(exerciseHelpChoices('Machine Row'),['Chest-Supported Machine Row','Cable Row'])
 assert.equal(getExerciseHelp('Source step 1'),null)
})

test('expanded archive movements have separate illustrated records',()=>{
 const names=["Cable Shrug","Standing Single-Arm Cable Row","Dumbbell Lying Triceps Extension","Barbell Front-Rack Step-Up","Barbell Reverse Lunge","Machine-Assisted Pull-up","Scapular Push-up","Mountain Climber","Frog Pump","Dead Hang","Cossack Squat","Seated Russian Twist","Dumbbell Curl to Press","Single-Leg Dumbbell Romanian Deadlift","Dumbbell Walking Lunge"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.deepEqual(exerciseHelpChoices('DB Lunge'),['Dumbbell Reverse Lunge','Dumbbell Walking Lunge'])
 assert.equal(getExerciseHelp('Russian Bear Situp'),null)
})

test('weightlifting variants and paused movements have distinct guides',()=>{
 const names=["Snatch Pull","Clean Pull","Snatch-Grip Deadlift","Snatch-Grip Romanian Deadlift","Split Jerk","Push Jerk","Snatch Balance","Behind-Neck Push Press","Behind-Neck Push Jerk","Muscle Snatch","Hang Power Snatch","Snatch High Pull","Hang Clean High Pull","Hang Snatch High Pull","Paused Barbell Back Squat","Paused Barbell Bench Press","Paused Incline Barbell Bench Press","Zercher Squat","Barbell Front-Rack Reverse Lunge","Barbell Power Shrug"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.notEqual(getExerciseHelp('Paused Squat').diagram,getExerciseHelp('Squat').diagram)
 assert.equal(getExerciseHelp('Snatch Pull + Snatch'),null)
})
test('structured archive prescription columns resolve only known movements',()=>{
 assert.equal(getExerciseHelp('Overhead Press — 135 — 10')?.id,'press')
 assert.equal(getExerciseHelp('Squat — Regular — 315 — 9')?.id,'squat')
 assert.equal(getExerciseHelp('Cable Rows — 4 sets — Rep goal 35')?.id,'cable-row')
 assert.deepEqual(exerciseHelpChoices('Leg Press — 3 sets of 10-15 reps'),['45-degree leg press','Seated Leg Press'])
 for(const name of ['Source step 2 — 3 sets','Squat — then bench','Unknown movement — 3 sets','Squat + Bench — 3 sets'])assert.equal(getExerciseHelp(name),null,name)
})

test('cardio, sled and remaining accessory guides use exact illustrated movement records',()=>{
 const names=["Indoor Rowing","Walking","Running","Stationary Cycling","Sled Push","Backward Sled Drag","Landmine T-Bar Row","Incline EZ-Bar Triceps Extension","EZ-Bar Spider Curl","4-Inch Block Snatch-Grip Deadlift","Kroc Row","RKC Plank"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.deepEqual(exerciseHelpChoices('Zone 2 Row / Walk'),['Indoor Rowing','Walking'])
 assert.equal(getExerciseHelp('Conditioning'),null)
 assert.equal(getExerciseHelp('Rest'),null)
})

test('machine equipment archive expansion has distinct movement illustrations',()=>{
 const names=["Machine High Row","Machine Low Row","Single-Arm Machine Lat Pulldown","Machine Incline Chest Press","Machine Shoulder Press","Smith Machine Squat","Smith Machine Deadlift","Single-Leg 45-Degree Leg Press","Seated Hip Adduction Machine","Seated Biceps Curl Machine","Seated Machine Triceps Extension","Underhand Lat Pulldown"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.equal(getExerciseHelp('MACHINE HIGH ROW — 3 sets of 10-12 reps')?.id,'machine-high-row')
 assert.equal(getExerciseHelp('100 situps.')?.id,'situp')
 assert.equal(getExerciseHelp('Cable Pull-Over')?.id,'straight-arm-pulldown')
 assert.equal(getExerciseHelp('Unknown movement — 3 sets'),null)
})

test('remaining mobility, pin and hanging movements resolve to distinct guides',()=>{
 const names=["Barbell Pin Squat","Barbell Pin Bench Press","Doorway Row","Bodyweight Squat Hold","Child’s Pose Side Stretch","Wall Downward Dog Stretch","Hanging Knee Raise","Strict Knees to Elbows","Wide-Grip Lat Pulldown","Leg Press Calf Raise"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2,name);ids.add(g.diagram)}
 assert.equal(ids.size,names.length)
 assert.equal(getExerciseHelp('Dead Squat')?.id,'pin-squat')
 assert.equal(getExerciseHelp('MACHINE HIGH ROW — 2 sets 8-12 reps')?.id,'machine-high-row')
 assert.deepEqual(exerciseHelpChoices('SEATED SHOULDER PRESS — 3 sets to failure'),['Seated Dumbbell Shoulder Press','Machine Shoulder Press'])
 assert.equal(getExerciseHelp('Squat — 3 sets then run'),null)
})
test('Smith bar stays vertically aligned in all frames',()=>{
 for(const f of EXERCISE_DIAGRAMS['smith-squat'])assert.equal(f.pose.s[0]-6,69)
 for(const f of EXERCISE_DIAGRAMS['smith-deadlift'])assert.equal(f.pose.w[0],77)
})

test('all diagram points and dumbbell grips stay inside the drawing bounds',()=>{
 for(const [id,frames] of Object.entries(EXERCISE_DIAGRAMS))for(const frame of frames){
  for(const [key,point] of Object.entries(frame.pose)){
   if(!Array.isArray(point))continue
   assert.ok(point[0]>=0&&point[0]<=160&&point[1]>=-10&&point[1]<=160,id+' '+key)
   if(key==='h')assert.ok(point[0]>=9&&point[0]<=151&&point[1]>=-1&&point[1]<=151,id+' head clipping')
   if(['w','w2'].includes(key)&&['db-pair','db-single','db-side','db-neutral'].includes(frame.gear))
    assert.ok(point[0]>=12&&point[0]<=148&&point[1]>=-3&&point[1]<=154,id+' dumbbell clipping')
  }
 }
})
test('reviewed machine and cardio art preserves fixed supports and intended motion',()=>{
 const [top,low]=EXERCISE_DIAGRAMS['hack-squat'].map(f=>f.pose)
 assert.deepEqual(top.a,low.a)
 assert.equal((low.s[1]-top.s[1])/(low.s[0]-top.s[0]),2)
 const row=EXERCISE_DIAGRAMS['indoor-row'].map(f=>f.pose)
 for(const pose of row)assert.deepEqual(pose.a,row[0].a)
 assert.ok(row[1].p[0]<row[0].p[0]&&row[2].p[0]<=row[1].p[0])
 assert.ok(row[1].w[0]>row[2].w[0]&&row[3].w[0]>row[2].w[0])
 for(const id of ['snatch-balance','behind-neck-push-press','behind-neck-push-jerk'])
  assert.equal(EXERCISE_DIAGRAMS[id][0].gear,'rear-rack-front-view')
 for(const f of EXERCISE_DIAGRAMS['seated-db-triceps'])assert.deepEqual(f.pose.w,f.pose.w2)
})

test('source instruction classification and safe archive aliases',()=>{
 for(const n of ['Rest','Conditioning','Skill / WOD','Strength Giant Set','Source step 1']){
  assert.ok(exerciseHelpInstructionKind(n));assert.equal(getExerciseHelp(n),null)
 }
 assert.equal(exerciseHelpInstructionKind('Russian Bear Situp'),'')
 assert.equal(getExerciseHelp('Bodyweight Glute Bridge')?.id,'bridge')
 assert.equal(getExerciseHelp('Dumbbell Overhead Press — 3 sets of 8-12 reps')?.id,'db-press')
 assert.equal(getExerciseHelp('Front Squat – heavy single')?.id,'front-squat')
 assert.equal(getExerciseHelp('Cable Rope Hammer Curl')?.id,'rope-curl')
 assert.equal(getExerciseHelp('Snatch – heavy single'),null)
 assert.deepEqual(exerciseHelpChoices('Snatch – heavy single'),['Barbell Squat Snatch','Power Snatch'])
 assert.equal(getExerciseHelp('Front Squat – then run'),null)
})

test('prone Y-T-W and side stretch have explicit overhead perspective and squat depth maintains bent knees',()=>{
 for(const f of EXERCISE_DIAGRAMS.ytw){assert.equal(f.topView,true);assert.equal(f.support,'prone-mat')}
 assert.equal(EXERCISE_DIAGRAMS['child-side-stretch'][1].topView,true)
 for(const id of ['snatch','overhead-squat','snatch-balance']){
  const f=EXERCISE_DIAGRAMS[id].find(x=>x.pose.p[1]===115)
  assert.ok(f,id);assert.ok(f.pose.k[1]<f.pose.a[1]&&f.pose.k2[1]<f.pose.a2[1],id)
 }
})

test('additional unique archive exercises and explicit aliases are resolved without guessing',()=>{
 const names=["Seated Dumbbell Lateral Raise","Barbell Front Raise","Reverse Pec Deck","Seated Abdominal Crunch Machine","Diamond Push-up","Child’s Pose","Seated Butterfly Stretch","V-Up"]
 const ids=new Set()
 for(const name of names){const g=getExerciseHelp(name);assert.ok(g,name);ids.add(g.diagram);assert.ok(EXERCISE_DIAGRAMS[g.diagram]?.length>=2)}
 assert.equal(ids.size,names.length)
 assert.equal(getExerciseHelp('BARBELL FRONT RAISE — 3 sets of 8-12 reps')?.id,'bar-front-raise')
 assert.equal(getExerciseHelp('Reverse Machine Fly — 3 sets of 8-12 reps')?.id,'reverse-pec-deck')
 assert.equal(getExerciseHelp('Hack Squat — 3x8-10')?.id,'hack-squat')
 assert.equal(getExerciseHelp('Barbell Front Squat')?.id,'front-squat')
 assert.deepEqual(exerciseHelpChoices('Pull Ups or Lat Pull Down — 6 sets — Rep goal 40'),['Pull-up','Lat Pulldown'])
 for(const name of ['Russian Bear Situp','Z-Twist','Kipping Pullup','Unknown Machine Crunch','Squat — 3x8 then run'])assert.equal(getExerciseHelp(name),null,name)
})

test('diamond push-up shows a separate close-grip hand detail',()=>{assert.equal(EXERCISE_DIAGRAMS['diamond-pushup'][0].gear,'diamond-hands');assert.equal(EXERCISE_DIAGRAMS['diamond-pushup'][0].topView,true)})

test('missing archive single-leg and bench variants use distinct equipment and supports',()=>{
 const rows=[['1 Leg Deadlift with Kettlebell','kb-single-leg-rdl','kb-single'],['Kettlebell Bulgarian Split Squats','kb-bulgarian','kb-goblet'],['Flat Bench Lying Leg Raise','bench-legraise','none'],['Foot Elevated Single Leg Glute Bridge','elevated-single-bridge','none']]
 for(const [name,id,gear] of rows){assert.equal(getExerciseHelp(name)?.id,id);assert.equal(EXERCISE_DIAGRAMS[id].length,3);for(const frame of EXERCISE_DIAGRAMS[id])assert.equal(frame.gear,gear)}
 assert.deepEqual(exerciseHelpChoices('Flat Bench Lying Leg Raise'),[])
 for(const f of EXERCISE_DIAGRAMS['elevated-single-bridge']){assert.deepEqual(f.pose.a,[120,109]);assert.equal(f.support,'bridge-step');assert.ok(f.pose.a2[1]<f.pose.a[1])}
 for(const f of EXERCISE_DIAGRAMS['bench-legraise'])assert.equal(f.support,'bench')
})


test('remaining unambiguous archive variants have their own guides; vague names remain choices',()=>{
 const rows=[['EZ Bar Preacher Curls','ez-preacher'],['Bent-Arm Pullover w/ EZ Bar','ez-pullover'],['Close-Grip EZ Bar Curl','close-ez-curl'],['Reverse Crunch','reverse-crunch']]
 for(const [name,id] of rows){assert.equal(getExerciseHelp(name)?.id,id);assert.equal(EXERCISE_DIAGRAMS[id].length,3)}
 assert.equal(getExerciseHelp('Front BB Squat — 3x8-10')?.id,'front-squat')
 assert.equal(getExerciseHelp('Lying Leg Curls — 3x8-10')?.id,'lyingcurl')
 assert.equal(getExerciseHelp('Squat — 2 warmup sets')?.id,'squat')
 assert.equal(getExerciseHelp('Bent-Arm Pullover'),null)
 assert.deepEqual(exerciseHelpChoices('Bent-Arm Pullover'),['Bent-Arm EZ-Bar Pullover','Dumbbell Pullover'])
 assert.equal(getExerciseHelp('Behind-Neck Pullup'),null)
 for(const f of EXERCISE_DIAGRAMS['reverse-crunch'])assert.deepEqual(f.pose.s,[41,137])
})
