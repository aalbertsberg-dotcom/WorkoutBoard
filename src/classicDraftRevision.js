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
