import {EXERCISE_DIAGRAMS} from './exerciseDiagramData.js'
const pt=(v)=>v.join(' ')
const shift=(v,x,y)=>[v[0]+x,v[1]+y]
const line=(a,b)=>'M '+pt(a)+' L '+pt(b)
function Plate({p,r=11}){return <g><circle cx={p[0]} cy={p[1]} r={r} fill="#f8f7f1" strokeWidth="2.5"/><circle cx={p[0]} cy={p[1]} r="2" fill="none"/></g>}
function Dumbbell({p,neutral=false}){return <g transform={'translate('+pt(p)+')'+(neutral?' rotate(90)':'')}><path d="M -10 0 H 10" strokeWidth="3"/><rect x="-11" y="-5" width="4" height="10" rx="1.5" fill="#eeeae0"/><rect x="7" y="-5" width="4" height="10" rx="1.5" fill="#eeeae0"/></g>}
function Bell({p,goblet=false}){return <g transform={'translate('+pt(p)+')'}><path d="M -4 2 V -3 Q 0 -7 4 -3 V 2" fill="none"/><circle cx="0" cy={goblet?5:9} r="7" fill="#eeeae0"/></g>}
function Gear({frame}){
 const {pose:p,gear,support}=frame
 const w=p.w,w2=p.w2||shift(w,7,-3)
 return <g strokeWidth="2" stroke="#263028" strokeLinecap="round" strokeLinejoin="round" fill="none">
  {support==='bench'&&<path d="M 12 106 H 108 V 111 H 12 Z M 22 111 V 139 M 98 111 V 139" fill="#e8e6dc"/>}
  {support==='hand-bench'&&<path d="M 115 90 H 151 V 96 H 115 Z M 123 96 V 139 M 145 96 V 139" fill="#e8e6dc"/>}
  {support==='seat'&&<path d="M 35 101 H 75 V 106 H 35 Z M 43 106 V 139 M 65 106 V 139 M 146 84 V 139 M 138 134 H 154" fill="#e8e6dc"/>}
  {gear==='pull-bar'&&<path d="M 17 141 V 17 H 143 V 141 M 11 141 H 24 M 136 141 H 150" strokeWidth="3"/>}
  {gear==='dip-bars'&&<path d="M 46 87 H 64 M 55 87 V 141 M 96 87 H 114 M 105 87 V 141" strokeWidth="3"/>}
  {gear==='cable-back'&&<path d={'M 12 139 V 57 H 19 '+line([19,57],w)} stroke="#466342"/>}
  {gear==='cable-low'&&<path d={line([146,84],w)} stroke="#466342"/>}
  {gear==='band-front'&&<><path d="M 145 139 V 70 H 153" stroke="#465349"/><path d={line([145,70],w)} stroke="#4b9128" strokeDasharray="3 2"/></>}
 </g>
}
function Weights({frame}){
 const {pose:p,gear}=frame,w=p.w,w2=p.w2||shift(w,7,-3)
 if(gear==='side-bar')return <Plate p={w}/>
 if(gear==='back-bar')return <Plate p={shift(p.s,-6,-1)}/>
 if(gear==='front-rack-bar')return <Plate p={shift(p.s,9,1)}/>
 if(gear==='front-bar')return <g><path d={line(shift(w,-10,0),shift(w2,10,0))} strokeWidth="3"/><Plate p={shift(w,-13,0)} r={7}/><Plate p={shift(w2,13,0)} r={7}/></g>
 if(gear==='db-goblet')return <g transform={'translate('+pt(w)+') rotate(90)'}><Dumbbell p={[0,0]}/></g>
 if(gear==='kb-goblet')return <Bell p={w} goblet/>
 if(gear==='db-side'||gear==='db-pair'||gear==='db-neutral')return <><Dumbbell p={w2} neutral={gear==='db-neutral'}/><Dumbbell p={w} neutral={gear==='db-neutral'}/></>
 if(gear==='db-single')return <Dumbbell p={w}/>
 if(gear==='kb-single'||gear==='kb-side')return <Bell p={w}/>
 return null
}
function Person({frame}){
 const p=frame.pose
 const f=(key)=>p[key+'2']||shift(p[key],-6,-2)
 const farLeg=p.k2&&p.a2,farArm=p.e2&&p.w2
 const path=(points)=>'M '+points.map(pt).join(' L ')
 return <g stroke="#212821" strokeLinecap="round" strokeLinejoin="round" fill="none">
  <g strokeWidth="4" opacity=".57"><path d={path([p.p,f('k'),f('a')])}/><path d={path([p.s,f('e'),f('w')])}/></g>
  <path d={path([p.s,p.p,p.k,p.a])} strokeWidth="5"/>
  <path d={path([p.s,p.e,p.w])} strokeWidth="4"/>
  {farLeg&&<path d={path([p.p,p.k2,p.a2])} strokeWidth="4"/>}
  {farArm&&<path d={path([p.s,p.e2,p.w2])} strokeWidth="4"/>}
  <path d={line(p.h,p.s)} strokeWidth="3"/>
  <circle cx={p.h[0]} cy={p.h[1]} r="8" fill="#f8f7f1" strokeWidth="2.5"/>
  <circle cx={p.p[0]} cy={p.p[1]} r="2" fill="#527b35" stroke="none"/>
  {!frame.topView&&<path d={frame.toe?path([p.a,[p.a[0]+8,139],[p.a[0]+13,139]]):line(p.a,shift(p.a,10,0))} strokeWidth="4"/>}
  {!frame.topView&&farLeg&&<path d={line(p.a2,shift(p.a2,8,0))} strokeWidth="3"/>}
 </g>
}
function Arrow({direction}){
 const d=direction==='up'?'M 146 112 V 75 M 140 82 L 146 75 L 152 82':direction==='down'?'M 146 75 V 112 M 140 105 L 146 112 L 152 105':'M 120 149 H 149 M 142 143 L 149 149 L 142 155'
 return <path d={d} fill="none" stroke="#368520" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
}
export default function ExerciseMovementArt({diagram,title}){
 const frames=EXERCISE_DIAGRAMS[diagram]
 if(!frames)return null
 return <figure className="exercise-art" aria-label={'Illustrated movement sequence: '+title}>
  <figcaption>{title}</figcaption>
  <div className={'exercise-art-frames frames-'+frames.length}>{frames.map((frame,i)=><div className="exercise-art-frame" key={i}>
   <svg viewBox="0 0 160 160" role="img" aria-label={frame.label+': '+frame.cue}>
    {!frame.topView&&<path d="M 7 141 H 153" stroke="#abb3a2" strokeWidth="1.2" strokeDasharray="4 3"/>}
    <Gear frame={frame}/><Person frame={frame}/><g stroke="#212821" strokeLinecap="round" strokeLinejoin="round" fill="none"><Weights frame={frame}/></g>
    {frame.arrow&&<Arrow direction={frame.arrow}/>}
    {frame.hold&&<path d="M 13 15 h 13 m -10 5 h 7 m -4 5 h 1" stroke="#368520" strokeWidth="2.5" strokeLinecap="round"/>}
   </svg><b>{i+1}. {frame.label}</b><small>{frame.cue}</small>
  </div>)}</div>
 </figure>
}
