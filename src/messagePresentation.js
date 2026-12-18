import {erasedOnDevice} from './deviceErasure.js'
const key=id=>'workset:message-drafts:'+id
export function readMessageDrafts(id,storage){
 if(erasedOnDevice(id))return {}
 if(!id)return {}
 try{storage??=globalThis.sessionStorage;const value=JSON.parse(storage?.getItem(key(id))||'{}');return Object.fromEntries(Object.entries(value||{}).filter(([k,v])=>typeof k==='string'&&k.length<=100&&typeof v==='string'&&v.length<=2000&&v.trim()).slice(-30))}catch{return {}}
}
export function writeMessageDrafts(id,drafts,storage){
 if(erasedOnDevice(id))return
 if(!id)return
 try{storage??=globalThis.sessionStorage;const valid=Object.entries(drafts||{}).filter(([k,v])=>k.length<=100&&typeof v==='string'&&v.length<=2000&&v.trim()).slice(-30);if(valid.length)storage?.setItem(key(id),JSON.stringify(Object.fromEntries(valid)));else storage?.removeItem(key(id))}catch{}
}
export function chatHasUnread(notifications,id){return (notifications||[]).some(row=>row.related_id===id&&!row.read_at&&(row.kind==='message'||row.kind==='chat_added'))}
export function formatMessageTime(value,now=new Date()){
 const date=new Date(value);if(Number.isNaN(date.getTime()))return ''
 const time=date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})
 if(date.toDateString()===now.toDateString())return time
 const yesterday=new Date(now);yesterday.setDate(yesterday.getDate()-1)
 if(date.toDateString()===yesterday.toDateString())return 'Yesterday · '+time
 return date.toLocaleDateString([],{month:'short',day:'numeric',...(date.getFullYear()!==now.getFullYear()?{year:'numeric'}:{})})+' · '+time
}
