import {erasedOnDevice} from './deviceErasure.js'
// Crash recovery is intentionally narrower than the signed-in account backup.
// No cached social data, session tokens, arbitrary localStorage entries or
// ownerless legacy drafts may be exported from the crash screen.
let currentOwner=null
export function setRecoveryOwner(userId){currentOwner=typeof userId==='string'&&userId?userId:null}
export const recoveryOwner=()=>currentOwner
const parse=(raw,fallback=null)=>{try{return JSON.parse(raw)||fallback}catch{return fallback}}
const keyFor=(owner,id)=>'workset-local-draft-v2:'+owner+':'+id
const personalTables=new Set(['planned_workouts','training_sessions','workout_logs','nutrition_preferences','nutrition_foods','nutrition_entries','hydration_entries','body_measurements','training_goals','one_rep_maxes','training_maxes','user_program_tracking','workout_templates','exercise_substitutions','whiteboard_notes','whiteboard_drawings'])
export function buildLocalRecovery({owner,storage,queue=[],durableDrafts=[],now=new Date().toISOString()}={}){
 if(!owner||!storage||erasedOnDevice(owner,storage))throw Error('Sign in to recover local workout data.')
 const session=parse(storage.getItem('workset-offline-session-v1'))
 if(session?.user?.id!==owner)throw Error('Reload and sign in to recover your account data.')
 const entries={}
 const prefix='workset-local-draft-v2:'+owner+':'
 const legacyPrefix='wb-planned-draft-'
 const addDraft=(key,record)=>{
  if(!record||!Number.isFinite(Number(record.savedAt))||!record.value||typeof record.value!=='object')return
  const existing=parse(entries[key])
  if(!existing||Number(record.savedAt)>=Number(existing.savedAt))entries[key]=JSON.stringify(record)
 }
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i)
  if(typeof key!=='string')continue
  if(key.startsWith(prefix)&&key.length>prefix.length)addDraft(key,parse(storage.getItem(key)))
  else if(key.startsWith(legacyPrefix)&&!key.startsWith('wb-planned-draft-ts-')&&!key.startsWith('wb-planned-draft-user-')){
   const id=key.slice(legacyPrefix.length)
   if(id&&storage.getItem('wb-planned-draft-user-'+id)===owner)
    addDraft(keyFor(owner,id),{savedAt:Number(storage.getItem('wb-planned-draft-ts-'+id)||0),value:parse(storage.getItem(key))})
  }
 }
 for(const {key,value} of durableDrafts){
  const dp='draft:'+owner+':'
  if(typeof key==='string'&&key.startsWith(dp)&&key.length>dp.length)addDraft(keyFor(owner,key.slice(dp.length)),value)
 }
 const owned=queue.filter(op=>op?.userId===owner&&op?.payload?.user_id===owner&&op.kind==='upsert'&&personalTables.has(op.table))
 if(owned.length)entries['workset-offline-queue-v2']=JSON.stringify({rev:Date.parse(now)||Date.now(),ops:owned})
 return {format:'WorkSet local recovery',version:2,exported_at:now,scope:'Current account personal drafts and pending edits only; not a full account backup',entries}
}
