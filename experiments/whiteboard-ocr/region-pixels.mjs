// Bounded RGB pixel processing for selected-region OCR; isolated from the app.
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
export function validateImage(im){
 check(Number.isInteger(im.width)&&Number.isInteger(im.height)&&im.width>=1&&im.height>=1&&Math.max(im.width,im.height)<=2200,'Invalid region dimensions')
 check(im.rgb instanceof Uint8Array&&im.rgb.length===im.width*im.height*3,'Invalid RGB buffer')
}
function resize(im,w,h){
 const out=new Uint8Array(w*h*3)
 for(let y=0;y<h;y++){
  const sy=Math.max(0,Math.min(im.height-1,(y+.5)*im.height/h-.5)),y0=Math.floor(sy),y1=Math.min(y0+1,im.height-1),dy=sy-y0
  for(let x=0;x<w;x++){
   const sx=Math.max(0,Math.min(im.width-1,(x+.5)*im.width/w-.5)),x0=Math.floor(sx),x1=Math.min(x0+1,im.width-1),dx=sx-x0
   for(let c=0;c<3;c++){
    const a=im.rgb[(y0*im.width+x0)*3+c]*(1-dx)+im.rgb[(y0*im.width+x1)*3+c]*dx
    const b=im.rgb[(y1*im.width+x0)*3+c]*(1-dx)+im.rgb[(y1*im.width+x1)*3+c]*dx
    out[(y*w+x)*3+c]=Math.round(a*(1-dy)+b*dy)
   }
  }
 }
 return out
}
const roundEven=x=>Math.abs(x-Math.floor(x)-.5)<1e-10?(Math.floor(x)%2===0?Math.floor(x):Math.ceil(x)):Math.round(x)
export function detectorTensor(im,mode){
 validateImage(im);check(['RGB','BGR'].includes(mode),'Unknown detector channel order')
 const scale=Math.min(1,960/Math.max(im.width,im.height))
 const w=Math.max(32,roundEven(im.width*scale/32)*32),h=Math.max(32,roundEven(im.height*scale/32)*32)
 const rgb=resize(im,w,h),data=new Float32Array(w*h*3)
 const means=[.485,.456,.406],std=[.229,.224,.225]
 for(let c=0;c<3;c++)for(let i=0;i<w*h;i++)data[c*w*h+i]=(rgb[i*3+(mode==='BGR'?2-c:c)]/255-means[c])/std[c]
 return {data,dims:[1,3,h,w]}
}
export function recognizerTensor(im){
 validateImage(im)
 const scaled=Math.ceil(48*im.width/im.height),w=Math.max(320,scaled),h=48
 check(scaled<=1600,'Line too wide; select smaller region')
 const rgb=resize(im,scaled,h),data=new Float32Array(3*w*h)
 for(let c=0;c<3;c++)for(let y=0;y<h;y++)for(let x=0;x<scaled;x++)data[c*w*h+y*w+x]=(rgb[(y*scaled+x)*3+2-c]/255-.5)/.5
 return {data,dims:[1,3,h,w]}
}
function cross(a,b,c){return (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
function hull(points){
 points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const half=ps=>{const h=[];for(const p of ps){while(h.length>1&&cross(h.at(-2),h.at(-1),p)<=0)h.pop();h.push(p)}return h}
 const a=half(points),b=half([...points].reverse());return [...a.slice(0,-1),...b.slice(0,-1)]
}
function minRect(poly){
 let best
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],len=Math.hypot(b[0]-a[0],b[1]-a[1])
  if(!len)continue
  const ux=(b[0]-a[0])/len,uy=(b[1]-a[1])/len,vx=-uy,vy=ux
  let l=Infinity,r=-Infinity,t=Infinity,d=-Infinity
  for(const [x,y] of poly){const u=x*ux+y*uy,v=x*vx+y*vy;l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);d=Math.max(d,v)}
  const area=(r-l)*(d-t)
  if(!best||area<best.area-1e-7)best={ux,uy,vx,vy,l,r,t,d,area}
 }
 return best
}
function corners(r,pad=0){
 return [[r.l-pad,r.t-pad],[r.r+pad,r.t-pad],[r.r+pad,r.d+pad],[r.l-pad,r.d+pad]].map(([u,v])=>[u*r.ux+v*r.vx,u*r.uy+v*r.vy])
}
function orderQuad(q){
 const cx=q.reduce((s,p)=>s+p[0],0)/4,cy=q.reduce((s,p)=>s+p[1],0)/4
 q.sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx))
 let k=0;for(let i=1;i<4;i++)if(q[i][0]+q[i][1]<q[k][0]+q[k][1])k=i
 return [...q.slice(k),...q.slice(0,k)]
}
function scoreRect(prob,w,h,r){
 const q=corners(r).map(p=>p.map(roundEven))
 const x0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[0])))),x1=Math.min(w-1,Math.ceil(Math.max(...q.map(p=>p[0]))))
 const y0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[1])))),y1=Math.min(h-1,Math.ceil(Math.max(...q.map(p=>p[1]))))
 let sum=0,n=0
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  // Rasterized convex polygon, including edges. Compare independently with OpenCV.
  if(q.every((p,i)=>cross(p,q[(i+1)%4],[x,y])>=-1e-6)){sum+=prob[y*w+x];n++}
 }
 return n?sum/n:0
}
export function dbBoxes(prob,w,h,im,params){
 validateImage(im)
 check(prob.length===w*h&&w*h<=960*960,'Invalid DB map size')
 check([params.thresh,params.box_thresh,params.unclip_ratio].every(Number.isFinite),'Invalid DB parameters')
 const seen=new Uint8Array(w*h),queue=new Int32Array(w*h),boxes=[]
 let components=0
 for(let i=0;i<prob.length;i++)check(Number.isFinite(prob[i])&&prob[i]>=-.001&&prob[i]<=1.001,'Invalid DB probability')
 for(let i=0;i<prob.length;i++){
  if(seen[i]||prob[i]<=params.thresh)continue
  check(++components<=1000,'Too many detector components')
  let head=0,tail=1;queue[0]=i;seen[i]=1
  const boundary=[]
  while(head<tail){
   const p=queue[head++],x=p%w,y=Math.floor(p/w);let edge=false
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue
    const nx=x+dx,ny=y+dy
    if(nx<0||nx>=w||ny<0||ny>=h){edge=true;continue}
    const k=ny*w+nx
    if(prob[k]<=params.thresh){edge=true;continue}
    if(!seen[k]){seen[k]=1;queue[tail++]=k}
   }
   if(edge)boundary.push([x,y])
  }
  if(boundary.length<4)continue
  const poly=hull(boundary);if(poly.length<3)continue
  const r=minRect(poly)
  if(!r||Math.min(r.r-r.l,r.d-r.t)<3)continue
  const confidence=scoreRect(prob,w,h,r)
  if(confidence<params.box_thresh)continue
  const pad=r.area*params.unclip_ratio/(2*(r.r-r.l+r.d-r.t))
  if(Math.min(r.r-r.l,r.d-r.t)+2*pad<5)continue
  const quad=orderQuad(corners(r,pad).map(([x,y])=>[Math.max(0,Math.min(im.width-1,roundEven(x*im.width/w))),Math.max(0,Math.min(im.height-1,roundEven(y*im.height/h)))]))
  const area=Math.abs(quad.reduce((s,p,k)=>s+p[0]*quad[(k+1)%4][1]-p[1]*quad[(k+1)%4][0],0))/2
  if(area<16||quad.some((p,k)=>cross(p,quad[(k+1)%4],quad[(k+2)%4])<=0))continue
  boxes.push({quad,detector_confidence:confidence})
  check(boxes.length<=160,'Too many detected lines')
 }
 return boxes
}
export function crop(im,quad){
 const x0=Math.max(0,Math.floor(Math.min(...quad.map(p=>p[0])))),x1=Math.min(im.width-1,Math.ceil(Math.max(...quad.map(p=>p[0]))))
 const y0=Math.max(0,Math.floor(Math.min(...quad.map(p=>p[1])))),y1=Math.min(im.height-1,Math.ceil(Math.max(...quad.map(p=>p[1]))))
 const width=x1-x0+1,height=y1-y0+1
 check(width>=2&&height>=2,'Invalid crop')
 const rgb=new Uint8Array(width*height*3)
 for(let y=0;y<height;y++)rgb.set(im.rgb.subarray(((y+y0)*im.width+x0)*3,((y+y0)*im.width+x0+width)*3),y*width*3)
 return {rgb,width,height,x0,x1,y0,y1,cy:(y0+y1)/2}
}
export function arrange(items){
 const rows=[]
 for(const item of [...items].sort((a,b)=>a.cy-b.cy||a.x0-b.x0)){
  const group=rows.find(g=>g.every(x=>Math.min(x.y1,item.y1)-Math.max(x.y0,item.y0)>=.55*Math.min(x.y1-x.y0,item.y1-item.y0)))
  if(group)group.push(item);else rows.push([item])
 }
 return rows.sort((a,b)=>Math.min(...a.map(x=>x.cy))-Math.min(...b.map(x=>x.cy))).map(g=>g.sort((a,b)=>a.x0-b.x0).map(x=>x.text).filter(Boolean).join(' ')).join('\n').trim()
}
