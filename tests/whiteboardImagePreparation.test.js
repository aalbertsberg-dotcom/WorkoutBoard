import test from 'node:test'
import assert from 'node:assert/strict'
import {boardScanDimensions,enhanceBoardContrast} from '../src/whiteboardImagePreparation.js'
test('photo scaling stays bounded and preserves proportions',()=>{
 assert.deepEqual(boardScanDimensions(600,400),{width:1200,height:800})
 assert.deepEqual(boardScanDimensions(4000,2000),{width:2200,height:1100})
 assert.deepEqual(boardScanDimensions(1800,900),{width:1800,height:900})
 assert.throws(()=>boardScanDimensions(10000,10000),/too large/)
 assert.throws(()=>boardScanDimensions(0,100),/too large/)
})
test('enhanced contrast separates faint ink from background without changing alpha',()=>{
 const rgba=new Uint8ClampedArray([180,180,180,255,195,195,195,255,215,215,215,255])
 assert.equal(enhanceBoardContrast(rgba),true)
 assert.equal(rgba[0],0)
 assert.equal(rgba[8],255)
 assert.ok(rgba[4]>0&&rgba[4]<255)
 assert.equal(rgba[3],255)
})
test('nearly uniform board is not turned into false detail',()=>{
 const rgba=new Uint8ClampedArray([240,240,240,255,242,242,242,255])
 const before=[...rgba]
 assert.equal(enhanceBoardContrast(rgba),false)
 assert.deepEqual([...rgba],before)
})
