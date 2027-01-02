// Interface shared by the existing studio and the isolated handwriting candidate.
// Production has no candidate loader and therefore cannot activate Paddle.
const cancelled=()=>Error('Scan cancelled.')
const check=signal=>{if(signal?.aborted)throw cancelled()}
const nonblank=value=>typeof value==='string'&&value.trim().length>0
export function createWhiteboardScanAdapter({legacy,loadCandidate=null,enableCandidate=false}={}){
 if(typeof legacy!=='function')throw Error('Existing OCR scanner is required')
 if(enableCandidate&&typeof loadCandidate!=='function')throw Error('Candidate loader is required')
 return async function scan(file,options={}){
  check(options.signal)
  if(!enableCandidate||!options.enhanced)return legacy(file,options)
  let candidate
  try{
   candidate=await loadCandidate()
   check(options.signal)
   const result=await candidate(file,options)
   check(options.signal)
   if(!nonblank(result?.text))throw Error('No readable handwriting found')
   // Keep raw complete readings. Never synthesize numbers or append results.
   return {...result,requiresReview:true}
  }catch(error){
   check(options.signal)
   if(error?.name==='AbortError'||error?.message==='Scan cancelled.')throw error
   // The candidate has settled and must have disposed of its workers before
   // fallback. No automatic merge of partial output or parallel engine run.
   options.onPhase?.('Using existing OCR fallback')
   const result=await legacy(file,options)
   check(options.signal)
   return {...result,requiresReview:true,fallback:true}
  }
 }
}
