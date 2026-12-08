import { Capacitor,registerPlugin } from '@capacitor/core'
import { supportsNativeBackgroundGps,nativeGpsPlatformLabel } from './nativePlatforms'
import {checkNativeGpsFix} from './nativeGpsLifecycle.js'

// Android foreground-service location and iOS background Core Location share
// the same watcher API. Chrome/PWA continues using foreground geolocation.
// Recording only runs during an explicitly started activity.
const BackgroundGeolocation=registerPlugin('BackgroundGeolocation')
export function canTrackInBackground(){
  return supportsNativeBackgroundGps(Capacitor.isNativePlatform(),Capacitor.getPlatform())
}

export function nativeGpsDeviceName(){
  return nativeGpsPlatformLabel(Capacitor.isNativePlatform(),Capacitor.getPlatform())
}

export async function startNativeLocationWatch(onPosition,onError,{background=true}={}){
  if(!canTrackInBackground())return null
  if(!Capacitor.isPluginAvailable('BackgroundGeolocation'))throw new Error('Native location plugin unavailable')
  const id=await BackgroundGeolocation.addWatcher({
    // Required for location updates during an active workout on both iOS
    // and Android. iOS will show its location-use indicator; Android shows a
    // persistent foreground-service notification.
    ...(background?{backgroundTitle:'WorkSet activity in progress',
    backgroundMessage:'Workout GPS recording active. Open WorkSet to pause or finish.'}:{}),
    requestPermissions:true,
    stale:false,
    // Receive stationary heartbeats on Android too; JS still filters distance.
    distanceFilter:Capacitor.getPlatform()==='android'?0:3,
  },(loc,error)=>{
    if(error){onError?.(error);return}
    if(!loc||loc.latitude==null||loc.longitude==null||!Number.isFinite(Number(loc.latitude))||!Number.isFinite(Number(loc.longitude)))return
    onPosition?.({
      coords:{
        latitude:loc.latitude,longitude:loc.longitude,
        accuracy:loc.accuracy,altitude:loc.altitude,
        altitudeAccuracy:loc.altitudeAccuracy,
        speed:loc.speed,heading:loc.bearing,
      },
      timestamp:Number(loc.time||Date.now()),
    })
  })
  return id
}
export async function stopNativeLocationWatch(id){
  if(id!=null)await BackgroundGeolocation.removeWatcher({id})
}

export function checkNativeLocation(signal){
  return checkNativeGpsFix({start:(position,error)=>startNativeLocationWatch(position,error,{background:false}),stop:stopNativeLocationWatch,signal})
}
export function openNativeLocationSettings(){return BackgroundGeolocation.openSettings()}
