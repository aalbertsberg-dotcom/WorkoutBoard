// A network failure is not evidence that a database migration is missing.
export function togetherReadFailure(error,{online=typeof navigator==='undefined'||navigator.onLine!==false}={}){
 if(!online||/failed to fetch|network|load failed|fetch failed|connection|offline|timed out|timeout/i.test(String(error?.message||error?.details||error||'')))return 'offline'
 if(['42P01','PGRST205'].includes(error?.code))return 'schema'
 return 'unavailable'
}
