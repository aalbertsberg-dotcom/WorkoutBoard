// Pure image preparation helpers: bounded memory and no network or persistence.
export function boardScanDimensions(width,height){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width*height>50000000)throw Error('This photo is too large to scan. Crop it and try again.')
 const longest=Math.max(width,height)
 // Small photos benefit from modest enlargement; never exceed the existing 2200 px cap.
 const factor=Math.min(2,2200/longest,Math.max(1,1600/longest))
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
