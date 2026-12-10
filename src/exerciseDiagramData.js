// Original schematic movement art. Coordinates use a 160 x 160 canvas.
// Pose anatomy: head center, shoulder, hip, knee, ankle, elbow, wrist.
// Optional far limb coordinates show staggered stance/opposite limb work.
const P=(h,s,p,k,a,e,w,far={})=>({h,s,p,k,a,e,w,...far})
const F=(label,cue,pose,gear='none',extras={})=>({label,cue,pose,gear,...extras})
const stand=P([75,24],[75,39],[75,82],[75,108],[75,138],[76,62],[76,83])
const squatDown=P([87,46],[81,59],[49,95],[88,105],[75,138],[99,65],[114,65])
const squatTop=P([75,24],[75,39],[75,82],[75,108],[75,138],[94,44],[104,44])
const hingeLow=P([105,59],[94,72],[52,86],[75,111],[69,138],[95,96],[94,120])
const hingeHigh=P([75,24],[75,39],[75,82],[75,108],[75,138],[76,63],[77,88])
const deadLow=P([105,65],[93,76],[48,94],[82,112],[68,138],[95,101],[94,124])
const deadMid=P([98,43],[86,55],[58,85],[76,108],[68,138],[88,79],[88,105])
const gobletTop=P([75,24],[75,39],[75,82],[75,108],[75,138],[89,66],[87,46])
const gobletBottom=P([87,46],[81,59],[49,95],[88,105],[75,138],[93,85],[94,63])
const benchLow=P([25,91],[42,100],[94,100],[117,111],[118,138],[52,119],[62,89])
const benchHigh=P([25,91],[42,100],[94,100],[117,111],[118,138],[47,75],[50,48])
const floorLow=P([25,123],[42,132],[94,132],[112,105],[132,138],[59,138],[64,113])
const floorHigh=P([25,123],[42,132],[94,132],[112,105],[132,138],[48,105],[49,79])
const pushTop=P([123,80],[110,91],[72,106],[43,119],[20,138],[115,114],[115,138])
const pushLow=P([123,116],[108,122],[70,128],[43,132],[20,138],[87,138],[115,138])
const rowLow=P([111,53],[98,65],[53,84],[74,111],[67,138],[99,90],[98,117])
const rowHigh=P([111,53],[98,65],[53,84],[74,111],[67,138],[69,79],[86,91])
const supportedLow=P([110,54],[96,65],[53,87],[73,111],[64,138],[97,91],[96,117],{e2:[112,85],w2:[127,90],k2:[40,111],a2:[35,138]})
const supportedHigh={...supportedLow,e:[65,78],w:[82,94]}
const seatedLow=P([53,36],[55,51],[55,99],[93,104],[128,132],[83,72],[108,83])
const seatedHigh={...seatedLow,e:[36,77],w:[63,83]}
const bandLow=P([60,24],[60,39],[59,82],[60,109],[60,138],[87,64],[113,70])
const bandHigh={...bandLow,e:[40,63],w:[69,70]}
const pressLow=P([80,28],[80,43],[80,83],[69,109],[66,138],[55,61],[55,40],{e2:[105,61],w2:[105,40],k2:[91,109],a2:[94,138]})
const pressHigh=P([80,38],[80,53],[80,88],[69,113],[66,138],[55,29],[55,9],{e2:[105,29],w2:[105,9],k2:[91,113],a2:[94,138]})
const pressMid=P([80,38],[80,53],[80,88],[69,113],[66,138],[48,39],[55,22],{e2:[112,39],w2:[105,22],k2:[91,113],a2:[94,138]})
const hang=P([80,49],[80,64],[80,99],[68,116],[66,135],[55,42],[51,17],{e2:[105,42],w2:[109,17],k2:[92,116],a2:[94,135]})
const pull=P([80,7],[80,22],[80,60],[68,85],[66,105],[49,41],[51,17],{e2:[111,41],w2:[109,17],k2:[92,85],a2:[94,105]})
const lungeDown=P([86,45],[86,60],[80,97],[112,107],[114,138],[87,83],[88,107],{k2:[45,130],a2:[24,138],e2:[78,82],w2:[76,107]})
const lungeUp=P([79,24],[79,39],[79,82],[85,110],[85,138],[89,61],[88,87],{k2:[70,110],a2:[69,138],e2:[69,61],w2:[70,87]})
const plank=P([123,87],[110,100],[72,111],[45,124],[20,138],[109,138],[135,138])
const curlLow=P([78,24],[78,39],[78,82],[66,109],[66,138],[57,64],[56,88],{e2:[99,64],w2:[100,88],k2:[90,109],a2:[90,138]})
const curlHigh={...curlLow,e:[57,64],w:[62,40],e2:[99,64],w2:[94,40]}
const frontSquatTop={...gobletTop,e:[108,44],w:[92,41]}
const frontSquatBottom={...gobletBottom,e:[113,65],w:[98,62]}
const carryA={...curlLow,k:[66,109],a:[52,138],k2:[100,108],a2:[108,138]}
const carryB={...curlLow,k:[84,110],a:[98,138],k2:[68,110],a2:[55,138]}
const baseSquat=(gear,top=squatTop,bottom=squatDown)=>[F('Setup','Brace',top,gear),F('Lower','Hips + knees',bottom,gear,{arrow:'down'}),F('Stand','Drive up',top,gear,{arrow:'up'})]
const lift=(gear)=>[F('Setup','Grip + brace',deadLow,gear),F('Lift','Keep close',deadMid,gear,{arrow:'up'}),F('Stand','Hips tall',hingeHigh,gear)]
const rdl=(gear)=>[F('Stand','Soft knees',hingeHigh,gear),F('Hinge','Hips back',hingeLow,gear,{arrow:'down'}),F('Return','Stand tall',hingeHigh,gear,{arrow:'up'})]
const bench=(gear,low=benchLow,high=benchHigh,support='bench')=>[F('Lower','Control',low,gear,{support}),F('Press','Push up',high,gear,{support,arrow:'up'})]
const row=(gear,low=rowLow,high=rowHigh,support)=>[F('Setup','Stable torso',low,gear,{support}),F('Pull','Elbow back',high,gear,{support,arrow:'up'}),F('Lower','Control',low,gear,{support,arrow:'down'})]
const overhead=(gear,low=pressLow,high=pressHigh)=>[F('Rack','Brace',low,gear),F('Press','Reach up',high,gear,{arrow:'up'}),F('Lower','Control',low,gear,{arrow:'down'})]
const lunge=(gear)=>[F('Stand','Balance',lungeUp,gear),F('Step back','Lower',lungeDown,gear,{arrow:'down'}),F('Return','Front foot',lungeUp,gear,{arrow:'up'})]
const curls=(gear)=>[F('Start','Elbows close',curlLow,gear),F('Curl','Bend elbows',curlHigh,gear,{arrow:'up'}),F('Lower','Control',curlLow,gear,{arrow:'down'})]
export const EXERCISE_DIAGRAMS={
 squat:baseSquat('back-bar',P([75,24],[75,39],[75,82],[75,108],[75,138],[57,59],[65,40]),P([87,46],[81,59],[49,95],[88,105],[75,138],[60,76],[72,61])),
 'body-squat':baseSquat('none',squatTop,squatDown),
 goblet:baseSquat('db-goblet',gobletTop,gobletBottom),
 'kb-goblet':baseSquat('kb-goblet',gobletTop,gobletBottom),
 deadlift:lift('side-bar'),
 'db-rdl':rdl('db-side'),
 'kb-deadlift':lift('kb-side'),
 bridge:[F('Setup','Feet planted',P([22,129],[39,136],[82,136],[112,109],[120,138],[60,137],[86,138])),F('Lift hips','Squeeze glutes',P([22,129],[39,136],[80,110],[112,100],[120,138],[61,137],[86,138]),'none',{arrow:'up'}),F('Lower','Control',P([22,129],[39,136],[82,136],[112,109],[120,138],[60,137],[86,138]))],
 bench:bench('side-bar'),
 'db-bench':bench('db-side'),
 'floor-press':bench('db-side',floorLow,floorHigh,undefined).map(f=>({...f,support:'floor'})),
 'cable-press':[F('Start','Split stance',P([66,26],[65,41],[67,82],[88,111],[97,138],[40,61],[60,57],{k2:[41,110],a2:[30,138]}),'cable-back'),F('Press','Arms forward',P([66,26],[65,41],[67,82],[88,111],[97,138],[90,59],[120,59],{k2:[41,110],a2:[30,138]}),'cable-back',{arrow:'right'})],
 pushup:[F('Top','Brace',pushTop),F('Lower','Body straight',pushLow,'none',{arrow:'down'}),F('Press','Push floor',pushTop,'none',{arrow:'up'})],
 row:row('side-bar'),
 'db-row':row('db-single',supportedLow,supportedHigh,'hand-bench'),
 'kb-row':row('kb-single',supportedLow,supportedHigh,'hand-bench'),
 'cable-row':row('cable-low',seatedLow,seatedHigh,'seat'),
 'band-row':row('band-front',bandLow,bandHigh),
 pullup:[F('Hang','Secure grip',hang,'pull-bar'),F('Pull','Elbows down',pull,'pull-bar',{arrow:'up'}),F('Lower','Control',hang,'pull-bar',{arrow:'down'})],
 ytw:[
  F('Y','Reach diagonally',P([80,37],[80,53],[80,101],[70,123],[70,138],[59,32],[41,14],{e2:[101,32],w2:[119,14],k2:[90,123],a2:[90,138]}),'none',{topView:true}),
  F('T','Arms wide',P([80,37],[80,53],[80,101],[70,123],[70,138],[49,53],[23,53],{e2:[111,53],w2:[137,53],k2:[90,123],a2:[90,138]}),'none',{topView:true}),
  F('W','Bend elbows',P([80,37],[80,53],[80,101],[70,123],[70,138],[45,65],[37,39],{e2:[115,65],w2:[123,39],k2:[90,123],a2:[90,138]}),'none',{topView:true})],
 press:[F('Rack','Brace',pressLow,'front-bar'),F('Press','Bar up',pressMid,'front-bar',{arrow:'up'}),F('Lockout','Balanced',pressHigh,'front-bar')],
 'db-press':overhead('db-pair'),
 'kb-press':overhead('kb-single',{...pressLow,e2:[99,64],w2:[102,88]},{...pressHigh,e2:[99,69],w2:[102,93]}),
 pike:[F('Setup','Hips high',P([117,91],[105,82],[66,44],[34,91],[20,138],[116,111],[117,138])),F('Lower','Head toward floor',P([116,124],[101,108],[66,49],[34,94],[20,138],[89,136],[117,138]),'none',{arrow:'down'}),F('Press','Push away',P([117,91],[105,82],[66,44],[34,91],[20,138],[116,111],[117,138]),'none',{arrow:'up'})],
 'db-lunge':lunge('db-pair'),
 lunge:lunge('none'),
 deadbug:[
  F('Setup','Ribs down',P([24,129],[41,137],[87,137],[87,102],[116,102],[43,110],[43,87],{e2:[49,110],w2:[49,87],k2:[93,102],a2:[123,102]})),
  F('Reach','Opposite limbs',P([24,129],[41,137],[87,137],[87,102],[116,102],[15,112],[5,112],{e2:[49,110],w2:[49,87],k2:[117,128],a2:[148,130]})),
  F('Return','Switch sides',P([24,129],[41,137],[87,137],[87,102],[116,102],[43,110],[43,87],{e2:[49,110],w2:[49,87],k2:[93,102],a2:[123,102]}))],
 birddog:[
  F('Setup','Hands + knees',P([117,81],[101,91],[58,91],[58,138],[30,138],[101,115],[101,138])),
  F('Reach','Opposite limbs',P([117,81],[101,91],[58,91],[58,138],[30,138],[101,115],[101,138],{e2:[127,91],w2:[153,91],k2:[32,91],a2:[6,91]})),
  F('Return','Switch sides',P([117,81],[101,91],[58,91],[58,138],[30,138],[101,115],[101,138]))],
 plank:[F('Setup','Elbows under shoulders',plank),F('Hold','Breathe + brace',plank,'none',{hold:true})],
 sideplank:[F('Set','Forearm down',P([120,84],[106,98],[67,125],[42,131],[17,138],[107,138],[137,138],{e2:[85,103],w2:[71,119]})),F('Lift + hold','Hips in line',P([120,70],[106,84],[68,106],[43,120],[17,138],[107,138],[137,138],{e2:[84,90],w2:[70,104]}),'none',{arrow:'up',hold:true})],
 curl:curls('db-pair'),
 'bb-curl':curls('front-bar'),
 hammer:curls('db-neutral'),
 lateral:[F('Start','Light weights',curlLow,'db-pair'),F('Raise','Soft elbows',{...curlLow,e:[48,43],w:[20,46],e2:[108,43],w2:[136,46]},'db-pair',{arrow:'up'}),F('Lower','Control',curlLow,'db-pair')],
 'front-raise':[F('Start','Stand tall',stand,'db-side'),F('Raise','No swing',{...stand,e:[101,42],w:[131,42]},'db-side',{arrow:'up'}),F('Lower','Control',stand,'db-side')],
 calf:[F('Feet flat','Steady support',stand),F('Rise','Lift heels',P([75,17],[75,32],[75,75],[75,101],[72,128],[76,55],[76,76]),'none',{arrow:'up',toe:true}),F('Lower','Control',stand)],
 situp:[F('Start','Knees bent',P([23,126],[39,135],[86,135],[109,103],[124,138],[48,119],[65,108])),F('Sit up','Curl torso',P([69,69],[64,85],[86,135],[109,103],[124,138],[88,90],[107,90]),'none',{arrow:'up'}),F('Lower','Control',P([23,126],[39,135],[86,135],[109,103],[124,138],[48,119],[65,108]))],
 dip:[F('Support','Shoulders steady',P([80,23],[80,38],[80,82],[70,108],[66,130],[55,63],[55,86],{e2:[105,63],w2:[105,86],k2:[90,108],a2:[94,130]}),'dip-bars'),F('Lower','Comfortable depth',P([80,51],[80,66],[80,109],[70,128],[66,145],[40,87],[55,86],{e2:[120,87],w2:[105,86],k2:[90,128],a2:[94,145]}),'dip-bars',{arrow:'down'}),F('Press','Return',P([80,23],[80,38],[80,82],[70,108],[66,130],[55,63],[55,86],{e2:[105,63],w2:[105,86],k2:[90,108],a2:[94,130]}),'dip-bars',{arrow:'up'})],
 rdl:rdl('side-bar'),
 'db-deadlift':lift('db-side'),
 'front-squat':baseSquat('front-rack-bar',frontSquatTop,frontSquatBottom),
 farmer:[F('Start','Tall posture',carryA,'db-pair'),F('Walk','Steady steps',carryB,'db-pair',{arrow:'right'})],
 suitcase:[F('Start','No side lean',carryA,'db-single'),F('Walk','Stay upright',carryB,'db-single',{arrow:'right'})]
}

