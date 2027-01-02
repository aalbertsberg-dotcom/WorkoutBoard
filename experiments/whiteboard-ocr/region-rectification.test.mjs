import test from 'node:test'
import assert from 'node:assert/strict'
import {rectifiedCrop} from './region-rectification.mjs'

const makeImage=(width=20,height=20)=>{
 const rgb=new Uint8Array(width*height*3)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  rgb.set([x*10,y*10,x+y],(y*width+x)*3)
 }
 return {rgb,width,height}
}
const pixel=(im,x,y)=>[...im.rgb.slice((y*im.width+x)*3,(y*im.width+x)*3+3)]
test('rectification maps every output corner to the matching source corner',()=>{
 const im=makeImage(),quad=[[2,3],[16,2],[14,17],[3,15]]
 const original=im.rgb.slice(),out=rectifiedCrop(im,quad)
 assert.equal(out.width,14)
 assert.equal(out.height,15)
 for(const [i,p] of [[0,[0,0]],[1,[out.width-1,0]],[2,[out.width-1,out.height-1]],[3,[0,out.height-1]]]){
  assert.deepEqual(pixel(out,...p),pixel(im,...quad[i]))
 }
 assert.deepEqual(im.rgb,original)
})
test('axis rectangle is sampled with known bilinear interpolation',()=>{
 const im=makeImage(),out=rectifiedCrop(im,[[2,3],[10,3],[10,9],[2,9]])
 assert.equal(out.width,8)
 assert.equal(out.height,6)
 assert.deepEqual(pixel(out,3,2),[54,54,11])
 assert.deepEqual(pixel(out,7,5),[100,90,19])
})
test('rectification rejects invalid, degenerate, and unordered quadrilaterals',()=>{
 const im=makeImage()
 for(const q of [[],[[2,3],[2,3],[10,9],[2,9]],[[2,3],[10,9],[10,3],[2,9]],[[2,3],[20,3],[10,9],[2,9]],[[NaN,3],[10,3],[10,9],[2,9]]]){
  assert.throws(()=>rectifiedCrop(im,q))
 }
 assert.throws(()=>rectifiedCrop({...im,rgb:new Uint8Array(4)},[[2,3],[10,3],[10,9],[2,9]]))
})
