import {useEffect,useRef,useState} from 'react'
import {Capacitor,registerPlugin} from '@capacitor/core'
import {mergeNativeStepSnapshot} from './stepTracking.js'
const plugin=registerPlugin('WorksetSteps')
export const nativeStepSupported=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'&&Capacitor.isPluginAvailable('WorksetSteps')
export async function readNativeSteps(key,outdoor){
  if(!key||!nativeStepSupported())return outdoor
  try{return mergeNativeStepSnapshot(outdoor,key,await plugin.snapshot({key}))}catch{return outdoor}
}
// A segment key includes account, workout and persisted timer start. Native
// callbacks carry the same key; previous accounts/segments cannot add steps.
export function useAndroidWorkoutSteps({key,enabled,initialSteps,onSnapshot}){
  const available=enabled&&nativeStepSupported()
  const [access,setAccess]=useState('checking')
  const [status,setStatus]=useState('Checking Android step sensor…')
  const active=useRef(key);active.current=key
  const latest=useRef({initialSteps,onSnapshot});latest.current={initialSteps,onSnapshot}
  useEffect(()=>{
    if(!available)return
    let cancelled=false
    const check=()=>plugin.access().then(v=>{
      if(cancelled)return
      setAccess(v.status)
      setStatus(v.status==='granted'?'Android step counter ready':v.status==='permission'?'Allow physical activity to track steps':'Android step sensor unavailable · enter steps manually')
    }).catch(()=>{if(!cancelled){setAccess('unavailable');setStatus('Android step sensor unavailable · enter steps manually')}})
    check()
    window.addEventListener('focus',check)
    return()=>{cancelled=true;window.removeEventListener('focus',check)}
  },[available])
  const enable=async()=>{
    try{
      const v=await plugin.requestAccess()
      setAccess(v.status)
      setStatus(v.status==='granted'?'Android step counter ready':'Physical activity permission not granted · enter steps manually')
    }catch{setStatus('Step permission unavailable · enter steps manually')}
  }
  useEffect(()=>{
    if(!available||!key||access!=='granted')return
    let cancelled=false,handle
    const accept=snapshot=>{
      if(cancelled||active.current!==key||snapshot?.key!==key)return
      latest.current.onSnapshot(key,snapshot)
      setStatus(snapshot.ready?'Android step counter active':'Waiting for Android step sensor…')
    }
    const start=async()=>{
      try{
        handle=await plugin.addListener('stepCount',accept)
        if(cancelled){await handle.remove();return}
        const result=await plugin.start({key,initialSteps:Math.max(0,Math.floor(Number(latest.current.initialSteps)||0))})
        if(cancelled){await plugin.stop({key});return}
        accept(result)
      }catch{if(!cancelled)setStatus('Android step sensor unavailable · enter steps manually')}
    }
    start()
    const refresh=()=>plugin.snapshot({key}).then(accept).catch(()=>{})
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{
      cancelled=true
      window.removeEventListener('focus',refresh)
      document.removeEventListener('visibilitychange',refresh)
      handle?.remove()
      plugin.stop({key}).catch(()=>{})
    }
  },[available,key,access])
  return available?{status,needsPermission:access==='permission',enable}:null
}
