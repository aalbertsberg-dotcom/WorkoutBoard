import {useEffect,useRef,useState} from 'react'

/** Accessible, intentionally closed-by-default section. Unopened tools are not mounted. */
export function MeSection({id,title,description,children,icon='◇',openOnRequest=0}){
  const [open,setOpen]=useState(openOnRequest>0)
  const cardRef=useRef(null)
  useEffect(()=>{if(openOnRequest>0)setOpen(true)},[openOnRequest])
  // Align an opened card below the actual sticky header, not behind it.
  // Never move the page on collapse, or while a user is typing inside a card.
  useEffect(()=>{
    if(!open)return
    let group=null,correction=0
    const frame=requestAnimationFrame(()=>{
      const card=cardRef.current
      if(!card?.isConnected)return
      const headers=[...document.querySelectorAll('.app-header,.primary-nav,.me-account-header')].filter(el=>el.getClientRects().length)
      // Calculate the final sticky offset, not the initial document offset.
      const stickyBottom=el=>{
        const rect=el.getBoundingClientRect(),style=getComputedStyle(el)
        const top=parseFloat(style.top)
        return style.position==='sticky'&&Number.isFinite(top)?top+rect.height:rect.bottom
      }
      const occupied=Math.max(0,...headers.map(stickyBottom))
      group=card.closest('.me-section-group')
      const focused=group&&card.closest('[class*="me-view-settings-"]')
      if(focused){
        group.style.removeProperty('--me-open-scroll-reserve')
        group.dataset.scrollReserveOwner=id
      }
      const scrollToCard=(bottom,behavior)=>{
        const top=Math.max(0,window.scrollY+card.getBoundingClientRect().top-bottom-8)
        if(focused){
          const root=document.scrollingElement||document.documentElement
          const missing=Math.max(0,Math.ceil(top+root.clientHeight-root.scrollHeight))
          if(missing){
            const prior=parseFloat(group.style.getPropertyValue('--me-open-scroll-reserve'))||0
            group.style.setProperty('--me-open-scroll-reserve',String(prior+missing+4)+'px')
          }
        }
        window.scrollTo({top,behavior})
      }
      const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches
      scrollToCard(occupied,reduce?'instant':'smooth')
      if(reduce)correction=requestAnimationFrame(()=>{
        if(!card.isConnected)return
        const bottom=Math.max(0,...headers.map(el=>el.getBoundingClientRect().bottom))
        const offset=card.getBoundingClientRect().top-bottom
        if(offset<0||offset>20)scrollToCard(bottom,'instant')
      })
    })
    return()=>{
      cancelAnimationFrame(frame)
      cancelAnimationFrame(correction)
      if(group?.dataset.scrollReserveOwner===id){
        group.style.removeProperty('--me-open-scroll-reserve')
        delete group.dataset.scrollReserveOwner
      }
    }
  },[open,openOnRequest])
  const panelId='me-section-'+id
  return <section ref={cardRef} className={'me-collapsible'+(open?' is-open':'')} data-me-section={id}>
    <h3 className="me-section-title">
      <button type="button" className="me-section-toggle"
        aria-controls={panelId} aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
        <span className="me-section-icon" aria-hidden="true">{icon}</span>
        <span className="me-section-label">
          <strong>{title}</strong>
          <small>{description}</small>
        </span>
        <span className="me-section-chevron" aria-hidden="true">{open?'⌃':'⌄'}</span>
      </button>
    </h3>
    <div className="me-section-content" id={panelId} hidden={!open}>{open?children:null}</div>
  </section>
}

