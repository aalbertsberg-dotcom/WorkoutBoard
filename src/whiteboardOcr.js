import {Capacitor} from '@capacitor/core'
import {boardScanDimensions,boardCropRect,enhanceBoardContrast,normalizeBoardLighting,separatedBoardRows,boardLineRasterDimensions} from './whiteboardImagePreparation.js'
import {openBoardWorker} from './whiteboardWorker.js'
import {boardReadCandidate,chooseBoardRead,needsBoardLineRead,isFragmentedBoardRead} from './whiteboardReadingOrder.js'

// Pinned OCR engine and model ship with WorkSet. No photo is sent to a server.
export async function recognizeWhiteboard(file,{signal,enhanced=false,crop=null,onProgress=()=>{},onPhase=()=>{},native=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 if(signal?.aborted)throw Error('Scan cancelled.')
 const controller=new AbortController()
 let worker,objectUrl,canvas,lineCanvas,phase='Opening photo',timedOut=false
 let progressFloor=0,progressSpan=50,reported=0
 const started=Date.now()
 const progress=value=>{if(controller.signal.aborted)return;reported=Math.max(reported,Math.min(100,Math.round(progressFloor+progressSpan*value/100)));onProgress(reported)}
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
   const region=boardCropRect(image.naturalWidth,image.naturalHeight,crop)
   const size=boardScanDimensions(region.width,region.height)
   canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,region.x,region.y,region.width,region.height,0,0,canvas.width,canvas.height)
   image.src=''
   // Preserve the original raster for the alternate pass. Keep image size
   // bounded; no photo or text is sent to any remote service.
   const width=canvas.width,height=canvas.height
   const original=enhanced?ctx.getImageData(0,0,width,height):null
   const encode=async(source=canvas)=>{
    const blob=await new Promise((resolve,reject)=>source.toBlob(value=>value?resolve(value):reject(Error('Could not prepare the image for OCR.')),'image/png'))
    return new Uint8Array(await blob.arrayBuffer())
   }
   if(enhanced){
    const pixels=ctx.getImageData(0,0,width,height)
    if(enhanceBoardContrast(pixels.data))ctx.putImageData(pixels,0,0)
   }
   let bytes=await encode()
   check()
   const root=new URL(import.meta.env.BASE_URL+'ocr-v6/',document.baseURI).href
   worker=await openBoardWorker(root,{native,signal:controller.signal,onPhase:status,onProgress:progress})
   check()
   const first=boardReadCandidate(await worker.recognize(bytes,{sparse:enhanced,rotate:enhanced}),enhanced?'contrast-sparse':'normal-block')
   bytes=null
   check()
   let second=null,lineRead=null,normalized=null
   // Enhanced compares a second full read; normal retries when the first
   // read is weak or empty. Avoid starting a second pass near the deadline.
   if((enhanced||first.confidence<70||isFragmentedBoardRead(first)||!first.text.trim())&&Date.now()-started<40000){
    try{
     status('Preparing alternate reading')
     const pixels=original||ctx.getImageData(0,0,width,height)
     if(normalizeBoardLighting(pixels.data,width,height))normalized=pixels
     ctx.putImageData(pixels,0,0)
     bytes=await encode()
     check()
     progressFloor=50;progressSpan=25;progress(0)
     second=boardReadCandidate(await worker.recognize(bytes,{sparse:!enhanced,rotate:true}),enhanced?'lighting-block':'lighting-sparse')
     bytes=null;check()
    }catch(error){check();if(!first.text.trim())throw error}
   }
   let {selected,alternate}=chooseBoardRead(first,second)
   // Even a confident whole-image read can contain a wrong repetition.
   // Enhanced mode cross-checks disagreement as well as weak confidence.
   // A complete independent raw-line candidate competes with whole reads;
   // never guess or repair individual words or numbers.
   if(normalized&&needsBoardLineRead(selected,first,second,{enhanced})&&Date.now()-started<45000){
    try{
     status('Checking separated handwritten lines')
     const boxes=separatedBoardRows(normalized.data,width,height)
     if(boxes.length){
      lineCanvas=document.createElement('canvas')
      const rows=[]
      for(let i=0;i<boxes.length;i++){
       if(Date.now()-started>65000)break
       check()
       const box=boxes[i]
       const raster=boardLineRasterDimensions(box.width,box.height)
       lineCanvas.width=raster.width;lineCanvas.height=raster.height
       const lineCtx=lineCanvas.getContext('2d')
       if(!lineCtx)break
       lineCtx.fillStyle='#fff';lineCtx.fillRect(0,0,raster.width,raster.height)
       lineCtx.imageSmoothingEnabled=true;lineCtx.imageSmoothingQuality='high'
       lineCtx.drawImage(canvas,box.x,box.y,box.width,box.height,raster.padding,raster.padding,raster.contentWidth,raster.contentHeight)
       const lineBytes=await encode(lineCanvas)
       check();progressFloor=75+25*i/boxes.length;progressSpan=25/boxes.length;progress(0)
       const row=await worker.recognize(lineBytes,{rawLine:true})
       check()
       if(!String(row?.text||'').trim())break
       rows.push(row)
      }
      // No partial-line candidate may replace the complete photo. Preserve
      // actual OCR text (including ambiguous digits and wrapped instructions).
      if(rows.length===boxes.length){
       const raw=rows.map(row=>String(row.text).trim()).join('\n')
       const confidence=rows.reduce((total,row)=>total+Number(row.confidence||0),0)/rows.length
       lineRead=boardReadCandidate({text:raw,confidence},'lighting-raw-lines')
       const next=chooseBoardRead(selected,lineRead)
       if(next.selected===lineRead){alternate=next.alternate;selected=lineRead}
       else if(!alternate&&next.alternate)alternate=next.alternate
      }
     }
    }catch(error){check();if(!selected.text.trim())throw error}
   }
   progressFloor=100;progressSpan=0;progress(100)
   return {text:selected.text,confidence:selected.confidence,rawText:selected.rawText,method:selected.method,alternate:alternate?{text:alternate.text,confidence:alternate.confidence,method:alternate.method}:null,passes:second?2:1,lineRead:Boolean(lineRead)}

  })()])
 }catch(error){
  if(timedOut)throw Error('Scan timed out during '+phase.toLowerCase()+'. Retry or try a closer photo.')
  if(controller.signal.aborted)throw Error('Scan cancelled.')
  throw error instanceof Error?error:Error('Photo recognition failed during '+phase.toLowerCase()+'.')
 }finally{
  clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.signal.removeEventListener('abort',rejectAbort)
  controller.abort();worker?.close();if(objectUrl)URL.revokeObjectURL(objectUrl)
  if(canvas){canvas.width=0;canvas.height=0}
  if(lineCanvas){lineCanvas.width=0;lineCanvas.height=0}
 }
}
