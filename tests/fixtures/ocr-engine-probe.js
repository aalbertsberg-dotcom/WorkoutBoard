import {Capacitor,registerPlugin} from '@capacitor/core'
import {recognizeWhiteboard} from '../../src/whiteboardOcr.js'
import {drawHandwrittenBoard} from './handwritten-board-probe.js'
// Synthetic printed fixture. Never substitute this for the original 178917.jpg.
window.runBoardOcrProbe=async({native,enhanced=false,requireAndroid=false,cancel=false,blank=false,handwritten=false,skewed=false}={})=>{
 const platform=Capacitor.getPlatform()
 const installed=Capacitor.isNativePlatform()&&platform==='android'
 if(requireAndroid&&!installed)throw Error('Probe is not in an installed Android WebView')
 const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=650
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1100,650)
 ctx.fillStyle='#111';ctx.font='bold 66px Arial, sans-serif'
 if(handwritten&&!blank)drawHandwrittenBoard(canvas)
 else if(!blank){ctx.fillText('12 SQUATS',90,180);ctx.fillText('8 PUSH UPS',90,340)}
 if(skewed){
  const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height
  copy.getContext('2d').drawImage(canvas,0,0)
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(3*Math.PI/180);ctx.scale(.88,.88);ctx.drawImage(copy,-canvas.width/2,-canvas.height/2);ctx.restore()
 }
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 const file=new File([blob],'synthetic-ocr-probe.png',{type:'image/png'})
 const phases=[],progress=[],controller=new AbortController(),started=performance.now()
 try{
  const result=await recognizeWhiteboard(file,{native,enhanced,signal:controller.signal,onPhase:phase=>{phases.push(phase);if(cancel&&phase==='Starting OCR engine')controller.abort()},onProgress:n=>progress.push(n)})
  return {...result,platform,installed,phases,progress,elapsedMs:Math.round(performance.now()-started)}
 }catch(error){return {error:error.message,platform,installed,phases,progress,elapsedMs:Math.round(performance.now()-started)}}
}

// Debug-only synthetic storage check, deliberately not the real Supabase key.
// No real credentials, remote authentication, account writes or deletion RPCs.
import {createAndroidAuthStorage} from '../../src/androidAuthStorage.js'
window.runSecureSessionProbe=async phase=>{
 if(!Capacitor.isNativePlatform()||Capacitor.getPlatform()!=='android')throw Error('Installed Android required')
 const key='workset-ci-synthetic-session-probe-v1'
 const adapter=createAndroidAuthStorage(registerPlugin('WorksetSecureSession'))
 const a=JSON.stringify({user:{id:'synthetic-owner-a'},access_token:'synthetic-a'})
 const b=JSON.stringify({user:{id:'synthetic-owner-b'},access_token:'synthetic-b'})
 const assert=(ok,message)=>{if(!ok)throw Error(message)}
 if(phase==='seed'){
  await adapter.removeItem(key)
  localStorage.setItem(key,a)
  assert(await adapter.getItem(key)===a,'Legacy migration failed')
  assert(localStorage.getItem(key)===null,'Legacy plaintext not removed')
 }else if(phase==='switch'){
  assert(await adapter.getItem(key)===a,'Owner A missing after process restart')
  await adapter.removeItem(key)
  assert(await adapter.getItem(key)===null,'Local sign-out storage removal failed')
  await adapter.setItem(key,b)
  assert(localStorage.getItem(key)===null,'Owner B plaintext present')
 }else if(phase==='verify'){
  assert(await adapter.getItem(key)===b,'Owner B missing after restart')
  assert(localStorage.getItem(key)===null,'Plaintext present after restart')
  await adapter.removeItem(key)
  assert(await adapter.getItem(key)===null,'Synthetic cleanup failed')
 }else throw Error('Unknown probe phase')
 return {phase,passed:true}
}
