import {recognizeWhiteboard} from '../../src/whiteboardOcr.js'
// Developer-only, local origin. This page is not an application build entry.
const $=id=>document.getElementById(id)
if(!import.meta.env.DEV||!['127.0.0.1','localhost','[::1]'].includes(location.hostname)){
 $('probe').hidden=true
 $('status').textContent='Unavailable outside local development.'
}else{
 let controller=null
 const buttons=[$('normal'),$('enhanced')]
 const clear=()=>{$('result').value='';$('raw').textContent='';$('metrics').textContent=''}
 $('photo').addEventListener('change',()=>{controller?.abort();clear()})
 $('cancel').addEventListener('click',()=>controller?.abort())
 $('probe').addEventListener('submit',async event=>{
  event.preventDefault()
  if(controller)return
  const file=$('photo').files[0]
  if(!file)return
  const crop=Object.fromEntries(['left','right','top','bottom'].map(key=>[key,Number($(key).value)]))
  if(Object.values(crop).some(n=>!Number.isFinite(n)||n<0||n>80)||crop.left+crop.right>90||crop.top+crop.bottom>90){$('status').textContent='Invalid crop.';return}
  clear()
  controller=new AbortController()
  const signal=controller.signal
  const started=performance.now()
  buttons.forEach(b=>b.disabled=true)
  try{
   const result=await recognizeWhiteboard(file,{native:false,enhanced:event.submitter?.value==='enhanced',crop,signal,onPhase:phase=>{$('status').textContent=phase}})
   if(signal.aborted||$('photo').files[0]!==file)return
   $('result').value=result.text
   $('raw').textContent=result.rawText
   $('metrics').textContent='Confidence: '+result.confidence+' | '+result.method+' | '+Math.round(performance.now()-started)+' ms'
   $('status').textContent='Scan complete — review and correct the recognized text.'
  }catch(error){$('status').textContent=signal.aborted?'Scan cancelled.':String(error.message||error)}
  finally{controller=null;buttons.forEach(b=>b.disabled=false)}
 })
}
