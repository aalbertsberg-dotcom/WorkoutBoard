// FatSecret's documented two-legged OAuth 1.0 authentication for food search.
import {fatSecretSearchUrl} from './foodSearchPlan.js'
const encode=value=>encodeURIComponent(String(value)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())
const sort=(a,b)=>a<b?-1:a>b?1:0
const utf8=new TextEncoder()
export function oauthBaseString(url,params,method='GET'){
 const endpoint=new URL(url)
 const pairs=[...endpoint.searchParams,...Object.entries(params)].map(([k,v])=>[encode(k),encode(v)])
 pairs.sort((a,b)=>sort(a[0],b[0])||sort(a[1],b[1]))
 const normalized=pairs.map(([k,v])=>k+'='+v).join('&')
 return [method.toUpperCase(),encode(endpoint.origin+endpoint.pathname),encode(normalized)].join('&')
}
export async function signFatSecretSearch(query,page,credentials){
 return signFatSecretUrl(fatSecretSearchUrl(query,page),credentials)
}
export async function signFatSecretUrl(endpoint,{consumerKey,consumerSecret,nonce=crypto.randomUUID().replaceAll('-',''),timestamp=Math.floor(Date.now()/1000)}){
 if(!consumerKey||!consumerSecret)throw Error('Missing provider credentials')
 const url=new URL(endpoint)
 if(!['https://platform.fatsecret.com','https://platform.fatsecret.com:443'].includes(url.origin)||!url.pathname.startsWith('/rest/'))throw Error('Invalid provider endpoint')
 const auth={oauth_consumer_key:consumerKey,oauth_nonce:nonce,oauth_signature_method:'HMAC-SHA1',oauth_timestamp:String(timestamp),oauth_version:'1.0'}
 const key=await crypto.subtle.importKey('raw',utf8.encode(encode(consumerSecret)+'&'),{name:'HMAC',hash:'SHA-1'},false,['sign'])
 const signature=await crypto.subtle.sign('HMAC',key,utf8.encode(oauthBaseString(url,auth)))
 for(const [k,v] of Object.entries(auth))url.searchParams.set(k,v)
 url.searchParams.set('oauth_signature',btoa(String.fromCharCode(...new Uint8Array(signature))))
 return url.toString()
}
