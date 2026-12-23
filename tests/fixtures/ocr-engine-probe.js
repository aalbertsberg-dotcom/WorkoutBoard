import {Capacitor} from '@capacitor/core'
import {recognizeWhiteboard} from '../../src/whiteboardOcr.js'
// Synthetic printed fixture. Never substitute this for the original 178917.jpg.
window.runBoardOcrProbe=async({native,enhanced=false,requireAndroid=false,cancel=false,blank=false}={})=>{
 const platform=Capacitor.getPlatform()
 const installed=Capacitor.isNativePlatform()&&platform==='android'
 if(requireAndroid&&!installed)throw Error('Probe is not in an installed Android WebView')
 const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=650
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#fff';ctx.fillRect(0,0,1100,650)
 ctx.fillStyle='#111';ctx.font='bold 66px Arial, sans-serif'
 if(!blank){ctx.fillText('12 SQUATS',90,180);ctx.fillText('8 PUSH UPS',90,340)}
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 const file=new File([blob],'synthetic-ocr-probe.png',{type:'image/png'})
 const phases=[],progress=[],controller=new AbortController(),started=performance.now()
 try{
  const result=await recognizeWhiteboard(file,{native,enhanced,signal:controller.signal,onPhase:phase=>{phases.push(phase);if(cancel&&phase==='Starting OCR engine')controller.abort()},onProgress:n=>progress.push(n)})
  return {...result,platform,installed,phases,progress,elapsedMs:Math.round(performance.now()-started)}
 }catch(error){return {error:error.message,platform,installed,phases,progress,elapsedMs:Math.round(performance.now()-started)}}
}
