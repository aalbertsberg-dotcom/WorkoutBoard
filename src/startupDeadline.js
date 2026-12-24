// Bound the whole startup read batch; late results can never replace a recovered snapshot.
export function readStartupBatch(read,{timeoutMs=8000,signal}={}){
 const controller=new AbortController()
 let timer,abort
 const cancelled=new Promise((_,reject)=>{
  abort=()=>{controller.abort();reject(Error('Startup read cancelled'))}
  if(signal?.aborted){abort();return}
  signal?.addEventListener('abort',abort,{once:true})
  timer=setTimeout(()=>{controller.abort();reject(Error('Startup read timed out'))},timeoutMs)
 })
 return Promise.race([cancelled,Promise.resolve().then(()=>{
  if(controller.signal.aborted)throw Error('Startup read cancelled')
  return read(controller.signal)
 })]).finally(()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort()})
}

// A transport/HTTP error is never a confirmed empty result. Keep the last
// coherent snapshot until every read in the group returns an array.
export const confirmedReadRows=results=>Array.isArray(results)&&results.length>0&&results.every(result=>result&&!result.error&&Array.isArray(result.data))
