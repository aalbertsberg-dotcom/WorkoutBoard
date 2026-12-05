import {useState} from 'react'
import {WORKSET_UPDATE_NOTES} from './worksetUpdateNotes.js'
const INITIAL_NOTES=6
export default function WhatsNewPage({onBack}){
  const [showOlder,setShowOlder]=useState(false)
  const notes=showOlder?WORKSET_UPDATE_NOTES:WORKSET_UPDATE_NOTES.slice(0,INITIAL_NOTES)
  return <section className="whats-new-page">
    <div className="me-subpage-header">
      <button type="button" className="me-subpage-back" aria-label="Back to Settings" onClick={onBack}><span aria-hidden="true">←</span> Settings</button>
      <h2>What's New</h2>
      <p>New features and improvements to your WorkSet experience.</p>
    </div>
    <section className="simple-card" aria-label="Installed version">
      <h3>WorkSet v{__WORKSET_APP_VERSION__}</h3>
      <p className="whats-new-meta">Explore the latest improvements below.</p>
    </section>
    {notes.map(note=><article className="simple-card" key={note.id}>
      <small className="whats-new-meta">{note.date}{note.version?' · '+note.version:''}</small>
      <h3>{note.title}</h3>
      <ul className="whats-new-notes">{note.items.map(([kind,description],i)=><li key={i}><span className="whats-new-kind">{kind}</span>{description}</li>)}</ul>
    </article>)}
    {WORKSET_UPDATE_NOTES.length>INITIAL_NOTES&&<button type="button" className="wide-button" aria-expanded={showOlder} onClick={()=>setShowOlder(v=>!v)}>{showOlder?'Show fewer updates':'See earlier updates'}</button>}
  </section>
}
