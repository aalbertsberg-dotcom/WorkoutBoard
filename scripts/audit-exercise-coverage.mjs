// Run: node scripts/audit-exercise-coverage.mjs
// Vite resolves the same extensionless imports as the production app.
import {createServer} from 'vite'
import {writeFile} from 'node:fs/promises'
const server=await createServer({server:{middlewareMode:true},appType:'custom',logLevel:'error'})
try{
 const {allArchivePrograms}=await server.ssrLoadModule('/src/archivePrograms.js')
 const {MOVEMENTS}=await server.ssrLoadModule('/src/smartProgramBuilder.js')
 const {EXERCISE_HELP,getExerciseHelp,exerciseHelpChoices,exerciseHelpKey,exerciseHelpInstructionKind}=await server.ssrLoadModule('/src/exerciseHelpCatalog.js')
 const {EXERCISE_DIAGRAMS}=await server.ssrLoadModule('/src/exerciseDiagramData.js')
 const records=new Map(),errors=[],skipped=[]
 let sessions=0,occurrences=0
 function inspect(e,program,week,day){
  const name=String(e.name||'').trim(),prescription=String(e.prescription||'')
  // Source step labels are placeholders, not movement identities. Keep distinct prescriptions.
  const instructionKind=exerciseHelpInstructionKind(name)
  const placeholder=instructionKind==='source-placeholder'
  const key=exerciseHelpKey(name)+(placeholder?'|'+prescription:'')
  const guide=getExerciseHelp(name),choices=exerciseHelpChoices(name)
  const exact=guide&&EXERCISE_DIAGRAMS[guide.diagram]?.length>=2
  const validChoices=choices.length&&choices.every(n=>{const g=getExerciseHelp(n);return g&&EXERCISE_DIAGRAMS[g.diagram]?.length>=2})
  const status=exact?'exact':validChoices?'choice':instructionKind||'unresolved'
  if(!records.has(key))records.set(key,{name,status,count:0,programs:new Set(),samples:[]})
  const row=records.get(key);row.count++;row.programs.add(program)
  if(row.samples.length<3&&!row.samples.some(x=>x.prescription===prescription))row.samples.push({week,day,prescription})
  occurrences++
 }
 for(const p of allArchivePrograms){
  if(!p.getWeek||!p.weeksCount){skipped.push(p.id);continue}
  for(let week=1;week<=p.weeksCount;week++){
   try{for(const d of p.getWeek(week)||[]){sessions++;for(const e of d.exercises||[])inspect(e,p.id,week,d.title)}}catch(error){errors.push({program:p.id,week,error:String(error)})}
  }
 }
 const archiveOccurrences=occurrences
 for(const e of Object.values(MOVEMENTS).flat())inspect(e,'smart-builder',0,'movement catalog')
 const rows=[...records.values()].map(r=>({...r,programs:[...r.programs].sort()})).sort((a,b)=>a.status.localeCompare(b.status)||b.count-a.count||a.name.localeCompare(b.name))
 const statuses=Object.fromEntries(['exact','choice','session-instruction','source-placeholder','unresolved'].map(s=>[s,rows.filter(r=>r.status===s).length]))
 const occurrenceStatuses=Object.fromEntries(Object.keys(statuses).map(s=>[s,rows.filter(r=>r.status===s).reduce((n,r)=>n+r.count,0)]))
 const report={occurrenceStatuses,programs:allArchivePrograms.length,sessions,archiveOccurrences,occurrences,curatedGuides:EXERCISE_HELP.length,distinctRecords:rows.length,statuses,errors,skipped,rows}
 console.log(JSON.stringify({...report,rows:undefined},null,2))
 if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(report,null,2)+'\n')
 if(errors.length)process.exitCode=1
}finally{await server.close()}
