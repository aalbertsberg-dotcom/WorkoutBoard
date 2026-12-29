import {publishConfirmedCommunityWorkout} from './communityWorkoutShare.js'
import {erasedOnDevice} from './deviceErasure.js'
import {sessionLineage} from './localAccountAccess.js'
import {durableRead,durableWrite} from './durableStore.js'
import {assertCloudNutrition} from './deviceNutrition.js'
import {isRevisionGuarded,replayDiaryEdit,diaryBaseRevision,sameReviewedDiaryRow,matchesAppliedDiaryPayload,guardedQueueOperation,isGuardedQueuedWorkout,replayConflict,isStrengthMaxTable} from './offlineDiaryRevision.js'

// Every pending upsert is persisted before the UI reports "Saved offline".
// The v1 localStorage queue is imported automatically on first 2.6.6 run.
const LEGACY_QUEUE_KEY='workset-offline-queue-v1'
const QUEUE_KEY='workset-offline-queue-v2'
const DURABLE_QUEUE_KEY='offline-queue-v2'
const SESSION_KEY='workset-offline-session-v1'
const STATE_PREFIX='workset-offline-state-v1:'

const safeParse=(value,fallback)=>{
  try{return value?JSON.parse(value):fallback}catch{return fallback}
}
const storageGet=key=>{try{return localStorage.getItem(key)}catch{return null}}
const storageSet=(key,value)=>{try{localStorage.setItem(key,value);return true}catch{return false}}
const legacyQueue=()=>{const value=safeParse(storageGet(LEGACY_QUEUE_KEY),[]);return Array.isArray(value)?value:[]}
const localSnapshot=()=>{
  const record=safeParse(storageGet(QUEUE_KEY),null)
  if(record&&Array.isArray(record.ops)&&Number.isFinite(record.rev))return record
  return {rev:0,ops:legacyQueue()}
}
let current=null
let ready=null
let mutationChain=Promise.resolve()
const syncInFlight=new Map()
// The root auth lifecycle establishes the active account before mounting account screens.
// Undefined is the pre-auth state; explicit null is signed out. A replay started
// by an old screen must never continue using the new account's credentials.
let activeSyncOwner=undefined
export function setOfflineSyncOwner(userId){activeSyncOwner=userId||null}
const maySyncOwner=userId=>!erasedOnDevice(userId)&&(activeSyncOwner===undefined||activeSyncOwner===userId)
const ownerChangedError=()=>new Error('Account changed. Pending edits remain saved for the original account.')
const emitOfflineChange=detail=>{
  try{window.dispatchEvent(new CustomEvent('workset:offline-change',{detail}))}catch{}
}

// The shared localStorage mirror may have been updated by a second tab.
const queueRead=()=>{
  const local=localSnapshot()
  return current&&current.rev>=local.rev?current.ops:local.ops
}
const browserLock=(name,operation)=>{
  const locks=typeof navigator!=='undefined'?navigator.locks:null
  return typeof locks?.request==='function'?locks.request(name,{mode:'exclusive'},operation):operation()
}
const assertQueueOwner=(userId,payload)=>{
  if(payload?.user_id!=null&&String(payload.user_id)!==String(userId))
    throw new Error('Offline update owner does not match the signed-in account. Nothing was saved or synced.')
}

// Serialize snapshot refresh and mutation across supported browser tabs.
const exclusive=operation=>{
  const run=()=>browserLock('workset-offline-queue-v2',operation)
  const pending=mutationChain.then(run,run)
  mutationChain=pending.catch(()=>{})
  return pending
}
const refreshQueue=async()=>{
  const local=localSnapshot()
  const durable=await durableRead(DURABLE_QUEUE_KEY)
  const candidates=[local,durable,current].filter(record=>record&&Array.isArray(record.ops)&&Number.isFinite(record.rev))
  const chosen=candidates.reduce((newest,record)=>record.rev>newest.rev?record:newest)
  const changed=!current||current.rev!==chosen.rev
  current={rev:chosen.rev,ops:[...chosen.ops]}
  // Only repair older/missing mirrors. Never reintroduce an emptied legacy queue.
  if(!durable||Number(durable.rev)<current.rev)await durableWrite(DURABLE_QUEUE_KEY,current)
  if(!storageGet(QUEUE_KEY)||local.rev<current.rev)storageSet(QUEUE_KEY,JSON.stringify(current))
  if(changed)emitOfflineChange({pending:current.ops.length})
  return current
}
export async function hydrateOfflineQueue(){
  if(!ready)ready=exclusive(refreshQueue).catch(error=>{ready=null;throw error})
  return ready
}
// Refresh the durable snapshot even after initial hydration, for another tab's edits.
export async function refreshOfflineQueue(){await hydrateOfflineQueue();await exclusive(refreshQueue)}
export async function readOwnedRecoveryQueue(userId){
 if(!userId)return []
 await refreshOfflineQueue()
 return queueRead().filter(op=>op.userId===userId&&op.payload?.user_id===userId)
}
const writeQueue=async ops=>{
  const next={rev:Math.max(Date.now(),Number(current?.rev||0)+1),ops}
  const [durableOK,localOK]=await Promise.all([
    durableWrite(DURABLE_QUEUE_KEY,next),
    Promise.resolve(storageSet(QUEUE_KEY,JSON.stringify(next)))
  ])
  if(!durableOK&&!localOK)throw new Error('Workout could not be saved locally. Check browser storage.')
  current=next
  emitOfflineChange({pending:next.ops.length})
  return next
}

