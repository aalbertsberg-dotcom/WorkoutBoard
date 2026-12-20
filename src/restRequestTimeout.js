export function boundedRestFetch(fetcher,origin,timeoutMs=20000){
 return async(input,init={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?String(input):input.url)
  if(url.origin!==origin||!url.pathname.startsWith('/rest/v1/'))return fetcher(input,init)
  const controller=new AbortController(),signal=init.signal||(typeof Request!=='undefined'&&input instanceof Request?input.signal:null)
  const abort=()=>controller.abort(signal?.reason)
  if(signal?.aborted)abort()
  else signal?.addEventListener('abort',abort,{once:true})
  let timedOut=false
  const timer=setTimeout(()=>{timedOut=true;controller.abort()},timeoutMs)
  try{return await fetcher(input,{...init,signal:controller.signal})}
  catch(error){if(timedOut)throw Error('Network request timed out.');throw error}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
}
