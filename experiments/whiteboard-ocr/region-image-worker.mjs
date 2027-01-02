// One model per dedicated worker; actual RGB -> detector -> crops -> CTC.
import * as ort from './ort.wasm.min.mjs'
import {detectorTensor,recognizerTensor,dbBoxes,crop} from './region-pixels.mjs'
import {rectifiedCrop} from './region-rectification.mjs'
import {reviewAlternatives,annotationHints,suggestColumns} from './region-review.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.proxy=false
ort.env.wasm.wasmPaths=new URL('./',import.meta.url).href
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
function decode(data,dims,dict){
 check(dims.length===3&&dims[0]===1&&dims[2]===dict.length,'CTC shape mismatch')
 let text='',prev=-1,sum=0,count=0
 for(let t=0;t<dims[1];t++){
  let best=0
  for(let i=0;i<dict.length;i++){
   check(Number.isFinite(data[t*dict.length+i]),'Nonfinite CTC output')
   if(data[t*dict.length+i]>data[t*dict.length+best])best=i
  }
  if(best&&best!==prev){text+=dict[best];sum+=data[t*dict.length+best];count++}
  prev=best
 }
 return {text,confidence:count?sum/count:0}
}
// The photo path uses the exact pinned WorkSet crop/resize functions, but
// its decoder and canvas live only in the disposable detector worker.
async function preparePhoto({file,crop:selection}){
 const {boardCropRect,boardScanDimensions}=await import('./board-image-preparation.mjs')
 const bitmap=await createImageBitmap(file)
 let canvas
 try{
  const region=boardCropRect(bitmap.width,bitmap.height,selection)
  const size=boardScanDimensions(region.width,region.height,{enhanced:true})
  canvas=new OffscreenCanvas(size.width,size.height)
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  check(ctx,'Worker photo processing unavailable')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height)
  ctx.drawImage(bitmap,region.x,region.y,region.width,region.height,0,0,size.width,size.height)
  const rgba=ctx.getImageData(0,0,size.width,size.height).data
  const rgb=new Uint8Array(size.width*size.height*3)
  for(let i=0,j=0;j<rgb.length;i+=4,j+=3){rgb[j]=rgba[i];rgb[j+1]=rgba[i+1];rgb[j+2]=rgba[i+2]}
  return {...size,rgb}
 }finally{bitmap.close();if(canvas){canvas.width=0;canvas.height=0}}
}
let used=false
self.onmessage=async({data:m})=>{
 let session
 try{
  check(!used,'One model per worker');used=true
  const {model,meta,params,mode,boxes,dictionary,cropMode='axis'}=m
  check(!m.photo||model==='det','Only detector may prepare a photo')
  const im=m.photo?await preparePhoto(m.photo):m.im
  check(['axis','rectified','review'].includes(cropMode),'Unsupported diagnostic crop mode')
  check(['det','rec'].includes(model),'Invalid stage')
  const url=new URL(meta.file,import.meta.url)
  check(url.origin===self.location.origin,'Remote model forbidden')
  // A disposable worker does not benefit from caching allocation patterns
  // across scans. Keep the same graph and tensor shapes.
  session=await ort.InferenceSession.create(url.href,{executionProviders:['wasm'],graphOptimizationLevel:'all',enableCpuMemArena:false,enableMemPattern:false})
  if(m.waitForStart===true){
   // Install the continuation before announcing readiness. A parent that
   // cancels at initialization can terminate without racing an inference.
   await new Promise(resolve=>{
    self.onmessage=({data:command})=>{if(command?.type==='start')resolve()}
    self.postMessage({type:'initialized'})
   })
  }else self.postMessage({type:'initialized'})
  const infer=async tensor=>{
   const input=new ort.Tensor('float32',tensor.data,tensor.dims)
   let outputs
   try{
    const t=performance.now()
    outputs=await session.run({[meta.input]:input})
    const inferenceMs=performance.now()-t
    const output=outputs[meta.output]
    if(model==='det'){
     check(output.dims.length===4&&output.dims[0]===1&&output.dims[1]===1,'Detector output shape')
     return {boxes:dbBoxes(output.data,output.dims[3],output.dims[2],im,params),inferenceMs}
    }
    return {...decode(output.data,output.dims,dictionary),inferenceMs}
   }finally{input.dispose();for(const tensor of Object.values(outputs??{}))tensor.dispose()}
  }
  let result
  if(model==='det'){
   result=await infer(detectorTensor(im,mode))
   if(cropMode==='review')result.layout=suggestColumns(result.boxes,im.width,im.height)
  }
  else{
   check(Array.isArray(boxes)&&boxes.length<=160,'Invalid box count')
   const lines=[]
   for(const box of boxes){
    const c=crop(im,box.quad)
    const {rgb,width,height,...geometry}=c
    const selected=cropMode==='rectified'?rectifiedCrop(im,box.quad):{rgb,width,height}
    const primary=await infer(recognizerTensor(selected))
    if(cropMode==='review'){
     const alternate=await infer(recognizerTensor(rectifiedCrop(im,box.quad)))
     lines.push({...box,...geometry,...primary,alternateInferenceMs:alternate.inferenceMs,
                 review:reviewAlternatives(primary,alternate),annotationHints:annotationHints(box.quad)})
    }else lines.push({...box,...geometry,...primary})
   }
   result={lines}
  }
  const t=performance.now()
  await session.release();session=null
  const reply={type:'complete',...result,releaseMs:performance.now()-t,
               resources:performance.getEntriesByType('resource').map(r=>r.name)}
  // The selected-region service transfers its owned RGB buffer into this
  // worker. Return it after detection for recognition; recognition does not
  // need to return pixels. Other diagnostic callers keep their old contract.
  if(model==='det'&&m.returnRaster===true){
   reply.rgb=im.rgb;reply.width=im.width;reply.height=im.height
   self.postMessage(reply,[im.rgb.buffer])
  }else self.postMessage(reply)
 }catch(error){
  if(session){try{await session.release()}catch{}}
  self.postMessage({type:'error',message:String(error?.stack??error)})
 }
}
