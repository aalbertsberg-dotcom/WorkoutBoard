// Candidate entry for isolated integration checks, never imported by production.
import {scanSelectedPhoto} from './paddle/region-scan-service.mjs'
const check=signal=>{if(signal?.aborted)throw new DOMException('Scan cancelled','AbortError')}
export async function recognizeCandidate(file,{signal,crop,onPhase=()=>{},onProgress=()=>{},onDiagnostic=()=>{}}={}){
 if(!file||!/^image\/(?:jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)throw Error('Choose a JPG, PNG or WebP photo up to 12 MB.')
 check(signal);onPhase('Preparing handwriting scan')
 check(signal);onProgress(0)
 const report=await scanSelectedPhoto(file,crop,{signal,timeoutMs:90000,
  onPhase:p=>onPhase(p.model==='det'?'Detecting handwriting':'Reading handwriting'),
  onProgress:p=>onProgress(Math.round(p.completed/p.total*100))})
 check(signal)
 onDiagnostic(report)
 const r=report.regions[0],confidence=r.lines.length?100*r.lines.reduce((n,l)=>n+l.confidence,0)/r.lines.length:0
 return {text:r.text,rawText:r.text,confidence,method:'paddle-axis-review',
  alternate:r.alternate.trim()&&r.alternate!==r.text?{text:r.alternate,method:'paddle-rectified-review'}:null,
  requiresReview:true}
}