export const offlineUuid=()=>{
  try{return crypto.randomUUID()}catch{
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
      const r=Math.random()*16|0,v=c==='x'?r:(r&0x3|0x8)
      return v.toString(16)
    })
  }
}
export const isOnline=()=>typeof navigator==='undefined'?true:navigator.onLine!==false
export const isOfflineError=error=>{
  if(!error)return false
  if(!isOnline())return true
  const str=String(error?.message||error?.details||error||'').toLowerCase()
  return /failed to fetch|network|load failed|fetch failed|networkerror|connection|offline/.test(str)
}

export function saveOfflineSession(session){
  if(!session?.user||erasedOnDevice(session.user.id))return
  const user=session.user
  storageSet(SESSION_KEY,JSON.stringify({
    user:{
      id:user.id,email:user.email||null,
      is_anonymous:user.is_anonymous===true,email_confirmed_at:user.email_confirmed_at||null,
      user_metadata:user.user_metadata||{},
      app_metadata:user.app_metadata||{},created_at:user.created_at||null
    },offline:true,local_session_id:sessionLineage(session)?.sessionId||null,cached_at:new Date().toISOString()
  }))
}
export const readOfflineSession=()=>safeParse(storageGet(SESSION_KEY),null)
export const clearOfflineSession=()=>{try{localStorage.removeItem(SESSION_KEY)}catch{}}
const stateKey=(userId,name)=>STATE_PREFIX+String(userId||'anonymous')+':'+name
export function writeOfflineState(userId,name,value){
  if(!userId||!name||erasedOnDevice(userId))return false
  return storageSet(stateKey(userId,name),JSON.stringify({savedAt:Date.now(),value}))
}
export function readOfflineState(userId,name,fallback=null){
  if(!userId||!name||erasedOnDevice(userId))return fallback
  const item=safeParse(storageGet(stateKey(userId,name)),null)
  return item?.value??fallback
}
export function getPendingOfflineCount(userId=null){
  const queue=queueRead()
  return userId?queue.filter(op=>op.userId===userId).length:queue.length
}
export function getPendingOfflineSummary(userId){
 const rows=userId?queueRead().filter(op=>op.userId===userId):[]
 return {pending:rows.length,review:rows.filter(op=>op.needsReview).length,workoutPending:rows.filter(op=>isGuardedQueuedWorkout(op)).length,workoutReview:rows.filter(op=>op.needsReview&&isGuardedQueuedWorkout(op)).length}
}
export async function queueUpserts(operations,{waitMs=0}={}){
  for(const {userId,table,payload} of operations){
    if(erasedOnDevice(userId))throw Error('This account has been deleted.')
    if(!userId||!table||!payload)throw new Error('Cannot queue an incomplete workout update')
    assertQueueOwner(userId,payload)
    assertCloudNutrition(table,payload)
  }
  let expired=false,waitingTimer
  const waiting=waitMs>0?new Promise((_,reject)=>{
    waitingTimer=setTimeout(()=>{expired=true;reject(Error('Local storage is busy. Your draft is kept; try cancelling again.'))},waitMs)
  }):null
  const pending=exclusive(async()=>{
    const check=()=>{if(expired)throw Error('Local storage wait expired; nothing was changed.')}
    check()
    await refreshQueue()
    check()
    let queue=[...queueRead()]
    const added=[]
    for(const {userId,table,payload,onConflict='id',dedupeKey=null,baseRevision=null,needsReview=false,completionGroup=null,strengthGroup=false,communityConsent=null} of operations){
      if(erasedOnDevice(userId))throw Error('This account has been deleted.')
      const key=dedupeKey||('upsert:'+table+':'+(payload.id||payload.measured_on||offlineUuid()))
      const previous=queue.find(op=>op.userId===userId&&op.table===table&&op.dedupeKey===key)
      // Consecutive edits of the same unsynced row retain its original base.
      const base=previous?.baseRevision||(previous&&baseRevision?{kind:'unknown'}:baseRevision)
      const next={id:offlineUuid(),kind:'upsert',userId,table,payload,onConflict,dedupeKey:key,createdAt:new Date().toISOString(),...(base?{baseRevision:base}:{}),...(table==='training_sessions'&&completionGroup&&communityConsent&&typeof communityConsent.bodyweight==='boolean'?{communityConsent:{bodyweight:communityConsent.bodyweight}}:{}),...((completionGroup||previous?.completionGroup)?{completionGroup:completionGroup||previous.completionGroup}:{}),...((strengthGroup||previous?.strengthGroup)?{strengthGroup:true}:{}),...((needsReview||previous?.needsReview)?{needsReview:true}:{})}
      // Track a chain of replacements of the same planned workout while a
      // network replay is in flight. This is local-only metadata, not a row.
      if(table==='planned_workouts'&&previous&&previous.payload?.id===payload.id&&payload.user_id===userId)
       next.editLineage=previous.editLineage||previous.id
      queue=queue.filter(op=>!(op.userId===userId&&op.table===table&&op.dedupeKey===key))
      queue.push(next);added.push(next)
    }
    check()
    clearTimeout(waitingTimer)
    await writeQueue(queue)
    return added
  })
  return waiting?Promise.race([pending,waiting]).finally(()=>clearTimeout(waitingTimer)):pending
}
// Candidate account-deletion helper: only after authenticated server
// confirmation and after the root lifecycle has stopped this account's writes.
// Retain other accounts' operations in both queue formats.
export async function purgeDeletedAccountOfflineQueue({userId,confirmedDeletedUserId}={}){
  if(typeof userId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)||confirmedDeletedUserId!==userId)
    throw Error('Account deletion must be confirmed by the server first')
  if(activeSyncOwner===undefined||activeSyncOwner===userId)throw Error('Stop the deleted account before cleaning its queue')
  await syncInFlight.get(userId)?.catch(()=>{})
  return browserLock('workset-offline-sync-v2:'+userId,()=>exclusive(async()=>{
    if(activeSyncOwner===userId)throw Error('Deleted account is still active')
    await refreshQueue()
    const before=queueRead()
    const owns=op=>op?.userId===userId&&(!op.payload?.user_id||op.payload.user_id===userId)
    const retained=before.filter(op=>!owns(op))
    const legacy=legacyQueue()
    const legacyRetained=legacy.filter(op=>!owns(op))
    const saved=await writeQueue(retained)
    const legacyOK=storageSet(LEGACY_QUEUE_KEY,JSON.stringify(legacyRetained))
    // Verify every existing persistence layer. A partial cleanup must be retried.
    const local=localSnapshot()
    const durable=await durableRead(DURABLE_QUEUE_KEY)
    const complete=legacyOK&&!legacyQueue().some(op=>op.userId===userId)
      &&local.rev===saved.rev&&!local.ops.some(op=>op.userId===userId)
      &&(typeof indexedDB==='undefined'||(durable?.rev===saved.rev&&!durable.ops.some(op=>op.userId===userId)))
      &&!retained.some(op=>op.userId===userId)
    return {removed:before.length-retained.length,complete}
  }))
}
export async function queueUpsert(operation,options){return (await queueUpserts([operation],options))[0]}
export function pendingUpsertsForTable(userId,table){
  if(!userId||!table)return []
  return queueRead().filter(op=>op.userId===userId&&op.table===table&&op.payload?.user_id===userId).map(op=>({...op.payload}))
}
export function pendingCompletedWorkouts(userId){
  if(!userId)return []
  return queueRead().filter(op=>op.userId===userId&&op.table==='training_sessions'&&
    op.payload?.user_id===userId&&op.payload?.completed_at).map(op=>({...op.payload,__pendingSync:true}))
}
export function mergePendingHistory(serverRows,pendingRows){
  const rows=new Map((serverRows||[]).map(row=>[row.id,row]))
  for(const row of pendingRows||[])if(!rows.has(row.id))rows.set(row.id,row)
  return [...rows.values()].sort((a,b)=>String(b.completed_at||'').localeCompare(String(a.completed_at||'')))
}
const queueNetworkFailure=async opts=>{
  try{
    await queueUpsert(opts)
    return {data:opts.payload,error:null,offline:true}
  }catch(error){return {data:null,error,offline:false}}
}
export async function upsertOfflineFirst(supabase,{userId,table,payload,onConflict='id',dedupeKey=null,select=false,single=false,baseRevision=null}){
  const opts={userId,table,payload,onConflict,dedupeKey,baseRevision}
  try{assertQueueOwner(userId,payload);assertCloudNutrition(table,payload);await hydrateOfflineQueue();await exclusive(refreshQueue)}catch(error){return {data:null,error,offline:false}}
  if(!isOnline()||!maySyncOwner(userId))return queueNetworkFailure(opts)
  // Drain previous offline edits before sending a newer online edit. Otherwise
  // reconnects could write an old queued set over the latest set.
  if(getPendingOfflineCount(userId)>0){
    const flushed=await syncOfflineQueue(supabase,userId)
    if(flushed.pending>0&&!canWriteIndependentWorkoutAfterReview(opts,flushed))return queueNetworkFailure(opts)
  }
  if(!maySyncOwner(userId))return queueNetworkFailure(opts)
  try{
    if(isGuardedQueuedWorkout(opts)||isRevisionGuarded(opts)){
      const result=await replayDiaryEdit(supabase,guardedQueueOperation(opts),{canWrite:()=>maySyncOwner(userId)})
      if(result.error?.code==='WORKSET_REPLAY_CONFLICT'){
        const queued=await queueNetworkFailure({...opts,needsReview:true})
        return {...queued,conflict:!queued.error}
      }
      if(result.error&&isOfflineError(result.error))return queueNetworkFailure(opts)
      return {...result,offline:false}
    }
    let query=supabase.from(table).upsert(payload,{onConflict})
    if(select)query=query.select('*')
    if(single)query=query.single()
    const result=await query
    if(result.error&&isOfflineError(result.error))return queueNetworkFailure(opts)
    return {...result,offline:false}
  }catch(error){
    if(isOfflineError(error))return queueNetworkFailure(opts)
    return {data:null,error,offline:false}
  }
}
// Linked completion rows share a plan identity and, where available, the
// shared-session identity. A conflict pauses its remaining local counterparts.
function relatedWorkoutOperations(seed,queue){
 const owned=queue.filter(op=>op.userId===seed.userId&&op.payload?.user_id===seed.userId&&isGuardedQueuedWorkout(op))
 const tokens=op=>[
  op.completionGroup?'plan:'+op.completionGroup:null,
  isStrengthMaxTable(op.table)?'strength:'+op.userId:null,
  op.table==='planned_workouts'&&op.payload.id?'plan:'+op.payload.id:null,
  op.table==='training_sessions'&&op.payload.planned_workout_id?'plan:'+op.payload.planned_workout_id:null,
  op.table==='training_sessions'&&op.payload.shared_session_id?'shared:'+op.payload.shared_session_id:null,
  op.table==='session_results'&&op.payload.session_id?'shared:'+op.payload.session_id:null,
 ].filter(Boolean)
 const ids=new Set([seed.id]),keys=new Set(tokens(seed))
 let changed=true
 while(changed){
  changed=false
  for(const op of owned)if(!ids.has(op.id)&&tokens(op).some(key=>keys.has(key))){
   ids.add(op.id);for(const key of tokens(op))keys.add(key);changed=true
  }
 }
 return ids
}
// A paused conflict is not a network outage. Do not make every subsequent
// workout edit wait behind an unrelated record that requires human review.
// Restrict the exception to revision-guarded workout rows and preserve
// same-row, completion-group, shared-session and strength-pair ordering.
function canWriteIndependentWorkoutAfterReview(opts,flushed){
 if(flushed.error?.code!=='WORKSET_REPLAY_CONFLICT'||!isGuardedQueuedWorkout(opts)||!isRevisionGuarded(guardedQueueOperation(opts)))return false
 const pending=queueRead().filter(op=>op.userId===opts.userId)
 if(!pending.length)return true
 if(pending.some(op=>!op.needsReview||op.payload?.user_id!==opts.userId))return false
 const seed={...opts,id:Symbol('new workout edit')}
 const linked=relatedWorkoutOperations(seed,pending)
 return !pending.some(op=>{
  if(linked.has(op.id))return true
  if(op.table!==opts.table)return false
  if(isStrengthMaxTable(op.table))return true
  const key=op.table==='session_results'?'session_id':'id'
  return !opts.payload?.[key]||!op.payload?.[key]||opts.payload[key]===op.payload[key]||
   Boolean(opts.dedupeKey&&opts.dedupeKey===op.dedupeKey)
 })
}
// A newer local autosave can replace the queued operation while its older
// request is in flight. Advance its base only from an exact, confirmed
// receipt for the same replacement chain. The next replay still uses CAS
// against the account revision and therefore rejects a real remote edit.
function advanceConfirmedPlanBase(previous,next,receipt){
 if(previous.table!=='planned_workouts'||next.table!==previous.table||
    previous.completionGroup||next.completionGroup||previous.needsReview||next.needsReview||
    previous.userId!==next.userId||next.payload?.user_id!==previous.userId||
    previous.payload?.id!==next.payload?.id||previous.dedupeKey!==next.dedupeKey||
    next.editLineage!==(previous.editLineage||previous.id)||
    !['insert','update'].includes(previous.baseRevision?.kind)||
    !sameReviewedDiaryRow(previous.baseRevision,next.baseRevision)||
    !matchesAppliedDiaryPayload(receipt,previous.payload)||
    receipt?.user_id!==previous.userId||receipt?.id!==previous.payload?.id||
    !['planned','started'].includes(receipt?.status)||receipt?.workout?.cancelled_explicitly||
    !['planned','started'].includes(next.payload?.status)||next.payload?.workout?.cancelled_explicitly)
  return next
 const base=diaryBaseRevision(receipt)
 return base.kind==='update'?{...next,baseRevision:base}:next
}
async function markWorkoutReview(op){
 await exclusive(async()=>{
  await refreshQueue()
  if(!queueRead().some(item=>item.id===op.id))return
  const ids=relatedWorkoutOperations(op,queueRead())
  if(queueRead().some(item=>ids.has(item.id)&&!item.needsReview))
   await writeQueue(queueRead().map(item=>ids.has(item.id)?{...item,needsReview:true}:item))
 })
}
// New completion batches must never fall back to three independent writes.
// Older partial batches are retained for explicit review rather than repaired
// by guessing which records were committed before an interrupted sync.
function completionBatch(op,queue){
 const planId=op.completionGroup
 if(!planId)return null
 const rows=queue.filter(item=>item.userId===op.userId&&item.completionGroup===planId)
 const plan=rows.find(item=>item.table==='planned_workouts')
 const session=rows.find(item=>item.table==='training_sessions')
 const shared=rows.find(item=>item.table==='session_results')
 const valid=plan?.payload?.id===planId&&plan.payload.status==='completed'&&
  session?.payload?.planned_workout_id===planId&&session.baseRevision?.kind==='insert'&&
  ['insert','update'].includes(plan.baseRevision?.kind)&&
  rows.every(item=>item.payload?.user_id===op.userId&&!item.needsReview)&&
  rows.length===(session?.payload?.shared_session_id?3:2)&&
  (session?.payload?.shared_session_id?shared?.payload?.session_id===session.payload.shared_session_id&&shared.baseRevision?.kind==='insert':!shared)
 return {rows,valid,plan,session,shared}
}
async function replayCompletionBatch(client,batch,userId){
 if(!batch.valid)return {error:replayConflict('training_sessions')}
 if(!maySyncOwner(userId)||!batch.rows.every(row=>queueRead().some(item=>item.id===row.id)))return {error:ownerChangedError()}
 const response=await client.rpc('workset_complete_workout',{
  p_plan:batch.plan.payload,p_plan_base:batch.plan.baseRevision,
  p_session:batch.session.payload,p_shared:batch.shared?.payload??null
 })
 if(response.error){
  if(['40001','23505','23503','42501'].includes(response.error.code))return {error:replayConflict('training_sessions')}
  return response
 }
 if(response.data?.committed!==true||response.data.session_id!==batch.session.payload.id)
  return {error:new Error('Workout completion receipt was not confirmed; saved locally.')}
 return {error:null,sharedTextWithheld:response.data.shared_text_withheld===true}
}
function strengthBatch(op,queue){
 if(!isStrengthMaxTable(op.table)||!op.strengthGroup)return null
 const rows=queue.filter(item=>item.userId===op.userId&&isStrengthMaxTable(item.table))
 const one=rows.find(item=>item.table==='one_rep_maxes')
 const training=rows.find(item=>item.table==='training_maxes')
 const valid=rows.length===2&&one&&training&&rows.every(item=>item.strengthGroup&&!item.needsReview&&item.payload?.user_id===op.userId&&['insert','update'].includes(item.baseRevision?.kind))&&one.payload.updated_at===training.payload.updated_at
 return {rows,one,training,valid}
}
async function replayStrengthBatch(client,batch,userId){
 if(!batch.valid)return {error:replayConflict('one_rep_maxes')}
 if(!maySyncOwner(userId)||!batch.rows.every(row=>queueRead().some(item=>item.id===row.id)))return {error:ownerChangedError()}
 const result=await client.rpc('workset_save_strength_maxes',{
  p_one:batch.one.payload,p_one_base:batch.one.baseRevision,
  p_training:batch.training.payload,p_training_base:batch.training.baseRevision
 })
 if(result.error)return ['40001','23505','42501'].includes(result.error.code)?{error:replayConflict('one_rep_maxes')}:result
 return result.data?.committed===true&&result.data.user_id===userId?{error:null}:{error:new Error('Strength maxima save not confirmed; saved locally.')}
}
export function syncOfflineQueue(supabase,userId){
  if(!userId)return Promise.resolve({synced:0,pending:0})
  if(syncInFlight.has(userId))return syncInFlight.get(userId)
  const run=browserLock('workset-offline-sync-v2:'+userId,async()=>{
    await hydrateOfflineQueue()
    await exclusive(refreshQueue)
    if(!maySyncOwner(userId))return {synced:0,pending:getPendingOfflineCount(userId),error:ownerChangedError()}
    if(!isOnline())return {synced:0,pending:getPendingOfflineCount(userId),offline:true}
    let synced=0,lastError=null
    for(const op of queueRead().filter(item=>item.userId===userId)){
      if(!isOnline())break
      if(!maySyncOwner(userId)){lastError=ownerChangedError();break}
      // Another tab may have replaced this operation while a request was in flight.
      if(!queueRead().some(item=>item.id===op.id))continue
      try{
        assertQueueOwner(userId,op.payload)
        assertCloudNutrition(op.table,op.payload)
        const guarded=guardedQueueOperation(op)
        if(isGuardedQueuedWorkout(op)){
          const group=relatedWorkoutOperations(op,queueRead())
          if(!isRevisionGuarded(guarded)||queueRead().some(item=>group.has(item.id)&&item.needsReview)){
            await markWorkoutReview(op);lastError=replayConflict(op.table);continue
          }
        }
        const batch=completionBatch(op,queueRead())||strengthBatch(op,queueRead())
        if(batch){
          const result=await (batch.one?replayStrengthBatch:replayCompletionBatch)(supabase,batch,userId)
          if(result.error){
            lastError=result.error
            if(result.error.code==='WORKSET_REPLAY_CONFLICT'){await markWorkoutReview(op);continue}
            break
          }
          await exclusive(async()=>{
            await refreshQueue()
            const ids=new Set(batch.rows.map(item=>item.id))
            await writeQueue(queueRead().filter(item=>!ids.has(item.id)))
          })
          synced+=batch.rows.length
          if(result.sharedTextWithheld&&batch.session&&maySyncOwner(userId)){
            try{window.dispatchEvent(new CustomEvent('workset:shared-text-withheld',{detail:{userId,sessionId:batch.session.payload.id}}))}catch{}
          }
          if(batch.session?.communityConsent){
            let diagnostic=null
            const outcome=await publishConfirmedCommunityWorkout(supabase,{row:batch.session.payload,plan:batch.plan.payload,consent:batch.session.communityConsent,canWrite:()=>maySyncOwner(userId)&&isOnline(),onDiagnostic:value=>{diagnostic=value}})
            try{window.dispatchEvent(new CustomEvent('workset:community-share-result',{detail:{userId,sessionId:batch.session.payload.id,outcome,diagnostic}}))}catch{}
          }
          continue
        }
        const result=isRevisionGuarded(guarded)?await replayDiaryEdit(supabase,guarded,{canWrite:()=>maySyncOwner(userId)&&queueRead().some(item=>item.id===op.id)}):await supabase.from(op.table).upsert(op.payload,{onConflict:op.onConflict})
        if(result.error){
          lastError=result.error
          if(result.error.code==='WORKSET_REPLAY_CONFLICT'){
            if(isGuardedQueuedWorkout(op))await markWorkoutReview(op)
            else await exclusive(async()=>{
              await refreshQueue()
              if(queueRead().some(item=>item.id===op.id&&!item.needsReview))
                await writeQueue(queueRead().map(item=>item.id===op.id?{...item,needsReview:true}:item))
            })
            continue
          }
          break
        }
        // Don't remove a newer edit that replaced the same dedupe key while
        // this network request was in flight.
        await exclusive(async()=>{
          await refreshQueue()
          const rows=queueRead()
          if(rows.some(item=>item.id===op.id)){
            await writeQueue(rows.filter(item=>item.id!==op.id))
          }else if(maySyncOwner(userId)&&isRevisionGuarded(guarded)){
            const next=rows.map(item=>advanceConfirmedPlanBase(op,item,result.data))
            if(next.some((item,index)=>item!==rows[index]))await writeQueue(next)
          }
        })
        synced++
      }catch(error){lastError=error;break}
    }
    const pending=getPendingOfflineCount(userId)
    // A completed replay may have been initiated by a save rather than App's
    // retry effect. Publish the owner-scoped final outcome to every UI caller.
    if(!pending)lastError=null
    const error=lastError?.message||null
    emitOfflineChange({userId,synced,pending,error,errorCode:lastError?.code||null,settled:true})
    if(synced>0){
      try{window.dispatchEvent(new CustomEvent('workset:offline-synced',{detail:{synced,pending}}))}catch{}
    }
    return {synced,pending,error:lastError}
  })
  syncInFlight.set(userId,run)
  run.finally(()=>{if(syncInFlight.get(userId)===run)syncInFlight.delete(userId)}).catch(()=>{})
  return run
}

