// Independent CPU-produced fixture comparisons. No model inference or network.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {detectorTensor,recognizerTensor,dbBoxes,crop,arrange} from './region-pixels.mjs'
const root=process.argv[2]
assert.ok(root,'Specify generated fixture directory')
const load=name=>readFileSync(join(root,name))
const floats=name=>{const b=load(name);return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength))}
const {fixtures,mode,params}=JSON.parse(load('region-fixtures.json'))
function compare(actual,expected,shape,limit){
 assert.deepEqual(actual.dims,shape)
 assert.equal(actual.data.length,expected.length)
 let max=0
 for(let i=0;i<expected.length;i++)max=Math.max(max,Math.abs(actual.data[i]-expected[i]))
 assert.ok(max<=limit, 'Pixel tensor mismatch '+max+' > '+limit)
 return max
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const area=q=>Math.abs(q.reduce((s,p,i)=>s+p[0]*q[(i+1)%q.length][1]-p[1]*q[(i+1)%q.length][0],0))/2
function iou(a,b){
 let p=a
 for(let i=0;i<b.length;i++){
  const u=b[i],v=b[(i+1)%b.length],out=[]
  for(let j=0;j<p.length;j++){
   const x=p[j],y=p[(j+1)%p.length],d=cross(u,v,x),e=cross(u,v,y)
   if(d>=0)out.push(x)
   if((d>=0)!==(e>=0)){const t=d/(d-e);out.push([x[0]+t*(y[0]-x[0]),x[1]+t*(y[1]-x[1])])}
  }
  p=out;if(!p.length)break
 }
 const intersection=p.length?area(p):0
 return intersection/(area(a)+area(b)-intersection)
}
function match(boxes,expected){
 assert.equal(boxes.length,expected.length,'DB box count mismatch')
 const available=new Set(expected.map((_,i)=>i))
 for(const b of boxes){
  const options=[...available].map(i=>[iou(b.quad,expected[i]),i]).sort((a,b)=>b[0]-a[0])
  assert.ok(options[0]?.[0]>=.75,'DB geometry mismatch '+JSON.stringify(options[0]))
  available.delete(options[0][1])
 }
}
for(const f of fixtures){
 const im={width:f.width,height:f.height,rgb:new Uint8Array(load(f.rgb))}
 const detError=compare(detectorTensor(im,mode),floats(f.detector_input),f.detector_shape,.018)
 const [n,c,h,w]=f.detector_output_shape
 assert.equal(n,1);assert.equal(c,1)
 const boxes=dbBoxes(floats(f.detector_output),w,h,im,params)
 match(boxes,f.native_boxes)
 match(boxes,f.lines.map(l=>l.quad))
 let maxRec=0
 // Isolate preprocessing parity using the independent reference's exact crop.
 for(const l of f.lines)maxRec=Math.max(maxRec,compare(recognizerTensor(crop(im,l.quad)),floats(l.input),l.shape,.008))
 const text=arrange(f.lines.map(l=>({...crop(im,l.quad),text:l.text})))
 assert.equal(text.toUpperCase(),f.reference.toUpperCase())
 console.log(JSON.stringify({fixture:f.name,detError,maxRec,boxes:boxes.length}))
}
