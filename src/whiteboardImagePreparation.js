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
