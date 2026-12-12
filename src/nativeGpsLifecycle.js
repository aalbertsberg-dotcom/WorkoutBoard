// Native watcher lifecycle, independent of React and Capacitor for tests.
export function nativeGpsError(error){
  const code=error?.code
  return code==='NOT_AUTHORIZED'||code===1?1:code===2?2:code===3?3:'native_watch_failed'
}
export function createNativeGpsWatcher({start,stop}){
  let epoch=0, active=null, pending=false
  const close=id=>{if(id!=null)Promise.resolve().then(()=>stop(id)).catch(()=>{})}
  return {
    get busy(){return pending||active!=null},
    stop(){epoch++;pending=false;const id=active;active=null;close(id)},
    async start(onPosition,onError){
      if(pending||active!=null)return
      const token=++epoch
      pending=true
      let failed=false
      const fail=error=>{
        if(token!==epoch||failed)return
        failed=true
        const id=active;active=null;close(id)
        onError(error)
      }
      try{
        const id=await start(position=>{if(token===epoch&&!failed)onPosition(position)},fail)
        if(token!==epoch||failed)close(id)
        else if(id==null)fail({code:'native_watch_failed'})
        else active=id
      }catch(error){fail(error)}
      finally{if(token===epoch)pending=false}
    }
  }
}
export function checkNativeGpsFix({start,stop,signal,timeoutMs=15000}){
  return new Promise((resolve,reject)=>{
    let settled=false,id=null
    const close=value=>{if(value!=null)Promise.resolve().then(()=>stop(value)).catch(()=>{})}
    const finish=(error,position)=>{
      if(settled)return
      settled=true
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      close(id)
      if(error)reject(error);else resolve(position)
    }
    const abort=()=>finish({code:'cancelled'})
    const timer=setTimeout(()=>finish({code:3}),timeoutMs)
    if(signal?.aborted){abort();return}
    signal?.addEventListener('abort',abort,{once:true})
    Promise.resolve().then(()=>settled?null:start(position=>finish(null,position),error=>finish(error||{code:2}))).then(value=>{
      id=value
      if(settled)close(id)
      else if(id==null)finish({code:2})
    }).catch(error=>finish(error))
  })
}

// Android can retain a registered watcher even after its callbacks stop.
// Restart once per uninterrupted outage, only while the workout is visible.
// A fresh callback re-arms recovery; permission denial requires user action.
export function createNativeGpsRecovery({staleMs=30000,now=Date.now}={}){
  let since=null,attempted=false,blocked=false
  return {
    begin(){since=now();attempted=false;blocked=false},
    end(){since=null;attempted=false;blocked=false},
    received(timestamp){
      const time=Number(timestamp),current=now()
      if(!Number.isFinite(time)||time<current-staleMs||time>current+5000)return
      since=current;attempted=false;blocked=false
    },
    failed(code){if(code===1)blocked=true},
    shouldRestart({running,visible}={}){
      if(!running||!visible||blocked||attempted||since===null||now()-since<staleMs)return false
      attempted=true;return true
    }
  }
}
