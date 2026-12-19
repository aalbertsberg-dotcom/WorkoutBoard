import React from 'react'

export default function CommunitySharingControl({profile,state={},onChange,compact=false}){
 const enabled=Boolean(profile?.community_opt_in)
 return <div className={'community-sharing-control'+(compact?' compact':'')}>
  <div className="community-sharing-row">
   <div><strong>Community sharing</strong><small>{enabled?'On':'Off by default'} · Future workout summaries only</small></div>
   <button type="button" role="switch" aria-label="Community sharing" aria-checked={enabled} disabled={!profile||!onChange||state.busy} className={'community-sharing-switch'+(enabled?' on':'')} onClick={()=>onChange?.(!enabled)}>{state.busy?'Saving…':enabled?'On':'Off'}</button>
  </div>
  {!compact&&<p className="helper-text">Your email is not shared. Turning sharing off removes previously shared posts, not your private workout history.</p>}
  {state.message&&<p className="helper-text" role="status">{state.message}</p>}
 </div>
}
