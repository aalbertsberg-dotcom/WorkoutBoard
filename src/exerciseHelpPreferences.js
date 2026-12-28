import {erasedOnDevice} from './deviceErasure.js'
// Preferences are presentation only and scoped to the signed-in account/device.
export const EXPERIENCE=['Beginner','Intermediate','Advanced']
export const EXPLANATIONS=['Yes','Sometimes','No']
export const COACHING=['Simple','More guidance']
export const DEFAULT_EXERCISE_PREFS=Object.freeze({experience:'Intermediate',explanations:'No',coaching:'Simple'})
export function normalizeExercisePreferences(value,legacy=false){
 return {experience:EXPERIENCE.includes(value?.experience)?value.experience:DEFAULT_EXERCISE_PREFS.experience,explanations:EXPLANATIONS.includes(value?.explanations)?value.explanations:legacy?'Yes':'No',coaching:COACHING.includes(value?.coaching)?value.coaching:'Simple'}
}
export const exercisePreferencesKey=id=>'workset:exercise-help:v1:'+id
export const welcomePulseKey=id=>'workset:exercise-help-welcome-cue:v1:'+id
export const shouldWelcomePulse=(prefs,seen)=>!seen&&prefs.experience==='Beginner'&&prefs.explanations==='Yes'
export const highlightExerciseHelp=prefs=>prefs.explanations==='Yes'||(prefs.explanations==='Sometimes'&&prefs.experience==='Beginner')
export function readExercisePreferences(id,storage){
 if(!id||erasedOnDevice(id,storage))return normalizeExercisePreferences(null)
 try{return normalizeExercisePreferences(JSON.parse(storage.getItem(exercisePreferencesKey(id))||'null'),JSON.parse(storage.getItem('workset:guidance:v1:'+id)||'null')?.exercises===true)}catch{return normalizeExercisePreferences(null)}
}
export function writeExercisePreferences(id,value,storage){
 if(!id||erasedOnDevice(id,storage))return false
 try{storage.setItem(exercisePreferencesKey(id),JSON.stringify(normalizeExercisePreferences(value)));return true}catch{return false}
}
export function claimWelcomePulse(id,prefs,storage){
 if(!id||erasedOnDevice(id,storage))return false
 try{if(!shouldWelcomePulse(prefs,storage.getItem(welcomePulseKey(id))==='seen'))return false;storage.setItem(welcomePulseKey(id),'seen');return true}catch{return false}
}
