// Run with npm ci installed. Read-only validation; never modifies or uploads images.
import {readdir,readFile} from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import assert from 'node:assert/strict'

const root=process.argv[2]
const ipad=process.argv.includes('--ipad')
assert(root&&!root.startsWith('--'),'Usage: node scripts/verify-app-store-assets.mjs <capture-folder> [--ipad]')
const sizes={
 'iphone-medium':new Set(['1179x2556','1206x2622']),
 'iphone-large':new Set(['1260x2736','1290x2796','1320x2868']),
 'ipad-13':new Set(['2064x2752','2048x2732'])
}
const stems=['01-today','02-active-workout','03-plan','04-progress','05-food-water','06-together']
async function verifyGroup(group,required){
 let names
 try{names=await readdir(path.join(root,group))}catch(e){if(!required&&e.code==='ENOENT')return;throw e}
 const images=names.filter(n=>/\.(png|jpe?g)$/i.test(n))
 assert.equal(images.length,6,group+': expected six listing screenshots')
 let dimensions
 for(const stem of stems){
  const matches=images.filter(n=>n.replace(/\.(png|jpe?g)$/i,'')===stem)
  assert.equal(matches.length,1,group+': expected one '+stem)
  const file=path.join(root,group,matches[0])
  const data=await readFile(file),image=sharp(data),meta=await image.metadata()
  assert(['png','jpeg'].includes(meta.format),file+': unsupported image format')
  assert(!meta.hasAlpha,file+': alpha channel not allowed')
  assert(!meta.orientation||meta.orientation===1,file+': unexpected EXIF rotation')
  assert.equal(meta.pages??1,1,file+': animated or multipage asset')
  const size=meta.width+'x'+meta.height
  assert(sizes[group].has(size),file+': invalid '+size)
  dimensions??=size
  assert.equal(size,dimensions,file+': inconsistent device size')
  await image.stats() // decode image, not merely its header
  console.log(group+'/'+matches[0]+': '+size+' OK')
 }
}
await verifyGroup('iphone-medium',true)
await verifyGroup('iphone-large',false)
await verifyGroup('ipad-13',ipad)
console.log('Technical screenshot checks passed. Human content/privacy review and App Store Connect acceptance still required.')
