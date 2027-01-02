// Worker protocol for the lockfile-pinned Tesseract.js 6.0.1 / core 6.0.0.
// Owning the Worker from creation lets us terminate even during WASM/model init.
const phaseNames={load:'Starting OCR engine',loadLanguage:'Loading English recognition model',initialize:'Initializing recognition',recognize:'Reading photo text'}
const errorFor=phase=>Error(phase==='recognize'?'The OCR engine could not read this photo.':phaseNames[phase]+' failed. Restart WorkSet or retry the scan.')
export async function openBoardWorker(root,{native=false,signal,onPhase=()=>{},onProgress=()=>{}}={}){
 const urls=[]
 let worker=null,closed=false,pending=null,job=0
 const blobUrl=(blob)=>{const url=URL.createObjectURL(blob);urls.push(url);return url}
 const close=()=>{
  if(closed)return
  closed=true
  if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();worker=null}
  for(const url of urls.splice(0))URL.revokeObjectURL(url)
  signal?.removeEventListener('abort',abort)
  if(pending){const p=pending;pending=null;p.reject(Error('Scan cancelled.'))}
 }
 const abort=()=>close()
 const check=()=>{if(closed||signal?.aborted)throw Error('Scan cancelled.')}
 const asset=async(name)=>{
  check()
  const response=await fetch(new URL(name,root),{signal})
  if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Bundled OCR asset unavailable: '+name+'. Update WorkSet and retry.')
  const blob=await response.blob()
  if(!blob.size)throw Error('Bundled OCR asset is empty: '+name)
  check()
  return blob
 }
 signal?.addEventListener('abort',abort,{once:true})
 try{
  check()
  let workerPath=new URL('worker.min.js',root).href,corePath=root,langs='eng'
  if(native){
   // Fetch packaged assets through the document WebView, not localhost from
   // inside a worker. The non-SIMD LSTM JS core embeds its WASM binary.
   onPhase('Loading packaged Android OCR assets')
   const [script,core,model]=await Promise.all([asset('worker.min.js'),asset('tesseract-core-lstm.wasm.js'),asset('eng-model.bin')])
   const modelBytes=new Uint8Array(await model.arrayBuffer())
   check()
   if(modelBytes[0]!==31||modelBytes[1]!==139)throw Error('Bundled English OCR model is invalid. Update WorkSet and retry.')
   workerPath=blobUrl(new Blob([script],{type:'text/javascript'}))
   // Tesseract 6 selects an explicit core script when its URL ends in js.
   corePath=blobUrl(new Blob([core],{type:'text/javascript'}))+'#js'
   langs=[{code:'eng',data:modelBytes}]
  }
  check()
  worker=new Worker(workerPath)
  worker.onmessage=event=>{
   const message=event.data,p=pending
   if(closed||!p||message?.jobId!==p.id||message.action!==p.action)return
   if(message.status==='progress'){
    if(p.action==='recognize'&&Number.isFinite(message.data?.progress))onProgress(Math.max(0,Math.min(100,Math.round(message.data.progress*100))))
    return
   }
   if(message.status==='resolve'||message.status==='reject'){
    pending=null
    if(message.status==='resolve')p.resolve(message.data)
    else p.reject(errorFor(p.action))
   }
  }
  const fail=()=>{if(pending){const p=pending;pending=null;p.reject(errorFor(p.action))}close()}
  worker.onerror=fail;worker.onmessageerror=fail
  const call=(action,payload,transfer=[])=>new Promise((resolve,reject)=>{
   check()
   if(pending)throw Error('OCR worker already busy.')
   onPhase(phaseNames[action]||'Preparing recognition')
   check()
   const id='scan-'+(++job)
   pending={id,action,resolve,reject}
   try{
    const message={workerId:'workset-ocr',jobId:id,action,payload}
    if(transfer.length)worker.postMessage(message,transfer);else worker.postMessage(message)
   }catch{pending=null;reject(errorFor(action))}
  })
  await call('load',{options:{lstmOnly:true,corePath,logging:false}})
  // The loaded worker owns its core now. Neither script blob is needed
  // again. Release the native URLs and transfer the one-use language bytes.
  if(native)for(const url of urls.splice(0))URL.revokeObjectURL(url)
  await call('loadLanguage',{langs,options:{langPath:root,cacheMethod:'none',gzip:true,lstmOnly:true}},native?[langs[0].data.buffer]:[])
  langs='eng'
  await call('initialize',{langs:'eng',oem:1,config:{}})
  return {close,recognize:(image,{sparse=false,rotate=false,rawLine=false,singleLine=false,consumeImage=false}={})=>{
   const transfer=consumeImage&&image instanceof Uint8Array&&image.byteOffset===0&&image.byteLength===image.buffer.byteLength?[image.buffer]:[]
   return call('recognize',{image,options:{tessedit_pageseg_mode:rawLine?'13':singleLine?'7':sparse?'11':'6',rotateAuto:rotate},output:{text:true,blocks:true}},transfer)
  }}
 }catch(error){close();throw error}
}
