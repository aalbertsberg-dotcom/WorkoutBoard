// Free Pwned Passwords k-anonymity lookup. Only the first 5 hexadecimal
// characters of a SHA-1 digest leave the device, never the password or full hash.
// This is a signup/reset safety check, not account breach monitoring.
const ENDPOINT='https://api.pwnedpasswords.com/range/'
const toHex=bytes=>Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,'0')).join('').toUpperCase()

export async function screenCompromisedPassword(password,{
  fetchImpl=globalThis.fetch,
  cryptoImpl=globalThis.crypto,
  timeoutMs=3500,
}={}){
  if(typeof password!=='string'||!password||!cryptoImpl?.subtle||typeof fetchImpl!=='function')
    return {status:'unavailable'}
  let timeout
  try{
    const digest=toHex(await cryptoImpl.subtle.digest('SHA-1',new TextEncoder().encode(password)))
    const prefix=digest.slice(0,5)
    const suffix=digest.slice(5)
    const controller=typeof AbortController==='undefined'?null:new AbortController()
    if(controller)timeout=setTimeout(()=>controller.abort(),timeoutMs)
    const response=await fetchImpl(ENDPOINT+prefix,{
      method:'GET',
      headers:{'Add-Padding':'true'},
      ...(controller?{signal:controller.signal}:{})
    })
    if(!response.ok)return {status:'unavailable'}
    const text=await response.text()
    for(const line of text.split(/\r?\n/)){
      const match=/^([A-F0-9]{35}):([0-9]+)$/i.exec(line.trim())
      if(match&&match[1].toUpperCase()===suffix){
        const count=Number(match[2])
        return count>0?{status:'compromised'}:{status:'clear'}
      }
    }
    return {status:'clear'}
  }catch{
    // A failed optional external service must never lock people out.
    return {status:'unavailable'}
  }finally{
    if(timeout!==undefined)clearTimeout(timeout)
  }
}
