// Shared, dependency-free rules for editable strength sets and outdoor sessions.
// Keep these independently testable so a default cannot overwrite an explicit edit.
export const MIN_RELIABLE_ROUTE_METERS = 30
export const MIN_PACE_SECONDS = 15
export const MIN_MOVING_SPEED_MPS = 0.45

export const GPS_GAP_THRESHOLD_MS = 18000
export function shouldSplitGpsTrack(previous,next,maxMs=GPS_GAP_THRESHOLD_MS) {
  if(!previous||!next)return false
  const interval=Number(next.t)-Number(previous.t)
  return !Number.isFinite(interval)||interval<=0||interval>maxMs
}
export function hasRecordingGaps(outdoor) {
  return Array.isArray(outdoor?.points) && outdoor.points.some(point=>point.gap_reason==='no_updates')
}
export function hasVerifiedOutdoorRoute(outdoor) {
  return hasReliableOutdoorRoute(outdoor)&&!hasRecordingGaps(outdoor)
}


// Live preview is deliberately separate from the stricter persisted-route quality gate.
// One GPS fix can locate the user; a longer, credible track is needed for saved routes.
export function hasLiveGpsFix(outdoor) {
  return Array.isArray(outdoor?.points) && outdoor.points.some(p=>
    Number.isFinite(p?.lat) && Number.isFinite(p?.lng) &&
    Math.abs(p.lat)<=90 && Math.abs(p.lng)<=180
  )
}

// Use smaller adaptive noise filtering for short walks without trusting large jumps.
export function gpsJitterFloorMeters(currentAccuracy,lastAccuracy) {
  const current=Number.isFinite(Number(currentAccuracy))?Math.max(0,Number(currentAccuracy)):12
  const previous=Number.isFinite(Number(lastAccuracy))?Math.max(0,Number(lastAccuracy)):12
  return Math.max(2.5,Math.min(8,(current+previous)*0.15))
}

// Compare movement against GPS uncertainty before adding any distance.
// A single wandering GPS fix must not turn a stationary indoor session into a walk.
export function gpsMovementAssessment({
  distanceMeters=0,currentAccuracy=12,previousAccuracy=12,
  reportedSpeed=null,priorCandidateDistance=null,activity=''
}={}){
  const distance=Math.max(0,Number(distanceMeters)||0)
  const validAccuracy=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))
  const quality=Math.max(
    validAccuracy(currentAccuracy)?Math.max(0,Number(currentAccuracy)):12,
    validAccuracy(previousAccuracy)?Math.max(0,Number(previousAccuracy)):12
  )
  const speed=reportedSpeed===null||reportedSpeed===undefined||reportedSpeed===''?null:Number(reportedSpeed)
  const knownSpeed=Number.isFinite(speed)&&speed>=0
  // Android Chrome often reports speed=0 while walking. A fixed 45-metre
  // "stationary" gate made accurate GPS fixes wait minutes before recording.
  // Use the same accuracy-based noise floor as other fixes, but require two
  // progressively farther readings to corroborate a zero-speed position.
  const lowSpeed=knownSpeed&&speed<0.45
  const strongMotion=knownSpeed&&speed>=0.65
  const goodFix=quality<=8
  // A credible walking speed with usable accuracy can reduce the gate, but
  // still requires progressive confirmation unless accuracy is excellent.
  const walkingSpeed=activity==='walk'&&strongMotion&&speed<=3&&quality<=20&&validAccuracy(currentAccuracy)&&validAccuracy(previousAccuracy)
  const minimumMeters=Math.max(5,Math.min(40,quality*(strongMotion&&goodFix?0.85:walkingSpeed?1:1.65)))
  if(lowSpeed&&distance<minimumMeters)
    return {accept:false,pending:false,reason:'stationary',minimumMeters}
  if(distance<minimumMeters)return {accept:false,pending:false,reason:'noise',minimumMeters}
  if(!strongMotion||!goodFix){
    const previous=priorCandidateDistance===null||priorCandidateDistance===undefined
      ?null:Number(priorCandidateDistance)
    const progression=Math.max(3,quality*0.2)
    if(!Number.isFinite(previous)||distance<previous+progression)
      return {accept:false,pending:true,reason:lowSpeed&&Number.isFinite(previous)?'stationary':'awaiting-consistency',minimumMeters}
  }
  return {accept:true,pending:false,reason:'movement',minimumMeters}
}

