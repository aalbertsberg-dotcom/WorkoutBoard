// Pinned OCR engine, WASM and English model ship with WorkSet. No photo leaves this device.
export async function recognizeWhiteboard(file,{signal,onProgress=()=>{}}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 if(signal?.aborted)throw Error('Scan cancelled.')
 let worker,aborted=false,timeout,abort,objectUrl,rejectFailure
 const stop=()=>{aborted=true;if(worker)void worker.terminate().catch(()=>{})}
 const failure=new Promise((_,reject)=>{
  rejectFailure=reject
  abort=()=>{stop();reject(Error('Scan cancelled.'))}
  signal?.addEventListener('abort',abort,{once:true})
  timeout=setTimeout(()=>{stop();reject(Error('Scan timed out. Try a brighter, closer photo or type the workout.'))},90000)
 })
 try{
  return await Promise.race([failure,(async()=>{
   objectUrl=URL.createObjectURL(file)
   const image=new Image()
   await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error('This photo could not be opened. Try another JPG or PNG.'));image.src=objectUrl})
   if(aborted)throw Error('Scan cancelled.')
   if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>50000000)throw Error('This photo is too large to scan. Crop it and try again.')
   const factor=Math.min(1,2200/Math.max(image.naturalWidth,image.naturalHeight))
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));canvas.height=Math.max(1,Math.round(image.naturalHeight*factor))
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image processing is unavailable.')
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height)
   const {createWorker}=await import('tesseract.js')
   if(aborted)throw Error('Scan cancelled.')
   const root=new URL(import.meta.env.BASE_URL+'ocr-v6/',document.baseURI).href
   worker=await createWorker('eng',1,{workerPath:root+'worker.min.js',corePath:root,langPath:root,workerBlobURL:false,errorHandler:()=>{stop();rejectFailure(Error('The OCR engine could not read this photo.'))},logger:m=>{if(!aborted&&m.status==='recognizing text')onProgress(Math.round(m.progress*100))}})
   if(aborted){await worker.terminate();throw Error('Scan cancelled.')}
   const {data}=await worker.recognize(canvas)
   return {text:String(data?.text||''),confidence:Number(data?.confidence||0)}
  })()])
 }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort);if(objectUrl)URL.revokeObjectURL(objectUrl);stop()}
}
