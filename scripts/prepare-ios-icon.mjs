import { readFile, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

// Use the established WorkSet logo, with full-bleed background: iOS applies
// its own corner mask. The App Store icon must be opaque, RGB and 1024 square.
export async function prepareIosIcon(source='public/icon.svg', target='ios/App/App/Assets.xcassets/AppIcon.appiconset'){
  const original=await readFile(source,'utf8')
  const rounded='<rect width="512" height="512" rx="112" fill="url(#bg)"/>'
  if(!original.includes(rounded))throw Error('Official WorkSet icon background changed; review the iOS adaptation.')
  const svg=original.replace(rounded,'<rect width="512" height="512" fill="url(#bg)"/>')
  const png=await sharp(Buffer.from(svg),{density:288}).resize(1024,1024)
    .flatten({background:'#07101f'}).removeAlpha().toColourspace('srgb')
    .png({compressionLevel:9}).toBuffer()
  const meta=await sharp(png).metadata()
  if(meta.width!==1024||meta.height!==1024||meta.hasAlpha||meta.channels!==3)
    throw Error('Invalid opaque 1024px iOS app icon')
  // This directory belongs to the generated wrapper; discard default assets.
  await rm(target,{recursive:true,force:true})
  await mkdir(target,{recursive:true})
  await writeFile(join(target,'WorkSet-AppIcon-1024.png'),png)
  await writeFile(join(target,'Contents.json'),JSON.stringify({
    images:[{filename:'WorkSet-AppIcon-1024.png',idiom:'universal',platform:'ios',size:'1024x1024'}],
    info:{author:'xcode',version:1}
  },null,2)+'\n')
  console.log('Prepared official WorkSet iOS app icon (1024x1024 RGB, no alpha).')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await prepareIosIcon()
