import './workoutSetTile.css'
export default function WorkoutSetTile({label,description,status,extra=false,current=false,onSelect,onDelete,deleteLabel}){
 const done=status==='done',skipped=status==='skipped'
 return <div className={'set-progress-wrap workset-set-tile '+(extra?'extra-set ':'')+(onDelete?'removable-set':'')}>
  <button type="button" className={'set-progress-button '+(done?'done ':'')+(skipped?'skipped ':'')+(current?'current-set':'')} onClick={onSelect}>
   <strong>{label}</strong><span>{description}</span><b className="set-tile-status">{done?'✓ Done':skipped?'Skipped':'Pending'}</b>
  </button>
  {onDelete&&<button type="button" className="remove-extra-set" onClick={onDelete} aria-label={deleteLabel} title="Delete set"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v6M14 10v6"/></svg></button>}
 </div>
}
