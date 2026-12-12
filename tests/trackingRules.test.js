import test from 'node:test'
import assert from 'node:assert/strict'
import {
  quickSetWeight,validWeightDraft,validRepsDraft,displayedSetWeight,recordedWeightValue,
  canFinishQuickCardio,hasReliableOutdoorRoute,paceIsMeaningful,withoutUnreliableRoute,
  hasLiveGpsFix,gpsJitterFloorMeters,outdoorDistancePresentation,shouldSplitGpsTrack,hasRecordingGaps,hasVerifiedOutdoorRoute,gpsMovementAssessment,retainGpsMovementCandidate,autosaveDelayMs,isNewGpsFix,parseManualCardioDurationSeconds,effectiveCardioDurationSeconds,quickCardioElapsedSeconds,parseManualCardioDistance,workoutDistancePresentation
} from '../src/trackingRules.js'

test('erasing 135 stays erased even when a previous set offers 135',()=>{
  assert.equal(displayedSetWeight({weight:'',weight_edited:true},[135,125]),'')
  assert.equal(displayedSetWeight({weight:'1',weight_edited:true},[135]),'1')
  assert.equal(displayedSetWeight({weight:'13',weight_edited:true},[135]),'13')
  assert.equal(recordedWeightValue({weight:'',weight_edited:true},135),0)
})

test('untouched sets still inherit programmed or previous weights',()=>{
  assert.equal(displayedSetWeight({weight:''},[0,135,125]),'135')
  assert.equal(displayedSetWeight({weight:'0',weight_edited:true},[135]),'0')
  assert.equal(displayedSetWeight({weight:95},[135]),'95')
  assert.equal(recordedWeightValue({weight:''},135),135)
})

test('numeric drafts permit clearing and intermediate decimal input',()=>{
  for(const draft of ['', '1','13','135','0','135.','135.5','.5'])assert.equal(validWeightDraft(draft),true,draft)
  for(const draft of ['-4','10..2','12a'])assert.equal(validWeightDraft(draft),false,draft)
  for(const draft of ['', '0','8','12'])assert.equal(validRepsDraft(draft),true,draft)
  for(const draft of ['2.5','-1','abc'])assert.equal(validRepsDraft(draft),false,draft)
})

test('finish requires tracked time or an entered manual duration',()=>{
  assert.equal(canFinishQuickCardio(0,''),false)
  assert.equal(canFinishQuickCardio(4,''),false)
  assert.equal(canFinishQuickCardio(5,''),true)
  assert.equal(canFinishQuickCardio(0,'30 min'),true)
  assert.equal(canFinishQuickCardio(0,'0'),false)
})

test('tiny GPS drift is not a credible route or pace',()=>{
  const tiny={distance_m:12,points:[{lat:1,lng:2},{lat:1.0001,lng:2}]}
  assert.equal(hasReliableOutdoorRoute(tiny),false)
  assert.equal(paceIsMeaningful(12,60),false)
  assert.deepEqual(withoutUnreliableRoute(tiny).points,[])
  assert.equal(hasReliableOutdoorRoute({distance_m:100,points:[]}),false)
})

test('plausible movement is retained but stationary pseudo-pace is hidden',()=>{
  const route={distance_m:120,points:[{lat:1,lng:2},{lat:1.001,lng:2}]}
  assert.equal(hasReliableOutdoorRoute(route),true)
  const kept=withoutUnreliableRoute(route)
  assert.equal(kept.distance_m,120)
  assert.equal(kept.distance_quality,'route')
  assert.deepEqual(kept.points,route.points)
  assert.equal(paceIsMeaningful(120,90),true)
  assert.equal(paceIsMeaningful(30,600),false)
})

test('GPS position appears immediately, but a tiny path is not saved as a credible route',()=>{
  const one={distance_m:0,points:[{lat:30.4,lng:-88.9}]}
  const short={distance_m:16,points:[{lat:30.4,lng:-88.9},{lat:30.4001,lng:-88.9}]}
  assert.equal(hasLiveGpsFix(one),true)
  assert.equal(hasReliableOutdoorRoute(one),false)
  assert.equal(hasLiveGpsFix(short),true)
  assert.equal(hasReliableOutdoorRoute(short),false)
  assert.equal(hasLiveGpsFix({points:[]}),false)
  assert.equal(hasLiveGpsFix({points:[{lat:1000,lng:2000}]}),false)
})