// Conflict review is read-only until the user explicitly chooses a version.
// An operation ID identifies the exact local edit reviewed, not just its row.
const reviewable=(userId,opId)=>queueRead().find(op=>op.id===opId&&op.userId===userId&&op.payload?.user_id===userId&&op.needsReview&&(isGuardedQueuedWorkout(op)||isRevisionGuarded(guardedQueueOperation(op))))
const requireReviewOwner=userId=>{if(activeSyncOwner!==userId||!isOnline())throw Error('Reconnect with the original account to review this edit.')}
async function readReviewRow(client,op){
 const key=isStrengthMaxTable(op.table)?'user_id':op.table==='session_results'?'session_id':'id'
 if(!op.payload[key])throw Error('The saved edit is missing its record identity. Export the device copy instead.')
 const reply=await client.from(op.table).select('*').eq(key,op.payload[key]).eq('user_id',op.userId).maybeSingle()
 if(reply.error)throw Error('Could not read the account version. Your edit is still saved.')
 if(reply.data&&(reply.data[key]!==op.payload[key]||reply.data.user_id!==op.userId))throw Error('Unexpected account record')
 if(!reply.data&&op.table==='training_sessions'&&op.payload.planned_workout_id){
  const related=await client.from(op.table).select('*').eq('planned_workout_id',op.payload.planned_workout_id).eq('user_id',op.userId).maybeSingle()
  if(related.error)throw Error('Could not read the related account workout. Your edit is still saved.')
  if(related.data&&(related.data.user_id!==op.userId||related.data.planned_workout_id!==op.payload.planned_workout_id))throw Error('Unexpected account workout')
  return related.data??null
 }
 return reply.data??null
}
export async function inspectDiaryConflict(client,userId,opId){
 requireReviewOwner(userId)
 await refreshOfflineQueue()
 const op=reviewable(userId,opId)
 if(!op)throw Error('This edit changed. Reload saved edits.')
 assertCloudNutrition(op.table,op.payload)
 const server=await readReviewRow(client,op)
 requireReviewOwner(userId)
 await refreshOfflineQueue()
 requireReviewOwner(userId)
 if(!reviewable(userId,opId))throw Error('This edit changed. Reload saved edits.')
 return {id:op.id,table:op.table,local:op.payload,server}
}
// Keep device: rebase the exact queued edit on the reviewed server version,
// retaining it durably until the normal conditional replay confirms success.
// Keep account: persist the confirmed server version before dropping the edit.
export async function resolveDiaryConflict(client,{userId,review,choice,persistAccountVersion}){
 requireReviewOwner(userId)
 if(!review||!['device','account'].includes(choice))throw Error('Choose a reviewed version.')
 return browserLock('workset-offline-sync-v2:'+userId,()=>exclusive(async()=>{
  requireReviewOwner(userId)
  await refreshQueue()
  const op=reviewable(userId,review.id)
  if(!op||op.table!==review.table||!sameReviewedDiaryRow(op.payload,review.local))throw Error('This edit changed. Review it again.')
  const server=await readReviewRow(client,op)
  requireReviewOwner(userId)
  await refreshQueue()
  if(!reviewable(userId,op.id)||!sameReviewedDiaryRow(server,review.server))throw Error('A version changed. Review it again.')
  if(isGuardedQueuedWorkout(op))throw Error('Use workout recovery to resolve this record without bypassing the history audit.')
  if(choice==='device'){
   // A physically missing row could be a deliberate deletion. Never recreate
   // it silently; the user can instead copy its details into a new entry.
   if(!server)throw Error('The account record is missing. Create a new entry instead of restoring its old identifier.')
   const base=diaryBaseRevision(server)
   if(base.kind!=='update')throw Error('The account version has no usable revision.')
   const replacement={...op,id:offlineUuid(),baseRevision:base,payload:{...op.payload,updated_at:new Date().toISOString()},needsReview:false}
   assertCloudNutrition(replacement.table,replacement.payload)
   await writeQueue(queueRead().map(item=>item.id===op.id?replacement:item))
   return {queued:true}
  }
  if(typeof persistAccountVersion!=='function'||persistAccountVersion({table:op.table,id:op.payload.id,row:server})!==true)
   throw Error('Could not save the account version locally. Your edit is still preserved.')
  requireReviewOwner(userId)
  await writeQueue(queueRead().filter(item=>item.id!==op.id))
  return {queued:false}
 }))
}

