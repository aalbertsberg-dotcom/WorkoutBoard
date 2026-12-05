const release=new URL(self.location.href).searchParams.get('build')||'legacy'
const CACHE='workset-offline-v2-'+release.replace(/[^a-zA-Z0-9_-]/g,'').slice(0,48)

const scopedUrl = path => new URL(path, self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE)
    const shellUrl=scopedUrl('./')
    const shell=await fetch(shellUrl,{cache:'no-store'})
    if(!shell.ok)throw new Error('Offline shell unavailable')
    const html=await shell.clone().text()
    await cache.put(shellUrl,shell)
    // Precache the built app's hashed JS and CSS for first-use offline launch.
    const assets=[...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)]
      .map(match=>new URL(match[1],shellUrl).href)
      .filter(url=>url.startsWith(self.registration.scope))
    // The production build publishes every code-split asset. A dev server has
    // no manifest; keep the existing shell-only fallback there.
    let deferred=[]
    const manifest=await fetch(scopedUrl('./offline-assets.json'),{cache:'no-store'})
    if(manifest.ok&&manifest.headers.get('content-type')?.includes('json')){
      const list=await manifest.json()
      if(!Array.isArray(list)||list.some(name=>typeof name!=='string'||!/^assets\/[a-zA-Z0-9_./-]+\.(?:js|css|wasm)$/.test(name)||name.includes('..')))throw new Error('Invalid offline asset list')
      deferred=list.map(name=>scopedUrl('./'+name))
    }
    await cache.addAll([...new Set([scopedUrl('./manifest.webmanifest'),scopedUrl('./icon.svg'),...assets,...deferred])])
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE && /^(workset-|workoutboard-)/i.test(key)).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          const copy=response.clone()
          if(response.ok)caches.open(CACHE).then(cache=>cache.put(scopedUrl('./'),copy))
          return response
        })
        .catch(() => caches.match(scopedUrl('./')))
    )
    return
  }

  const url=new URL(event.request.url)
  const scope=new URL(self.registration.scope)
  if(!url.pathname.startsWith(scope.pathname))return
  const relative=url.pathname.slice(scope.pathname.length)
  // Never cache REST/API replies, account data, query results or version.json.
  if(!/^(?:assets\/[a-zA-Z0-9_./-]+\.(?:js|css|wasm)|manifest\.webmanifest|icon\.svg|workset-icon-v1-[a-zA-Z0-9-]+\.png)$/.test(relative))return
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE)
    // Hashed build assets are immutable. No repeated radio/network work.
    if(relative.startsWith('assets/')){
      const hit=await cache.match(event.request)
      if(hit)return hit
    }
    try{
      const response=await fetch(event.request)
      if(response.ok&&(!relative.startsWith('assets/')||!response.headers.get('content-type')?.includes('text/html')))await cache.put(event.request,response.clone())
      return response
    }catch(error){return (await cache.match(event.request))||Response.error()}
  })())
})
