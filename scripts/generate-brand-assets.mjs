import sharp from 'sharp'
import { mkdir,readFile } from 'node:fs/promises'
await mkdir('public',{recursive:true})
const source=await readFile('public/icon.svg','utf8')
const rounded='<rect width="512" height="512" rx="112" fill="#0b1220"/>'
if(!source.includes(rounded))throw Error('Review WorkSet brand background')
const full=source.replace(rounded,'<rect width="512" height="512" fill="#0b1220"/>')
const outputs=[
 [32,'public/workset-icon-v2-32.png',source],
 [180,'public/workset-icon-v2-180.png',full],
 [192,'public/workset-icon-v2-192.png',source],
 [512,'public/workset-icon-v2-512.png',source],
 [512,'public/workset-icon-v2-maskable-512.png',full],
]
await Promise.all(outputs.map(([size,path,svg])=>sharp(Buffer.from(svg),{density:256}).resize(size,size)
 .png({compressionLevel:9,palette:true,quality:100}).toFile(path)))
console.log('Generated WorkSet electric-blue brand icons.')
