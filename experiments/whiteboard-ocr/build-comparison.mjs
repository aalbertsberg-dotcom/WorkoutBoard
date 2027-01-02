import {build} from 'vite'
import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {resolve} from 'node:path'
const root='experiments/whiteboard-ocr',out=resolve(root,'comparison-dist')
const pins={
 'src/whiteboardOcr.js':'bad0d7889c0b4e882171fdecad80c73f6a9377bc',
 'src/whiteboardWorker.js':'4da212cb38901b0937efb4b23502bf968f2b2e87',
 'src/whiteboardReadingOrder.js':'20f81d7b097b7ed74d6ac1a1ee60c1af2aedbb71',
 'src/whiteboardImagePreparation.js':'5c447a1a3e21cb4725ef7d824a3a32a2cf9dcc9b',
 'package-lock.json':'797f2629ce5125b6192b45c4e2b1b960584d965a'
}
const baselineDir='src/.workset-baseline'
for(const [path,hash] of Object.entries(pins)){
 if(['src/whiteboardOcr.js','src/whiteboardWorker.js'].includes(path))continue
 if(execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim()!==hash)throw Error('Production baseline drift: '+path)
}
// Preserve all four original scanner modules byte for byte, including its
// worker transport. The optimized candidate is never its own reference.
mkdirSync(baselineDir)
try{
 for(const [path,hash] of Object.entries(pins)){
  if(!path.startsWith('src/'))continue
  const baseline=execFileSync('git',['cat-file','blob',hash])
  if(execFileSync('git',['hash-object','--stdin'],{input:baseline,encoding:'utf8'}).trim()!==hash)throw Error('Production reference mismatch: '+path)
  writeFileSync(resolve(baselineDir,path.split('/').at(-1)),baseline,{flag:'wx'})
 }
 await build({configFile:false,base:'/',build:{outDir:out,emptyOutDir:true,lib:{entry:resolve(root,'comparison-production-entry.mjs'),formats:['es'],fileName:()=> 'production-scan.mjs'}}})
}finally{rmSync(baselineDir,{recursive:true})}
// Build the actual editor separately so native memory probes do not load
// React or the editor during their measured scanner cycles.
await build({configFile:false,base:'/',define:{'process.env.NODE_ENV':JSON.stringify('production')},esbuild:{jsx:'automatic'},plugins:[{
 name:'offline-studio-no-backend',
 enforce:'pre',
 resolveId(id){if(/^\.\/supabase(?:\.js)?$/.test(id))return '\0workset-probe-no-backend'},
 load(id){if(id==='\0workset-probe-no-backend')return "export const supabase=new Proxy({}, {get(){throw Error('Backend forbidden in local studio diagnostic')}});"}
}],build:{outDir:out,emptyOutDir:false,lib:{entry:resolve(root,'studio-probe.jsx'),formats:['es'],fileName:()=> 'studio-probe.mjs',cssFileName:'studio-probe'}}})
mkdirSync(resolve(out,'ocr-v6'),{recursive:true})
for(const suffix of ['','-simd','-lstm','-simd-lstm'])for(const ext of ['.wasm.js','.wasm']){
 const file='tesseract-core'+suffix+ext
 cpSync('node_modules/tesseract.js-core/'+file,resolve(out,'ocr-v6',file))
}
cpSync('node_modules/tesseract.js/dist/worker.min.js',resolve(out,'ocr-v6/worker.min.js'))
cpSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',resolve(out,'ocr-v6/eng.traineddata.gz'))
cpSync(resolve(root,'wasm-dist'),resolve(out,'paddle'),{recursive:true})
// Copy the already hash-verified pure preparation module for the detector worker.
cpSync('src/whiteboardImagePreparation.js',resolve(out,'paddle/board-image-preparation.mjs'))
cpSync(resolve(root,'compare-production.mjs'),resolve(out,'compare-production.mjs'))
cpSync(resolve(root,'candidate-scan-entry.mjs'),resolve(out,'candidate-scan-entry.mjs'))
writeFileSync(resolve(out,'index.html'),'<!doctype html><meta charset="utf-8"><title>Local OCR comparison</title><p id="status">Ready</p><script type="module">import {compareCorpus,runAdapterIntegration,runNativeAdapterIntegration,runBoundedFallbackParity,runStudioIntegration} from "./compare-production.mjs";window.runStudioIntegration=runStudioIntegration;window.runBoundedFallbackParity=runBoundedFallbackParity;window.runOnnxProbe=({policy,repeats})=>{if(policy!=="worker-native-adapter")throw Error("Unknown adapter probe");return runNativeAdapterIntegration({repeats})};window.runAdapterIntegration=runAdapterIntegration;window.runComparison=()=>compareCorpus({onStatus:s=>document.querySelector("#status").textContent=s})</script>')
writeFileSync(resolve(out,'baseline.json'),JSON.stringify({version:'2.16.44',build:'f8d84972df52191d89927745c44592e5a18c8666',pins},null,2))