test('short movement uses adaptive GPS noise filter instead of a fixed 4–16 meter floor',()=>{
  assert.equal(gpsJitterFloorMeters(5,5),2.5)
  assert.equal(gpsJitterFloorMeters(15,15),4.5)
  assert.equal(gpsJitterFloorMeters(40,40),8)
})

test('short GPS walk keeps 74 ft estimate while discarding unsupported route and pace',()=>{
  const raw={distance_m:22.56,points:[{lat:30,lng:-88},{lat:30.0002,lng:-88}],step_tracking:{sensor_steps:57},elevation_gain_m:2,splits:[]}
  const saved=withoutUnreliableRoute(raw)
  assert.equal(saved.distance_m,22.56)
  assert.equal(saved.distance_quality,'estimated')
  assert.equal(saved.step_tracking.sensor_steps,57)
  assert.deepEqual(saved.points,[])
  assert.equal(saved.elevation_gain_m,0)
  assert.equal(hasReliableOutdoorRoute(saved),false)
  const display=outdoorDistancePresentation(saved)
  assert.equal(display.label,'≈74 ft')
  assert.equal(display.milesLabel,'≈0.01 mi')
  assert.equal(display.estimated,true)
  assert.equal(display.hasRoute,false)
})
test('no GPS points or distance does not become a phantom estimated walk',()=>{
  const saved=withoutUnreliableRoute({distance_m:0,points:[],step_tracking:{manual_steps:'57'}})
  assert.equal(saved.distance_quality,'none')
  assert.equal(saved.distance_m,0)
  assert.equal(saved.step_tracking.manual_steps,'57')
  assert.equal(outdoorDistancePresentation(saved).label,'0.00 mi')
  assert.equal(outdoorDistancePresentation(saved).estimated,false)
})
test('longer credible GPS track remains route-eligible',()=>{
  const route={distance_m:170,points:[{lat:30,lng:-88},{lat:30.001,lng:-88}]}
  const saved=withoutUnreliableRoute(route)
  assert.equal(saved.distance_quality,'route')
  assert.equal(hasReliableOutdoorRoute(saved),true)
  assert.equal(outdoorDistancePresentation(saved).estimated,false)
  assert.equal(outdoorDistancePresentation(saved).hasRoute,true)
})

test('each untouched set defaults to its own programmed 1RM percentage',()=>{
  const previousSet={weight:'155',weight_edited:true,done:true}
  const currentSet={weight:''}
  // Next set is independently prescribed 140 lb, even after a 155 lb override.
  assert.equal(displayedSetWeight(currentSet,[140,Number(previousSet.weight)]),'140')
  // When prescription changes to 160 lb, do not inherit 155 lb either.
  assert.equal(displayedSetWeight(currentSet,[160,Number(previousSet.weight)]),'160')
  // Intentionally entered weight still overrides this set's target.
  assert.equal(displayedSetWeight({weight:'150',weight_edited:true},[140,155]),'150')
  assert.equal(displayedSetWeight({weight:'',weight_edited:true},[140,155]),'')
  // Previous-set fallback remains available when there is no programmed target.
  assert.equal(displayedSetWeight(currentSet,[0,155]),'155')
})

test('screen-off GPS interruptions split the route and never claim verified mileage',()=>{
  const previous={lat:30,lng:-88,t:1000}
  assert.equal(shouldSplitGpsTrack(previous,{lat:30.001,lng:-88,t:5000}),false)
  assert.equal(shouldSplitGpsTrack(previous,{lat:30.01,lng:-88,t:50000}),true)
  assert.equal(shouldSplitGpsTrack(previous,{lat:30,lng:-88,t:500}),true)
  const partial={distance_m:180,points:[
    {lat:30,lng:-88,t:1000},
    {lat:30.0003,lng:-88,t:5000},
    {lat:30.01,lng:-88,t:50000,break_before:true,gap_reason:'no_updates'},
    {lat:30.0108,lng:-88,t:55000}
  ]}
  assert.equal(hasRecordingGaps(partial),true)
  assert.equal(hasVerifiedOutdoorRoute(partial),false)
  const saved=withoutUnreliableRoute(partial)
  assert.equal(saved.distance_quality,'partial')
  assert.equal(saved.points.length,4)
  const text=outdoorDistancePresentation(saved)
  assert.equal(text.hasRoute,true)
  assert.equal(text.estimated,true)
  assert.equal(text.partial,true)
  assert.equal(hasVerifiedOutdoorRoute({distance_m:180,points:[{lat:30,lng:-88},{lat:30.001,lng:-88}]}),true)
})

