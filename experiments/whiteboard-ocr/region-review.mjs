// Candidate review helpers. Never infer a missing number or discard source text.
// Layout proposals require explicit user confirmation, not automatic cropping.
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const norm=s=>s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const compact=s=>norm(s).replace(/\s+/g,'')
const numbers=s=>s.match(/\d+(?:[.,]\d+)?/g)??[]
// Retain significant workout punctuation and number-like letters for review.
const notation=s=>compact(s).match(/\d+(?:[.,]\d+)?|[%@×x\/:]|[ilob](?=[%@×x\/:\d])/g)??[]
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function reviewAlternatives(axis,rectified){
 check(axis&&rectified&&typeof axis.text==='string'&&typeof rectified.text==='string','Missing raw OCR readings')
 const reasons=[]
 if(compact(axis.text)!==compact(rectified.text))reasons.push('text-disagreement')
 if(!same(numbers(axis.text),numbers(rectified.text)))reasons.push('numeric-disagreement')
 if(!same(notation(axis.text),notation(rectified.text)))reasons.push('notation-disagreement')
 if(!axis.text.trim()||!rectified.text.trim())reasons.push('empty-reading')
 // Confidence is a diagnostic, not a calibrated probability of correctness.
 if([axis,rectified].some(r=>!Number.isFinite(r.confidence)||r.confidence<.85))reasons.push('low-confidence')
 if([axis,rectified].some(r=>/^[iIlL|1]{2,}$/.test(r.text.trim())))reasons.push('possible-tally')
 return {axis:{text:axis.text,confidence:axis.confidence},rectified:{text:rectified.text,confidence:rectified.confidence},
  reasons,needsAttention:reasons.length>0,requiresReview:true}
}
function bounds(quad){
 check(Array.isArray(quad)&&quad.length===4&&quad.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)),'Invalid line quad')
 const x0=Math.min(...quad.map(p=>p[0])),x1=Math.max(...quad.map(p=>p[0]))
 const y0=Math.min(...quad.map(p=>p[1])),y1=Math.max(...quad.map(p=>p[1]))
 check(x1>x0&&y1>y0,'Degenerate line bounds')
 return {x0,x1,y0,y1,cx:(x0+x1)/2,cy:(y0+y1)/2,w:x1-x0,h:y1-y0}
}
export function annotationHints(quad){
 const b=bounds(quad),reasons=[]
 if(b.h>=2.5*b.w)reasons.push('possible-vertical-mark')
 if(b.w/b.h>=.65&&b.w/b.h<=1.5)reasons.push('inspect-isolated-mark')
 return reasons
}
// Geometry-only suggestion from persistent whitespace between detected columns.
// A spanning heading/annotation is retained as unassigned, never split or lost.
export function suggestColumns(boxes,width,height){
 check(Number.isInteger(width)&&Number.isInteger(height)&&width>0&&height>0&&Math.max(width,height)<=2200,'Invalid region size')
 check(Array.isArray(boxes)&&boxes.length<=160,'Invalid box count')
 const all=boxes.map((box,index)=>({...bounds(box.quad),index}))
 check(all.every(b=>b.x0>=0&&b.y0>=0&&b.x1<width&&b.y1<height),'Box outside selected region')
 const body=all.filter(b=>b.w>=.5*b.h&&b.w<=width*.6)
 if(body.length<6)return {columns:[],unassigned:all.map(b=>b.index),requiresConfirmation:true}
 const coverage=new Uint16Array(width)
 for(const b of body)for(let x=Math.ceil(b.x0);x<=Math.floor(b.x1);x++)coverage[x]++
 const minGap=Math.max(8,Math.ceil(width*.035)),cuts=[]
 for(let x=0;x<width;){
  if(coverage[x]){x++;continue}
  const start=x;while(x<width&&!coverage[x])x++
  if(x-start<minGap||start===0||x===width)continue
  const left=body.filter(b=>b.x1<start),right=body.filter(b=>b.x0>=x)
  const span=g=>Math.max(...g.map(b=>b.y1))-Math.min(...g.map(b=>b.y0))
  if(left.length>=3&&right.length>=3&&Math.min(span(left),span(right))>=height*.25)cuts.push(Math.floor((start+x)/2))
 }
 if(!cuts.length||cuts.length>3)return {columns:[],unassigned:all.map(b=>b.index),requiresConfirmation:true}
 const edges=[0,...cuts,width],groups=edges.slice(0,-1).map((x,i)=>({left:x,right:edges[i+1],members:[]}))
 const unassigned=[]
 for(const b of all){
  const g=groups.find(g=>b.x0>=g.left&&b.x1<g.right)
  if(g)g.members.push(b);else unassigned.push(b.index)
 }
 if(groups.some(g=>g.members.length<3))return {columns:[],unassigned:all.map(b=>b.index),requiresConfirmation:true}
 return {columns:groups.map(g=>({x0:g.left,x1:g.right,y0:0,y1:height,
  indices:g.members.sort((a,b)=>a.cy-b.cy||a.x0-b.x0||a.index-b.index).map(b=>b.index)})),unassigned,requiresConfirmation:true}
}
// Explicitly selected non-overlapping regions; independent scans preserve
// column order. Half-open integer rectangles avoid boundary duplication.
export function extractSelectedRegions(im,regions,{consumeFullRegion=false}={}){
 check(im&&Number.isInteger(im.width)&&Number.isInteger(im.height)&&im.width>0&&im.height>0&&Math.max(im.width,im.height)<=2200&&im.rgb instanceof Uint8Array&&im.rgb.length===im.width*im.height*3,'Invalid source raster')
 check(Array.isArray(regions)&&regions.length>=1&&regions.length<=8,'Select one to eight regions')
 const ids=new Set()
 return regions.map((r,i)=>{
  const {id,x0,y0,x1,y1}=r
  check(typeof id==='string'&&id.length>0&&!ids.has(id),'Invalid region identity');ids.add(id)
  check([x0,y0,x1,y1].every(Number.isInteger)&&x0>=0&&y0>=0&&x1<=im.width&&y1<=im.height&&x1>x0&&y1>y0,'Invalid region coordinates')
  check(!regions.slice(0,i).some(p=>Math.min(p.x1,x1)>Math.max(p.x0,x0)&&Math.min(p.y1,y1)>Math.max(p.y0,y0)),'Overlapping selected regions')
  const width=x1-x0,height=y1-y0
  // Only a caller-owned, complete single raster may be consumed. Default
  // callers (including the review screen) keep their original pixels.
  if(consumeFullRegion&&regions.length===1&&x0===0&&y0===0&&width===im.width&&height===im.height)
   return {id,x0,y0,x1,y1,width,height,rgb:im.rgb}
  const rgb=new Uint8Array(width*height*3)
  for(let y=0;y<height;y++)rgb.set(im.rgb.subarray(((y0+y)*im.width+x0)*3,((y0+y)*im.width+x1)*3),y*width*3)
  return {id,x0,y0,x1,y1,width,height,rgb}
 })
}
