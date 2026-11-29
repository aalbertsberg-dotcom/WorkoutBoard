import {createClient} from '@supabase/supabase-js'
import {Capacitor,registerPlugin} from '@capacitor/core'
import {createAndroidAuthStorage} from './androidAuthStorage.js'

const supabaseUrl=import.meta.env.VITE_SUPABASE_URL
const supabaseKey=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if(!supabaseUrl||!supabaseKey){
  console.warn('Supabase environment variables are missing.')
}

// Only the installed Android APK uses Keystore-backed session persistence.
// The web app (including Android Chrome/PWA) and iOS keep their existing
// Supabase session behavior until each platform can be tested independently.
const nativeAndroid=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android'
const androidAuthStorage=nativeAndroid
  ?createAndroidAuthStorage(registerPlugin('WorksetSecureSession'))
  :null

export const supabase=createClient(supabaseUrl||'',supabaseKey||'',
  androidAuthStorage?{auth:{storage:androidAuthStorage}}:undefined)