test('indoor stationary speed does not become phantom GPS distance',()=>{
  const drift=gpsMovementAssessment({
    distanceMeters:26,currentAccuracy:13,previousAccuracy:13,
    reportedSpeed:0,priorCandidateDistance:24
  })
  assert.equal(drift.accept,false)
  assert.equal(drift.reason,'stationary')
})
test('low-accuracy drift stays uncounted without coherent follow-through',()=>{
  const tiny=gpsMovementAssessment({distanceMeters:12,currentAccuracy:13,previousAccuracy:13})
  assert.equal(tiny.accept,false)
  assert.equal(tiny.pending,false)
  const first=gpsMovementAssessment({distanceMeters:24,currentAccuracy:13,previousAccuracy:13})
  assert.equal(first.accept,false)
  assert.equal(first.pending,true)
  const bounce=gpsMovementAssessment({
    distanceMeters:20,currentAccuracy:13,previousAccuracy:13,priorCandidateDistance:24
  })
  assert.equal(bounce.accept,false)
  const confirmed=gpsMovementAssessment({
    distanceMeters:29,currentAccuracy:13,previousAccuracy:13,priorCandidateDistance:24
  })
  assert.equal(confirmed.accept,true)
})
test('good outdoor fixes still allow plausible walking',()=>{
  const moving=gpsMovementAssessment({
    distanceMeters:6,currentAccuracy:5,previousAccuracy:5,reportedSpeed:1.1
  })
  assert.equal(moving.accept,true)
  assert.equal(moving.pending,false)
  const noSpeed=gpsMovementAssessment({
    distanceMeters:12,currentAccuracy:5,previousAccuracy:5,priorCandidateDistance:8
  })
  assert.equal(noSpeed.accept,true)
  const missingAccuracy=gpsMovementAssessment({distanceMeters:6,currentAccuracy:null,previousAccuracy:null,reportedSpeed:1})
  assert.equal(missingAccuracy.accept,false)
})

test('Android speed=0 can still register corroborated large movement',()=>{
  const first=gpsMovementAssessment({
    distanceMeters:105,currentAccuracy:40,previousAccuracy:40,
    reportedSpeed:0
  })
  assert.equal(first.accept,false)
  assert.equal(first.pending,true)
  const second=gpsMovementAssessment({
    distanceMeters:118,currentAccuracy:40,previousAccuracy:40,
    reportedSpeed:0,priorCandidateDistance:105
  })
  assert.equal(second.accept,true)
  assert.equal(second.reason,'movement')
  const jitter=gpsMovementAssessment({
    distanceMeters:38,currentAccuracy:40,previousAccuracy:40,
    reportedSpeed:0,priorCandidateDistance:30
  })
  assert.equal(jitter.accept,false)
  assert.equal(jitter.reason,'stationary')
})

