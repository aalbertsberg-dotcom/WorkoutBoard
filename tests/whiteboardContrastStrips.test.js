import test from 'node:test'
import assert from 'node:assert/strict'
import {enhanceBoardContrast} from '../src/whiteboardImagePreparation.js'
import {writeBoardContrastStrips} from '../src/whiteboardContrastStrips.js'

test('bounded contrast strips match the original full-image transform byte for byte',()=>{
 for(const [width,height,uniform] of [[2200,129,false],[11,1,false],[37,127,true],[160,65,false]]){
  const data=Uint8ClampedArray.from({length:width*height*4},(_,i)=>uniform?190:((i*17+(i>>>2)*13+(i>>>7))%256))
  const saved=data.slice(),expected=data.slice(),actual=data.slice()
  const ctx={
   createImageData(w,h){assert.equal(w,width);assert.ok(h<=64);return {width:w,height:h,data:new Uint8ClampedArray(w*h*4)}},
   putImageData(strip,x,y,dirtyX,dirtyY,w,h){
    assert.equal(x,0);assert.equal(dirtyX,0);assert.equal(dirtyY,0)
    assert.equal(w,width);assert.ok(h<=64&&y+h<=height)
    actual.set(strip.data.subarray(0,w*h*4),y*width*4)
   }
  }
  assert.equal(writeBoardContrastStrips(ctx,{data,width,height}),enhanceBoardContrast(expected))
  assert.deepEqual(data,saved,'Original lighting raster was modified')
  assert.deepEqual(actual,expected,'Strip contrast changed pixels')
 }
})
