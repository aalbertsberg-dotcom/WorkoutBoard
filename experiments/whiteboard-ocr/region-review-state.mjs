// Review state: a scan suggestion is never an accepted workout.
export function startReview(report){
 if(!report?.requiresReview||!Array.isArray(report.regions)||!report.regions.length)throw Error('Missing scan review')
 const ids=new Set()
 const regions=report.regions.map(r=>{
  if(typeof r.id!=='string'||ids.has(r.id)||!['workout','annotation'].includes(r.kind)||typeof r.text!=='string'||typeof r.alternate!=='string'||r.requiresReview!==true)throw Error('Invalid review region')
  ids.add(r.id)
  return {id:r.id,kind:r.kind,raw:r.text,alternate:r.alternate,draft:r.text,confirmed:false}
 })
 return {regions,requiresReview:true}
}
export function editReview(state,id,value){
 if(typeof value!=='string'||!state.regions.some(r=>r.id===id))throw Error('Invalid review edit')
 return {...state,regions:state.regions.map(r=>r.id===id?{...r,draft:value,confirmed:false}:r)}
}
export function confirmRegion(state,id,confirmed){
 if(typeof confirmed!=='boolean'||!state.regions.some(r=>r.id===id))throw Error('Invalid review confirmation')
 return {...state,regions:state.regions.map(r=>r.id===id?{...r,confirmed}:r)}
}
export function reviewedPreview(state){
 if(!state?.regions?.length||!state.regions.every(r=>r.confirmed)||!state.regions.some(r=>r.kind==='workout'&&r.draft.trim()))return null
 return {workoutText:state.regions.filter(r=>r.kind==='workout').map(r=>r.draft.trim()).filter(Boolean).join('\n\n'),
  annotations:state.regions.filter(r=>r.kind==='annotation').map(r=>({id:r.id,text:r.draft})),
  localPreviewOnly:true}
}
