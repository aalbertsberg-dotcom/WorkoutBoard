import dns from 'node:dns/promises'
import net from 'node:net'

// Block internal/reserved targets, including IPv4-mapped IPv6 addresses.
// DNS rebinding cannot be prevented solely by pre-resolving; hosting-level egress
// filtering remains a recommended extra control.
export function privateIp(ip) {
  if(net.isIPv4(ip)){
    const [a,b,c]=ip.split('.').map(Number)
    return a===0||a===10||a===127||a>=224||
      (a===100&&b>=64&&b<=127)||
      (a===169&&b===254)||
      (a===172&&b>=16&&b<=31)||
      (a===192&&(b===0||b===168||(b===88&&c===99)))||
      (a===198&&(b===18||b===19||(b===51&&c===100)))||
      (a===203&&b===0&&c===113)
  }
  if(net.isIPv6(ip)){
    const addr=ip.toLowerCase()
    if(addr.startsWith('::ffff:')){
      const mapped=addr.slice(7)
      return net.isIPv4(mapped)?privateIp(mapped):true
    }
    return !/^[23][0-9a-f]{3}:/i.test(addr)||addr.startsWith('2001:db8:')
  }
  return true
}

export async function validateUrl(raw,{lookupImpl=dns.lookup}={}) {
  const url=new URL(raw)
  if(!['http:','https:'].includes(url.protocol))throw new Error('Only http/https URLs are supported.')
  if(url.username||url.password)throw new Error('URLs with embedded credentials are not allowed.')
  if(!['','80','443'].includes(url.port))throw new Error('Nonstandard ports are not allowed.')
  const host=url.hostname.toLowerCase().replace(/\.$/,'').replace(/^\[|\]$/g,'')
  if(!host||host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local')||
    host.endsWith('.internal')||host.endsWith('.lan')||host.endsWith('.home.arpa'))
    throw new Error('Local URLs are not allowed.')

  const direct=net.isIP(host)
  const records=direct?[{address:host}]:await lookupImpl(host,{all:true})
  if(!records.length||records.some(record=>privateIp(record.address)))
    throw new Error('Private/internal URLs are not allowed.')
  return url
}

function decode(text) {
  return text
    .replace(/&nbsp;/gi,' ')
    .replace(/&amp;/gi,'&')
    .replace(/&quot;/gi,'"')
    .replace(/&#39;/gi,"'")
    .replace(/&lt;/gi,'<')
    .replace(/&gt;/gi,'>')
    .replace(/&#(\d+);/g,(_,n) => String.fromCharCode(Number(n)))
}

function extractPage(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const title = decode((titleMatch?.[1] || '').replace(/\s+/g,' ').trim()).slice(0,300)

  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi,' ')
    .replace(/<br\s*\/?\s*>/gi,'\n')
    .replace(/<\/(p|div|li|tr|h1|h2|h3|h4|h5|h6|section|article)>/gi,'\n')
    .replace(/<[^>]+>/g,' ')

  const lines = decode(cleaned)
    .split(/\n+/)
    .map(x => x.replace(/\s+/g,' ').trim())
    .filter(Boolean)

  const workoutPattern = /\b(\d+\s*[x×]\s*\d+|\d+\s*sets?|\d+\s*reps?|rpe\s*\d|amrap|emom|deadlift|squat|bench|press|row|pull[- ]?up|dip|curl|lunge|carry|sled|burpee|kettlebell)\b/i
  const detected = []
  for (const line of lines) {
    if (line.length <= 260 && workoutPattern.test(line) && !detected.includes(line)) {
      detected.push(line)
      if (detected.length >= 100) break
    }
  }

  return { title, detected_lines:detected }
}

async function authenticate(authHeader) {
  if (!authHeader?.startsWith('Bearer ')) return false
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const apiKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !apiKey) return false

  const response = await fetch(supabaseUrl + '/auth/v1/user',{
    headers:{
      apikey:apiKey,
      Authorization:authHeader
    }
  })
  return response.ok
}


// All redirects are resolved and checked before fetching their destinations.
// This is explicitly opt-in redirect handling; the final URL is the validated
// public page, not necessarily the original requested URL.
export async function fetchPublicProgramPage(raw,{
  fetchImpl=globalThis.fetch,lookupImpl=dns.lookup,maxRedirects=4,timeoutMs=12000
}={}){
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),timeoutMs)
  try{
    let url=await validateUrl(raw,{lookupImpl})
    for(let redirects=0;redirects<=maxRedirects;redirects++){
      const response=await fetchImpl(url,{
        method:'GET',redirect:'manual',signal:controller.signal,
        headers:{'user-agent':'WorkoutBoard Program Importer/1.0'}
      })
      if([301,302,303,307,308].includes(response.status)){
        if(redirects===maxRedirects)throw Error('Too many redirects.')
        const location=response.headers.get('location')
        if(!location)throw Error('Redirect has no destination.')
        const candidate=new URL(location,url)
        url=await validateUrl(candidate.toString(),{lookupImpl})
        continue
      }
      if(!response.ok)throw Error('Source site returned HTTP '+response.status)
      const type=response.headers.get('content-type')||''
      if(!type.includes('text/html')&&!type.includes('text/plain'))
        throw Error('That URL is not a readable web page.')

      const maxBytes=1500000
      const declared=Number(response.headers.get('content-length')||0)
      if(declared>maxBytes)throw Error('Program page is too large.')
      if(!response.body?.getReader){
        const rawText=await response.text()
        if(rawText.length>maxBytes)throw Error('Program page is too large.')
        return {url,html:rawText}
      }
      const reader=response.body.getReader()
      const decoder=new TextDecoder()
      let html='',bytes=0
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        bytes+=value.length
        if(bytes>maxBytes){
          await reader.cancel()
          throw Error('Program page is too large.')
        }
        html+=decoder.decode(value,{stream:true})
      }
      return {url,html:html+decoder.decode()}
    }
    throw Error('Too many redirects.')
  }finally{
    clearTimeout(timeout)
  }
}

export default async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({error:'Method not allowed'}),{status:405,headers:{'content-type':'application/json'}})
  }

  if (!await authenticate(request.headers.get('authorization'))) {
    return new Response(JSON.stringify({error:'Unauthorized'}),{status:401,headers:{'content-type':'application/json'}})
  }

  try {
    const length=Number(request.headers.get('content-length')||0)
    if(length>8192)throw Error('Program import request is too large.')
    const body=await request.json()
    const {url,html}=await fetchPublicProgramPage(body?.url)
    const extracted=extractPage(html)
    return new Response(JSON.stringify({
      source_url:url.toString(),
      title:extracted.title,
      detected_lines:extracted.detected_lines,
      note:'Review imported lines before turning them into a runnable plan.'
    }),{status:200,headers:{'content-type':'application/json'}})
  } catch (error) {
    return new Response(JSON.stringify({error:error?.message || 'Import failed'}),{status:400,headers:{'content-type':'application/json'}})
  }
}