const inclineLow=P([32,47],[46,62],[83,105],[111,111],[119,138],[66,83],[71,58])
const inclineHigh={...inclineLow,e:[55,39],w:[68,17]}
const latBase=P([80,54],[80,69],[80,109],[64,115],[64,138],[55,43],[51,17],{e2:[105,43],w2:[109,17],k2:[96,115],a2:[96,138]})
const latPull={...latBase,e:[49,85],w:[51,62],e2:[111,85],w2:[109,62]}
const seatedLeg=P([42,39],[42,54],[51,99],[91,99],[91,138],[52,78],[61,99])
const seatedLegUp={...seatedLeg,a:[134,99]}
const curlSeat=P([42,39],[42,54],[51,99],[91,99],[134,99],[52,78],[61,99])
const curlSeatDown={...curlSeat,a:[93,138]}
const curlLie=P([27,89],[43,98],[93,98],[117,98],[149,99],[47,118],[27,116])
const curlLieUp={...curlLie,a:[112,68]}
const sledBent=P([35,83],[48,94],[75,119],[102,78],[130,99],[62,113],[82,120])
const sledStraight={...sledBent,k:[107,101],a:[143,75]}
const pushDownLow=P([61,25],[61,40],[61,82],[61,110],[61,138],[70,67],[94,66])
const pushDownHigh={...pushDownLow,w:[72,94]}
const faceLow=P([54,24],[54,39],[54,82],[54,110],[54,138],[84,42],[111,42])
const faceHigh={...faceLow,e:[33,55],w:[68,37]}
const stepStand=P([60,24],[60,39],[60,82],[60,110],[60,138],[76,64],[75,87])
const stepRaised={...stepStand,k:[94,99],a:[112,108],k2:[55,110],a2:[55,138]}
const stepTop=P([109,-6],[109,9],[109,52],[109,79],[109,108],[119,34],[119,57])
const splitTop={...lungeUp,k:[90,108],a:[90,138],k2:[54,101],a2:[30,112]}
const splitDown={...lungeDown,k:[104,108],a:[104,138],k2:[49,119],a2:[30,112]}
const jumped=P([80,9],[80,24],[80,67],[75,92],[75,119],[97,44],[108,25])
const armsIn=P([80,24],[80,39],[80,82],[69,110],[65,138],[64,65],[64,87],{e2:[96,65],w2:[96,87],k2:[91,110],a2:[95,138]})
const armsOut={...armsIn,e:[54,17],w:[45,5],e2:[106,17],w2:[115,5],k:[53,110],a:[40,138],k2:[107,110],a2:[120,138]}
const seatedPressLow={...pressLow,h:[80,31],s:[80,46],p:[80,101],k:[60,108],a:[60,138],k2:[100,108],a2:[100,138]}
const seatedPressHigh={...seatedPressLow,e:[55,29],w:[55,10],e2:[105,29],w2:[105,10]}
const backLow=P([111,125],[97,113],[69,86],[49,112],[31,138],[86,123],[104,128])
const backHigh={...backLow,h:[125,32],s:[112,45],e:[109,65],w:[119,49]}
const thrustLow=P([25,82],[39,90],[80,124],[113,106],[118,138],[56,100],[81,123])
const thrustHigh={...thrustLow,p:[80,91],k:[113,100],e:[57,90],w:[79,91]}
const frontBandIn={...armsIn,e:[67,48],w:[72,35],e2:[93,48],w2:[88,35]}
const frontBandOut={...armsIn,e:[49,43],w:[19,43],e2:[111,43],w2:[141,43]}
Object.assign(EXERCISE_DIAGRAMS,{
 'back-extension':[F('Hinge','Pad supports thighs',backLow,'none',{support:'backbench'}),F('Raise','Straight body line',backHigh,'none',{support:'backbench',arrow:'up'})],
 'incline-push':[F('Setup','Body aligned',P([127,52],[112,66],[72,96],[45,116],[20,138],[122,81],[125,98]),'none',{support:'incline-platform'}),F('Lower','Chest toward bench',P([124,85],[110,93],[72,110],[45,124],[20,138],[95,111],[125,98]),'none',{support:'incline-platform',arrow:'down'})],
 'incline-db':bench('db-side',inclineLow,inclineHigh,'incline-bench'),
 'incline-bench':bench('side-bar',inclineLow,inclineHigh,'incline-bench'),
 'supported-row':row('db-side',P([121,47],[108,60],[72,99],[55,119],[42,138],[106,84],[106,108]),P([121,47],[108,60],[72,99],[55,119],[42,138],[80,67],[96,79]),'chest-bench'),
 pulldown:[F('Reach','Thighs supported',latBase,'lat-machine',{support:'lat-seat'}),F('Pull','To upper chest',latPull,'lat-machine',{support:'lat-seat',arrow:'down'})],
 extension:[F('Start','Align knee pivot',seatedLeg,'leg-machine',{support:'legseat'}),F('Extend','Control knee',seatedLegUp,'leg-machine',{support:'legseat',arrow:'up'})],
 legcurl:[F('Start','Align knee pivot',curlSeat,'leg-machine',{support:'legseat'}),F('Curl','Bend knee',curlSeatDown,'leg-machine',{support:'legseat',arrow:'down'})],
 lyingcurl:[F('Start','Hips on pad',curlLie,'leg-machine',{support:'lying-machine'}),F('Curl','Hips stay down',curlLieUp,'leg-machine',{support:'lying-machine',arrow:'up'})],
 legpress:[F('Lower','Back supported',sledBent,'sled-platform',{support:'sled-seat'}),F('Press','Push platform',sledStraight,'sled-platform',{support:'sled-seat',arrow:'up'})],
 pushdown:[F('Start','Elbows close',pushDownLow,'high-cable'),F('Press down','Straighten elbows',pushDownHigh,'high-cable',{arrow:'down'})],
 facepull:[F('Reach','Secure rope',faceLow,'face-cable'),F('Pull','Toward face',faceHigh,'face-cable',{arrow:'left'})],
 'band-pull':[F('Start','Light tension',frontBandIn,'hand-band'),F('Spread','Hands apart',frontBandOut,'hand-band')],
 stepup:[F('Step','Whole foot',stepRaised,'none',{support:'stepbox'}),F('Stand','Control balance',{...stepTop,h:[109,9],s:[109,24],p:[109,64],k:[109,84],a:[109,108]},'none',{support:'stepbox',arrow:'up'})],
 split:[F('Setup','Rear foot supported',splitTop,'none',{support:'rear-bench'}),F('Lower','Front foot flat',splitDown,'none',{support:'rear-bench',arrow:'down'})],
 jump:[F('Load','Soft knees',squatDown),F('Jump','Extend',jumped,'none',{arrow:'up'}),F('Land','Bend knees',squatDown)],
 jumpjack:[F('Start','Feet together',armsIn),F('Open','Soft landing',armsOut),F('Return','Feet together',armsIn)],
 'seated-press':overhead('db-pair',seatedPressLow,seatedPressHigh).map(x=>({...x,support:'pressseat'})),
 hipthrust:[F('Start','Bench secured',thrustLow,'none',{support:'thrustbench'}),F('Lift','Glutes',thrustHigh,'none',{support:'thrustbench',arrow:'up'})]
})

