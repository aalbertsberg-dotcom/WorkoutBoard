// Isolated UI diagnostic. Use the actual studio with injected local OCR and
// a synthetic session. No authentication, database calls or real workout start.
import {createRoot} from 'react-dom/client'
import {flushSync} from 'react-dom'
import WhiteboardWorkoutStudio from '../../src/WhiteboardWorkoutStudio.jsx'
import {WHITEBOARD_PREVIEW_KEY} from '../../src/WhiteboardWorkoutStudio.jsx'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function until(predicate,label){
 const end=performance.now()+120000
 while(performance.now()<end){
  const result=predicate();if(result)return result
  await sleep(50)
 }
 throw Error('Studio probe timed out: '+label)
}
const button=(root,label)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===label)
const click=(root,label)=>{const b=button(root,label);check(b&&!b.disabled,'Unavailable button '+label);b.click()}
const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase()
const setText=(node,text)=>{
 Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(node,text)
 node.dispatchEvent(new Event('input',{bubbles:true}))
}
export async function runStudioProbe({file,reference,scan}){
 const node=document.createElement('main');document.body.append(node)
 const root=createRoot(node),started=[]
 const user={id:'00000000-0000-4000-8000-000000000183',email:'diagnostic@example.invalid',email_confirmed_at:'2026-01-01T00:00:00Z',is_anonymous:false,app_metadata:{},user_metadata:{}}
 const mount=()=>flushSync(()=>root.render(<WhiteboardWorkoutStudio session={{user}} initialDraft={{title:'',format:'Other',minutes:'',steps:''}} recognizePhoto={scan} onStart={async value=>{started.push(value);return true}}/>))
 try{
  mount()
  const pick=await until(()=>node.querySelector('input[aria-label="Choose whiteboard photo"]'),'photo picker')
  const instructions=node.querySelector('textarea[aria-label="Workout instructions"]')
  const name=node.querySelector('input[aria-label="Workout name"]')
  const review=node.querySelector('.wod-review-check input')
  const start=()=>button(node,'Start reviewed workout')
  const save=()=>button(node,'Save privately')
  const submit=()=>button(node,'Submit for public review')
  const blocked=()=>[start(),save(),submit()].every(b=>b?.disabled)
  check(review.disabled&&blocked(),'Empty preview permitted a workout action')
  const transfer=new DataTransfer();transfer.items.add(file)
  pick.files=transfer.files;pick.dispatchEvent(new Event('change',{bubbles:true}))
  await until(()=>button(node,'Enhanced scan'),'photo loaded')
  click(node,'Enhanced scan')
  await until(()=>node.querySelector('[aria-label="Separate scan transcription"]'),'real OCR suggestion')
  check(norm(node.querySelector('[aria-label="Separate scan transcription"] pre').textContent)===norm(reference),'Incorrect real candidate suggestion')
  check(instructions.value===''&&name.value===''&&blocked()&&review.disabled,'Unapproved candidate altered the workout')
  click(node,'Use scan transcription')
  const dialog=await until(()=>document.querySelector('[role="alertdialog"][aria-label="Use scan transcription"]'),'explicit apply confirmation')
  click(dialog,'Use transcription')
  await until(()=>norm(instructions.value)===norm(reference)&&name.value==='Whiteboard workout'&&!review.disabled,'applied text and default title')
  check(!review.checked&&blocked(),'Applying suggestion bypassed review')
  review.click()
  await until(()=>!start().disabled&&!save().disabled&&!submit().disabled,'review unlock')
  setText(instructions,reference+'\n10 SEC REST')
  await until(()=>!review.checked&&blocked(),'manual edit resets review')
  setText(instructions,reference)
  await until(()=>norm(instructions.value)===norm(reference),'restore reviewed text')
  review.click()
  await until(()=>!start().disabled,'second review')
  click(node,'Start reviewed workout')
  await until(()=>started.length===1,'start callback')
  check(started[0].title==='Whiteboard workout'&&norm(started[0].steps.join('\n'))===norm(reference),'Start payload mismatch')
  return {passed:true,explicitApply:true,defaultTitle:true,reviewGates:true,editResetsReview:true,startCallback:true,storageKey:WHITEBOARD_PREVIEW_KEY}
 }finally{root.unmount();node.remove()}
}
