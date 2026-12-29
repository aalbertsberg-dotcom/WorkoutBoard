import {profilePublicName} from './publicIdentity.js'
import {completionCounts} from './completionReview.js'
import {effectiveCardioDurationSeconds,workoutDistancePresentation} from './trackingRules.js'

// Consent is captured at completion and rechecked at the confirmed cloud save.
// Old offline batches without explicit consent never publish retroactively.
export function communityCompletionConsent(user,profile,postToCommunity=true){
 if(postToCommunity!==true||!user?.id||user.is_anonymous!==false||!user.email||!user.email_confirmed_at||profile?.id!==user.id||profile.community_opt_in!==true)return null
 return {bodyweight:profile.community_share_bodyweight===true}
}
export function communityCompletionPost(row,profile,consent,plan){
 if(!consent||typeof consent.bodyweight!=='boolean'||!row?.id||!row.user_id||!row.completed_at||profile?.id!==row.user_id||profile.community_opt_in!==true)return null
 const workout=row.workout||{}
 const counts=completionCounts(workout)
 const summary={
  program:row.program||'Custom workout',program_key:plan?.workout?.tracking_program_key||null,
  week:row.week||null,completed_at:row.completed_at,lift:row.primary_lift||null,
  volume:Number(row.total_volume)||0,estimated_1rm:Number(row.estimated_1rm)||null,
  exercises:counts.exercises,sets:counts.sets,
  bodyweight:consent.bodyweight&&profile.community_share_bodyweight===true?(Number(row.bodyweight)||null):null
 }
 if(workout.quick_cardio_kind||workout.outdoor){
  const distance=workoutDistancePresentation(workout)
  const seconds=effectiveCardioDurationSeconds(workout)
  if(Number.isFinite(distance.miles)&&distance.miles>0){
   summary.distance_miles=Math.round(distance.miles*100)/100
   summary.distance_source=distance.manual?'manual':distance.estimated?'estimate':distance.hasRoute?'gps':'estimate'
  }
  if(Number.isFinite(seconds)&&seconds>0)summary.duration_seconds=Math.round(seconds)
 }
 // Only summary scalars; never share route points, notes or private workout JSON.
 return {user_id:row.user_id,training_session_id:row.id,display_name:profilePublicName(profile)||'Member',
  activity_date:row.session_date,title:row.title,summary}
}

// Community publication is optional. It must never change completion success
// or replay an already removed post after the private completion queue clears.
// Only allowlisted diagnostic categories/codes leave this helper. No backend
// error text, titles, identifiers, tokens, or private workout content.
export function communityErrorDiagnostic(stage,error){
 const code=typeof error?.code==='string'&&/^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(error.code)?error.code:'UNKNOWN'
 const category=code==='42501'?'access':code==='22023'||code==='23514'?'validation':code==='23503'?'reference':code==='23505'?'conflict':code==='PGRST301'||code==='PGRST302'?'session':'unconfirmed'
 return {stage:['identity','profile','publish','feed'].includes(stage)?stage:'publish',code,category}
}
export function communityDiagnosticMessage(diagnostic){
 if(!diagnostic)return ''
 const d=communityErrorDiagnostic(diagnostic.stage,{code:diagnostic.code})
 const explanation=d.category==='access'?'Community access or sharing policy rejected the request.':d.category==='session'?'Your session could not be verified. Reconnect and sign in if necessary.':d.category==='validation'?'Community content validation rejected the request.':d.category==='reference'?'The saved workout reference was not confirmed.':'The Community request could not be confirmed.'
 return explanation+' ('+d.stage+' / '+d.code+')'
}
export async function publishConfirmedCommunityWorkout(client,{row,plan,consent,canWrite,onDiagnostic=()=>{}}){
 if(!consent||!canWrite())return 'skipped'
 let stage='identity'
 const fail=error=>{try{onDiagnostic(communityErrorDiagnostic(stage,error))}catch{};return 'unconfirmed'}
 try{
  const {data:identity,error:identityError}=await client.auth.getUser()
  const user=identity?.user
  if(identityError)return fail(identityError)
  if(!canWrite()||user?.id!==row.user_id||user.is_anonymous!==false||!user.email||!user.email_confirmed_at)return 'skipped'
  stage='profile'
  const {data:profile,error}=await client.from('profiles')
   .select('id,display_name,community_opt_in,community_display_name,community_share_bodyweight')
   .eq('id',row.user_id).maybeSingle()
  if(error)return fail(error)
  const post=communityCompletionPost(row,profile,consent,plan)
  if(!post||!canWrite())return 'skipped'
  stage='publish'
  const {error:postError}=await client.from('community_activity').upsert(post,{onConflict:'training_session_id',ignoreDuplicates:true})
  return postError?fail(postError):'shared'
 }catch(error){return fail(error)}
}
