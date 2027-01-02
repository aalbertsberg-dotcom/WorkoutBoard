import {importedProgramKey,normalizeProgramAuthor,normalizeReviewedProgram,validateReviewedProgram} from './importedPrograms.js'

const text=value=>typeof value==='string'&&Boolean(value.trim())
export function canEditImportedProgram(row,owner,tracking=[]){
 return Boolean(owner&&row?.owner_user_id===owner&&row.id&&text(row.updated_at)&&
  row.visibility==='private'&&row.status==='active'&&row.source_type==='manual'&&
  row.plan?.schema_version===1&&row.plan.reviewed===true&&row.plan.import_source==='spreadsheet'&&
  ['csv','xlsx'].includes(row.plan.source_format)&&text(row.plan.source_file)&&
  Array.isArray(row.plan.weeks)&&validateReviewedProgram({name:row.name,weeks:row.plan.weeks}).length===0&&
  Array.isArray(tracking)&&!tracking.some(t=>t.program_key===importedProgramKey(row.id)))
}
export function prepareImportedProgramEdit(row,owner){
 if(!canEditImportedProgram(row,owner))throw Error('This program is not eligible for editing.')
 const weeks=structuredClone(row.plan.weeks)
 return {name:row.name,sourceFile:row.plan.source_file,sourceFormat:row.plan.source_format,
  weeks,weeksCount:weeks.length,workoutCount:weeks.reduce((n,w)=>n+w.days.length,0),
  exerciseCount:weeks.reduce((n,w)=>n+w.days.reduce((m,d)=>m+d.exercises.length,0),0),
  issues:(Array.isArray(row.plan.import_warnings)?row.plan.import_warnings:[]).map(text=>({level:'warning',text:String(text)})),canSave:true}
}
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b))

// This client-side guard deliberately excludes any program with a tracking run
// or version. Existing version/history rows are never updated here. Database
// ownership and account gates remain authoritative; no service role is used.
export async function updateReviewedImportedProgram(client,{row,owner,draft,title,author,reviewed}){
 if(!canEditImportedProgram(row,owner)||reviewed!==true)throw Error('Review an eligible private program before saving.')
 const name=String(title??'').trim(),authorName=normalizeProgramAuthor(author)
 if(!authorName||!name||name.length>140||draft?.canSave!==true||validateReviewedProgram({...draft,name}).length)throw Error('Correct the program and author before saving.')
 const key=importedProgramKey(row.id)
 const [tracking,versions]=await Promise.all([
  client.from('user_program_tracking').select('id').eq('user_id',owner).eq('program_key',key).limit(1),
  client.from('program_versions').select('id').eq('user_id',owner).eq('program_key',key).limit(1)
 ])
 if(tracking.error||versions.error||!Array.isArray(tracking.data)||!Array.isArray(versions.data))throw Error('Could not confirm program history. Reconnect and retry.')
 if(tracking.data.length||versions.data.length)throw Error('Programs with training runs cannot be edited in place yet. Your existing training history is unchanged.')
 const normalized=normalizeReviewedProgram(draft)
 const plan={...row.plan,author_name:authorName,weeks:normalized.weeks}
 const payload={name,weeks_count:normalized.weekCount,plan,updated_at:new Date().toISOString()}
 const {data,error}=await client.from('program_library').update(payload)
  .eq('id',row.id).eq('owner_user_id',owner).eq('visibility','private').eq('status','active')
  .eq('source_type','manual').eq('updated_at',row.updated_at)
  .select('id,owner_user_id,name,visibility,status,source_type,updated_at,weeks_count,plan').maybeSingle()
 if(error||!data||data.id!==row.id||data.owner_user_id!==owner||data.name!==name||data.visibility!=='private'||
  data.status!=='active'||data.source_type!=='manual'||data.weeks_count!==normalized.weekCount||
  !same(data.plan,plan))throw Error('Update not confirmed. Reload the program before trying again; another device may have changed it.')
 return data
}
