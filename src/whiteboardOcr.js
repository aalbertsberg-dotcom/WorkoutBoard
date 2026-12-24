import {Capacitor} from '@capacitor/core'
import {boardScanDimensions,enhanceBoardContrast} from './whiteboardImagePreparation.js'
import {openBoardWorker} from './whiteboardWorker.js'

// Pinned OCR engine and model ship with WorkSet. No photo is sent to a server.
export async function recognizeWhiteboard(file,{signal,enhanced=false,onProgress=()=>{},onPhase=()=>{},native=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 if(signal?.aborted)throw Error('Scan cancelled.')
 const controller=new AbortController()
 let worker,objectUrl,canvas,phase='Opening photo',timedOut=false
 const abort=()=>controller.abort()
 const check=()=>{if(controller.signal.aborted)throw Error('Scan cancelled.')}
 const status=value=>{check();phase=value;onPhase(value)}
 signal?.addEventListener('abort',abort,{once:true})
 const timer=setTimeout(()=>{timedOut=true;controller.abort()},90000)
 let rejectAbort
 const cancelled=new Promise((_,reject)=>{rejectAbort=()=>reject(Error('Scan cancelled.'));controller.signal.addEventListener('abort',rejectAbort,{once:true})})
 try{
  return await Promise.race([cancelled,(async()=>{
   status('Opening photo')
   objectUrl=URL.createObjectURL(file)
   const image=new Image()
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('This photo could not be opened. Try another JPG or PNG.'));image.src=objectUrl})
   check()
   status(enhanced?'Enhancing photo contrast':'Preparing photo')
   const size=boardScanDimensions(image.naturalWidth,image.naturalHeight)
   canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height)
   image.src=''
   if(enhanced){
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
    if(enhanceBoardContrast(pixels.data))ctx.putImageData(pixels,0,0)
   }
   const encoded=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not prepare the image for OCR.')),'image/png'))
   const bytes=new Uint8Array(await encoded.arrayBuffer())
   canvas.width=0;canvas.height=0;check()
   const root=new URL(import.meta.env.BASE_URL+'ocr-v6/',document.baseURI).href
   worker=await openBoardWorker(root,{native,signal:controller.signal,onPhase:status,onProgress:n=>{if(!controller.signal.aborted)onProgress(n)}})
   check()
   const data=await worker.recognize(bytes,enhanced)
   check()
   return {text:String(data?.text||''),confidence:Number(data?.confidence||0)}
  })()])
 }catch(error){
  if(timedOut)throw Error('Scan timed out during '+phase.toLowerCase()+'. Retry or try a closer photo.')
  if(controller.signal.aborted)throw Error('Scan cancelled.')
  throw error instanceof Error?error:Error('Photo recognition failed during '+phase.toLowerCase()+'.')
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.signal.removeEventListener('abort',rejectAbort)
  controller.abort();worker?.close();if(objectUrl)URL.revokeObjectURL(objectUrl)
  if(canvas){canvas.width=0;canvas.height=0}
 }
}