test('zero-speed Chrome walking begins recording after two accurate progressive fixes',()=>{
  const stationary=gpsMovementAssessment({
    distanceMeters:4,currentAccuracy:5,previousAccuracy:5,reportedSpeed:0
  })
  assert.equal(stationary.accept,false)
  assert.equal(stationary.reason,'stationary')
  const first=gpsMovementAssessment({
    distanceMeters:9,currentAccuracy:5,previousAccuracy:5,reportedSpeed:0
  })
  assert.equal(first.accept,false)
  assert.equal(first.pending,true)
  const coherent=gpsMovementAssessment({
    distanceMeters:13,currentAccuracy:5,previousAccuracy:5,reportedSpeed:0,priorCandidateDistance:9
  })
  assert.equal(coherent.accept,true)
  assert.equal(coherent.reason,'movement')
})
test('zero-speed GPS jitter cannot accumulate distance without progression',()=>{
  const first=gpsMovementAssessment({
    distanceMeters:24,currentAccuracy:12,previousAccuracy:12,reportedSpeed:0
  })
  assert.equal(first.accept,false)
  const returned=gpsMovementAssessment({
    distanceMeters:21,currentAccuracy:12,previousAccuracy:12,reportedSpeed:0,priorCandidateDistance:24
  })
  assert.equal(returned.accept,false)
  const insufficient=gpsMovementAssessment({
    distanceMeters:26,currentAccuracy:12,previousAccuracy:12,reportedSpeed:0,priorCandidateDistance:24
  })
  assert.equal(insufficient.accept,false)
  const progress=gpsMovementAssessment({
    distanceMeters:29,currentAccuracy:12,previousAccuracy:12,reportedSpeed:0,priorCandidateDistance:24
  })
  assert.equal(progress.accept,true)
})

test('a continuous outdoor location stream cannot starve the cloud autosave',()=>{
  assert.equal(autosaveDelayMs(0,true),2200)
  assert.equal(autosaveDelayMs(7000,true),2200)
  assert.equal(autosaveDelayMs(11000,true),1000)
  assert.equal(autosaveDelayMs(11999,true),1)
  assert.equal(autosaveDelayMs(12000,true),0)
  assert.equal(autosaveDelayMs(35000,true),0)
  assert.equal(autosaveDelayMs(12000,false),700)
})

test('duplicate or out-of-order GPS fixes do not create false recording gaps',()=>{
  const previous={lat:30.4,lng:-88.9,t:2000}
  assert.equal(isNewGpsFix(previous,{lat:30.41,lng:-88.9,t:1999}),false)
  assert.equal(isNewGpsFix(previous,{lat:30.41,lng:-88.9,t:2000}),false)
  assert.equal(isNewGpsFix(previous,{lat:30.41,lng:-88.9,t:2001}),true)
  assert.equal(isNewGpsFix(null,{lat:30.4,lng:-88.9,t:2000}),true)
  assert.equal(isNewGpsFix(previous,{lat:105,lng:-88.9,t:2001}),false)
  assert.equal(isNewGpsFix(previous,{lat:30.41,lng:188,t:2001}),false)
  assert.equal(isNewGpsFix(previous,{lat:NaN,lng:-88.9,t:2001}),false)
})
test('manual outdoor time parsing never invents a completed duration',()=>{
  assert.equal(parseManualCardioDurationSeconds('30 min'),1800)
  assert.equal(parseManualCardioDurationSeconds('1 hr 25 min'),5100)
  assert.equal(parseManualCardioDurationSeconds('1:25:00'),5100)
  assert.equal(parseManualCardioDurationSeconds('32:15'),1935)
  assert.equal(parseManualCardioDurationSeconds('15'),900)
  assert.equal(parseManualCardioDurationSeconds('90 seconds'),90)
  assert.equal(parseManualCardioDurationSeconds('30 min ago'),0)
  assert.equal(parseManualCardioDurationSeconds('123 miles'),0)
  assert.equal(parseManualCardioDurationSeconds('0'),0)
  assert.equal(effectiveCardioDurationSeconds({quick_timer_elapsed_seconds:90,metcon:{duration:'30 min'}}),90)
  assert.equal(effectiveCardioDurationSeconds({quick_timer_elapsed_seconds:0,metcon:{duration:'30 min'}}),1800)
  assert.equal(canFinishQuickCardio(0,'invalid 5'),false)
})

