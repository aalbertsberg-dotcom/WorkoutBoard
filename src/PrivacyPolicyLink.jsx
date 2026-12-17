import {useState} from 'react'
import {DialogPortal} from './worksetDialogs.jsx'
import policy from './privacyPolicy.json'
export default function PrivacyPolicyLink({className='secondary-action'}){
 const [open,setOpen]=useState(false)
 return <><button type="button" className={className} onClick={()=>setOpen(true)}>Privacy policy</button>{open&&<DialogPortal label="WorkSet Privacy Policy" role="dialog" onDismiss={()=>setOpen(false)}>
  <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}><h2>{policy.title}</h2><button type="button" className="secondary-action" data-dialog-focus onClick={()=>setOpen(false)}>Close</button></div>
  <div style={{maxHeight:'60dvh',overflowY:'auto',paddingRight:8}} tabIndex={0} aria-label="Privacy policy text"><p>Version {policy.version} · {policy.date}</p><p>{policy.intro}</p>{policy.sections.map(section=><section key={section.heading}><h3>{section.heading}</h3>{section.paragraphs.map((p,i)=><p key={i}>{p}</p>)}</section>)}</div>
 </DialogPortal>}</>
}