// Keep the first eligible candidate as the confirmation baseline. At 1 Hz,
// a slow walk advances only 1–2 m per fix, so replacing the baseline every
// time would require an impossible 3–8 m jump between consecutive samples.
// Reset the baseline on meaningful retreat, a new anchor or rejected noise.
export function retainGpsMovementCandidate(prior,{anchorTime,distance,decision}){
  if(!decision?.pending||!Number.isFinite(distance))return null
  if(!prior||prior.anchorTime!==anchorTime)return {anchorTime,distance,peak:distance}
  const peak=Math.max(prior.peak??prior.distance,distance)
  const retreat=Math.max(3,decision.minimumMeters*0.15)
  if(peak-distance>=retreat)return {anchorTime,distance,peak:distance}
  return {...prior,peak}
}

export function validWeightDraft(value) {
  return /^\d*(?:\.\d*)?$/.test(String(value))
}

export function validRepsDraft(value) {
  return /^\d*$/.test(String(value))
}

export function displayedSetWeight(set, defaults=[]) {
  const value=set?.weight
  // Explicitly cleared or partially typed values must win over suggestions.
  if(set?.weight_edited)return String(value??'')
  if(value!==undefined&&value!==null&&value!=='')return String(value)
  const suggested=defaults.find(v=>Number.isFinite(Number(v))&&Number(v)>0)
  return suggested===undefined?'':String(suggested)
}

export function recordedWeightValue(set, legacy=0) {
  if(set?.weight_edited)return Number(set.weight)||0
  if(set?.weight!==undefined&&set?.weight!==null&&set?.weight!=='')return Number(set.weight)||0
  return Number(legacy)||0
}

// A busy GPS stream must not postpone a cloud save indefinitely.
// Keep the normal debounce for strength and idle cardio edits, but cap a
// continuously changing outdoor workout at a 12-second unsaved window.
export function autosaveDelayMs(unsavedForMs=0,quickCardio=false) {
  if(!quickCardio)return 700
  const elapsed=Math.max(0,Number(unsavedForMs)||0)
  return Math.max(0,Math.min(2200,12000-elapsed))
}

export function canFinishQuickCardio(elapsedSeconds, manualDuration='') {
  // The timer must have actually run; alternatively a real manual duration was entered.
  return Number(elapsedSeconds)>=5 || parseManualCardioDurationSeconds(manualDuration)>0
}

export function hasReliableOutdoorRoute(outdoor) {
  return Number(outdoor?.distance_m||0)>=MIN_RELIABLE_ROUTE_METERS &&
    Array.isArray(outdoor?.points) && outdoor.points.length>=2
}

export function paceIsMeaningful(distanceMeters,seconds) {
  return Number(distanceMeters)>=MIN_RELIABLE_ROUTE_METERS &&
    Number(seconds)>=MIN_PACE_SECONDS &&
    Number(distanceMeters)/Number(seconds)>=MIN_MOVING_SPEED_MPS
}

export function withoutUnreliableRoute(outdoor) {
  // Keep the measured short-distance estimate; only remove the unreliable
  // route geometry/elevation/splits that would imply a validated GPS track.
  if(hasReliableOutdoorRoute(outdoor))return {...outdoor,distance_quality:hasRecordingGaps(outdoor)?'partial':'route'}
  const distanceM=Math.max(0,Number(outdoor?.distance_m||0))
  return {
    ...outdoor,
    distance_m:distanceM,
    distance_quality:distanceM>0?'estimated':'none',
    points:[],
    elevation_gain_m:0,
    splits:[],
  }
}

export function outdoorDistancePresentation(outdoor={}) {
  const meters=Math.max(0,Number(outdoor?.distance_m||0))
  const miles=meters/1609.344
  const hasRoute=hasReliableOutdoorRoute(outdoor)
  const hasGaps=hasRecordingGaps(outdoor)
  if(meters===0)return {
    meters,miles,hasRoute:false,estimated:false,
    label:'0.00 mi',milesLabel:'0.00 mi',note:'No GPS distance recorded'
  }
  if(hasGaps)return {
    meters,miles,hasRoute:true,estimated:true,partial:true,
    label:'≈'+miles.toFixed(2)+' mi',
    milesLabel:'≈'+miles.toFixed(2)+' mi',
    note:'GPS signal was interrupted · route and distance may be incomplete'
  }
  if(!hasRoute)return {
    meters,miles,hasRoute:false,estimated:true,
    label:'≈'+Math.round(meters*3.28084)+' ft',
    milesLabel:'≈'+miles.toFixed(2)+' mi',
    note:'Short GPS estimate · route not saved'
  }
  const label=miles.toFixed(miles<10?2:1)+' mi'
  return {meters,miles,hasRoute:true,estimated:false,label,milesLabel:label,note:'GPS route recorded'}
}

