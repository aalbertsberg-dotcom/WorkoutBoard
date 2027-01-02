// Local-only prototype orchestration. No application storage, uploads or publishing.
import {validateImage,arrange} from './region-pixels.mjs'
import {extractSelectedRegions} from './region-review.mjs'
import {detectEnclosedMarks,annotationReading} from './region-annotations.mjs'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const abortError=()=>new DOMException('Scan cancelled','AbortError')
const asset=async(name,signal)=>{
 const url=new URL(name,import.meta.url)
 check(url.origin===location.origin,'Remote OCR asset forbidden')
 const response=await fetch(url,{signal,cache:'no-store',redirect:'error'})
 check(response.ok,'Local OCR asset unavailable: '+name)
 return response.json()
}
export async function loadPrototypeConfig(signal){
 const [manifest,dictionary,settings]=await Promise.all(['manifest.json','dictionary.json','scan-settings.json'].map(name=>asset(name,signal)))
 check(Array.isArray(dictionary)&&dictionary.length>1&&['RGB','BGR'].includes(settings.mode),'Invalid scan configuration')
 return {manifest,dictionary,mode:settings.mode,params:settings.params}
}
export function fullRegion(im){return {id:'board',kind:'workout',x0:0,y0:0,x1:im.width,y1:im.height}}
export async function scanSelectedBoard(im,selections,{signal,onProgress=()=>{},onPhase=()=>{},config,timeoutMs=120000,consumeFullRegion=false,photo=null}={}){
 if(photo)check(im===null&&selections.length===1&&selections[0].kind==='workout','Invalid photo scan selection')
 else validateImage(im)
 check(Number.isFinite(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,'Invalid scan deadline')
 const controller=new AbortController(),cancel=()=>controller.abort()
 signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel()
 let expired=false
 const deadline=setTimeout(()=>{expired=true;cancel()},timeoutMs)
 const checkpoint=()=>{if(controller.signal.aborted)throw abortError()}
 const stages=[],resources=[],regions=[]
 try{
  checkpoint()
  const cfg=config??await loadPrototypeConfig(controller.signal)
  const selected=photo?[{id:selections[0].id,x0:0,y0:0,photo}]:extractSelectedRegions(im,selections,{consumeFullRegion})
  const stage=async(model,raster,boxes)=>{
   checkpoint()
   const t=performance.now(),worker=new Worker(new URL('./region-image-worker.mjs',import.meta.url),{type:'module'})
   let timer,abort,initialized,report
   try{
    report=await new Promise((resolve,reject)=>{
     abort=()=>reject(abortError())
     controller.signal.addEventListener('abort',abort,{once:true})
     if(controller.signal.aborted){abort();return}
     timer=setTimeout(()=>reject(Error('OCR worker timed out')),60000)
     worker.onerror=e=>reject(Error(e.message||'OCR worker failed'))
     worker.onmessageerror=()=>reject(Error('OCR worker message could not be decoded'))
     worker.onmessage=({data:m})=>{
      if(m.type==='initialized'){
       if(initialized!==undefined){reject(Error('Duplicate worker init'));return}
       initialized=performance.now()-t
       try{
        onPhase({model,region:raster.id,phase:'initialized'})
        if(!controller.signal.aborted)worker.postMessage({type:'start'})
       }catch(e){reject(e)}
      }else if(m.type==='complete'){
       if(initialized===undefined)reject(Error('Worker completed before initialization'))
       else resolve(m)
      }else if(m.type==='error')reject(Error(m.message))
      else reject(Error('Unexpected OCR worker message'))
     }
     const request={model,meta:cfg.manifest.models[model],dictionary:cfg.dictionary,mode:cfg.mode,params:cfg.params,boxes,cropMode:'review',returnRaster:model==='det',waitForStart:true}
     if(raster.photo){
      check(model==='det','Photo preparation requires detector')
      worker.postMessage({...request,photo:raster.photo})
      delete raster.photo
     }else{
      const rgb=raster.rgb
      validateImage(raster)
      worker.postMessage({...request,im:raster},[rgb.buffer])
      check(rgb.byteLength===0,'Worker raster transfer did not detach the sender')
      raster.rgb=null
     }
    })
    resources.push(...report.resources)
    if(model==='det'){
     raster.rgb=report.rgb;raster.width=report.width;raster.height=report.height
     raster.x1=raster.x0+raster.width;raster.y1=raster.y0+raster.height
     validateImage(raster);delete report.rgb
    }
   }finally{
    clearTimeout(timer);controller.signal.removeEventListener('abort',abort)
    const release=performance.now();worker.terminate()
    await new Promise(resolve=>setTimeout(resolve,250))
    stages.push({model,region:raster.id,initMs:initialized,releaseMs:(report?.releaseMs??0)+performance.now()-release,allocationPolicy:report?.allocationPolicy??null})
   }
   checkpoint()
   return report
  }
  for(let i=0;i<selected.length;i++){
   const raster=selected[i],selection=selections[i]
   check(['workout','annotation'].includes(selection.kind),'Choose workout or annotation region')
   onProgress({completed:i,total:selected.length,region:raster.id})
   let boxes,layout=null,detInferenceMs=null
   if(selection.kind==='annotation'){
    boxes=[{quad:[[0,0],[raster.width-1,0],[raster.width-1,raster.height-1],[0,raster.height-1]],detector_confidence:null}]
   }else{
    const det=await stage('det',raster)
    boxes=det.boxes;layout=det.layout;detInferenceMs=det.inferenceMs
   }
   const rec=boxes.length?await stage('rec',raster,boxes):{lines:[]}
   raster.rgb=null
   const lines=rec.lines.map((l,index)=>({...l,id:raster.id+':'+index,
    sourceQuad:l.quad.map(([x,y])=>[x+raster.x0,y+raster.y0])}))
   const text=arrange(lines),alternate=arrange(lines.map(l=>({...l,text:l.review.rectified.text})))
   const proposal={...selection,x0:raster.x0,y0:raster.y0,x1:raster.x1,y1:raster.y1,requiresReview:true}
   regions.push({id:raster.id,kind:selection.kind,selection:proposal,text,alternate,lines,layout,detInferenceMs,
    ...(selection.kind==='annotation'?{annotation:annotationReading(proposal,{text,confidence:lines[0]?.confidence??0})}:{}),
    requiresReview:true})
  }
  checkpoint();onProgress({completed:selected.length,total:selected.length})
  return {regions,stages,resources,requiresReview:true}
 }catch(e){if(expired)throw Error('Board scan timed out; no partial result was retained');throw e}
 finally{clearTimeout(deadline);signal?.removeEventListener('abort',cancel)}
}
export function proposeAnnotationRegions(im){
 return detectEnclosedMarks(im).proposals.map(p=>({...p,kind:'annotation'}))
}

// File adapter: the decoder and resized image never allocate in the page.
export function scanSelectedPhoto(file,crop,options={}){
 return scanSelectedBoard(null,[{id:'board',kind:'workout'}],{...options,photo:{file,crop}})
}
