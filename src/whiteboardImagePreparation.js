// Pure image preparation helpers: bounded memory and no network or persistence.
export function boardScanDimensions(width,height,{enhanced=false}={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width*height>50000000)throw Error('This photo is too large to scan. Crop it and try again.')
 const longest=Math.max(width,height)
 // Small photos benefit from modest enlargement; never exceed the existing 2200 px cap.
 // Enhanced retains more source detail for small handwritten characters.
 const target=enhanced?2200:1600
 const factor=Math.min(2,2200/longest,Math.max(1,target/longest))
 return {width:Math.max(1,Math.round(width*factor)),height:Math.max(1,Math.round(height*factor))}
}
// A gentle grayscale stretch preserves thin strokes. Avoid hard thresholding,
// which can erase faint writing and turn ambiguous digits into false certainty.
export function enhanceBoardContrast(rgba){
 const pixels=rgba.length/4
 if(!Number.isInteger(pixels)||pixels<1)return false
 const histogram=new Uint32Array(256)
 const luminance=(i)=>Math.round(rgba[i]*.2126+rgba[i+1]*.7152+rgba[i+2]*.0722)
 for(let i=0;i<rgba.length;i+=4)histogram[luminance(i)]++
 const tail=Math.floor(pixels*.001)
 let low=0,high=255,c=0
 while(low<255&&(c+=histogram[low])<=tail)low++
 c=0
 while(high>0&&(c+=histogram[high])<=tail)high--
 // A nearly uniform image contains no reliable contrast information.
 if(high-low<12)return false
 const scale=255/(high-low)
 for(let i=0;i<rgba.length;i+=4){
  const value=Math.max(0,Math.min(255,Math.round((luminance(i)-low)*scale)))
  rgba[i]=rgba[i+1]=rgba[i+2]=value
 }
 return true
}

// Correct slowly varying illumination (shadows, whiteboard glare and camera
// exposure) without thresholding, sharpening or drawing new ink. Estimate a
// local paper-white level from each tile's upper luminance percentile, then
// interpolate between tiles to avoid artificial seams. Preserve dark colored
// strokes by using a modest contribution from the darkest RGB channel.
export function normalizeBoardLighting(rgba,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba.length!==width*height*4||width*height>2200*2200)return false
 const tile=Math.max(48,Math.round(Math.max(width,height)/14))
 const cols=Math.ceil(width/tile),rows=Math.ceil(height/tile)
 const background=new Float32Array(cols*rows)
 const histogram=new Uint32Array(256)
 const inkTone=i=>Math.round(.8*(rgba[i]*.2126+rgba[i+1]*.7152+rgba[i+2]*.0722)+.2*Math.min(rgba[i],rgba[i+1],rgba[i+2]))
 let max=0
 for(let ty=0;ty<rows;ty++)for(let tx=0;tx<cols;tx++){
  histogram.fill(0);let n=0
  const y0=ty*tile,x0=tx*tile,y1=Math.min(height,y0+tile),x1=Math.min(width,x0+tile)
  for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){
   const tone=inkTone((y*width+x)*4);histogram[tone]++;n++
  }
  let high=255,total=0
  while(high>0&&(total+=histogram[high])<Math.max(1,Math.ceil(n*.15)))high--
  background[ty*cols+tx]=high
  max=Math.max(max,high)
 }
 // Do not amplify nearly black / unsuitable photos into apparent writing.
 if(max<100)return false
 const at=(x,y)=>background[Math.min(rows-1,Math.max(0,y))*cols+Math.min(cols-1,Math.max(0,x))]
 const clamp=v=>Math.max(0,Math.min(255,Math.round(v)))
 for(let y=0;y<height;y++){
  const gy=y/tile-.5,iy=Math.floor(gy),fy=gy-iy
  for(let x=0;x<width;x++){
   const gx=x/tile-.5,ix=Math.floor(gx),fx=gx-ix
   const top=at(ix,iy)*(1-fx)+at(ix+1,iy)*fx,bottom=at(ix,iy+1)*(1-fx)+at(ix+1,iy+1)*fx
   const paper=Math.max(90,top*(1-fy)+bottom*fy),i=(y*width+x)*4
   const tone=inkTone(i)
   // Small noise remains light; real strokes are darkened smoothly.
   const deficit=Math.max(0,paper-tone)
   const value=clamp(250-deficit*Math.min(2.15,1.25*255/paper))
   rgba[i]=rgba[i+1]=rgba[i+2]=value
  }
 }
 return true
}