/** Explicit save avoids silent onBlur writes and shows failures without changing the label. */
export function MeDisplayNameEditor({name,email,onSave,onSignOut}){
  const [editing,setEditing]=useState(false)
  const [draft,setDraft]=useState(name||'')
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  useEffect(()=>{if(!editing)setDraft(name||'')},[name,editing])
  const cancel=()=>{setDraft(name||'');setEditing(false);setStatus('')}
  const save=async event=>{
    event.preventDefault()
    const clean=draft.trim()
    if(!clean){setStatus('Enter a display name.');return}
    if(clean.length>80){setStatus('Use 80 characters or fewer.');return}
    if(clean===String(name||'').trim()){setEditing(false);setStatus('');return}
    if(busy)return
    setBusy(true);setStatus('')
    try{
      const result=await onSave(clean)
      if(result?.error){setStatus(result.error.message||'Could not save your name.');return}
      setEditing(false);setStatus('Display name saved.')
    }catch(error){setStatus(error?.message||'Could not save your name.')}
    finally{setBusy(false)}
  }
  return <section className="me-identity-card" aria-label="Your profile">
    <div className="me-identity-main">
      <div className="me-identity-avatar" aria-hidden="true">{String(name||'You').trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>Array.from(part)[0]).join('').toUpperCase()||'U'}</div>
      <div className="me-identity-text">
        <span className="card-label">YOUR PROFILE</span>
        <h2 title={name||'You'}>{name||'You'}</h2>
        <p title={email||''}>{email||''}</p>
      </div>
      {!editing&&<div className="me-identity-actions"><button type="button" className="me-edit-name" onClick={()=>{setStatus('');setEditing(true)}}>Edit name</button>{onSignOut&&<button type="button" className="me-edit-name me-profile-signout" onClick={onSignOut}>Sign out</button>}</div>}
    </div>
    {editing&&<form className="me-name-form" onSubmit={save}>
      <label htmlFor="me-display-name">Display name</label>
      <input id="me-display-name" autoComplete="nickname" maxLength={81}
        value={draft} onChange={e=>setDraft(e.target.value)}/>
      <div className="me-name-actions">
        <button type="button" className="secondary-action" disabled={busy} onClick={cancel}>Cancel</button>
        <button type="submit" className="primary-action" disabled={busy||!draft.trim()}>{busy?'Saving…':'Save name'}</button>
      </div>
    </form>}
    {status&&<p role="status" className="me-inline-status">{status}</p>}
  </section>
}

function MeOneRmField({name,value,onSave}){
  const [draft,setDraft]=useState(value===null||value===undefined?'':String(value))
  const [dirty,setDirty]=useState(false)
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    if(!message.startsWith('✓'))return
    const timer=setTimeout(()=>setMessage(''),6000)
    return()=>clearTimeout(timer)
  },[message])
  useEffect(()=>{
    if(!dirty)setDraft(value===null||value===undefined?'':String(value))
  },[value,dirty])
  const commit=async()=>{
    if(!dirty||saving)return
    if(draft.trim()!==''&&(!Number.isFinite(Number(draft))||Number(draft)<0)){
      setMessage('Enter a valid nonnegative weight.');return
    }
    setSaving(true);setMessage('')
    try{
      const result=await onSave(name,draft.trim())
      if(result?.error){setMessage(result.error.message||'Save failed.');return}
      setDirty(false)
      setMessage(result?.offline?'✓ '+name+' saved offline — will sync.':'✓ '+name+' '+(draft.trim()===''?'cleared':Number(draft).toFixed(2)+' lb')+' saved.')
    }catch(error){setMessage(error?.message||'Save failed.')}
    finally{setSaving(false)}
  }
  return <div className="me-max-field">
    <label htmlFor={'me-max-'+name}>{name}</label>
    <div className="me-max-input-row">
      <div className="input-with-unit">
        <input id={'me-max-'+name} type="number" min="0" step="0.01" inputMode="decimal"
          value={draft} placeholder="0" onFocus={e=>e.currentTarget.select()}
          onChange={e=>{setDraft(e.target.value);setDirty(true);setMessage('')}}/>
        <b>lb</b>
      </div>
      <button type="button" className="me-max-save" disabled={!dirty||saving}
        onClick={commit}>{saving?'Saving…':'Save'}</button>
    </div>
    {message&&<div role={message.startsWith('✓')?'status':'alert'} className={'me-rm-save-feedback '+(message.startsWith('✓')?'success':'error')}>{message}</div>}
  </div>
}

export function MeOneRmEditor({lifts,values,onSave}){
  return <div className="me-max-grid">
    {lifts.map(name=><MeOneRmField key={name} name={name} value={values[name]} onSave={onSave}/>)}
  </div>
}