const invertedLow=P([126,71],[111,84],[73,107],[44,124],[19,138],[101,53],[105,28])
const invertedHigh=P([123,30],[108,42],[70,82],[45,111],[19,138],[82,55],[105,28])
const horizontalLegBent=P([28,50],[37,65],[48,108],[85,72],[112,105],[49,91],[68,107])
const horizontalLegStraight={...horizontalLegBent,k:[91,105],a:[145,105]}
const passStart=P([61,24],[61,39],[61,82],[81,109],[90,138],[74,60],[82,43],{k2:[42,110],a2:[29,138]})
const passEnd={...passStart,e:[91,42],w:[120,42]}
Object.assign(EXERCISE_DIAGRAMS,{
 'horizontal-legpress':[F('Lower','Back supported',horizontalLegBent,'horizontal-platform',{support:'horizontal-seat'}),F('Press','Smooth extension',horizontalLegStraight,'horizontal-platform',{support:'horizontal-seat',arrow:'right'})],
 'inverted-row':[F('Setup','Secure bar',invertedLow,'low-bar'),F('Pull','Body straight',invertedHigh,'low-bar',{arrow:'up'})],
 'med-ball-pass':[F('Load','Clear target',passStart,'med-ball'),F('Throw','Push forward',passEnd,'med-ball-flight',{arrow:'right'})],
 'box-jump':[F('Load','Stable low box',P([60,48],[56,61],[30,92],[60,107],[49,138],[72,85],[92,77]),'none',{support:'stepbox'}),F('Land','Soft knees',P([117,26],[111,41],[93,70],[120,84],[112,108],[128,57],[140,58]),'none',{support:'stepbox',arrow:'up'}),F('Stand','Step down safely',P([113,0],[113,15],[113,53],[113,80],[113,108],[122,42],[122,62]),'none',{support:'stepbox'})],
 'band-pushdown':[F('Start','Secure anchor',pushDownLow,'high-band'),F('Press down','Control return',pushDownHigh,'high-band',{arrow:'down'})]
})