// Ink projection is used solely to locate candidate rows, never as the
// recognition raster. Reject busy/ambiguous layouts instead of guessing.
export function separatedBoardRows(rgba,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba.length!==width*height*4||width*height>2200*2200)return []
 const groups=[],gap=Math.max(3,Math.round(height*.012)),minInk=Math.max(4,Math.round(width*.004))
 let first=-1,last=-1
 for(let y=0;y<height;y++){
  let ink=0
  for(let x=0;x<width;x++)if(rgba[(y*width+x)*4]<150)ink++
  if(ink<minInk)continue
  if(first<0||y-last>gap){if(first>=0)groups.push([first,last]);first=y}
  last=y
 }
 if(first>=0)groups.push([first,last])
 // A lone line is already handled by the full-board pass. Do not drop
 // stray punctuation/marks or silently select only a subset of bands.
 if(groups.length<2||groups.length>12)return []
 const boxes=[]
 for(const [top,bottom] of groups){
  const h=bottom-top+1
  if(h<8||h>height*.28)return []
  let left=width,right=-1
  for(let y=top;y<=bottom;y++)for(let x=0;x<width;x++)if(rgba[(y*width+x)*4]<150){left=Math.min(left,x);right=Math.max(right,x)}
  if(right-left+1<h*.65)return []
  // Generous white/board margins keep raw-line OCR from clipping strokes.
  const pad=Math.max(10,Math.round(h*.2))
  const x=Math.max(0,left-pad),y=Math.max(0,top-pad)
  boxes.push({x,y,width:Math.min(width,right+pad+1)-x,height:Math.min(height,bottom+pad+1)-y,inkLeft:left,inkRight:right,inkTop:top,inkBottom:bottom})
 }
 const heights=boxes.map(b=>b.inkBottom-b.inkTop+1).sort((a,b)=>a-b),typical=heights[Math.floor(heights.length/2)]
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j]
  if(Math.max(a.inkLeft-b.inkRight,b.inkLeft-a.inkRight)>typical*3)return []
  if(a.y+a.height>b.y&&b.y+b.height>a.y)return []
 }
 return boxes.map(({x,y,width,height})=>({x,y,width,height}))
}

// Trim a user-selected region before the normal bounded resize. Percentages
// describe margins on the original image, never inferred exercise content.
export function boardCropRect(width,height,crop=null){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>50000000)throw Error('This photo is too large to scan. Crop it and try again.')
 const margin=key=>{const n=Number(crop?.[key]??0);if(!Number.isFinite(n)||n<0||n>80)throw Error('Invalid scan region.');return n/100}
 const left=margin('left'),right=margin('right'),top=margin('top'),bottom=margin('bottom')
 if(left+right>.900001||top+bottom>.900001)throw Error('Choose a larger scan region.')
 const x=Math.floor(width*left),y=Math.floor(height*top)
 return {x,y,width:Math.max(1,Math.ceil(width*(1-right))-x),height:Math.max(1,Math.ceil(height*(1-bottom))-y)}
}

// Enlarge small isolated line rasters before Tesseract's raw-line pass.
// Preserve aspect ratio and add a white border without changing characters.
export function boardLineRasterDimensions(width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2200||height>2200)throw Error('Invalid line dimensions.')
 const scale=Math.min(3,Math.max(1,96/height),2200/width,2200/height)
 const contentWidth=Math.max(1,Math.round(width*scale)),contentHeight=Math.max(1,Math.round(height*scale))
 const padding=Math.min(20,Math.max(8,Math.round(contentHeight*.12)))
 return {contentWidth,contentHeight,padding,width:contentWidth+2*padding,height:contentHeight+2*padding}
}


