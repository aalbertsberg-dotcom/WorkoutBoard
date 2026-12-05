// No raw exception messages, stack traces, URLs, identifiers or user content.
const KEY='workset:diagnostics-v1'
const events=new Set(['app-render','screen-render','storage','sync','chunk-load'])
const kinds=new Set(['Error','TypeError','RangeError','ReferenceError','SyntaxError','AbortError','QuotaExceededError','NetworkError','SecurityError'])
export function readDiagnostics(storage){
 try{storage??=globalThis.localStorage;const rows=JSON.parse(storage?.getItem(KEY)||'[]');return Array.isArray(rows)?rows.filter(row=>events.has(row?.event)&&kinds.has(row?.kind)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(row.at)).slice(-30).map(({event,kind,at})=>({event,kind,at})):[]}catch{return []}
}
export function recordDiagnostic(event,kind,storage){
 if(!events.has(event))return
 try{storage??=globalThis.localStorage;storage?.setItem(KEY,JSON.stringify([...readDiagnostics(storage),{event,kind:kinds.has(kind)?kind:'Error',at:new Date().toISOString()}].slice(-30)))}catch{}
}
export function downloadDiagnostics(){
 const version=typeof __WORKSET_APP_VERSION__==='undefined'?'unknown':__WORKSET_APP_VERSION__
 const build=typeof __WORKSET_BUILD_ID__==='undefined'?'unknown':__WORKSET_BUILD_ID__
 const report={format:'WorkSet error diagnostics',version,build,online:navigator.onLine!==false,viewport:{width:window.innerWidth,height:window.innerHeight},events:readDiagnostics()}
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='WorkSet-diagnostics.json';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
