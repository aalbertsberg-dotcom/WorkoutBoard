// Candidate entry for isolated integration checks, never imported by production.
import {boardCropRect,boardScanDimensions} from './production-scan.mjs'
import {scanSelectedBoard,fullRegion} from './paddle/region-scan-service.mjs'
const check=signal=>{if(signal?.aborted)throw new DOMException('Scan cancelled','AbortError')}
export async function recognizeCandidate(file,{signal,crop,onPhase=()=>{},onProgress=()=>{},onDiagnostic=()=>{}}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 check(signal);onPhase('Preparing handwriting scan')
 const bitmap=await createImageBitmap(file)
 let canvas,im
 try{
  check(signal)
  const region=boardCropRect(bitmap.width,bitmap.height,crop)
  const size=boardScanDimensions(region.width,region.height,{enhanced:true})
  canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height)
  ctx.drawImage(bitmap,region.x,region.y,region.width,region.height,0,0,size.width,size.height)
  const rgba=ctx.getImageData(0,0,size.width,size.height).data,rgb=new Uint8Array(size.width*size.height*3)
  for(let i=0;i<size.width*size.height;i++){rgb[i*3]=rgba[i*4];rgb[i*3+1]=rgba[i*4+1];rgb[i*3+2]=rgba[i*4+2]}
  im={...size,rgb}
 }finally{bitmap.close();if(canvas)canvas.width=canvas.height=0}
 check(signal);onProgress(0)
 const report=await scanSelectedBoard(im,[fullRegion(im)],{signal,timeoutMs:90000,consumeFullRegion:true,
  onPhase:p=>onPhase(p.model==='det'?'Detecting handwriting':'Reading handwriting'),
  onProgress:p=>onProgress(Math.round(p.completed/p.total*100))})
 im=null
 check(signal)
 onDiagnostic(report)
 const r=report.regions[0],confidence=r.lines.length?100*r.lines.reduce((n,l)=>n+l.confidence,0)/r.lines.length:0
 return {text:r.text,rawText:r.text,confidence,method:'paddle-axis-review',
  alternate:r.alternate.trim()&&r.alternate!==r.text?{text:r.alternate,method:'paddle-rectified-review'}:null,
  requiresReview:true}
}
