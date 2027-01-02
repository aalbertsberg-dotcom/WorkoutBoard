import {Capacitor} from '@capacitor/core'
import {boardScanDimensions,boardCropRect,normalizeBoardLighting,separatedBoardRows,boardLineRasterDimensions,binarizeBoardAlternative,estimateBoardSkew,compactBoardRows} from './whiteboardImagePreparation.js'
import {writeBoardContrastStrips} from './whiteboardContrastStrips.js'
import {openBoardWorker} from './whiteboardWorker.js'
import {boardReadCandidate,chooseBoardRead,needsBoardLineRead,isFragmentedBoardRead,choosePreparedBoardRead,needsExplicitBoardReview} from './whiteboardReadingOrder.js'

// Pinned OCR engine and model ship with WorkSet. No photo is sent to a server.
export async function recognizeWhiteboard(file,{signal,enhanced=false,crop=null,onProgress=()=>{},onPhase=()=>{},native=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 if(signal?.aborted)throw Error('Scan cancelled.')
 const controller=new AbortController()
 let worker,objectUrl,canvas,lineCanvas,preparedCanvas,phase='Opening photo',timedOut=false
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
   const size=boardScanDimensions(region.width,region.height,{enhanced})
   canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height
   // Prefer CPU-backed canvases for repeated full-image readbacks.
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Image processing is unavailable.')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,region.x,region.y,region.width,region.height,0,0,canvas.width,canvas.height)
   image.src='';URL.revokeObjectURL(objectUrl);objectUrl=null
   // Preserve the original raster for the alternate pass. Keep image size
   // bounded; no photo or text is sent to any remote service.
   const width=canvas.width,height=canvas.height
   let original=enhanced?ctx.getImageData(0,0,width,height):null
   const encode=async(source=canvas)=>{
    const blob=await new Promise((resolve,reject)=>source.toBlob(value=>value?resolve(value):reject(Error('Could not prepare the image for OCR.')),'image/png'))
    return new Uint8Array(await blob.arrayBuffer())
   }
   if(enhanced)writeBoardContrastStrips(ctx,original)
   let bytes=await encode()
   // The original ImageData is sufficient to reconstruct the full enhanced
   // canvas for the next pass. Release its backing store during first OCR.
   if(enhanced){canvas.width=0;canvas.height=0}
   check()
   const root=new URL(import.meta.env.BASE_URL+'ocr-v6/',document.baseURI).href
   worker=await openBoardWorker(root,{native,signal:controller.signal,onPhase:status,onProgress:progress})
   check()
   const first=boardReadCandidate(await worker.recognize(bytes,{sparse:enhanced,rotate:enhanced,consumeImage:true}),enhanced?'contrast-sparse':'normal-block')
   bytes=null
   check()
   let second=null,lineRead=null,normalized=null,preprocessedRead=null,preparedLines=null,preparationAngle=0
   // Enhanced compares a second full read; normal retries when the first
   // read is weak or empty. Avoid starting a second pass near the deadline.
   if((enhanced||first.confidence<70||isFragmentedBoardRead(first)||!first.text.trim())&&Date.now()-started<40000){
    try{
     status('Preparing alternate reading')
     const pixels=original||ctx.getImageData(0,0,width,height)
     original=null
     if(normalizeBoardLighting(pixels.data,width,height))normalized=pixels
     if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
     ctx.putImageData(pixels,0,0)
     bytes=await encode()
     check()
     progressFloor=50;progressSpan=25;progress(0)
     second=boardReadCandidate(await worker.recognize(bytes,{sparse:!enhanced,rotate:true,consumeImage:true}),enhanced?'lighting-block':'lighting-sparse')
     bytes=null;check()
    }catch(error){check();if(!first.text.trim())throw error}
   }
   original=null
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
       // Reserve time for the independent deskew/binary candidate.
       if(Date.now()-started>41000)break
       check()
       const box=boxes[i]
       const raster=boardLineRasterDimensions(box.width,box.height)
       lineCanvas.width=raster.width;lineCanvas.height=raster.height
       const lineCtx=lineCanvas.getContext('2d',{willReadFrequently:true})
       if(!lineCtx)break
       lineCtx.fillStyle='#fff';lineCtx.fillRect(0,0,raster.width,raster.height)
       lineCtx.imageSmoothingEnabled=true;lineCtx.imageSmoothingQuality='high'
       lineCtx.drawImage(canvas,box.x,box.y,box.width,box.height,raster.padding,raster.padding,raster.contentWidth,raster.contentHeight)
       const lineBytes=await encode(lineCanvas)
       check();progressFloor=75+25*i/boxes.length;progressSpan=25/boxes.length;progress(0)
       let row=boardReadCandidate(await worker.recognize(lineBytes,{singleLine:true}),'lighting-line')
       check()
       if((row.confidence<78||!row.text.trim())&&Date.now()-started<41000){
        const raw=boardReadCandidate(await worker.recognize(lineBytes,{rawLine:true}),'lighting-raw-line')
        check();row=choosePreparedBoardRead(row,raw)
       }
       if(!row.text.trim())break
       rows.push(row)
      }
      // No partial-line candidate may replace the complete photo. Preserve
      // actual OCR text (including ambiguous digits and wrapped instructions).
      if(rows.length===boxes.length){
       const raw=rows.map(row=>String(row.text).trim()).join('\n')
       const confidence=rows.reduce((total,row)=>total+Number(row.confidence||0),0)/rows.length
       lineRead=boardReadCandidate({text:raw,confidence},'lighting-independent-lines')
       const next=chooseBoardRead(selected,lineRead)
       if(next.selected===lineRead){alternate=next.alternate;selected=lineRead}
       else if(!alternate&&next.alternate)alternate=next.alternate
      }
     }
    }catch(error){check();if(!selected.text.trim())throw error}
   }
   // The lighting line pass is finished; do not retain its backing store.
   if(lineCanvas){lineCanvas.width=0;lineCanvas.height=0}
   // New independent alternative: normalized, bounded binary raster with a
   // small projection-based deskew. Keep the previous complete reads; never
   // crop out content or combine guessed words/repetitions between passes.
   if(normalized&&(enhanced||selected.confidence<70||isFragmentedBoardRead(selected))&&Date.now()-started<43000){
    try{
     status('Preparing handwriting alternative')
     // The lighting pass is complete. Reuse its ImageData for binary
     // processing instead of allocating a second full-size pixel buffer.
     const angleForBinary=()=>{
      const pixels=normalized;normalized=null
      if(!binarizeBoardAlternative(pixels.data,width,height))return null
      const angle=estimateBoardSkew(pixels.data,width,height)
      ctx.putImageData(pixels,0,0)
      return angle
     }
     const binaryAngle=angleForBinary()
     if(binaryAngle!==null){
      preparationAngle=binaryAngle
      preparedCanvas=document.createElement('canvas');preparedCanvas.width=width;preparedCanvas.height=height
      const prepared=preparedCanvas.getContext('2d',{willReadFrequently:true})
      if(!prepared)throw Error('Image processing is unavailable.')
      prepared.fillStyle='#fff';prepared.fillRect(0,0,width,height)
      const angle=preparationAngle*Math.PI/180
      const rotatedWidth=Math.abs(width*Math.cos(angle))+Math.abs(height*Math.sin(angle))
      const rotatedHeight=Math.abs(width*Math.sin(angle))+Math.abs(height*Math.cos(angle))
      const scale=Math.min(1,width/rotatedWidth,height/rotatedHeight)
      prepared.translate(width/2,height/2);prepared.rotate(-angle);prepared.scale(scale,scale)
      prepared.drawImage(canvas,-width/2,-height/2)
      prepared.setTransform(1,0,0,1,0,0)
      // All subsequent passes read the prepared canvas, not the old one.
      canvas.width=0;canvas.height=0
      check()
      progressFloor=85;progressSpan=10
      preprocessedRead=boardReadCandidate(await worker.recognize(await encode(preparedCanvas),{sparse:false,rotate:false,consumeImage:true}),'binary-deskew-block')
      check()
      let preferred=choosePreparedBoardRead(selected,preprocessedRead)
      if(preferred!==selected){alternate=selected;selected=preferred}
      else if(!alternate&&preprocessedRead.text.trim()&&preprocessedRead.text.trim()!==selected.text.trim())alternate=preprocessedRead
      // The former line segmentation rejected closely spaced handwriting
      // when fixed padding touched. A second tight layout is bounded and
      // complete, with PSM 7 and raw-line PSM 13 competing on each line.
      if((selected.confidence<75||needsBoardLineRead(selected,first,preprocessedRead,{enhanced}))&&Date.now()-started<52000){
       const boxes=compactBoardRows(prepared.getImageData(0,0,width,height).data,width,height)
       const rows=[]
       if(boxes.length){
        lineCanvas=lineCanvas||document.createElement('canvas')
        for(const box of boxes){
         if(Date.now()-started>69000)break
         check()
         const raster=boardLineRasterDimensions(box.width,box.height)
         lineCanvas.width=raster.width;lineCanvas.height=raster.height
         const lineCtx=lineCanvas.getContext('2d',{willReadFrequently:true})
         if(!lineCtx)break
         lineCtx.fillStyle='#fff';lineCtx.fillRect(0,0,raster.width,raster.height)
         lineCtx.drawImage(preparedCanvas,box.x,box.y,box.width,box.height,raster.padding,raster.padding,raster.contentWidth,raster.contentHeight)
         const input=await encode(lineCanvas)
         let result=boardReadCandidate(await worker.recognize(input,{singleLine:true}),'binary-line')
         check()
         if((result.confidence<78||!result.text.trim())&&Date.now()-started<69000){
          const raw=boardReadCandidate(await worker.recognize(input,{rawLine:true}),'binary-raw-line')
          result=choosePreparedBoardRead(result,raw)
         }
         if(!result.text.trim())break
         rows.push(result)
        }
        if(rows.length===boxes.length){
         preparedLines=boardReadCandidate({text:rows.map(r=>r.text.trim()).join('\n'),confidence:rows.reduce((a,r)=>a+r.confidence,0)/rows.length},'binary-deskew-lines')
         preferred=choosePreparedBoardRead(selected,preparedLines)
         if(preferred!==selected){alternate=selected;selected=preferred}
         else if(!alternate&&preparedLines.text.trim()!==selected.text.trim())alternate=preparedLines
        }
       }
      }
     }
    }catch(error){check();if(!selected.text.trim())throw error}
   }
   normalized=null
   const requiresReview=needsExplicitBoardReview(selected,[first,second,lineRead,preprocessedRead,preparedLines])
   progressFloor=100;progressSpan=0;progress(100)
   return {text:selected.text,confidence:selected.confidence,rawText:selected.rawText,method:selected.method,alternate:alternate?{text:alternate.text,confidence:alternate.confidence,method:alternate.method}:null,passes:second?2:1,lineRead:Boolean(lineRead||preparedLines),preprocessedRead:Boolean(preprocessedRead),preparationAngle,requiresReview}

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
  if(preparedCanvas){preparedCanvas.width=0;preparedCanvas.height=0}
 }
}
