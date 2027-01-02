// Construct the minimal candidate asset tree from the same public artifacts
// used by CI. This does not enable the candidate, modify dist, or publish.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,readdirSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const [input,output,sourceCommit]=process.argv.slice(2)
assert.ok(input&&output&&/^[a-f0-9]{40}$/.test(sourceCommit??''),'Usage: node package-candidate.mjs <validated-wasm-dir> <new-output-dir> <source-commit>')
const root=resolve(input),out=resolve(output),repo=resolve('experiments/whiteboard-ocr')
assert.ok(!existsSync(out),'Output must be a new directory')
const hash=b=>createHash('sha256').update(b).digest('hex')
const read=name=>readFileSync(resolve(root,name))
const assetReport=JSON.parse(read('asset-report.json'))
const modelManifest=JSON.parse(read('manifest.json'))
const settings=JSON.parse(read('scan-settings.json'))
assert.ok(['RGB','BGR'].includes(settings.mode))
assert.deepEqual(Object.keys(modelManifest.models).sort(),['det','rec'])
assert.ok(['thresh','box_thresh','unclip_ratio'].every(k=>Number.isFinite(settings.params[k])))
const binaryNames=['det.onnx','rec.onnx','dictionary.json','ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','ort-LICENSE.txt','ort-ThirdPartyNotices.txt']
const modules=['region-pixels.mjs','region-rectification.mjs','region-review.mjs','region-annotations.mjs','region-image-worker.mjs','region-scan-service.mjs']
const files=new Map()
for(const name of binaryNames){
 const bytes=read(name),expected=assetReport[name]
 assert.equal(bytes.length,expected.bytes,name+' length')
 assert.equal(hash(bytes),expected.sha256,name+' SHA-256')
 files.set('paddle/'+name,bytes)
}
for(const [key,model] of Object.entries(modelManifest.models)){
 assert.equal(model.file,key+'.onnx')
 assert.equal(model.bytes,assetReport[model.file].bytes)
 assert.equal(model.sha256,assetReport[model.file].sha256)
}
for(const name of modules){
 const bytes=read(name)
 assert.deepEqual(bytes,readFileSync(resolve(repo,name)),name+' differs from validated source')
 files.set('paddle/'+name,bytes)
}
// Strip parity test references from runtime metadata. Retain the exact model
// descriptors and source fingerprints, which are all the loader uses.
files.set('paddle/manifest.json',Buffer.from(JSON.stringify({source_hashes:modelManifest.source_hashes,models:modelManifest.models},null,2)))
files.set('paddle/scan-settings.json',read('scan-settings.json'))
files.set('paddle/board-image-preparation.mjs',readFileSync('src/whiteboardImagePreparation.js'))
files.set('candidate-scan-entry.mjs',readFileSync(resolve(repo,'candidate-scan-entry.mjs')))
const index={}
for(const [name,bytes] of files)index[name]={bytes:bytes.length,sha256:hash(bytes)}
const metadata={sourceCommit,engine:'PaddleOCR PP-OCRv5 mobile / ONNX Runtime Web 1.22.0',scope:'Unactivated candidate runtime assets; not release approval or a signed app',totalBytes:Object.values(index).reduce((n,v)=>n+v.bytes,0),files:index}
mkdirSync(out,{recursive:true})
mkdirSync(resolve(out,'paddle'))
for(const [name,bytes] of files)writeFileSync(resolve(out,name),bytes,{flag:'wx'})
writeFileSync(resolve(out,'candidate-integrity.json'),JSON.stringify(metadata,null,2),{flag:'wx'})
// Independently re-read every emitted byte and fail if anything unexpected
// exists, including fixtures, probes, HTML, private corpus or tensor oracles.
const walk=(dir,prefix='')=>readdirSync(dir).flatMap(name=>{
 const path=resolve(dir,name),relative=prefix+name
 return statSync(path).isDirectory()?walk(path,relative+'/'):[relative]
})
assert.deepEqual(walk(out).sort(),[...files.keys(),'candidate-integrity.json'].sort())
for(const [name,expected] of Object.entries(index)){
 const bytes=readFileSync(resolve(out,name));assert.equal(bytes.length,expected.bytes);assert.equal(hash(bytes),expected.sha256)
}
console.log(JSON.stringify(metadata,null,2))