export function isNewGpsFix(last,next){
  const lat=next?.lat,lng=next?.lng,t=next?.t
  if(lat==null||lng==null||t==null||!Number.isFinite(Number(lat))||
    !Number.isFinite(Number(lng))||!Number.isFinite(Number(t)))return false
  if(Math.abs(Number(lat))>90||Math.abs(Number(lng))>180||Number(t)<=0)return false
  if(!last)return true
  return !Number.isFinite(Number(last.t))||Number(t)>Number(last.t)
}

// A manually entered duration remains distinct from the live timer. Accept
// common elapsed-time notations but never treat arbitrary text as time.
export function parseManualCardioDurationSeconds(value){
  const text=String(value??'').trim().toLowerCase()
  if(!text)return 0
  const colon=text.match(/^(\d{1,4}):([0-5]?\d)(?::([0-5]?\d))?$/)
  if(colon){
    const seconds=colon[3]===undefined
      ?Number(colon[1])*60+Number(colon[2])
      :Number(colon[1])*3600+Number(colon[2])*60+Number(colon[3])
    return seconds>0?seconds:0
  }
  if(/^\d+(?:\.\d+)?$/.test(text))return Math.max(0,Math.round(Number(text)*60))
  let seconds=0,count=0
  const units=/(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|h|minutes?|mins?|min|m|seconds?|secs?|sec|s)/g
  const residue=text.replace(units,(_,amount,unit)=>{
    const n=Number(amount)
    seconds+=n*(unit.startsWith('h')?3600:unit.startsWith('m')?60:1)
    count++
    return ' '
  }).replace(/[\s,]+/g,'')
  return count&&!residue&&Number.isFinite(seconds)&&seconds>0?Math.round(seconds):0
}

// Use the persisted running-segment timestamp, not the number of UI ticks.
export function quickCardioElapsedSeconds(workout={},nowMs=Date.now()){
  const saved=Number(workout.quick_timer_elapsed_seconds||0)
  const base=Number.isFinite(saved)?Math.max(0,saved):0
  const start=workout.quick_timer_started_at?Date.parse(workout.quick_timer_started_at):NaN
  const running=Number.isFinite(start)&&Number.isFinite(nowMs)?Math.max(0,(nowMs-start)/1000):0
  return Math.round(base+running)
}

export function effectiveCardioDurationSeconds(workout={}){
  const timed=Number(workout?.quick_timer_elapsed_seconds||0)
  if(Number.isFinite(timed)&&timed>0)return timed
  const outdoor=Number(workout?.outdoor?.elapsed_seconds||0)
  if(Number.isFinite(outdoor)&&outdoor>0)return outdoor
  return parseManualCardioDurationSeconds(workout?.metcon?.duration)
}

export function parseManualCardioDistance(value){
  const raw=String(value??'').trim().toLowerCase()
  const match=raw.match(/^(\d+(?:\.\d+)?)\s*(miles?|mi|kilometres?|kilometers?|km|metres?|meters?|m|feet|foot|ft)?$/)
  if(!match)return null
  const amount=Number(match[1])
  if(!Number.isFinite(amount)||amount<=0)return null
  const unit=match[2]||'mi'
  const isMiles=unit==='mi'||unit.startsWith('mile')
  const isKm=unit==='km'||unit.startsWith('kilomet')
  const isFeet=unit==='ft'||unit==='feet'||unit==='foot'
  const meters=amount*(isMiles?1609.344:isKm?1000:isFeet?0.3048:1)
  const short=isMiles?'mi':isKm?'km':isFeet?'ft':'m'
  return {meters,miles:meters/1609.344,
    label:amount.toLocaleString(undefined,{maximumFractionDigits:2})+' '+short}
}

export function workoutDistancePresentation(workout={}){
  const gps=outdoorDistancePresentation(workout?.outdoor)
  const manuallyEntered=parseManualCardioDistance(workout?.metcon?.distance)
  if(manuallyEntered && (workout?.metcon?.distance_source==='manual'||gps.meters===0)){
    return {...gps,...manuallyEntered,hasRoute:false,estimated:false,manual:true,
      milesLabel:manuallyEntered.miles.toFixed(2)+' mi',
      note:'Distance entered manually, not recorded by GPS'}
  }
  return {...gps,manual:false}
}

// Deliberate quick adjustment to the active manual set only. Never invent a starting load.
export function quickSetWeight(current,delta){
  if(current===null||current===undefined||String(current).trim()===''||!validWeightDraft(current)||![-5,5].includes(delta))return null
  const base=Number(current),next=base+delta
  if(!Number.isFinite(base)||base<0||base>2000||next<0||next>2000)return null
  return String(Number(next.toFixed(2)))
}