// Workout recovery is intentionally separate from raw diary replacement.
// Save the full local edit in an account-scoped recovery copy before retiring
// a conflicted operation; never update completed history outside its audit RPC.
const workoutRecoveryKey='workout-conflict-recovery-v1'
export function readWorkoutRecoveryCopies(userId){
 if(activeSyncOwner!==userId||!userId)return []
 const copies=readOfflineState(userId,workoutRecoveryKey,[])
 return Array.isArray(copies)?copies.filter(item=>item?.local?.user_id===userId):[]
}
export async function keepDeviceActiveWorkout(client,{userId,review}){
 requireReviewOwner(userId)
 return browserLock('workset-offline-sync-v2:'+userId,()=>exclusive(async()=>{
  requireReviewOwner(userId);await refreshQueue()
  const op=reviewable(userId,review?.id)
  if(!op||op.table!=='planned_workouts'||op.completionGroup||review.table!==op.table||
     !sameReviewedDiaryRow(op.payload,review.local)||op.payload.status!=='started'||op.payload.workout?.cancelled_explicitly)
   throw Error('Only an active workout draft can be resumed this way.')
  const server=await readReviewRow(client,op)
  requireReviewOwner(userId);await refreshQueue();requireReviewOwner(userId)
  if(!reviewable(userId,op.id)||!sameReviewedDiaryRow(server,review.server)||
     !server||!['started','planned'].includes(server.status)||server.workout?.cancelled_explicitly||
     relatedWorkoutOperations(op,queueRead()).size!==1)
   throw Error('The account workout changed or has a linked completion. Review it again.')
  const base=diaryBaseRevision(server)
  if(base.kind!=='update')throw Error('The account workout has no usable revision.')
  // Preserve account schedule/metadata and reapply only reviewed workout progress.
  const replacement={...op,id:offlineUuid(),baseRevision:base,needsReview:false,
   payload:{...server,status:'started',workout:op.payload.workout,updated_at:new Date().toISOString()}}
  const archived={id:op.id,table:op.table,local:op.payload,savedAt:new Date().toISOString()}
  const copies=readWorkoutRecoveryCopies(userId)
  if(!writeOfflineState(userId,workoutRecoveryKey,[archived,...copies.filter(item=>item.id!==op.id)]))throw Error('Could not retain recovery copy. Pending workout unchanged.')
  await writeQueue(queueRead().map(item=>item.id===op.id?replacement:item))
  return {queued:true}
 }))
}

