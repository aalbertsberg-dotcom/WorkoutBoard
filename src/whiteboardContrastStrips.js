// Equivalent to enhanceBoardContrast, with a bounded scratch raster rather
// than a second full-size RGBA allocation. The original is kept for lighting.
export function writeBoardContrastStrips(ctx,original){
 const {data,width,height}=original
 if(!width||!height||data.length!==width*height*4)return false
 const histogram=new Uint32Array(256)
 const luminance=(a,i)=>Math.round(a[i]*.2126+a[i+1]*.7152+a[i+2]*.0722)
 for(let i=0;i<data.length;i+=4)histogram[luminance(data,i)]++
 const tail=Math.floor(width*height*.001)
 let low=0,high=255,c=0
 while(low<255&&(c+=histogram[low])<=tail)low++
 c=0
 while(high>0&&(c+=histogram[high])<=tail)high--
 if(high-low<12)return false
 const scale=255/(high-low),rows=Math.min(height,64)
 const strip=ctx.createImageData(width,rows),pixels=strip.data
 for(let y=0;y<height;y+=rows){
  const n=Math.min(rows,height-y),length=width*n*4,offset=y*width*4
  for(let i=0;i<length;i+=4){
   const v=Math.max(0,Math.min(255,Math.round((luminance(data,offset+i)-low)*scale)))
   pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=data[offset+i+3]
  }
  ctx.putImageData(strip,0,y,0,0,width,n)
 }
 return true
}