test('manual distances display in history without pretending GPS recorded a route',()=>{
  const entered={quick_cardio:true,metcon:{distance:'2.5 mi',distance_source:'manual'},outdoor:{distance_m:0,points:[]}}
  const display=workoutDistancePresentation(entered)
  assert.equal(display.manual,true)
  assert.equal(display.hasRoute,false)
  assert.equal(display.label,'2.5 mi')
  assert.ok(Math.abs(display.miles-2.5)<0.001)
  assert.equal(parseManualCardioDistance('5 km').meters,5000)
  assert.equal(parseManualCardioDistance('1000 m').meters,1000)
  assert.equal(parseManualCardioDistance('1500 ft').label,'1,500 ft')
  assert.equal(parseManualCardioDistance('short walk'),null)
  assert.equal(parseManualCardioDistance('0 mi'),null)
  const gps=workoutDistancePresentation({metcon:{distance:'2.5 mi',distance_source:'gps'},
    outdoor:{distance_m:200,points:[{lat:30,lng:-88},{lat:30.001,lng:-88}]}})
  assert.equal(gps.manual,false)
  assert.equal(gps.hasRoute,true)
  const override=workoutDistancePresentation({...entered,outdoor:{distance_m:200,points:[{lat:30,lng:-88},{lat:30.001,lng:-88}]}})
  assert.equal(override.manual,true)
  assert.equal(override.hasRoute,false)
})


test('running cardio uses wall time after screen sleep and freezes on pause or finish',()=>{
  const now=Date.parse('2026-12-01T14:05:00Z')
  const active={quick_timer_elapsed_seconds:0,quick_timer_started_at:'2026-12-01T13:40:00Z'}
  assert.equal(quickCardioElapsedSeconds(active,now),1500)
  const resumed={...active,quick_timer_elapsed_seconds:300}
  assert.equal(quickCardioElapsedSeconds(resumed,now),1800)
  const paused={quick_timer_elapsed_seconds:1800,quick_timer_started_at:null}
  assert.equal(quickCardioElapsedSeconds(paused,now+3600000),1800)
  assert.equal(quickCardioElapsedSeconds({quick_timer_started_at:'invalid'},now),0)
  assert.equal(quickCardioElapsedSeconds({quick_timer_elapsed_seconds:30,quick_timer_started_at:'2026-12-01T14:10:00Z'},now),30)
  const saved={...active,quick_timer_started_at:null,quick_timer_elapsed_seconds:quickCardioElapsedSeconds(active,now)}
  assert.equal(effectiveCardioDurationSeconds(saved),1500)
})

test('manual quick adjustment respects cleared values, zero and bounds',()=>{
 assert.equal(quickSetWeight('105',5),'110')
 assert.equal(quickSetWeight('105.5',-5),'100.5')
 assert.equal(quickSetWeight('5',-5),'0')
 for(const current of ['',null,undefined,'.','NaN','-1','2000'])assert.equal(quickSetWeight(current,5),null)
 assert.equal(quickSetWeight('0',-5),null)
 assert.equal(quickSetWeight('100',10),null)
})


test('one-second walking fixes accumulate confirmation instead of resetting the baseline',()=>{
 for(const [accuracy,speed] of [[5,0],[12,0],[15,1.2],[40,0]]){
  let candidate=null,firstAccepted=null
  for(let second=1;second<=60;second++){
   const distance=second*1.2
   const decision=gpsMovementAssessment({distanceMeters:distance,currentAccuracy:accuracy,previousAccuracy:accuracy,reportedSpeed:speed,priorCandidateDistance:candidate?.distance,activity:'walk'})
   if(decision.accept){firstAccepted=second;break}
   candidate=retainGpsMovementCandidate(candidate,{anchorTime:1,distance,decision})
  }
  assert.ok(firstAccepted!==null,'walk never confirmed at '+accuracy+'m')
  assert.ok(firstAccepted<=(accuracy===40?42:20),'walking confirmation too slow: '+firstAccepted+'s')
 }
})
test('stationary oscillation does not turn into distance with retained candidates',()=>{
 let candidate=null
 for(let i=0;i<50;i++){
  const distance=[0,5,9,8,6,10,7,3][i%8]
  const decision=gpsMovementAssessment({distanceMeters:distance,currentAccuracy:5,previousAccuracy:5,reportedSpeed:0,priorCandidateDistance:candidate?.distance,activity:'walk'})
  assert.equal(decision.accept,false)
  candidate=retainGpsMovementCandidate(candidate,{anchorTime:1,distance,decision})
 }
})
