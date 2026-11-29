// Supabase's async storage adapter for the Android Capacitor app.
// The native bridge encrypts session contents using Android Keystore AES-GCM.
// Web/iOS continue to use the existing Supabase storage behavior.
export function createAndroidAuthStorage(bridge,{legacyStorage=globalThis.localStorage}={}){
  if(!bridge?.getItem||!bridge?.setItem||!bridge?.removeItem)
    throw new Error('Android secure session storage is unavailable.')

  const legacyRead=key=>{
    try{return legacyStorage?.getItem(key)??null}catch{return null}
  }
  const legacyDelete=key=>{
    try{legacyStorage?.removeItem(key)}catch{}
  }

  return {
    async getItem(key){
      // Fail closed if the Keystore bridge cannot read a protected entry:
      // never silently downgrade active Android sessions to plaintext.
      const secure=await bridge.getItem({key})
      if(typeof secure?.value==='string'){
        legacyDelete(key)
        return secure.value
      }
      // One-time migration from the original Supabase WebView localStorage.
      // Keep the old value until a confirmed encrypted write succeeds.
      const old=legacyRead(key)
      if(old===null)return null
      await bridge.setItem({key,value:old})
      const confirmed=await bridge.getItem({key})
      if(confirmed?.value!==old)
        throw new Error('Android session migration verification failed.')
      legacyDelete(key)
      return old
    },
    async setItem(key,value){
      await bridge.setItem({key,value})
      legacyDelete(key)
    },
    async removeItem(key){
      await bridge.removeItem({key})
      legacyDelete(key)
    }
  }
}