export async function keepAccountWorkoutConflict(client,{userId,review}){
 requireReviewOwner(userId)
 return browserLock('workset-offline-sync-v2:'+userId,()=>exclusive(async()=>{
  requireReviewOwner(userId);await refreshQueue()
  const op=reviewable(userId,review?.id)
  if(!op||!isGuardedQueuedWorkout(op)||op.table!==review.table||!sameReviewedDiaryRow(op.payload,review.local))throw Error('This workout edit changed. Review it again.')
  const server=await readReviewRow(client,op)
  requireReviewOwner(userId);await refreshQueue();requireReviewOwner(userId)
  if(!reviewable(userId,op.id)||!sameReviewedDiaryRow(server,review.server))throw Error('The account workout changed. Review it again.')
  const archived={id:op.id,table:op.table,local:op.payload,savedAt:new Date().toISOString()}
  const copies=readWorkoutRecoveryCopies(userId)
  if(!writeOfflineState(userId,workoutRecoveryKey,[archived,...copies.filter(item=>item.id!==op.id)]))throw Error('Could not retain the recovery copy. Your pending workout is unchanged.')
  // Remove stale cache projections, not unrelated workouts. Root refresh
  // will load the authoritative account records again after resolution.
  const core=readOfflineState(userId,'app-core',null)
  if(core){
   const next={...core}
   if(op.table==='planned_workouts'){
    for(const field of ['plannedToday','resumeStandalonePlan'])if(next[field]?.id===op.payload.id)next[field]=null
   }else if(op.table==='training_sessions'){
    for(const field of ['todayCompletedWorkouts','completedTrainingSessions'])if(Array.isArray(next[field]))
     next[field]=next[field].filter(row=>row.id!==op.payload.id)
   }
   if(!writeOfflineState(userId,'app-core',next))throw Error('Could not refresh the local workout cache. Your pending workout is unchanged.')
  }
  requireReviewOwner(userId)
  // Related pending completion records must be reviewed independently,
  // rather than published automatically when their counterpart is retired.
  const related=relatedWorkoutOperations(op,queueRead())
  const next=queueRead().filter(item=>item.id!==op.id).map(item=>related.has(item.id)?{...item,needsReview:true}:item)
  await writeQueue(next)
  return archived
 }))
}

