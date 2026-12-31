import {useLayoutEffect,useRef} from 'react'
import {createPortal} from 'react-dom'

// The library stays mounted under an independently scrolling, keyboard-accessible
// preview. Existing confirmation sheets remain above it.
export default function ProgramPreviewDialog({children,onDismiss,opener}){
  const panel=useRef(null),backdrop=useRef(null),dismiss=useRef(onDismiss)
  dismiss.current=onDismiss
  useLayoutEffect(()=>{
    const previous=opener||document.activeElement
    const root=document.getElementById('root'),wasInert=root?.inert
    const overflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    if(root)root.inert=true
    const modal=panel.current
    const viewport=window.visualViewport
    const layer=backdrop.current
    const syncViewport=()=>{
      // Browser chrome / soft keyboard changes the visible area without
      // reliably changing the layout viewport. Do not interfere with pinch zoom.
      if(viewport&&viewport.scale===1&&window.innerWidth<=700){
        layer.style.setProperty('--preview-visible-height',viewport.height+'px')
        layer.style.setProperty('--preview-visible-top',viewport.offsetTop+'px')
      }else{
        layer.style.removeProperty('--preview-visible-height')
        layer.style.removeProperty('--preview-visible-top')
      }
      const toolbar=modal.querySelector('.program-preview-toolbar')
      modal.style.setProperty('--preview-toolbar-height',(toolbar?.getBoundingClientRect().height||52)+'px')
    }
    syncViewport()
    viewport?.addEventListener('resize',syncViewport)
    viewport?.addEventListener('scroll',syncViewport)
    window.addEventListener('resize',syncViewport)
    const toolbar=modal.querySelector('.program-preview-toolbar')
    const observer=toolbar&&typeof ResizeObserver==='function'?new ResizeObserver(syncViewport):null
    if(toolbar)observer?.observe(toolbar)
    const focusables=()=>Array.from(modal.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],summary,[tabindex]:not([tabindex="-1"])')).filter(el=>el.getClientRects().length)
    const anotherDialog=()=>Boolean(document.querySelector('.workset-dialog-backdrop,.workset-overlay-root'))
    modal.querySelector('.program-preview-return')?.focus({preventScroll:true})
    const keydown=e=>{
      if(anotherDialog())return
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismiss.current();return}
      if(e.key!=='Tab')return
      const nodes=focusables(),first=nodes[0],last=nodes.at(-1)
      if(!first){e.preventDefault();modal.focus();return}
      if(e.shiftKey&&(document.activeElement===first||!modal.contains(document.activeElement))){e.preventDefault();last.focus()}
      else if(!e.shiftKey&&(document.activeElement===last||!modal.contains(document.activeElement))){e.preventDefault();first.focus()}
    }
    const nativeBack=e=>{if(anotherDialog())return;e.preventDefault();e.stopImmediatePropagation();dismiss.current()}
    document.addEventListener('keydown',keydown,true)
    window.addEventListener('workset-native-back',nativeBack,true)
    return()=>{
      viewport?.removeEventListener('resize',syncViewport)
      viewport?.removeEventListener('scroll',syncViewport)
      window.removeEventListener('resize',syncViewport)
      observer?.disconnect()
      document.removeEventListener('keydown',keydown,true)
      window.removeEventListener('workset-native-back',nativeBack,true)
      if(root)root.inert=wasInert
      document.body.style.overflow=overflow
      if(previous?.isConnected)previous.focus({preventScroll:true})
    }
  },[])
  return createPortal(<div ref={backdrop} className="program-preview-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)dismiss.current()}}>
    <div ref={panel} className="program-preview-modal" role="dialog" aria-modal="true" aria-labelledby="program-preview-title" tabIndex={-1}>{children}</div>
  </div>,document.body)
}