// Independent binary alternative, never the only recognition raster. Otsu on
// lighting-normalized pixels; refuse blank, low-contrast and almost-solid boards.
export function binarizeBoardAlternative(rgba,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>2200*2200||rgba.length!==width*height*4)return false
 const histogram=new Uint32Array(256),n=width*height
 let sum=0
 for(let i=0;i<rgba.length;i+=4){const v=Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]);histogram[v]++;sum+=v}
 let low=0,high=255
 while(low<255&&!histogram[low])low++
 while(high>0&&!histogram[high])high--
 if(high-low<55)return false
 let weight=0,leftSum=0,best=-1,threshold=0
 for(let t=0;t<255;t++){
  weight+=histogram[t];leftSum+=t*histogram[t]
  if(!weight||weight===n)continue
  const difference=leftSum/weight-(sum-leftSum)/(n-weight)
  const score=(weight/n)*(1-weight/n)*difference*difference
  if(score>best){best=score;threshold=t}
 }
 // Limit the normalized threshold so light board texture is not mistaken for ink.
 threshold=Math.max(75,Math.min(185,threshold))
 let dark=0
 for(let v=0;v<=threshold;v++)dark+=histogram[v]
 if(dark/n<.005||dark/n>.45||best<180)return false
 for(let i=0;i<rgba.length;i+=4){
  const value=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]<=threshold?0:255
  rgba[i]=rgba[i+1]=rgba[i+2]=value
 }
 return true
}

// Projection-based estimate for small camera tilt, not perspective rectification.
// The entire source is retained by the caller. Reject weak or boundary maxima;
// do not turn ambiguous vertical/multi-column layouts into a forced rotation.
export function estimateBoardSkew(rgba,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<40||height<40||width*height>2200*2200||rgba.length!==width*height*4)return 0
 const stride=Math.max(2,Math.ceil(Math.sqrt(width*height/160000))),edgeX=Math.floor(width*.04),edgeY=Math.floor(height*.04)
 const points=[]
 for(let y=edgeY;y<height-edgeY;y+=stride)for(let x=edgeX;x<width-edgeX;x+=stride){
  if(rgba[(y*width+x)*4]<128)points.push(x,y)
 }
 if(points.length<160||points.length/2>width*height/(stride*stride)*.4)return 0
 const bins=new Uint32Array(Math.ceil((height+width*.25)/stride)+4)
 const score=angle=>{
  bins.fill(0);const slope=Math.tan(angle*Math.PI/180),offset=width*.125
  for(let i=0;i<points.length;i+=2){const index=Math.round((points[i+1]-slope*(points[i]-width/2)+offset)/stride);if(index>=0&&index<bins.length)bins[index]++}
  let total=0
  for(const v of bins)total+=v*v
  return total
 }
 const baseline=score(0);let best=baseline,angle=0
 for(let a=-6;a<=6;a++){if(!a)continue;const s=score(a);if(s>best){best=s;angle=a}}
 return Math.abs(angle)===6||best<baseline*1.12?0:angle
}

// Tight handwriting often has much less whitespace than printed rows. Keep
// every foreground band, refuse ambiguous columns and limit padding to the
// actual inter-line whitespace. Never discard punctuation or a clipped line.
export function compactBoardRows(rgba,width,height){
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>2200*2200||rgba.length!==width*height*4)return []
 const groups=[],gap=Math.max(2,Math.round(height*.003)),minInk=Math.max(2,Math.round(width*.002))
 let first=-1,last=-1
 for(let y=0;y<height;y++){
  let ink=0
  for(let x=0;x<width;x++)if(rgba[(y*width+x)*4]<128)ink++
  if(ink<minInk)continue
  if(first<0||y-last>gap){if(first>=0)groups.push([first,last]);first=y}
  last=y
 }
 if(first>=0)groups.push([first,last])
 if(groups.length<2||groups.length>12)return []
 const boxes=[]
 for(const [top,bottom] of groups){
  const h=bottom-top+1
  if(h<7||h>height*.30)return []
  let left=width,right=-1
  for(let y=top;y<=bottom;y++)for(let x=0;x<width;x++)if(rgba[(y*width+x)*4]<128){left=Math.min(left,x);right=Math.max(right,x)}
  if(right-left+1<h*.65||right-left+1>width*.92&&h<height*.018)return []
  boxes.push({left,right,top,bottom,h})
 }
 const typical=boxes.map(b=>b.h).sort((a,b)=>a-b)[Math.floor(boxes.length/2)]
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++)if(Math.max(boxes[i].left-boxes[j].right,boxes[j].left-boxes[i].right)>typical*3)return []
 return boxes.map((box,i)=>{
  const pad=Math.max(8,Math.round(box.h*.2))
  const y=Math.max(0,box.top-pad,i?Math.floor((boxes[i-1].bottom+box.top)/2)+1:0)
  const end=Math.min(height,box.bottom+pad+1,i+1<boxes.length?Math.floor((box.bottom+boxes[i+1].top)/2)+1:height)
  const x=Math.max(0,box.left-pad)
  return {x,y,width:Math.min(width,box.right+pad+1)-x,height:end-y}
 })
}
