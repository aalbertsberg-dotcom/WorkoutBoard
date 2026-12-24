import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type:'json' }
import {readFileSync,existsSync} from 'node:fs'
import {resolve} from 'node:path'

const ocrAssets={
 'worker.min.js':'node_modules/tesseract.js/dist/worker.min.js',
 'eng.traineddata.gz':'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
 // Android packaging can transform .gz assets. Preserve the identical gzip
 // bytes under an opaque extension for the native document-side transport.
 'eng-model.bin':'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
 ...Object.fromEntries(['','-simd','-lstm','-simd-lstm'].flatMap(suffix=>['.wasm.js','.wasm'].map(ext=>['tesseract-core'+suffix+ext,'node_modules/tesseract.js-core/tesseract-core'+suffix+ext]))),
}
for(const [name,path] of [['tesseract-license.txt','node_modules/tesseract.js/LICENSE.md'],['core-license.txt','node_modules/tesseract.js-core/LICENSE'],['english-model-license.txt','node_modules/@tesseract.js-data/eng/LICENSE']])if(existsSync(path))ocrAssets[name]=path
const ocrPlugin={
 name:'workset-local-ocr',
 configureServer(server){
  server.middlewares.use((req,res,next)=>{
   const match=new URL(req.url,'http://localhost').pathname.match(/\/ocr-v6\/([^/]+)$/)
   if(!match||!Object.hasOwn(ocrAssets,match[1]))return next()
   const name=match[1]
   try{
    res.setHeader('Content-Type',name.endsWith('.js')?'text/javascript':name.endsWith('.wasm')?'application/wasm':'application/octet-stream')
    res.end(readFileSync(resolve(ocrAssets[name])))
   }catch{res.statusCode=404;res.end('OCR asset unavailable')}
  })
 },
 generateBundle(){
  for(const [name,path] of Object.entries(ocrAssets)){
   if(name==='eng-model.bin'&&process.env.WORKSET_NATIVE_BUILD!=='true')continue
   this.emitFile({type:'asset',fileName:'ocr-v6/'+name,source:readFileSync(resolve(path))})
  }
 }
}

const buildId = process.env.GITHUB_SHA || `dev-${Date.now()}`
const builtAt = new Date().toISOString()

export default defineConfig({
  plugins: [
    react(),
    ocrPlugin,
    {
      name:'workset-release-info',
      enforce:'post',
      generateBundle(_options,bundle) {
        // Include deferred screens in the installed offline shell, not just initial scripts.
        const assets=Object.keys(bundle).filter(name=>/^assets\//.test(name)&&/\.(?:js|css|wasm)$/.test(name))
        this.emitFile({type:'asset',fileName:'offline-assets.json',source:JSON.stringify({buildId,assets})})
        this.emitFile({
          type:'asset',
          fileName:'version.json',
          source:JSON.stringify({appVersion:pkg.version,buildId,builtAt})
        })
      },
    },
  ],
  // This entry is only packaged in the isolated Android debug validation build.
  ...(process.env.WORKSET_ANDROID_OCR_PROBE==='true'?{build:{rollupOptions:{input:{main:resolve('index.html'),ocrProbe:resolve('ocr-engine-probe.html')}}}}:{}),
  define:{
    __WORKSET_BUILD_ID__:JSON.stringify(buildId),
    __WORKSET_APP_VERSION__:JSON.stringify(pkg.version),
  },
  base: process.env.WORKSET_NATIVE_BUILD==='true' ? './' : process.env.GITHUB_ACTIONS ? '/WorkoutBoard/' : '/',
})
