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

// Bound only the interactive password grant. Never interrupt automatic token
// refresh, sign-out, confirmation, or account recovery with this timeout.
export function boundedPasswordFetch(fetcher,origin,timeoutMs=15000){
 return async(input,init={})=>{
  const url=new URL(typeof input==='string'||input instanceof URL?String(input):input.url)
  if(url.origin!==origin||url.pathname!=='/auth/v1/token'||url.searchParams.get('grant_type')!=='password')return fetcher(input,init)
  const controller=new AbortController(),signal=init.signal||(typeof Request!=='undefined'&&input instanceof Request?input.signal:null)
  const abort=()=>controller.abort(signal?.reason)
  if(signal?.aborted)abort()
  else signal?.addEventListener('abort',abort,{once:true})
  let timedOut=false
  const timer=setTimeout(()=>{timedOut=true;controller.abort()},timeoutMs)
  try{
   const response=await fetcher(input,{...init,signal:controller.signal})
   // Include the response body in the deadline before handing it to Auth.
   const body=await response.arrayBuffer()
   return new Response(body,{status:response.status,statusText:response.statusText,headers:response.headers})
  }catch(error){if(timedOut)throw Error('Sign-in network request timed out. Check your connection and try again.');throw error}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 }
}