const groundSplitUp={...lungeUp,k:[102,108],a:[105,138],k2:[49,108],a2:[28,138]}
const groundSplitDown={...lungeDown,k:[105,110],a:[105,138],k2:[48,129],a2:[28,138]}
const legRaiseLow=P([24,129],[41,137],[80,137],[113,137],[147,137],[62,137],[86,137])
const legRaiseHigh={...legRaiseLow,k:[83,105],a:[85,76]}
const calfSeatLow=P([56,32],[56,47],[56,101],[104,101],[104,132],[70,73],[89,97])
const calfSeatHigh={...calfSeatLow,a:[102,123]}
const overheadTricepTop={...pressHigh,e:[73,28],w:[79,6],e2:[88,28],w2:[81,6]}
const overheadTricepLow={...pressHigh,e:[73,25],w:[84,43],e2:[88,25],w2:[84,43]}
const skullTop={...benchHigh,e:[46,73],w:[50,48]}
const skullLow={...benchHigh,e:[46,73],w:[20,83]}
const shrugTop={...curlLow,s:[78,34],e:[57,59],w:[56,83],e2:[99,59],w2:[100,83]}
const pushDip={...pressLow,h:[80,42],s:[80,57],p:[80,97],k:[58,113],a:[66,138],k2:[102,113],a2:[94,138],e:[55,75],w:[55,54],e2:[105,75],w2:[105,54]}
const wallTop=P([49,24],[49,39],[49,82],[75,109],[86,138],[65,63],[65,87])
const wallLow=P([49,47],[49,62],[49,105],[93,105],[93,138],[69,85],[79,105])
const crunchTop=P([46,105],[56,115],[86,135],[109,103],[124,138],[75,110],[87,112])
Object.assign(EXERCISE_DIAGRAMS,{
 'split-ground':[F('Setup','Stable stance',groundSplitUp),F('Lower','Front foot flat',groundSplitDown,'none',{arrow:'down'}),F('Stand','Drive up',groundSplitUp,'none',{arrow:'up'})],
 'db-split':[F('Setup','Weights at sides',groundSplitUp,'db-pair'),F('Lower','Control',groundSplitDown,'db-pair',{arrow:'down'}),F('Stand','Drive up',groundSplitUp,'db-pair',{arrow:'up'})],
 legraise:[F('Start','Brace',legRaiseLow),F('Lift','Control legs',legRaiseHigh,'none',{arrow:'up'}),F('Lower','Keep back stable',legRaiseLow)],
 'seated-calf':[F('Start','Feet supported',calfSeatLow,'none',{support:'calf-seat'}),F('Raise','Lift heels',calfSeatHigh,'none',{support:'calf-seat',toe:true,arrow:'up'})],
 'db-bent-row':row('db-side'),
 'db-front-squat':baseSquat('db-side',frontSquatTop,frontSquatBottom),
 'db-overhead-triceps':[F('Start','Brace',overheadTricepTop,'db-single'),F('Lower','Bend elbows',overheadTricepLow,'db-single',{arrow:'down'}),F('Extend','Control',overheadTricepTop,'db-single',{arrow:'up'})],
 skullcrusher:[F('Start','Upper arms steady',skullTop,'side-bar',{support:'bench'}),F('Lower','Control',skullLow,'side-bar',{support:'bench',arrow:'down'}),F('Extend','Straighten elbows',skullTop,'side-bar',{support:'bench'})],
 shrug:[F('Start','Arms long',curlLow,'db-pair'),F('Raise','Shoulders up',shrugTop,'db-pair',{arrow:'up'}),F('Lower','No rolling',curlLow,'db-pair')],
 'bb-shrug':[F('Start','Arms long',curlLow,'front-bar'),F('Raise','Shoulders up',shrugTop,'front-bar',{arrow:'up'}),F('Lower','No rolling',curlLow,'front-bar')],
 'push-press':[F('Rack','Brace',pressLow,'front-bar'),F('Dip','Torso upright',pushDip,'front-bar',{arrow:'down'}),F('Drive + press','Stand tall',pressHigh,'front-bar',{arrow:'up'})],
 'wall-sit':[F('Setup','Back supported',wallTop,'none',{support:'wall'}),F('Hold','Breathe',wallLow,'none',{support:'wall',hold:true})],
 crunch:[F('Start','Feet planted',P([23,126],[39,135],[86,135],[109,103],[124,138],[48,119],[65,108])),F('Curl','Shoulders lift',crunchTop,'none',{arrow:'up'})]
})
