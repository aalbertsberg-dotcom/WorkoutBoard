// Shared local interpretation/review boundary. Source adapters use existing
// parsers; destination writes remain with the canonical WorkSet editors.
import {draftFromBoardText,validateWod} from './reviewedWod.js'
import {inspectProgramFile,validateReviewedProgram} from './importedPrograms.js'

const textSources=new Set(['paste','whiteboard'])
const intents=new Set(['review','planned','completed'])
export function prepareWorkoutTextImport(text,{source='paste',intent='review',title=''}={}){
 if(!textSources.has(source))throw Error('Unsupported workout text source.')
 if(!intents.has(intent))throw Error('Choose a workout import purpose.')
 if(typeof text!=='string'||!text.trim())throw Error('Enter or scan workout instructions.')
 // Keep the original separate from the editable suggestion. Importing is not
 // permission to start/log anything. Explicit results interpretation comes
 // later; never turn a completed score into prescribed sets automatically.
 return {kind:'workout',source:{kind:source,text},intent,draft:draftFromBoardText(text,title),requiresReview:true}
}
export async function prepareProgramFileImport(file,options={}){
 const draft=await inspectProgramFile(file,options)
 return {kind:'program',source:{kind:'file',name:draft.sourceFile,format:draft.sourceFormat},intent:'planned',draft,requiresReview:true}
}
// One review contract, with format-specific validation retained. This is
// pure: even an approved review never writes, schedules or starts a workout.
export function reviewImport(kind,draft,reviewed=false){
 if(kind==='workout'){
  const checked=validateWod(draft)
  return {...checked,errors:checked.error?[checked.error]:[],valid:Boolean(checked.value),canCommit:reviewed===true&&Boolean(checked.value)}
 }
 if(kind==='program'){
  const errors=validateReviewedProgram(draft)
  const valid=draft?.canSave===true&&errors.length===0
  return {errors,valid,canCommit:reviewed===true&&valid}
 }
 throw Error('Unsupported import type.')
}
