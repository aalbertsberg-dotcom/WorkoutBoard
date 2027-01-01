import test from 'node:test'
import assert from 'node:assert/strict'
import {boardScanDimensions,boardCropRect,enhanceBoardContrast,normalizeBoardLighting,separatedBoardRows,boardLineRasterDimensions,binarizeBoardAlternative,estimateBoardSkew,compactBoardRows} from '../src/whiteboardImagePreparation.js'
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

test('local lighting normalization preserves marker contrast across a shadow and leaves alpha unchanged',()=>{
 const w=160,h=80,rgba=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const paper=220-Math.round(x*.5),ink=(y>=32&&y<40&&x>15&&x<145),v=ink?paper-75:paper,i=(y*w+x)*4
  rgba.set([v,v,ink?Math.min(255,v+45):v,255],i)
 }
 assert.equal(normalizeBoardLighting(rgba,w,h),true)
 const px=(x,y)=>rgba[(y*w+x)*4]
 assert.ok(Math.abs(px(25,10)-px(130,10))<35)
 assert.ok(px(25,10)-px(25,35)>70)
 assert.ok(px(130,10)-px(130,35)>70)
 assert.equal(rgba[3],255)
})
test('uniform lighting does not produce invented ink and invalid sizes are rejected',()=>{
 const rgba=new Uint8ClampedArray(60*60*4).fill(220)
 assert.equal(normalizeBoardLighting(rgba,60,60),true)
 assert.equal(rgba[0],250);assert.equal(rgba[3],220)
 assert.equal(normalizeBoardLighting(rgba,100,100),false)
})

test('separated ink rows preserve vertical order and include margins without rewriting pixels',()=>{
 const w=300,h=220,rgba=new Uint8ClampedArray(w*h*4).fill(250)
 const ink=(x0,y0,x1,y1)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)rgba[(y*w+x)*4]=40}
 ink(25,20,210,38);ink(35,76,260,96);ink(65,143,150,165)
 const before=rgba.slice()
 const boxes=separatedBoardRows(rgba,w,h)
 assert.equal(boxes.length,3)
 assert.ok(boxes[0].x<25&&boxes[0].y<20)
 assert.ok(boxes[1].y>boxes[0].y+boxes[0].height)
 assert.ok(boxes[2].x<65&&boxes[2].x+boxes[2].width>=150)
 assert.deepEqual(rgba,before)
 ink(0,185,290,216)
 assert.equal(separatedBoardRows(new Uint8ClampedArray(w*h*4).fill(250),w,h).length,0)
})

test('user selected crop uses source pixels before bounded resizing',()=>{
 assert.deepEqual(boardCropRect(4000,2000,{left:50,right:0,top:10,bottom:10}),{x:2000,y:200,width:2000,height:1600})
 assert.deepEqual(boardCropRect(4000,2000),{x:0,y:0,width:4000,height:2000})
 assert.throws(()=>boardCropRect(4000,2000,{left:80,right:30}),/larger/)
 assert.throws(()=>boardCropRect(4000,2000,{left:-1}),/Invalid/)
})

test('raw line raster enlarges small writing proportionally and adds a bounded white border',()=>{
 const r=boardLineRasterDimensions(300,30)
 assert.equal(r.contentWidth,900);assert.equal(r.contentHeight,90)
 assert.equal(r.width,r.contentWidth+2*r.padding);assert.equal(r.height,r.contentHeight+2*r.padding)
 const wide=boardLineRasterDimensions(2200,20)
 assert.equal(wide.contentWidth,2200);assert.equal(wide.contentHeight,20)
 assert.ok(wide.width<=2240&&wide.height<=2240)
 assert.throws(()=>boardLineRasterDimensions(0,10),/Invalid/)
})


test('binary alternative separates dark ink without rewriting blank or unsuitable input',()=>{
 const w=120,h=80,rgba=new Uint8ClampedArray(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const value=x>10&&x<100&&y>25&&y<35?65:235+Math.floor(x/25)
  rgba.set([value,value,value,255],(y*w+x)*4)
 }
 assert.equal(binarizeBoardAlternative(rgba,w,h),true)
 assert.equal(rgba[(30*w+30)*4],0)
 assert.equal(rgba[(10*w+30)*4],255)
 assert.equal(rgba[3],255)
 for(const value of [25,240]){
  const blank=new Uint8ClampedArray(w*h*4).fill(value),before=blank.slice()
  assert.equal(binarizeBoardAlternative(blank,w,h),false);assert.deepEqual(blank,before)
 }
})

test('small skew is estimated from slanted bands and blank layouts are not rotated',()=>{
 const w=420,h=270,rgba=new Uint8ClampedArray(w*h*4).fill(255)
 for(const center of [55,115,175,225])for(let x=40;x<380;x++){
  if(x%24>19)continue
  const y=Math.round(center+(x-w/2)*Math.tan(4*Math.PI/180))
  for(let dy=-4;dy<=4;dy++)rgba[(y+dy)*w*4+x*4]=0
 }
 assert.ok(Math.abs(estimateBoardSkew(rgba,w,h)-4)<=1)
 assert.equal(estimateBoardSkew(new Uint8ClampedArray(w*h*4).fill(255),w,h),0)
})

test('compact line boxes preserve closely spaced rows without overlapping or clipping',()=>{
 const w=400,h=250,rgba=new Uint8ClampedArray(w*h*4).fill(255)
 const ink=(x0,y0,x1,y1)=>{for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)rgba[(y*w+x)*4]=0}
 ink(25,30,325,61);ink(30,69,340,99);ink(40,108,250,139);ink(70,153,220,181)
 const before=rgba.slice(),boxes=compactBoardRows(rgba,w,h)
 assert.equal(boxes.length,4)
 for(let i=0;i<boxes.length-1;i++)assert.ok(boxes[i].y+boxes[i].height<=boxes[i+1].y)
 assert.ok(boxes[0].y<=30&&boxes[0].y+boxes[0].height>=61)
 assert.ok(boxes[1].y<=69&&boxes[1].y+boxes[1].height>=99)
 assert.deepEqual(rgba,before)
})

test('enhanced scan preserves additional handwriting detail within the same size and enlargement bounds',()=>{
 assert.deepEqual(boardScanDimensions(1800,900,{enhanced:true}),{width:2200,height:1100})
 assert.deepEqual(boardScanDimensions(1000,500,{enhanced:true}),{width:2000,height:1000})
 assert.deepEqual(boardScanDimensions(4000,2000,{enhanced:true}),{width:2200,height:1100})
})
