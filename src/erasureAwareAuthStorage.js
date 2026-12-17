// Only the canonical session key may be removed. The confirmed device
// marker must match the stored session's own account, never the UI's owner.
import {erasedOnDevice} from './deviceErasure.js'
const owner=value=>{try{return JSON.parse(value)?.user?.id||null}catch{return null}}
export function createErasureAwareAuthStorage(storage,{sessionKey,isErased=erasedOnDevice}){
 let pending=Promise.resolve()
 const ordered=fn=>{
  const result=pending.then(fn,fn)
  pending=result.catch(()=>{})
  return result
 }
 const deleted=value=>{const id=owner(value);return Boolean(id&&isErased(id))}
 return {
  getItem:key=>ordered(async()=>{
   const value=await storage.getItem(key)
   if(key!==sessionKey||!deleted(value))return value
   // Re-read before removal so a different account's newly saved session
   // is not cleared. Supabase's auth lock also serializes session access.
   const current=await storage.getItem(key)
   if(current!==value&&!deleted(current))return current
   await storage.removeItem(key)
   if(deleted(await storage.getItem(key)))throw Error('Deleted session cleanup incomplete')
   return null
  }),
  setItem:(key,value)=>ordered(async()=>{
   if(key===sessionKey&&deleted(value))throw Error('Deleted account credentials cannot be saved')
   await storage.setItem(key,value)
  }),
  removeItem:key=>ordered(()=>storage.removeItem(key))
 }
}