// Durable queue contents take precedence over a stale app-core snapshot after an abrupt close.
// A newly created workout may have reached durable storage before React cached the active screen.
export function reconcileCachedWorkouts(userId,cached={},today,{preferredId=null,cancelledIds=[],cancelledBefore=0}={}){
 const pending=pendingCompletedWorkouts(userId)
 const plans=pendingUpsertsForTable(userId,'planned_workouts')
 const completedIds=new Set(pending.map(row=>row.planned_workout_id).filter(Boolean))
 const restore=row=>{
  if(!row?.id||completedIds.has(row.id)||cancelledIds.includes(row.id))return null
  if(row.user_id!=null&&row.user_id!==userId)return null
  const latest=plans.findLast(item=>item.id===row.id)||row
  if(!['planned','started'].includes(latest.status)||latest.workout?.cancelled_explicitly)return null
  const created=Date.parse(latest.created_at||'')
  if(latest.id!==preferredId&&cancelledBefore&&Number.isFinite(created)&&created<=cancelledBefore)return null
  return latest
 }
 const cachedActive=restore(cached.plannedToday)
 // Do not resurrect an arbitrary historical or automatically generated plan.
 // Recover a current-day explicit start, or the exact remembered active ID.
 const candidates=plans.filter(row=>row.id===preferredId||
   (row.scheduled_date===today&&row.status==='started'&&row.workout?.started_explicitly))
   .map(restore).filter(Boolean)
 const preferred=candidates.find(row=>row.id===preferredId)
 const newest=candidates.sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0]
 const plannedToday=preferred||cachedActive||newest||null
 const resumeStandalonePlan=restore(cached.resumeStandalonePlan)
 return {plannedToday,resumeStandalonePlan:resumeStandalonePlan?.id===plannedToday?.id?null:resumeStandalonePlan,completedTrainingSessions:mergePendingHistory(cached.completedTrainingSessions,pending),todayCompletedWorkouts:mergePendingHistory((cached.todayCompletedWorkouts||[]).filter(row=>row.session_date===today||(!row.session_date&&String(row.completed_at||'').slice(0,10)===today)),pending.filter(row=>row.session_date===today))}
}

