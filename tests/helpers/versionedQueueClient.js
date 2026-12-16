// Disposable PostgREST double for revision-aware queue tests. No external calls.
import assert from 'node:assert/strict'
export const testRevision='2026-12-15T10:00:00.000Z'
export const newQueuedRow=(userId,table,payload,extra={})=>({userId,table,payload:{user_id:userId,updated_at:testRevision,...payload},baseRevision:{kind:'insert'},...extra})
export function versionedQueueClient({rows=new Map(),onWrite=async()=>null}={}){
 return {rows,from(table){
  let filters={},action='read',payload,options
  const find=()=>[...rows.entries()].filter(([key,row])=>key.startsWith(table+':')&&Object.entries(filters).every(([k,v])=>row[k]===v))
  const q={
   select(){return q},eq(k,v){filters[k]=v;return q},
   maybeSingle:async()=>({data:find()[0]?.[1]??null,error:null}),
   upsert(p,o){action='insert';payload=p;options=o;return q},
   update(p){action='update';payload=p;return q},
   then(resolve,reject){return (async()=>{
    if(action==='read')return {data:find().map(([,row])=>row),error:null}
    const key=table+':'+payload.id
    if(action==='insert'&&options?.ignoreDuplicates&&rows.has(key))return {data:[],error:null}
    if(action==='update'&&!find().some(([k])=>k===key))return {data:[],error:null}
    if(action==='insert')assert.equal(options?.ignoreDuplicates,true,'versioned insert must ignore duplicates')
    const error=await onWrite(table,payload)
    if(error)return {data:null,error}
    const row={...rows.get(key),...payload};rows.set(key,row)
    return {data:[row],error:null}
   })().then(resolve,reject)}
  };return q
 }}
}
