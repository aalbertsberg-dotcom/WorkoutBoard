// Poll only while visible and connected; never overlap automatic reads.
export function createVisiblePoll(task,{intervalMs,win=window,doc=document,online=()=>navigator.onLine!==false}={}){
 let stopped=false,running=false
 const tick=async()=>{
  if(stopped||running||doc.visibilityState==='hidden'||!online())return false
  running=true
  try{await task();return true}catch{return false}finally{running=false}
 }
 const timer=win.setInterval(tick,intervalMs)
 win.addEventListener('online',tick)
 win.addEventListener('focus',tick)
 doc.addEventListener('visibilitychange',tick)
 void tick()
 return ()=>{stopped=true;win.clearInterval(timer);win.removeEventListener('online',tick);win.removeEventListener('focus',tick);doc.removeEventListener('visibilitychange',tick)}
}
export function createRefreshGuard(){
 let version=0
 return {begin:(owner,target)=>{const request=++version;return (currentOwner,currentTarget)=>request===version&&owner===currentOwner&&target===currentTarget},invalidate:()=>{++version}}
}
