import {scanSelectedBoard,fullRegion,proposeAnnotationRegions} from './region-scan-service.mjs'
import {startReview,editReview,confirmRegion,reviewedPreview} from './region-review-state.mjs'
import {validateImage} from './region-pixels.mjs'
const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}
export function mountReviewPrototype(root,{scan=scanSelectedBoard}={}){
 let im=null,regions=[],state=null,report=null,controller=null,serial=0,sequence=0,anchor=null
 const input=node('input');input.type='file';input.accept='image/jpeg,image/png,image/webp'
 const canvas=node('canvas');canvas.style.cssText='display:block;max-width:100%;height:auto;touch-action:none;border:1px solid #888'
 const kind=node('select')
 for(const k of ['workout','annotation']){const opt=node('option',k==='workout'?'Workout region':'Isolated result');opt.value=k;kind.append(opt)}
 const status=node('p','Choose a photo. All processing remains in this browser.')
 status.setAttribute('role','status')
 const selected=node('div'),review=node('div'),preview=node('pre')
 preview.style.whiteSpace='pre-wrap'
 const btn=(label,action)=>{const b=node('button',label);b.type='button';b.addEventListener('click',action);return b}
 const whole=btn('Use whole photo',()=>{if(im&&!controller){regions=[fullRegion(im)];invalidate();draw()}})
 const clear=btn('Clear selections',()=>{if(!controller){regions=[];invalidate();draw()}})
 const propose=btn('Suggest circled results',()=>{
  if(!im||controller)return
  const suggestions=proposeAnnotationRegions(im)
  status.textContent=suggestions.length?'Suggested regions are outlined. Select a result interior separately, without overlapping a workout region.':'No enclosed result detected. Select manually if needed.'
  draw(suggestions)
 })
 const start=btn('Scan selected regions',()=>void run())
 const cancel=btn('Cancel scan',()=>controller?.abort())
 const accept=btn('Preview reviewed text',()=>{
  const v=reviewedPreview(state)
  if(v)preview.textContent=v.workoutText+(v.annotations.length?'\n\nSeparate results:\n'+v.annotations.map(a=>a.text).join('\n'):'')
 })
 const instructions=node('p','Drag a rectangle on the photo for each column or isolated result, in reading order. Select non-overlapping regions. Review all text and numbers, even when readings agree.')
 root.replaceChildren(node('h1','Whiteboard scan review'),node('p','Local development preview. Nothing is saved, uploaded or published.'),input,instructions,kind,whole,clear,propose,canvas,selected,start,cancel,status,review,accept,preview)
 function controls(){
  const busy=!!controller
  input.disabled=busy;kind.disabled=busy;whole.disabled=busy||!im;clear.disabled=busy||!im;propose.disabled=busy||!im
  start.disabled=busy||!im||!regions.length;cancel.disabled=!busy
  accept.disabled=busy||!reviewedPreview(state)
 }
 function invalidate(){state=null;report=null;review.replaceChildren();preview.textContent='';controls()}
 function draw(suggestions=[],draft=null){
  if(!im){canvas.width=0;canvas.height=0;selected.replaceChildren();controls();return}
  canvas.width=im.width;canvas.height=im.height
  const ctx=canvas.getContext('2d')
  const data=ctx.createImageData(im.width,im.height)
  for(let i=0;i<im.width*im.height;i++){data.data.set(im.rgb.subarray(i*3,i*3+3),i*4);data.data[i*4+3]=255}
  ctx.putImageData(data,0,0)
  ctx.lineWidth=Math.max(2,im.width/300)
  for(const r of [...regions,...suggestions,...(draft?[draft]:[])]){
   ctx.strokeStyle=r.kind==='annotation'?'#f97316':'#2563eb'
   ctx.setLineDash(suggestions.includes(r)?[8,6]:[])
   ctx.strokeRect(r.x0,r.y0,r.x1-r.x0,r.y1-r.y0)
  }
  ctx.setLineDash([])
  selected.replaceChildren(...regions.map((r,i)=>{
   const row=node('div',String(i+1)+'. '+r.kind+' ')
   const remove=btn('Remove',()=>{if(controller)return;regions=regions.filter(x=>x.id!==r.id);invalidate();draw()})
   remove.disabled=!!controller;row.append(remove);return row
  }))
  controls()
 }
 function loadRaster(raster){
  if(controller)throw Error('Cancel scan first')
  validateImage(raster);im=raster;regions=[fullRegion(im)];sequence=0;anchor=null;invalidate();draw()
 }
 input.addEventListener('change',async()=>{
  const file=input.files?.[0];if(!file)return
  const generation=++serial
  try{
   if(file.size>25*1024*1024)throw Error('Choose a photo under 25 MiB')
   const bitmap=await createImageBitmap(file)
   try{
    if(generation!==serial)return
    const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height))
    const c=node('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
    const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,c.width,c.height)
    const rgba=ctx.getImageData(0,0,c.width,c.height).data,rgb=new Uint8Array(c.width*c.height*3)
    for(let i=0;i<c.width*c.height;i++)rgb.set(rgba.subarray(i*4,i*4+3),i*3)
    loadRaster({width:c.width,height:c.height,rgb});c.width=c.height=0
    status.textContent='Photo loaded. Use whole photo or clear selections and select individual regions.'
   }finally{bitmap.close()}
  }catch(e){if(generation===serial)status.textContent=e.message}
 })
 function position(e){
  const b=canvas.getBoundingClientRect()
  return [Math.max(0,Math.min(im.width,Math.round((e.clientX-b.left)*im.width/b.width))),Math.max(0,Math.min(im.height,Math.round((e.clientY-b.top)*im.height/b.height)))]
 }
 const rectangle=(a,b)=>({id:'selection-'+sequence,kind:kind.value,x0:Math.min(a[0],b[0]),y0:Math.min(a[1],b[1]),x1:Math.max(a[0],b[0]),y1:Math.max(a[1],b[1])})
 canvas.addEventListener('pointerdown',e=>{if(im&&!controller&&e.isPrimary){anchor=position(e);canvas.setPointerCapture(e.pointerId)}})
 canvas.addEventListener('pointermove',e=>{if(anchor)draw([],rectangle(anchor,position(e)))})
 canvas.addEventListener('pointercancel',()=>{anchor=null;draw()})
 canvas.addEventListener('pointerup',e=>{
  if(!anchor)return
  const r=rectangle(anchor,position(e));anchor=null
  if(r.x1-r.x0<4||r.y1-r.y0<4){draw();return}
  if(regions.length===1&&regions[0].id==='board')regions=[]
  if(regions.length>=8||regions.some(p=>Math.min(p.x1,r.x1)>Math.max(p.x0,r.x0)&&Math.min(p.y1,r.y1)>Math.max(p.y0,r.y0))){
   status.textContent='Select at most eight non-overlapping regions.';draw();return
  }
  sequence++;regions.push(r);invalidate();draw()
 })
 function renderReview(){
  review.replaceChildren()
  for(const r of state.regions){
   const source=report.regions.find(v=>v.id===r.id),section=node('section')
   const edit=node('textarea');edit.rows=5;edit.style.width='100%';edit.value=r.draft
   edit.setAttribute('aria-label','Review '+r.id)
   const checked=node('input');checked.type='checkbox';checked.checked=r.confirmed
   const label=node('label',' I checked this region against the photo');label.prepend(checked)
   const reset=value=>{state=editReview(state,r.id,value);checked.checked=false;preview.textContent='';controls()}
   edit.addEventListener('input',()=>reset(edit.value))
   checked.addEventListener('change',()=>{state=confirmRegion(state,r.id,checked.checked);preview.textContent='';controls()})
   const alternate=node('pre',r.alternate);alternate.style.whiteSpace='pre-wrap'
   section.append(node('h2',r.kind==='annotation'?'Separate result':'Workout region '+r.id),node('p','Standard reading'),node('pre',r.raw),node('p','Perspective reading'),alternate,
    btn('Use perspective reading',()=>{edit.value=r.alternate;reset(edit.value)}),edit,label)
   const flags=node('ul')
   for(const line of source.lines)if(line.review?.needsAttention||line.annotationHints?.length){
    flags.append(node('li',line.text+' / '+line.review.rectified.text+' — '+[...line.review.reasons,...line.annotationHints].join(', ')))
   }
   section.append(flags);review.append(section)
  }
  controls()
 }
 async function run(){
  if(controller||!im||!regions.length)return
  invalidate();const current=new AbortController();controller=current;controls()
  try{
   const result=await scan(im,regions.map(r=>({...r})),{signal:current.signal,onProgress:p=>{status.textContent='Scanning '+p.completed+' of '+p.total+' regions'}})
   if(current.signal.aborted)throw new DOMException('Cancelled','AbortError')
   report=result;state=startReview(result);renderReview();status.textContent='Review every region before previewing.'
  }catch(e){invalidate();status.textContent=e.name==='AbortError'?'Scan cancelled. No partial text retained.':e.message}
  finally{controller=null;controls()}
 }
 controls()
 return {loadRaster,run,getReport:()=>report,getState:()=>state,getPreview:()=>reviewedPreview(state)}
}
