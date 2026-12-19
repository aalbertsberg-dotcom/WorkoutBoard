import {diaryBaseRevision,sameReviewedDiaryRow} from './offlineDiaryRevision.js'
export const classicBase=(row,known=true)=>!known?{kind:'unknown'}:row?{...diaryBaseRevision(row),id:row.id}:{kind:'insert'}
export function classicDraft(raw,found,known=true,normalize=value=>value){
 const account=normalize(found?.workout||null)
 const base=classicBase(found,known)
 if(!raw)return {base,workout:account,dirty:false}
 if(raw.version===1&&raw.workout&&raw.base){
  if(raw.dirty)return {base:raw.base,workout:normalize(raw.workout),dirty:true}
  return {base,workout:account,dirty:false}
 }
 const device=normalize(raw)
 if(sameReviewedDiaryRow(device,account))return {base,workout:account,dirty:false}
 // Legacy raw drafts have no observed revision. Keep their data but require
 // an explicit reviewed choice before any network write.
 return {base:{kind:'unknown'},workout:device,dirty:true}
}
export const classicDraftEnvelope=(base,workout,dirty)=>({version:1,base,workout,dirty:Boolean(dirty)})

/** Only existing incomplete account logs or device drafts qualify for recovery.
 * Never create a new legacy workout or expose another account's drafts. */
export function legacyWorkoutRecoveryOptions({owner,programs={},lifts=[],history=[],storage=null}={}){
 if(!owner)return []
 const rows=new Map()
 const add=(programId,week,lift)=>{
  const program=programs[programId]
  if(!program||!Number.isInteger(week)||week<1||week>program.weeksCount||!lifts.includes(lift))return
  const key='wb-draft-'+owner+'-'+programId+'-'+week+'-'+lift
  rows.set(key,{key,programId,week,lift,name:program.name})
 }
 for(const row of history){
  if(row?.user_id!==owner||row.completed_at||!row.workout||row.workout.complete)continue
  const id=Object.keys(programs).find(key=>programs[key].dbName===row.program)
  if(id)add(id,Number(row.week),row.lift)
 }
 if(storage)try{
  const prefix='wb-draft-'+owner+'-'
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i)
   if(!key?.startsWith(prefix))continue
   const match=key.slice(prefix.length).match(/^(.+)-(\d+)-([^-]+)$/)
   if(!match)continue
   try{
    const raw=JSON.parse(storage.getItem(key)||'null')
    if(raw&&(raw.version===1?raw.dirty&&raw.workout:!raw.complete))add(match[1],Number(match[2]),match[3])
   }catch{}
  }
 }catch{}
 return [...rows.values()]
}
