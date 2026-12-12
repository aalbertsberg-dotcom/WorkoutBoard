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
  {gear==='rear-rack-front-view'&&<g><path d={line(shift(w,-10,0),shift(w2,10,0))} strokeWidth="3"/><Plate p={shift(w,-13,0)} r={7}/><Plate p={shift(w2,13,0)} r={7}/></g>}
  {support==='prone-mat'&&<rect x="14" y="0" width="132" height="151" rx="8" fill="#e8e6dc" stroke="#b6bdb0" strokeDasharray="3 3"/>}
  {gear==='diamond-hands'&&<g fill="#e8e6dc" strokeWidth="2.5"><path d="M 23 125 L 20 86 Q 18 78 25 76 L 31 82 L 22 56 Q 20 49 26 47 L 36 63 L 28 38 Q 27 30 34 29 L 45 53 L 40 32 Q 40 24 47 25 L 57 48 L 55 39 Q 55 31 62 34 L 77 63 Q 81 71 74 76 L 67 75 L 60 66 L 59 90 L 74 94 Q 82 97 77 104 L 56 112 L 55 125 Z"/><path transform="translate(160 0) scale(-1 1)" d="M 23 125 L 20 86 Q 18 78 25 76 L 31 82 L 22 56 Q 20 49 26 47 L 36 63 L 28 38 Q 27 30 34 29 L 45 53 L 40 32 Q 40 24 47 25 L 57 48 L 55 39 Q 55 31 62 34 L 77 63 Q 81 71 74 76 L 67 75 L 60 66 L 59 90 L 74 94 Q 82 97 77 104 L 56 112 L 55 125 Z"/></g>}
  {support==='flat-seat-front'&&<path d="M 48 105 H 112 V 110 H 48 Z M 57 110 V 139 M 103 110 V 139" fill="#e8e6dc"/>}
  {support==='flat-seat-side'&&<path d="M 43 105 H 83 V 110 H 43 Z M 51 110 V 139 M 74 110 V 139" fill="#e8e6dc"/>}
  {support==='front-chest-seat'&&<path d="M 58 105 H 102 V 110 H 58 Z M 68 110 V 139 M 92 110 V 139 M 74 57 H 86 V 88 H 74 Z M 80 88 V 105" stroke="#819080" fill="#e8e6dc"/>}
  {gear==='reverse-pec-machine'&&<path d={'M 16 139 V 38 '+line([16,38],w)+' M 144 139 V 38 '+line([144,38],w2)} stroke="#466342" strokeWidth="3"/>}
  {gear==='ab-machine'&&<><path d="M 22 139 V 30 H 34" stroke="#466342" strokeWidth="3"/><path d={line([34,30],w)} stroke="#466342" strokeWidth="3"/><path d={line(shift(p.s,8,3),shift(p.s,18,10))} stroke="#819080" strokeWidth="6"/></>}
  {support==='squat-box'&&<rect x="24" y="99" width="40" height="40" rx="2" fill="#e8e6dc"/>}
  {support==='preacher-pad'&&<path d="M 62 67 L 100 92 L 96 99 L 58 74 Z M 79 88 V 139 M 43 103 H 72 V 109 H 43 Z M 55 109 V 139" fill="#e8e6dc"/>}
  {gear==='dual-cable'&&<path d={'M 10 139 V 44 '+line([10,44],w)+' M 150 139 V 44 '+line([150,44],w2)} stroke="#466342"/>}
  {support==='fly-bench'&&<rect x="58" y="24" width="44" height="90" rx="5" fill="#e8e6dc"/>}
  {support==='concentration-seat'&&<path d="M 34 103 H 74 V 108 H 34 Z M 42 108 V 139 M 65 108 V 139" fill="#e8e6dc"/>}
  {gear==='machine-press'&&<path d={'M 28 139 V 46 H 42 '+line([42,46],w)+' M '+pt(shift(w,0,-6))+' v 12'} stroke="#466342" strokeWidth="3"/>}
  {gear==='low-curl-cable'&&<path d={'M 147 139 H 120 '+line([120,139],w)} stroke="#466342"/>}
  {support==='hack-rails'&&<path d="M 12 4 L 79 138 M 22 4 L 89 138 M 78 140 H 140 M 12 4 H 22" strokeWidth="3"/>}
  {gear==='hack-sled'&&<><path d={line(shift(p.s,-10,0),shift(p.p,-10,0))} strokeWidth="8" stroke="#b6c0b0"/><path d={line(shift(p.s,-14,-8),shift(p.s,8,-8))} strokeWidth="5"/><path d="M 82 139 H 128" strokeWidth="5"/></>}
  {support==='pec-seat'&&<path d="M 62 31 H 98 V 104 H 62 Z M 58 106 H 102 M 80 106 V 139" fill="#e8e6dc"/>}
  {gear==='pec-machine'&&<path d={'M 20 139 V 34 H 33 '+line([33,34],w)+' M 140 139 V 34 H 127 '+line([127,34],w2)} stroke="#466342" strokeWidth="3"/>}
  {support==='incline-fly-bench'&&<path d="M 57 17 H 103 V 94 H 96 V 110 H 64 V 94 H 57 Z" fill="#e8e6dc"/>}
  {gear==='kickback-cable'&&<path d={'M 150 139 H 143 '+line([143,139],w)} stroke="#466342"/>}
  {gear==='shrug-machine'&&<><path d={'M 24 139 V 111 '+line([24,111],w)+' M 136 139 V 111 '+line([136,111],w2)} stroke="#466342" strokeWidth="3"/><path d="M 16 139 H 144" strokeWidth="3"/></>}
  {support==='donkey-support'&&<path d="M 116 106 H 151 V 112 H 116 Z M 124 112 V 139 M 145 112 V 139" fill="#e8e6dc"/>}
  {gear==='rope-curl-cable'&&<path d={'M 147 139 H 120 L 80 110 '+line([80,110],w)+' '+line([80,110],w2)} stroke="#466342"/>}
  {support==='rack-chin-box'&&<rect x="119" y="111" width="32" height="28" fill="#e8e6dc"/>}
  {support==='machine-row-seat'&&<path d="M 40 105 H 75 V 110 H 40 Z M 48 110 V 139 M 67 110 V 139 M 80 55 V 87 M 84 87 V 139" strokeWidth="4"/>}
  {gear==='machine-row-handle'&&<path d={'M 145 139 V 73 '+line([145,73],w)} stroke="#466342" strokeWidth="3"/>}
  {gear==='close-lat-machine'&&<path d={'M 15 139 V 6 H 80 '+line([80,6],[80,w[1]-8])+' M '+pt(w)+' L 80 '+(w[1]-8)+' L '+pt(w2)} stroke="#466342" strokeWidth="3"/>}
  {gear==='incline-dual-cable'&&<path d={'M 9 105 '+line([9,105],w)+' M 151 105 '+line([151,105],w2)} stroke="#466342"/>}
  {gear==='single-mid-cable'&&<path d={'M 145 139 V 70 '+line([145,70],w)} stroke="#466342"/>}
  {support==='assist-knee-pad'&&<><path d={line([30,p.k[1]+4],[108,p.k[1]+4])} strokeWidth="6" stroke="#b6c0b0"/><path d={'M 30 139 V '+(p.k[1]+4)+' H 18 V 17'} strokeWidth="3"/></>}
  {support==='rowing-erg'&&<><path d="M 12 110 H 120 M 12 114 V 139 M 112 114 V 139 M 8 139 H 33 M 103 139 H 134 M 121 118 L 134 89" strokeWidth="3"/><circle cx="137" cy="102" r="13" fill="#e8e6dc"/><path d={line([p.p[0]-10,109],[p.p[0]+10,109])} strokeWidth="6"/></>}
  {gear==='erg-handle'&&<path d={'M 133 88 '+line([133,88],w)} stroke="#466342" strokeWidth="2"/>}
  {gear==='bike-frame'&&<><circle cx="77" cy="111" r="27" fill="#e8e6dc"/><circle cx="77" cy="111" r="3"/><path d="M 77 111 L 58 88 L 115 88 Z M 115 88 L 119 62 M 47 87 H 68 M 32 139 H 123 M 77 111 L 77 123 M 77 111 L 77 99" strokeWidth="3"/></>}
  {gear==='sled-push'&&<path d="M 110 139 H 154 M 113 135 H 151 M 137 135 V 86 M 129 128 H 148 V 135 H 129 Z" strokeWidth="3" fill="#e8e6dc"/>}
  {gear==='sled-drag'&&<path d={'M 118 139 H 154 M 126 135 H 151 V 125 H 126 Z '+line([133,125],w)} strokeWidth="3"/>}
  {gear==='landmine-bar'&&<><path d={line([15,139],w)} strokeWidth="3"/><Plate p={w} r={8}/></>}
  {support==='spider-bench'&&<path d="M 98 60 L 56 87 L 60 93 L 102 66 Z M 64 91 V 139 M 91 73 V 139" fill="#e8e6dc"/>}
  {support==='snatch-blocks'&&<path d="M 8 120 H 33 V 139 H 8 Z M 127 120 H 153 V 139 H 127 Z" fill="#e8e6dc"/>}
  {gear==='high-row-machine'&&<path d={'M 145 139 V 23 '+line([145,23],w)} stroke="#466342" strokeWidth="3"/>}
  {gear==='low-row-machine'&&<path d={'M 145 139 V 95 '+line([145,95],w)} stroke="#466342" strokeWidth="3"/>}
  {gear==='single-lat-machine'&&<path d={'M 15 139 V 6 H '+w[0]+' '+line([w[0],6],w)} stroke="#466342" strokeWidth="3"/>}
  {gear==='incline-press-machine'&&<path d={'M 145 139 V 23 '+line([145,23],w)} stroke="#466342" strokeWidth="3"/>}
  {gear==='shoulder-press-machine'&&<path d={'M 20 139 V 65 '+line([20,65],w)+' M 140 139 V 65 '+line([140,65],w2)} stroke="#466342" strokeWidth="3"/>}
  {support==='smith-rails'&&<path d="M 45 6 V 139 M 99 6 V 139 M 37 139 H 108 M 37 6 H 108" strokeWidth="3" stroke="#829083"/>}
  {gear==='adductor-pads'&&<><path d={line([p.k[0]+8,p.k[1]-12],[p.k[0]+8,p.k[1]+8])} strokeWidth="7"/><path d={line([p.k2[0]-8,p.k2[1]-12],[p.k2[0]-8,p.k2[1]+8])} strokeWidth="7"/></>}
  {gear==='curl-machine'&&<><circle cx={p.e[0]} cy={p.e[1]} r="4"/><path d={line(p.e,w)} stroke="#466342" strokeWidth="3"/></>}
  {support==='squat-pins'&&<path d="M 38 139 V 22 M 101 139 V 22 M 38 62 H 101" stroke="#829083" strokeWidth="3"/>}
  {support==='bench-pins'&&<path d="M 12 106 H 108 V 111 H 12 Z M 22 111 V 139 M 98 111 V 139 M 24 139 V 40 M 81 139 V 40 M 24 92 H 81" strokeWidth="2" fill="#e8e6dc"/>}
  {support==='doorway'&&<path d="M 120 139 V 12 H 151 V 139" strokeWidth="5"/>}
  {support==='right-wall'&&<path d="M 141 10 V 139" strokeWidth="4"/>}
  {support==='smith-squat-rail'&&<path d="M 69 6 V 139 M 57 139 H 81 M 57 6 H 81" stroke="#829083" strokeWidth="3"/>}
  {support==='smith-deadlift-rail'&&<path d="M 77 6 V 139 M 65 139 H 89 M 65 6 H 89" stroke="#829083" strokeWidth="3"/>}
  {support==='bench'&&<path d="M 12 106 H 108 V 111 H 12 Z M 22 111 V 139 M 98 111 V 139" fill="#e8e6dc"/>}
  {support==='hand-bench'&&<path d="M 115 90 H 151 V 96 H 115 Z M 123 96 V 139 M 145 96 V 139" fill="#e8e6dc"/>}
  {support==='seat'&&<path d="M 35 101 H 75 V 106 H 35 Z M 43 106 V 139 M 65 106 V 139 M 146 84 V 139 M 138 134 H 154" fill="#e8e6dc"/>}
  {support==='incline-bench'&&<path d="M 22 53 L 83 106 H 109 V 111 H 80 L 18 58 Z M 48 82 V 139 M 94 111 V 139" fill="#e8e6dc"/>}
  {support==='chest-bench'&&<path d="M 118 66 L 70 105 L 66 101 L 114 61 Z M 86 90 V 139 M 110 70 V 139" fill="#e8e6dc"/>}
  {support==='backbench'&&<path d="M 60 89 L 78 77 L 83 84 L 64 99 Z M 68 94 V 139 M 25 138 L 43 126" fill="#e8e6dc"/>}
  {support==='incline-platform'&&<path d="M 115 98 H 151 V 104 H 115 Z M 121 104 V 139 M 145 104 V 139" fill="#e8e6dc"/>}
  {support==='lat-seat'&&<path d="M 54 111 H 106 V 116 H 54 Z M 67 116 V 139 M 95 116 V 139 M 59 100 H 101" strokeWidth="4"/>}
  {support==='legseat'&&<path d="M 34 50 L 45 103 H 94 V 108 H 41 L 29 51 Z M 48 108 V 139 M 81 108 V 139" fill="#e8e6dc"/>}
  {support==='lying-machine'&&<path d="M 18 104 H 118 V 109 H 18 Z M 30 109 V 139 M 105 109 V 139" fill="#e8e6dc"/>}
  {support==='sled-seat'&&<path d="M 23 84 L 75 126 H 99 L 102 132 H 72 L 19 90 Z M 77 132 V 140 M 89 134 L 148 40" fill="#e8e6dc"/>}
  {support==='bridge-step'&&<rect x="109" y="109" width="43" height="30" rx="2" fill="#e8e6dc"/>}
  {support==='stepbox'&&<rect x="96" y="109" width="50" height="30" rx="2" fill="#e8e6dc"/>}
  {support==='rear-bench'&&<path d="M 14 113 H 42 V 118 H 14 Z M 20 118 V 139 M 36 118 V 139" fill="#e8e6dc"/>}
  {support==='pressseat'&&<path d="M 65 46 V 102 H 97 V 107 H 60 V 46 Z M 72 107 V 139 M 93 107 V 139" fill="#e8e6dc"/>}
  {support==='thrustbench'&&<path d="M 10 91 H 48 V 97 H 10 Z M 17 97 V 139 M 42 97 V 139" fill="#e8e6dc"/>}
  {gear==='lat-machine'&&<path d={'M 15 139 V 6 H 80 '+line([80,6],[80,w[1]])+' M '+pt(w)+' L '+pt(w2)} stroke="#466342" strokeWidth="3"/>}
  {gear==='leg-machine'&&<><circle cx={p.k[0]} cy={p.k[1]} r="3" fill="#d9ecc8"/><path d={line(p.k,p.a)} stroke="#466342"/><circle cx={p.a[0]} cy={p.a[1]} r="5" fill="#e8e6dc"/></>}
  {gear==='sled-platform'&&<path d={line(shift(p.a,-8,-13),shift(p.a,11,11))} stroke="#466342" strokeWidth="5"/>}
  {gear==='high-cable'&&<path d={'M 145 139 V 12 H 135 '+line([135,12],w)} stroke="#466342"/>}
  {gear==='face-cable'&&<path d={'M 145 139 V 42 H 135 '+line([135,42],w)} stroke="#466342"/>}
  {gear==='hand-band'&&<path d={line(w,w2)} stroke="#4b9128" strokeDasharray="3 2" strokeWidth="3"/>}
  {support==='horizontal-seat'&&<path d="M 22 50 L 38 113 H 70 V 119 H 32 L 17 50 Z M 40 119 V 139 M 65 119 V 139 M 77 137 H 154" fill="#e8e6dc"/>}
  {gear==='horizontal-platform'&&<path d={line(shift(p.a,0,-18),shift(p.a,0,15))} stroke="#466342" strokeWidth="5"/>}
  {gear==='low-bar'&&<path d="M 14 140 V 28 H 146 V 140" strokeWidth="3"/>}
  {gear==='high-band'&&<><path d="M 145 139 V 12 H 135" stroke="#466342"/><path d={line([135,12],w)} stroke="#4b9128" strokeDasharray="3 2" strokeWidth="3"/></>}
  {support==='calf-seat'&&<path d="M 38 103 H 79 V 108 H 38 Z M 48 108 V 139 M 69 108 V 139 M 97 139 V 133 H 126 V 139" fill="#e8e6dc"/>}
  {support==='wall'&&<path d="M 38 6 V 141" strokeWidth="4"/>}
  {support==='deficit-block'&&<rect x="43" y="132" width="58" height="9" rx="1" fill="#e8e6dc"/>}
  {support==='rack-block'&&<rect x="82" y="117" width="35" height="24" rx="2" fill="#e8e6dc"/>}
  {support==='ghr'&&<path d="M 52 115 Q 63 107 80 108 H 98 V 118 H 52 Z M 70 118 V 139 M 20 105 V 115 H 38 M 22 115 V 139 M 12 139 H 84" strokeWidth="4" fill="#e8e6dc"/>}
  {support==='abmat'&&<path d="M 57 139 Q 73 122 91 139 Z" fill="#d9ecc8"/>}
  {gear==='neutral-bar'&&<path d="M 17 141 V 12 H 143 V 141 M 48 12 V 23 M 109 12 V 23" strokeWidth="3"/>}
  {gear==='rings'&&<><path d="M 103 3 L 106 31 M 112 3 L 115 31" strokeWidth="2"/><circle cx="106" cy="37" r="6"/><circle cx="115" cy="37" r="6"/></>}
  {gear==='pallof-cable'&&<path d={'M 15 139 V 50 H 23 '+line([23,50],w)} stroke="#466342"/>}
  {gear==='goodmorning-band'&&<path d={'M '+pt(p.a)+' L '+pt(p.s)+' L '+pt(shift(p.a,10,0))} stroke="#4b9128" strokeDasharray="4 2"/>}
  {gear==='low-back-cable'&&<path d={'M 12 139 V 124 H 20 '+line([20,124],w)} stroke="#466342"/>}
  {gear==='pull-bar'&&<path d="M 17 141 V 17 H 143 V 141 M 11 141 H 24 M 136 141 H 150" strokeWidth="3"/>}
  {gear==='dip-bars'&&<path d="M 46 87 H 64 M 55 87 V 141 M 96 87 H 114 M 105 87 V 141" strokeWidth="3"/>}
  {gear==='cable-back'&&<path d={'M 12 139 V 57 H 19 '+line([19,57],w)} stroke="#466342"/>}
  {gear==='cable-low'&&<path d={line([146,84],w)} stroke="#466342"/>}
  {gear==='band-front'&&<><path d="M 145 139 V 70 H 153" stroke="#465349"/><path d={line([145,70],w)} stroke="#4b9128" strokeDasharray="3 2"/></>}
 </g>
}
function Weights({frame}){
 const {pose:p,gear}=frame,w=p.w,w2=p.w2||shift(w,7,-3)
 if(gear==='med-ball'||gear==='med-ball-flight')return <circle cx={gear==='med-ball'?w[0]+6:w[0]+18} cy={w[1]} r="8" fill="#d9ecc8" strokeWidth="2"/>
 if(gear==='side-bar')return <Plate p={w}/>
 if(gear==='smith-back-bar')return <Plate p={shift(p.s,-6,-1)}/>
 if(gear==='back-bar')return <Plate p={shift(p.s,-6,-1)}/>
 if(gear==='zercher-bar')return <Plate p={shift(p.e,0,-4)}/>
 if(gear==='front-rack-bar')return <Plate p={shift(p.s,9,1)}/>
 if(gear==='trap-bar')return <g><path d={'M '+pt(w)+' L '+pt(shift(w,-10,-6))+' L '+pt(shift(w2,10,-6))+' L '+pt(w2)+' L '+pt(shift(w2,7,10))+' L '+pt(shift(w,-7,10))+' Z'} strokeWidth="2.5"/><Plate p={shift(w,-13,0)} r={8}/><Plate p={shift(w2,13,0)} r={8}/></g>
 if(gear==='ez-bar')return <g><path d={'M '+pt(shift(w,-13,0))+' L '+pt(w)+' L '+pt([w[0]+6,w[1]-5])+' L '+pt([w2[0]-6,w2[1]-5])+' L '+pt(w2)+' L '+pt(shift(w2,13,0))} strokeWidth="3"/><Plate p={shift(w,-13,0)} r={7}/><Plate p={shift(w2,13,0)} r={7}/></g>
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
  <g strokeWidth="4" opacity=".57">{!farLeg&&<path d={path([p.p,f('k'),f('a')])}/>} {!farArm&&<path d={path([p.s,f('e'),f('w')])}/>}</g>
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
 const d=direction==='up'?'M 146 112 V 75 M 140 82 L 146 75 L 152 82':direction==='down'?'M 146 75 V 112 M 140 105 L 146 112 L 152 105':direction==='left'?'M 149 149 H 120 M 127 143 L 120 149 L 127 155':'M 120 149 H 149 M 142 143 L 149 149 L 142 155'
 return <path d={d} fill="none" stroke="#368520" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
}
export default function ExerciseMovementArt({diagram,title}){
 const frames=EXERCISE_DIAGRAMS[diagram]
 if(!frames)return null
 return <figure className="exercise-art" aria-label={'Illustrated movement sequence: '+title}>
  <figcaption>{title}</figcaption>
  <div className={'exercise-art-frames frames-'+frames.length}>{frames.map((frame,i)=><div className="exercise-art-frame" key={i}>
   <svg viewBox="0 -10 160 170" role="img" aria-label={frame.label+': '+frame.cue}>
    {!frame.topView&&<path d="M 7 141 H 153" stroke="#abb3a2" strokeWidth="1.2" strokeDasharray="4 3"/>}
    <Gear frame={frame}/>{frame.gear!=='diamond-hands'&&<Person frame={frame}/>}<g stroke="#212821" strokeLinecap="round" strokeLinejoin="round" fill="none"><Weights frame={frame}/></g>
    {frame.arrow&&<Arrow direction={frame.arrow}/>}
    {frame.hold&&<path d="M 13 15 h 13 m -10 5 h 7 m -4 5 h 1" stroke="#368520" strokeWidth="2.5" strokeLinecap="round"/>}
   </svg><b>{i+1}. {frame.label}</b>{frame.topView&&<small>Overhead view</small>}<small>{frame.cue}</small>
  </div>)}</div>
 </figure>
}
