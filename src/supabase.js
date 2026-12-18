import {createClient} from '@supabase/supabase-js'
import {Capacitor,registerPlugin} from '@capacitor/core'
import {createAndroidAuthStorage} from './androidAuthStorage.js'
import {createErasureAwareAuthStorage} from './erasureAwareAuthStorage.js'
import {accountGateEnabled} from './accountAccessRules.js'
import {createAccountGatedFetch} from './localAccountAccess.js'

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

const erasureEnabled=accountGateEnabled(import.meta.env.VITE_WORKSET_DELETION_STAGING,supabaseUrl)
const sessionKey=erasureEnabled?'sb-'+new URL(supabaseUrl).hostname.split('.')[0]+'-auth-token':null
const guardedStorage=erasureEnabled?createErasureAwareAuthStorage(androidAuthStorage||globalThis.localStorage,{sessionKey}):null
export const supabase=createClient(supabaseUrl||'',supabaseKey||'',
  guardedStorage?{auth:{storage:guardedStorage,storageKey:sessionKey},global:{fetch:createAccountGatedFetch({origin:new URL(supabaseUrl).origin})}}:androidAuthStorage?{auth:{storage:androidAuthStorage}}:undefined)
// The guarded adapter checks the actual stored session owner; this never
// invokes global sign-out or deletes another account's credentials.
export async function cleanupVerifiedErasedAuth(){
 if(guardedStorage)await guardedStorage.getItem(sessionKey)
}
