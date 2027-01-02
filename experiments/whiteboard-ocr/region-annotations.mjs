// Conservative closed-outline proposals from original RGB pixels.
// No inpainting, guessed digit, or automatic annotation-to-workout conversion.
import {validateImage} from './region-pixels.mjs'
export function detectEnclosedMarks(im){
 validateImage(im)
 const {width:w,height:h,rgb}=im,n=w*h
 const gray=new Uint8Array(n),hist=new Uint32Array(256)
 for(let i=0;i<n;i++){const v=(rgb[3*i]*77+rgb[3*i+1]*150+rgb[3*i+2]*29)>>8;gray[i]=v;hist[v]++}
 let bg=255,acc=0
 for(let v=0;v<256;v++){acc+=hist[v];if(acc>=n*.85){bg=v;break}}
 const threshold=Math.max(30,Math.min(180,bg-60))
 const radius=Math.min(4,Math.max(2,Math.round(Math.min(w,h)*.0015)))
 let mask=Uint8Array.from(gray,v=>v<=threshold?1:0)
 // Close small gaps on the proposal mask only, never recognition pixels.
 const pass=(source,horizontal,dilate)=>{
  const out=new Uint8Array(n),len=horizontal?w:h,lanes=horizontal?h:w,stride=horizontal?1:w
  for(let lane=0;lane<lanes;lane++){
   const base=horizontal?lane*w:lane
   let sum=0
   for(let x=0;x<=radius&&x<len;x++)sum+=source[base+x*stride]
   for(let x=0;x<len;x++){
    const count=Math.min(len-1,x+radius)-Math.max(0,x-radius)+1
    out[base+x*stride]=dilate?(sum>0?1:0):(sum===count?1:0)
    if(x-radius>=0)sum-=source[base+(x-radius)*stride]
    if(x+radius+1<len)sum+=source[base+(x+radius+1)*stride]
   }
  }
  return out
 }
 mask=pass(pass(pass(pass(mask,true,true),false,true),true,false),false,false)
 const labels=new Int32Array(n),queue=new Int32Array(n),components=[]
 for(let i=0;i<n;i++){
  if(labels[i]||!mask[i])continue
  const id=components.length+1
  if(id>12000)return {proposals:[],requiresReview:true,reason:'too-many-components'}
  let head=0,tail=1,x0=w,y0=h,x1=-1,y1=-1
  queue[0]=i;labels[i]=id
  while(head<tail){
   const p=queue[head++],x=p%w,y=Math.floor(p/w)
   x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue
    const xx=x+dx,yy=y+dy
    if(xx<0||xx>=w||yy<0||yy>=h)continue
    const k=yy*w+xx
    if(!labels[k]&&mask[k]){labels[k]=id;queue[tail++]=k}
   }
  }
  components.push({id,x0,y0,x1,y1,count:tail})
 }
 const minSide=Math.max(22,Math.round(Math.min(w,h)*.025)),proposals=[]
 const rings=components.filter(c=>{
  const bw=c.x1-c.x0+1,bh=c.y1-c.y0+1,fill=c.count/(bw*bh)
  return Math.min(bw,bh)>=minSide&&Math.max(bw,bh)<=Math.min(w,h)*.65&&bw/bh>=.55&&bw/bh<=1.85&&fill>=.015&&fill<=.45&&c.x0>0&&c.y0>0&&c.x1<w-1&&c.y1<h-1
 })
 if(rings.length>64)return {proposals:[],requiresReview:true,reason:'too-many-outline-candidates'}
 for(const c of rings){
  const bw=c.x1-c.x0+3,bh=c.y1-c.y0+3,left=c.x0-1,top=c.y0-1
  const seen=new Uint8Array(bw*bh),q=new Int32Array(bw*bh)
  let head=0,tail=1;q[0]=0;seen[0]=1
  // Flood exterior using four neighbors; diagonal outline pixels form a barrier.
  while(head<tail){
   const p=q[head++],x=p%bw,y=Math.floor(p/bw)
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const xx=x+dx,yy=y+dy
    if(xx<0||xx>=bw||yy<0||yy>=bh)continue
    const k=yy*bw+xx
    if(!seen[k]&&labels[(top+yy)*w+left+xx]!==c.id){seen[k]=1;q[tail++]=k}
   }
  }
  let inside=0,ink=0,x0=w,y0=h,x1=-1,y1=-1
  for(let y=1;y<bh-1;y++)for(let x=1;x<bw-1;x++){
   const label=labels[(top+y)*w+left+x]
   if(seen[y*bw+x]||label===c.id)continue
   inside++
   if(label&&gray[(top+y)*w+left+x]<=threshold){ink++;x0=Math.min(x0,left+x);x1=Math.max(x1,left+x);y0=Math.min(y0,top+y);y1=Math.max(y1,top+y)}
  }
  if(inside<(bw-2)*(bh-2)*.35||ink<8||ink>inside*.5||x1-x0<2||y1-y0<3)continue
  // Crop only the independent interior ink, without deleting original pixels.
  // Reject bounding rectangles crossing an outline or its exterior.
  const safe=(a,b,d,e)=>{
   for(let y=b;y<=e;y++)for(let x=a;x<=d;x++){
    const index=(y-top)*bw+x-left
    if(x<left||y<top||x>=left+bw||y>=top+bh||seen[index]||labels[y*w+x]===c.id)return false
   }
   return true
  }
  if(!safe(x0,y0,x1,y1))continue
  const pad=Math.max(1,Math.round((y1-y0+1)*.12))
  let chosen=0
  for(let k=1;k<=pad;k++){if(!safe(x0-k,y0-k,x1+k,y1+k))break;chosen=k}
  proposals.push({id:'enclosed-'+c.id,x0:x0-chosen,y0:y0-chosen,x1:x1+chosen+1,y1:y1+chosen+1,
   outline:{x0:c.x0,y0:c.y0,x1:c.x1+1,y1:c.y1+1},requiresReview:true})
 }
 // Nested or ambiguous candidates are not automatically accepted.
 if(proposals.length>12)return {proposals:[],requiresReview:true,reason:'too-many-enclosed-marks'}
 return {proposals,requiresReview:true,reason:null}
}
export function annotationReading(proposal,raw){
 if(!proposal?.requiresReview||typeof raw?.text!=='string')throw Error('Missing annotation review input')
 return {proposal,rawText:raw.text,confidence:raw.confidence,
  possibleNumericResult:/^\d+(?:[.,]\d+)?!?$/.test(raw.text.trim()),requiresReview:true,applyToWorkout:false}
}
