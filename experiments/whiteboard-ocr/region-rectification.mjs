// Isolated diagnostic candidate: rectify a detected text quadrilateral.
// No reference labels, text correction, or automatic candidate selection.
import {validateImage} from './region-pixels.mjs'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function rectifiedCrop(im,quad){
 validateImage(im)
 check(Array.isArray(quad)&&quad.length===4&&quad.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<im.width&&p[1]>=0&&p[1]<im.height),'Invalid rectification quad')
 check(quad.every((p,i)=>cross(p,quad[(i+1)%4],quad[(i+2)%4])>0),'Nonconvex or unordered quad')
 const [tl,tr,br,bl]=quad
 const width=Math.round(Math.max(distance(tl,tr),distance(bl,br))),height=Math.round(Math.max(distance(tl,bl),distance(tr,br)))
 check(width>=2&&height>=2&&width<=2200&&height<=2200,'Invalid rectified dimensions')
 // Projective map from the unit square to the source quad (TL, TR, BR, BL).
 const dx1=tr[0]-br[0],dx2=bl[0]-br[0],dx3=tl[0]-tr[0]+br[0]-bl[0]
 const dy1=tr[1]-br[1],dy2=bl[1]-br[1],dy3=tl[1]-tr[1]+br[1]-bl[1]
 const det=dx1*dy2-dx2*dy1
 check(Math.abs(det)>1e-9,'Degenerate rectification map')
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det
 const a=tr[0]-tl[0]+g*tr[0],b=bl[0]-tl[0]+h*bl[0]
 const d=tr[1]-tl[1]+g*tr[1],e=bl[1]-tl[1]+h*bl[1]
 check([1,1+g,1+h,1+g+h].every(x=>Number.isFinite(x)&&x>1e-9),'Invalid projective denominator')
 const rgb=new Uint8Array(width*height*3)
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x/(width-1),v=y/(height-1),den=1+g*u+h*v
  // OpenCV INTER_LINEAR quantizes coordinates to 1/32 pixel.
  const sx=Math.max(0,Math.min(im.width-1,Math.round((a*u+b*v+tl[0])/den*32)/32))
  const sy=Math.max(0,Math.min(im.height-1,Math.round((d*u+e*v+tl[1])/den*32)/32))
  const x0=Math.floor(sx),x1=Math.min(im.width-1,x0+1),y0=Math.floor(sy),y1=Math.min(im.height-1,y0+1),fx=sx-x0,fy=sy-y0
  for(let c=0;c<3;c++){
   const p=im.rgb[(y0*im.width+x0)*3+c]*(1-fx)+im.rgb[(y0*im.width+x1)*3+c]*fx
   const q=im.rgb[(y1*im.width+x0)*3+c]*(1-fx)+im.rgb[(y1*im.width+x1)*3+c]*fx
   rgb[(y*width+x)*3+c]=Math.round(p*(1-fy)+q*fy)
  }
 }
 return {rgb,width,height}
}