// Capture the queue BEFORE a server read: a concurrent replay can drain the
// queue while the server returns a snapshot taken before the replay committed.
export async function capturePendingWorkoutReads(userId){
 await hydrateOfflineQueue()
 await exclusive(refreshQueue)
 return {userId,plans:pendingUpsertsForTable(userId,'planned_workouts'),completed:pendingCompletedWorkouts(userId)}
}
export function mergePendingWorkoutReads(userId,{activeRows=[],completedRows=[],today,preferredId=null,before=null}={}){
 const prior=before?.userId===userId?before:{plans:[],completed:[]}
 const plans=new Map([...prior.plans,...pendingUpsertsForTable(userId,'planned_workouts')].map(row=>[row.id,row]))
 const pending=new Map([...prior.completed,...pendingCompletedWorkouts(userId)].map(row=>[row.id,row]))
 const owned=row=>row?.id&&(row.user_id==null||row.user_id===userId)
 const completed=mergePendingHistory((completedRows||[]).filter(owned),[...pending.values()])
 const terminal=new Set(completed.map(row=>row.planned_workout_id).filter(Boolean))
 const active=new Map((activeRows||[]).filter(owned).map(row=>[row.id,row]))
 for(const row of plans.values()){
  if(!owned(row))continue
  const server=active.get(row.id)
  if(!['planned','started'].includes(row.status)||row.workout?.cancelled_explicitly){
   active.delete(row.id);continue
  }
  if(terminal.has(row.id))continue
  const newerServer=server&&Date.parse(server.updated_at||'')>Date.parse(row.updated_at||'')
  if(server&&!newerServer)active.set(row.id,row)
  else if(!server&&(row.id===preferredId||(row.scheduled_date===today&&row.status==='started'&&row.workout?.started_explicitly)))active.set(row.id,row)
 }
 for(const id of terminal)active.delete(id)
 return {activeRows:[...active.values()],completedRows:completed,pendingPlanIds:new Set(plans.keys())}
}
