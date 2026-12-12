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
  F('Y','Reach diagonally',P([80,37],[80,53],[80,101],[70,123],[70,138],[59,32],[41,14],{e2:[101,32],w2:[119,14],k2:[90,123],a2:[90,138]}),'none',{topView:true,support:'prone-mat'}),
  F('T','Arms wide',P([80,37],[80,53],[80,101],[70,123],[70,138],[49,53],[23,53],{e2:[111,53],w2:[137,53],k2:[90,123],a2:[90,138]}),'none',{topView:true,support:'prone-mat'}),
  F('W','Bend elbows',P([80,37],[80,53],[80,101],[70,123],[70,138],[45,65],[37,39],{e2:[115,65],w2:[123,39],k2:[90,123],a2:[90,138]}),'none',{topView:true,support:'prone-mat'})],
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
 dip:[F('Support','Shoulders steady',P([80,23],[80,38],[80,82],[70,108],[66,130],[55,63],[55,86],{e2:[105,63],w2:[105,86],k2:[90,108],a2:[94,130]}),'dip-bars'),F('Lower','Comfortable depth',P([80,51],[80,66],[80,109],[70,123],[60,127],[40,87],[55,86],{e2:[120,87],w2:[105,86],k2:[90,123],a2:[100,127]}),'dip-bars',{arrow:'down'}),F('Press','Return',P([80,23],[80,38],[80,82],[70,108],[66,130],[55,63],[55,86],{e2:[105,63],w2:[105,86],k2:[90,108],a2:[94,130]}),'dip-bars',{arrow:'up'})],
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

const defLow={...deadLow,k:[82,106],a:[68,130]}
const defMid={...deadMid,k:[76,102],a:[68,130]}
const defTop={...hingeHigh,h:[75,16],s:[75,31],p:[75,74],k:[75,100],a:[75,130],e:[76,55],w:[77,80]}
const rackLow={...hingeLow,w:[94,104],e:[94,88]}
const wideLow=P([80,54],[80,68],[80,94],[48,107],[33,138],[69,96],[69,125],{e2:[91,96],w2:[91,125],k2:[112,107],a2:[127,138]})
const wideHigh=P([80,24],[80,39],[80,82],[53,110],[33,138],[69,64],[69,88],{e2:[91,64],w2:[91,88],k2:[107,110],a2:[127,138]})
const trapLow=P([80,54],[80,68],[80,94],[65,107],[60,138],[49,96],[45,125],{e2:[111,96],w2:[115,125],k2:[95,107],a2:[100,138]})
const trapHigh={...wideHigh,k:[65,110],a:[60,138],k2:[95,110],a2:[100,138],e:[47,63],w:[45,88],e2:[113,63],w2:[115,88]}
const suitcaseLow={...trapLow,e2:[106,83],w2:[110,100]}
const suitcaseHigh={...trapHigh,e2:[105,63],w2:[106,88]}
const ringLow=P([125,65],[109,79],[74,106],[44,124],[20,138],[107,57],[106,37])
const ringHigh={...ringLow,h:[124,36],s:[108,48],p:[75,89],k:[45,115],e:[83,58],w:[106,37]}
const ghrUp=P([97,32],[93,47],[88,93],[63,113],[28,111],[98,72],[113,62])
const ghrDown={...ghrUp,h:[143,93],s:[129,100],p:[93,103],e:[125,117],w:[143,115]}
const pallofIn={...armsIn,e:[65,62],w:[73,50],e2:[95,62],w2:[85,50]}
const pallofOut={...armsIn,e:[70,44],w:[80,57],e2:[90,44],w2:[81,57]}
const gmStart=P([75,24],[75,39],[75,82],[75,108],[75,138],[57,59],[65,40])
const gmLow={...hingeLow,e:[77,86],w:[86,72]}
const swingBack=P([103,58],[93,70],[49,87],[77,112],[69,138],[75,90],[65,108])
const swingTop=P([75,24],[75,39],[75,82],[75,108],[75,138],[101,44],[128,44])
const cableHinge={...swingBack,w:[58,113]}
const cableStand={...hingeHigh,w:[80,94]}
const cleanHigh=P([87,46],[80,60],[63,91],[90,109],[75,138],[108,62],[94,59])
const cleanDeep=P([87,65],[80,78],[50,112],[88,114],[75,138],[108,79],[94,77])
const cleanExtend=P([78,17],[76,32],[75,73],[75,103],[73,131],[75,56],[76,78])
const wideRack=P([80,44],[80,59],[80,96],[54,111],[42,138],[42,36],[26,17],{e2:[118,36],w2:[134,17],k2:[106,111],a2:[118,138]})
const snatchLow={...trapLow,k:[58,109],a:[56,138],k2:[102,109],a2:[104,138],e:[49,96],w:[31,125],e2:[111,96],w2:[129,125]}
const snatchHigh={...trapHigh,k:[58,110],a:[56,138],k2:[102,110],a2:[104,138],e:[49,64],w:[31,88],e2:[111,64],w2:[129,88]}
const wideDeep={...wideRack,h:[80,62],s:[80,77],p:[80,115],k:[42,112],k2:[118,112],e:[42,50],w:[26,29],e2:[118,50],w2:[134,29]}
const wideStand={...pressHigh,e:[41,28],w:[26,9],e2:[119,28],w2:[134,9],k:[55,113],a:[42,138],k2:[105,113],a2:[118,138]}
const jerkSplit=P([79,37],[79,52],[79,91],[113,108],[119,138],[80,30],[81,9],{k2:[44,111],a2:[26,138]})
const jerkStand={...pressHigh,h:[79,37],s:[79,52],p:[79,91],e:[55,29],w:[55,9]}
const ttbTop={...hang,p:[83,99],k:[119,54],a:[110,19],k2:[111,55],a2:[104,19]}
const sitStart=P([23,126],[39,135],[86,135],[109,103],[124,138],[48,119],[65,108])
const sitFinish=P([69,69],[64,85],[86,135],[109,103],[124,138],[88,90],[107,90])
Object.assign(EXERCISE_DIAGRAMS,{
 deficit:[F('Setup','Small stable platform',defLow,'side-bar',{support:'deficit-block'}),F('Lift','Bar close',defMid,'side-bar',{support:'deficit-block',arrow:'up'}),F('Stand','Control',defTop,'side-bar',{support:'deficit-block'})],
 'rack-pull':[F('Setup','Stable supports',rackLow,'side-bar',{support:'rack-block'}),F('Stand','Hips tall',hingeHigh,'side-bar',{support:'rack-block',arrow:'up'})],
 trapbar:[F('Setup','Inside bar',trapLow,'trap-bar'),F('Stand','Even handles',trapHigh,'trap-bar',{arrow:'up'})],
 sumo:[F('Setup','Hands inside legs',wideLow,'front-bar'),F('Stand','Knees track toes',wideHigh,'front-bar',{arrow:'up'})],
 'suitcase-dl':[F('Setup','Weight at side',suitcaseLow,'kb-single'),F('Stand','No side lean',suitcaseHigh,'kb-single',{arrow:'up'})],
 'neutral-pull':[F('Hang','Parallel handles',hang,'neutral-bar'),F('Pull','Elbows down',pull,'neutral-bar',{arrow:'up'})],
 ringrow:[F('Start','Secure rings',ringLow,'rings'),F('Pull','Body aligned',ringHigh,'rings',{arrow:'up'})],
 ghr:[F('Lower','Feet secured',ghrDown,'none',{support:'ghr'}),F('Curl up','Hamstrings',ghrUp,'none',{support:'ghr',arrow:'up'})],
 pallof:[F('Setup','Side to anchor',pallofIn,'pallof-cable'),F('Press','Resist rotation',pallofOut,'pallof-cable')],
 goodmorning:[F('Start','Brace',gmStart,'back-bar'),F('Hinge','Hips back',gmLow,'back-bar',{arrow:'down'}),F('Stand','Control',gmStart,'back-bar')],
 'band-gm':[F('Start','Band secure',gmStart,'goodmorning-band'),F('Hinge','Hips back',gmLow,'goodmorning-band',{arrow:'down'}),F('Stand','Control',gmStart,'goodmorning-band')],
 'pull-through':[F('Hinge','Cable between legs',cableHinge,'low-back-cable'),F('Stand','Hip extension',cableStand,'low-back-cable',{arrow:'up'})],
 swing:[F('Hike','Hips back',swingBack,'kb-single'),F('Swing','Hip drive',swingTop,'kb-single',{arrow:'up'}),F('Return','Hinge',swingBack,'kb-single')],
 abmat:[F('Start','Back supported',sitStart,'none',{support:'abmat'}),F('Sit up','Control',sitFinish,'none',{support:'abmat',arrow:'up'})],
 powerclean:[F('Setup','Bar close',deadLow,'side-bar'),F('Extend','Drive up',cleanExtend,'side-bar',{arrow:'up'}),F('Receive','High front rack',cleanHigh,'front-rack-bar'),F('Stand','Stable rack',frontSquatTop,'front-rack-bar')],
 hangpowerclean:[F('Hang','Hips back',hingeLow,'side-bar'),F('Extend','Drive up',cleanExtend,'side-bar',{arrow:'up'}),F('Receive','High catch',cleanHigh,'front-rack-bar'),F('Stand','Stable rack',frontSquatTop,'front-rack-bar')],
 hangsquatclean:[F('Hang','Hips back',hingeLow,'side-bar'),F('Extend','Drive up',cleanExtend,'side-bar',{arrow:'up'}),F('Receive','Front squat',cleanDeep,'front-rack-bar'),F('Stand','Stable rack',frontSquatTop,'front-rack-bar')],
 snatch:[F('Setup','Wide grip',snatchLow,'front-bar'),F('Extend','Drive up',snatchHigh,'front-bar',{arrow:'up'}),F('Receive','Stable overhead',wideDeep,'front-bar'),F('Stand','Balanced',wideStand,'front-bar')],
 powersnatch:[F('Setup','Wide grip',snatchLow,'front-bar'),F('Extend','Drive up',snatchHigh,'front-bar',{arrow:'up'}),F('Receive','High catch',wideRack,'front-bar'),F('Stand','Balanced',wideStand,'front-bar')],
 'overhead-squat':[F('Setup','Stable overhead',wideStand,'front-bar'),F('Lower','Feet planted',wideDeep,'front-bar',{arrow:'down'}),F('Stand','Balanced',wideStand,'front-bar')],
 cleanj:[F('Clean','Receive front rack',cleanDeep,'front-rack-bar'),F('Stand','Brace in rack',frontSquatTop,'front-rack-bar'),F('Split jerk','Stabilize overhead',jerkSplit,'side-bar',{arrow:'up'}),F('Recover','Feet in line',jerkStand,'front-bar')],
 'strict-ttb':[F('Hang','Shoulders controlled',hang,'pull-bar'),F('Raise','No swing',ttbTop,'pull-bar',{arrow:'up'}),F('Lower','Control',hang,'pull-bar')]
})

const walkStart=P([75,24],[75,39],[75,82],[75,108],[75,138],[81,62],[83,84])
const walkFinish={...lungeDown,k2:[48,127],a2:[32,138]}
const flyOpen=P([80,24],[80,39],[80,82],[69,109],[66,138],[43,47],[20,53],{e2:[117,47],w2:[140,53],k2:[91,109],a2:[94,138]})
const flyClose={...flyOpen,e:[65,53],w:[77,65],e2:[95,53],w2:[83,65]}
const boxSit={...squatDown,p:[49,95],k:[87,105]}
const kickStart={...supportedLow,e:[68,78],w:[73,102]}
const kickEnd={...kickStart,w:[42,80]}
const preacherStart=P([55,31],[59,46],[57,99],[90,110],[112,138],[86,83],[113,103])
const preacherEnd={...preacherStart,w:[83,54]}
const uprightStart={...curlLow,w:[72,88],w2:[84,88]}
const uprightEnd={...curlLow,e:[42,49],w:[67,57],e2:[114,49],w2:[89,57]}
const pulloverStart={...benchHigh,e:[48,74],w:[50,48],e2:[52,75],w2:[50,48]}
const pulloverEnd={...benchHigh,e:[29,83],w:[13,61],e2:[33,85],w2:[13,61]}
Object.assign(EXERCISE_DIAGRAMS,{
 'walking-lunge':[F('Stand','Balance',walkStart),F('Step forward','Lower under control',walkFinish,'none',{arrow:'down'}),F('Step through','Stand on front foot',walkStart,'none',{arrow:'up'})],
 'box-squat':[F('Setup','Brace',squatTop,'back-bar',{support:'squat-box'}),F('Touch box','Stay braced',boxSit,'back-bar',{support:'squat-box',arrow:'down'}),F('Stand','Drive through feet',squatTop,'back-bar',{support:'squat-box',arrow:'up'})],
 'db-kickback':[F('Setup','Upper arm steady',kickStart,'db-single',{support:'hand-bench'}),F('Extend','Straighten elbow',kickEnd,'db-single',{support:'hand-bench'}),F('Return','Control',kickStart,'db-single',{support:'hand-bench'})],
 'preacher-curl':[F('Start','Arm supported',preacherStart,'side-bar',{support:'preacher-pad'}),F('Curl','Elbow stays on pad',preacherEnd,'side-bar',{support:'preacher-pad',arrow:'up'})],
 'upright-row':[F('Start','Comfortable grip',uprightStart,'front-bar'),F('Lift','Comfortable height',uprightEnd,'front-bar',{arrow:'up'}),F('Lower','Control',uprightStart,'front-bar')],
 'db-pullover':[F('Start','Over chest',pulloverStart,'db-single',{support:'bench'}),F('Lower','Comfortable shoulder range',pulloverEnd,'db-single',{support:'bench'}),F('Return','Control',pulloverStart,'db-single',{support:'bench'})],
 'cable-crossover':[F('Open','Soft elbows',flyOpen,'dual-cable'),F('Close','Bring hands together',flyClose,'dual-cable'),F('Return','Control',flyOpen,'dual-cable')]
})

const pendlayLow=P([115,65],[100,76],[48,80],[70,109],[68,138],[100,103],[100,126])
const pendlayTop={...pendlayLow,e:[73,58],w:[84,83]}
const reverseFlyLow=P([80,63],[80,76],[80,92],[69,112],[66,138],[66,98],[65,120],{e2:[94,98],w2:[95,120],k2:[91,112],a2:[94,138]})
const reverseFlyHigh={...reverseFlyLow,e:[48,78],w:[20,81],e2:[112,78],w2:[140,81]}
const flyBenchOpen=P([80,34],[80,50],[80,102],[69,121],[64,138],[47,55],[22,67],{e2:[113,55],w2:[138,67],k2:[91,121],a2:[96,138]})
const flyBenchClosed={...flyBenchOpen,e:[64,48],w:[75,23],e2:[96,48],w2:[85,23]}
const machinePressStart=P([53,32],[55,47],[55,99],[94,108],[115,138],[43,72],[71,61])
const machinePressEnd={...machinePressStart,e:[86,59],w:[115,61]}
const cableCurlStart={...curlLow,w:[65,89],w2:[91,89]}
const cableCurlEnd={...curlLow,w:[65,40],w2:[91,40]}
const concStart=P([58,45],[65,58],[53,99],[96,108],[110,138],[83,100],[90,129],{k2:[28,107],a2:[20,138]})
const concEnd={...concStart,w:[78,76]}
const reverseCurlTop={...curlHigh,w:[57,42],w2:[99,42]}
const burpeeStand={...stand,e:[77,62],w:[77,84]}
const burpeeCrouch=P([100,69],[87,82],[61,96],[90,112],[70,138],[104,108],[120,138])
Object.assign(EXERCISE_DIAGRAMS,{
 'pendlay-row':[F('Setup','Bar on floor',pendlayLow,'side-bar'),F('Pull','Torso stays steady',pendlayTop,'side-bar',{arrow:'up'}),F('Reset','Bar on floor',pendlayLow,'side-bar')],
 'rear-delt-fly':[F('Hinge · side view','Weights hang',rowLow,'db-pair'),F('Raise · front view','Keep torso hinged; arms out',reverseFlyHigh,'db-pair'),F('Lower · side view','Control',rowLow,'db-pair')],
 'db-chest-fly':[F('Open','Soft elbows',flyBenchOpen,'db-pair',{support:'fly-bench',topView:true}),F('Close','Over chest',flyBenchClosed,'db-pair',{support:'fly-bench',topView:true})],
 'machine-chest-press':[F('Start','Back supported',machinePressStart,'machine-press',{support:'pressseat'}),F('Press','Controlled reach',machinePressEnd,'machine-press',{support:'pressseat',arrow:'right'})],
 'cable-curl':[F('Start','Elbows close',cableCurlStart,'low-curl-cable'),F('Curl','Wrists steady',cableCurlEnd,'low-curl-cable',{arrow:'up'})],
 'concentration-curl':[F('Start','Arm on inner thigh',concStart,'db-single',{support:'concentration-seat'}),F('Curl','Upper arm steady',concEnd,'db-single',{support:'concentration-seat',arrow:'up'})],
 'reverse-curl':[F('Start','Overhand grip',curlLow,'front-bar'),F('Curl','Wrists straight',reverseCurlTop,'front-bar',{arrow:'up'})],
 'burpee':[F('Stand','Clear space',burpeeStand),F('Hands down','Bend hips and knees',burpeeCrouch),F('Plank','Step or jump back',pushTop),F('Stand','Return through crouch',burpeeStand,'none',{arrow:'up'})]
})

const hackTop=P([42,27],[50,40],[72,84],[90,111],[109,138],[67,56],[61,42])
const hackBottom=P([56,55],[64,68],[86,112],[122,106],[109,138],[81,84],[75,70])
const pecOpen=P([80,24],[80,39],[80,98],[65,113],[63,138],[44,44],[24,65],{e2:[116,44],w2:[136,65],k2:[95,113],a2:[97,138]})
const pecClosed={...pecOpen,e:[67,48],w:[77,66],e2:[93,48],w2:[83,66]}
const inclineFlyOpen={...flyBenchOpen,h:[80,29],s:[80,44],p:[80,92],k:[62,112],a:[58,138],k2:[98,112],a2:[102,138]}
const inclineFlyClosed={...inclineFlyOpen,e:[64,42],w:[75,16],e2:[96,42],w2:[85,16]}
const arnoldStart={...pressLow,e:[66,66],w:[70,44],e2:[94,66],w2:[90,44]}
const arnoldMid={...pressLow,e:[48,65],w:[48,43],e2:[112,65],w2:[112,43]}
const cableKickStart={...kickStart,w:[72,103]}
const cableKickEnd={...kickStart,w:[42,80]}
const stiffLow=P([113,65],[100,77],[54,83],[66,110],[65,138],[101,101],[101,126])
const shrugDown=P([80,24],[80,43],[80,82],[69,109],[66,138],[64,66],[64,89],{e2:[96,66],w2:[96,89],k2:[91,109],a2:[94,138]})
const shrugUp={...shrugDown,s:[80,34],e:[64,57],w:[64,80],e2:[96,57],w2:[96,80]}
Object.assign(EXERCISE_DIAGRAMS,{
 'hack-squat':[F('Setup','Back supported',hackTop,'hack-sled',{support:'hack-rails'}),F('Lower','Feet stay planted',hackBottom,'hack-sled',{support:'hack-rails',arrow:'down'}),F('Stand','Drive through feet',hackTop,'hack-sled',{support:'hack-rails',arrow:'up'})],
 'pec-deck':[F('Open','Shoulders supported',pecOpen,'pec-machine',{support:'pec-seat'}),F('Close','Bring arms together',pecClosed,'pec-machine',{support:'pec-seat'})],
 'incline-db-fly':[F('Open','Soft elbows',inclineFlyOpen,'db-pair',{support:'incline-fly-bench',topView:true}),F('Close','Above upper chest',inclineFlyClosed,'db-pair',{support:'incline-fly-bench',topView:true})],
 'arnold-press':[F('Start','Palms face you',arnoldStart,'db-pair'),F('Rotate','Open elbows',arnoldMid,'db-pair'),F('Press','Reach overhead',pressHigh,'db-pair',{arrow:'up'})],
 'cable-kickback':[F('Setup','Upper arm still',cableKickStart,'kickback-cable',{support:'hand-bench'}),F('Extend','Straighten elbow',cableKickEnd,'kickback-cable',{support:'hand-bench'}),F('Return','Control',cableKickStart,'kickback-cable',{support:'hand-bench'})],
 'stiff-leg-dl':[F('Stand','Soft knees',hingeHigh,'side-bar'),F('Hinge','Small knee bend',stiffLow,'side-bar',{arrow:'down'}),F('Stand','Hips forward',hingeHigh,'side-bar',{arrow:'up'})],
 'db-stiff-leg-dl':[F('Stand','Soft knees',hingeHigh,'db-side'),F('Hinge','Small knee bend',stiffLow,'db-side',{arrow:'down'}),F('Stand','Hips forward',hingeHigh,'db-side',{arrow:'up'})],
 'machine-shrug':[F('Setup','Arms straight',shrugDown,'shrug-machine'),F('Lift','Shoulders straight up',shrugUp,'shrug-machine',{arrow:'up'})]
})

const seatedArnoldBase=P([80,29],[80,44],[80,103],[54,109],[50,138],[65,67],[70,45],{e2:[95,67],w2:[90,45],k2:[106,109],a2:[110,138]})
const seatedArnoldMid={...seatedArnoldBase,e:[48,67],w:[48,44],e2:[112,67],w2:[112,44]}
const seatedArnoldTop={...seatedArnoldBase,e:[55,27],w:[55,8],e2:[105,27],w2:[105,8]}
const dbUprightStart={...curlLow,w:[65,88],w2:[95,88]}
const dbUprightEnd={...curlLow,e:[42,49],w:[62,57],e2:[118,49],w2:[98,57]}
const ropeCurlStart={...curlLow,w:[70,88],w2:[90,88]}
const ropeCurlEnd={...curlLow,w:[65,41],w2:[95,41]}
const straightArmStart=P([64,30],[64,45],[59,85],[62,110],[60,138],[91,49],[116,55])
const straightArmEnd={...straightArmStart,e:[67,64],w:[70,88]}
const donkeyBase=P([115,70],[103,81],[53,83],[53,109],[53,138],[128,94],[137,106])
const donkeyTop={...donkeyBase,h:[115,63],s:[103,74],p:[53,76],k:[53,102],a:[53,131],e:[128,90]}
const spiderBase=P([110,43],[96,55],[53,93],[58,113],[53,138],[95,82],[95,109])
const spiderEnd={...spiderBase,w:[115,64]}
const walkingBarStart={...walkStart,e:[59,60],w:[69,40]}
const walkingBarDown={...walkFinish,e:[70,80],w:[80,60]}
const singlePressLow={...pressLow,e2:[99,66],w2:[101,88]}
const singlePressHigh={...pressHigh,e2:[99,69],w2:[101,88]}
Object.assign(EXERCISE_DIAGRAMS,{
 'seated-arnold':[F('Start','Palms face you',seatedArnoldBase,'db-pair',{support:'pec-seat'}),F('Rotate','Open elbows',seatedArnoldMid,'db-pair',{support:'pec-seat'}),F('Press','Reach overhead',seatedArnoldTop,'db-pair',{support:'pec-seat',arrow:'up'})],
 'db-upright':[F('Start','Weights at thighs',dbUprightStart,'db-pair'),F('Lift','Comfortable range',dbUprightEnd,'db-pair',{arrow:'up'}),F('Lower','Control',dbUprightStart,'db-pair')],
 'rope-curl':[F('Start','Neutral grip',ropeCurlStart,'rope-curl-cable'),F('Curl','Elbows still',ropeCurlEnd,'rope-curl-cable',{arrow:'up'})],
 'straight-arm-pulldown':[F('Start','Arms nearly straight',straightArmStart,'high-cable'),F('Pull','Hands to thighs',straightArmEnd,'high-cable',{arrow:'down'})],
 'donkey-calf':[F('Start','Hinge and support',donkeyBase,'none',{support:'donkey-support'}),F('Raise','Heels up',donkeyTop,'none',{support:'donkey-support',toe:true,arrow:'up'})],
 'db-spider-curl':[F('Start','Chest supported',spiderBase,'db-side',{support:'chest-bench'}),F('Curl','Upper arms still',spiderEnd,'db-side',{support:'chest-bench',arrow:'up'})],
 'bar-walking-lunge':[F('Stand','Secure bar',walkingBarStart,'back-bar'),F('Step forward','Control depth',walkingBarDown,'back-bar',{arrow:'down'}),F('Step through','Front foot drive',walkingBarStart,'back-bar',{arrow:'up'})],
 'single-db-press':[F('Rack','Brace',singlePressLow,'db-single'),F('Press','No side bend',singlePressHigh,'db-single',{arrow:'up'}),F('Lower','Control',singlePressLow,'db-single')]
})

const rackChinLow=P([54,61],[62,75],[80,110],[108,111],[134,111],[49,47],[46,20],{e2:[75,47],w2:[78,20]})
const rackChinHigh=P([54,8],[62,23],[80,74],[108,105],[134,111],[39,43],[46,20],{e2:[87,43],w2:[78,20]})
const machineRowStart=P([56,34],[57,49],[57,101],[91,110],[104,138],[85,67],[116,74])
const machineRowEnd={...machineRowStart,e:[38,76],w:[66,74]}
const closeLatStart={...latBase,e:[69,44],w:[75,19],e2:[91,44],w2:[85,19]}
const closeLatEnd={...latBase,e:[62,89],w:[75,66],e2:[98,89],w2:[85,66]}
const inclineCableOpen={...inclineFlyOpen,e:[43,52],w:[17,65],e2:[117,52],w2:[143,65]}
const inclineCableClosed={...inclineFlyClosed,w:[75,16],w2:[85,16]}
const seatedCurlBase=P([80,24],[80,39],[80,103],[60,112],[58,138],[58,66],[58,91],{e2:[102,66],w2:[102,91],k2:[100,112],a2:[102,138]})
const seatedCurlTop={...seatedCurlBase,w:[61,43],w2:[99,43]}
const seatedTriTop=P([65,30],[65,45],[65,103],[94,111],[105,138],[67,22],[67,2],{e2:[73,22],w2:[67,2]})
const seatedTriLow={...seatedTriTop,w:[44,45],w2:[44,45]}
const tapBase={...pushTop,e2:[109,115],w2:[105,138],k2:[42,118],a2:[12,138]}
const tapReach={...tapBase,e2:[89,104],w2:[109,92]}
const supportedRdlStart=P([76,24],[76,39],[76,82],[76,110],[76,138],[77,64],[77,88],{e2:[99,63],w2:[124,91]})
const supportedRdlEnd=P([115,68],[101,78],[57,84],[65,112],[65,138],[102,103],[100,124],{e2:[117,88],w2:[130,91],k2:[30,84],a2:[8,84]})
const ezStart={...curlLow,w:[63,88],w2:[93,88]}
const ezEnd={...curlHigh,w:[63,40],w2:[93,40]}
const dbStepStart={...stepRaised,e:[61,65],w:[61,89],e2:[72,65],w2:[72,89]}
const dbStepTop=P([108,9],[108,24],[108,64],[108,84],[108,108],[96,47],[96,70],{e2:[120,47],w2:[120,70],k2:[101,84],a2:[101,108]})
Object.assign(EXERCISE_DIAGRAMS,{
 'rack-chin':[F('Start','Feet supported',rackChinLow,'pull-bar',{support:'rack-chin-box'}),F('Pull','Chest toward bar',rackChinHigh,'pull-bar',{support:'rack-chin-box',arrow:'up'})],
 'machine-row':[F('Reach','Chest supported',machineRowStart,'machine-row-handle',{support:'machine-row-seat'}),F('Pull','Elbows back',machineRowEnd,'machine-row-handle',{support:'machine-row-seat',arrow:'left'})],
 'close-lat':[F('Reach','Neutral grip',closeLatStart,'close-lat-machine',{support:'lat-seat'}),F('Pull','Elbows down',closeLatEnd,'close-lat-machine',{support:'lat-seat',arrow:'down'})],
 'incline-cable-fly':[F('Open','Soft elbows',inclineCableOpen,'incline-dual-cable',{support:'incline-fly-bench',topView:true}),F('Close','Above upper chest',inclineCableClosed,'incline-dual-cable',{support:'incline-fly-bench',topView:true})],
 'seated-db-curl':[F('Start','Sit tall',seatedCurlBase,'db-pair',{support:'pec-seat'}),F('Curl','Elbows still',seatedCurlTop,'db-pair',{support:'pec-seat',arrow:'up'})],
 'seated-db-triceps':[F('Start','Arms overhead',seatedTriTop,'db-single',{support:'pressseat'}),F('Lower','Bend elbows',seatedTriLow,'db-single',{support:'pressseat',arrow:'down'}),F('Extend','Control',seatedTriTop,'db-single',{support:'pressseat'})],
 'shoulder-tap':[F('Plank','Feet wide enough',tapBase),F('Tap','Keep hips steady',tapReach),F('Return','Alternate hands',tapBase)],
 'supported-sl-rdl':[F('Stand','One hand supported',supportedRdlStart,'db-single',{support:'hand-bench'}),F('Hinge','Reach back with free leg',supportedRdlEnd,'db-single',{support:'hand-bench',arrow:'down'}),F('Stand','Control',supportedRdlStart,'db-single',{support:'hand-bench'})],
 'ez-curl':[F('Start','Angled grip',ezStart,'ez-bar'),F('Curl','Elbows close',ezEnd,'ez-bar',{arrow:'up'})],
 'db-step-up':[F('Step','Whole foot on box',dbStepStart,'db-pair',{support:'stepbox'}),F('Stand','Drive through lead foot',dbStepTop,'db-pair',{support:'stepbox',arrow:'up'})]
})

const scapSink={...pushTop,h:[123,89],s:[110,100],e:[113,119],w:[115,138]}
const climberIn={...pushTop,k:[85,132],a:[78,138],k2:[43,119],a2:[20,138]}
const frogLow=P([25,129],[42,136],[83,136],[105,109],[122,138],[64,137],[86,138],{k2:[99,115],a2:[122,138]})
const frogHigh={...frogLow,p:[83,111],k:[105,106],k2:[99,112]}
const cossackStart={...wideHigh,e:[63,65],w:[76,57],e2:[97,65],w2:[84,57]}
const cossackEnd=P([44,61],[47,76],[49,110],[31,111],[26,138],[35,92],[48,88],{k2:[91,121],a2:[130,138],e2:[61,92],w2:[48,88]})
const twistCenter=P([77,53],[77,68],[77,125],[58,103],[55,138],[57,90],[77,90],{k2:[96,103],a2:[100,138],e2:[97,90],w2:[81,90]})
const twistSide={...twistCenter,h:[65,53],s:[66,68],e:[47,82],w:[37,94],e2:[83,90],w2:[40,94]}
const cableShrugLow={...shrugDown,w:[76,89],w2:[84,89]}
const cableShrugHigh={...shrugUp,w:[76,80],w2:[84,80]}
const singleCableStart={...bandLow,e2:[55,64],w2:[56,88]}
const singleCableEnd={...bandHigh,e2:[55,64],w2:[56,88]}
const frontStepStart={...dbStepStart,e:[84,43],w:[73,40],e2:[79,43],w2:[69,40]}
const frontStepEnd={...dbStepTop,e:[132,27],w:[115,24],e2:[125,27],w2:[111,24]}
const reverseBarStart={...lungeUp,e:[61,60],w:[69,40]}
const reverseBarEnd={...lungeDown,e:[68,80],w:[78,60]}
const assistHang={...hang,k:[66,112],a:[59,128],k2:[93,112],a2:[86,128]}
const assistPull={...pull,k:[66,85],a:[59,101],k2:[93,85],a2:[86,101]}
const freeRdlStart={...supportedRdlStart,e2:[86,63],w2:[87,88]}
const freeRdlEnd={...supportedRdlEnd,e2:[99,102],w2:[98,119]}
Object.assign(EXERCISE_DIAGRAMS,{
 'cable-shrug':[F('Start','Arms straight',cableShrugLow,'low-curl-cable'),F('Raise','Shoulders up',cableShrugHigh,'low-curl-cable',{arrow:'up'})],
 'single-cable-row':[F('Reach','Stable stance',singleCableStart,'single-mid-cable'),F('Pull','Elbow toward ribs',singleCableEnd,'single-mid-cable',{arrow:'left'})],
 'db-skullcrusher':[F('Start','Weights above shoulders',skullTop,'db-side',{support:'bench'}),F('Lower','Bend elbows',skullLow,'db-side',{support:'bench',arrow:'down'}),F('Extend','Control',skullTop,'db-side',{support:'bench'})],
 'front-rack-step':[F('Step','Whole foot planted',frontStepStart,'front-rack-bar',{support:'stepbox'}),F('Stand','Stable front rack',frontStepEnd,'front-rack-bar',{support:'stepbox',arrow:'up'})],
 'bar-reverse-lunge':[F('Stand','Brace',reverseBarStart,'back-bar'),F('Step back','Front foot planted',reverseBarEnd,'back-bar',{arrow:'down'}),F('Return','Drive up',reverseBarStart,'back-bar',{arrow:'up'})],
 'assisted-pullup':[F('Start','Knees supported',assistHang,'pull-bar',{support:'assist-knee-pad'}),F('Pull','Elbows down',assistPull,'pull-bar',{support:'assist-knee-pad',arrow:'up'})],
 'scap-pushup':[F('Retract','Elbows straight',scapSink),F('Protract','Push floor away',pushTop,'none',{arrow:'up'})],
 'mountain-climber':[F('Plank','Brace',pushTop),F('Knee forward','Control hips',climberIn),F('Return','Switch legs',pushTop)],
 'frog-pump':[F('Start','Soles together',frogLow),F('Raise hips','Squeeze glutes',frogHigh,'none',{arrow:'up'}),F('Lower','Control',frogLow)],
 'dead-hang':[F('Grip','Secure bar',hang,'pull-bar'),F('Hold','Breathe',hang,'pull-bar',{hold:true})],
 cossack:[F('Wide stance','Balance',cossackStart),F('Shift sideways','Controlled depth',cossackEnd,'none',{arrow:'left'}),F('Center','Switch sides',cossackStart)],
 'russian-twist':[F('Center','Feet supported',twistCenter),F('Rotate','Small controlled range',twistSide),F('Center','Alternate sides',twistCenter)],
 'db-curl-press':[F('Start','Weights at sides',curlLow,'db-pair'),F('Curl','To shoulders',curlHigh,'db-pair'),F('Press','Brace overhead',pressHigh,'db-pair',{arrow:'up'})],
 'single-leg-rdl':[F('Stand','Soft knee',freeRdlStart,'db-single'),F('Hinge','Hips level',freeRdlEnd,'db-single',{arrow:'down'}),F('Return','Balance',freeRdlStart,'db-single')],
 'db-walking-lunge':[F('Stand','Weights at sides',lungeUp,'db-pair'),F('Step forward','Control depth',walkFinish,'db-pair',{arrow:'down'}),F('Step through','Front foot drive',lungeUp,'db-pair',{arrow:'up'})]
})

const sExt={...snatchHigh,h:[80,17],s:[80,32],p:[80,75],k:[57,103],a:[56,132],k2:[103,103],a2:[104,132],e:[48,58],w:[31,81],e2:[112,58],w2:[129,81]}
const sElbows={...sExt,e:[37,45],w:[40,69],e2:[123,45],w2:[120,69]}
const cElbows={...cleanExtend,e:[99,39],w:[88,63]}
const sHang={...snatchLow,h:[80,40],s:[80,55],p:[80,84],e:[44,79],w:[31,103],e2:[116,79],w2:[129,103]}
const sHinge={...sHang,h:[80,43],s:[80,57],p:[80,82],k:[57,108],k2:[103,108]}
const jCatch={...pressHigh,h:[80,44],s:[80,59],p:[80,96],k:[54,111],a:[42,138],k2:[106,111],a2:[118,138],e:[55,35],w:[55,15],e2:[105,35],w2:[105,15]}
const backWide={...wideHigh,e:[40,48],w:[26,39],e2:[120,48],w2:[134,39]}
const backWideDip={...backWide,h:[80,39],s:[80,54],p:[80,95],k:[51,112],k2:[109,112],e:[40,63],w:[26,54],e2:[120,63],w2:[134,54]}
const backJ={...pressLow,e:[43,52],w:[55,43],e2:[117,52],w2:[105,43]}
const backJDip={...pushDip,e:[43,66],w:[55,57],e2:[117,66],w2:[105,57]}
const flTop={...lungeUp,e:[107,44],w:[92,41]}
const flDown={...lungeDown,e:[113,65],w:[98,61]}
const zTop={...gobletTop,e:[91,70],w:[82,52]}
const zDown={...gobletBottom,e:[103,90],w:[94,72]}
const psDip={...pushDip,e:[65,79],w:[65,104],e2:[95,79],w2:[95,104]}
const psTop={...shrugUp,h:[80,17],s:[80,28],p:[80,74],k:[69,103],a:[66,131],k2:[91,103],a2:[94,131],e:[64,51],w:[64,74],e2:[96,51],w2:[96,74]}
Object.assign(EXERCISE_DIAGRAMS,{
 'snatch-pull':[F('Setup','Wide grip',snatchLow,'front-bar'),F('Extend','Hips and knees',sExt,'front-bar',{arrow:'up'}),F('Reset','Control',snatchLow,'front-bar')],
 'clean-pull':[F('Setup','Bar close',deadLow,'side-bar'),F('Extend','Arms long',cleanExtend,'side-bar',{arrow:'up'}),F('Reset','Control',deadLow,'side-bar')],
 'snatch-dl':[F('Setup','Wide grip',snatchLow,'front-bar'),F('Stand','Bar close',snatchHigh,'front-bar',{arrow:'up'})],
 'snatch-rdl':[F('Stand','Wide grip',snatchHigh,'front-bar'),F('Hinge','Soft knees',sHinge,'front-bar',{arrow:'down'}),F('Stand','Control',snatchHigh,'front-bar')],
 'split-jerk':[F('Rack','Brace',frontSquatTop,'front-rack-bar'),F('Dip','Upright torso',pushDip,'front-bar'),F('Receive','Balanced split',jerkSplit,'side-bar',{arrow:'up'}),F('Recover','Feet in line',jerkStand,'front-bar')],
 'push-jerk':[F('Rack','Brace',pressLow,'front-bar'),F('Dip','Drive upright',pushDip,'front-bar'),F('Receive','Soft knees',jCatch,'front-bar',{arrow:'up'}),F('Stand','Stable overhead',pressHigh,'front-bar')],
 'snatch-balance':[F('Back rack','Wide grip',backWide,'rear-rack-front-view'),F('Dip','Small drive',backWideDip,'rear-rack-front-view'),F('Receive','Overhead squat',wideDeep,'front-bar',{arrow:'down'}),F('Stand','Balance',wideStand,'front-bar')],
 'behind-neck-push-press':[F('Back rack','Comfortable shoulders',backJ,'rear-rack-front-view'),F('Dip','Upright',backJDip,'rear-rack-front-view'),F('Press','Stand tall',pressHigh,'front-bar',{arrow:'up'})],
 'behind-neck-push-jerk':[F('Back rack','Comfortable shoulders',backJ,'rear-rack-front-view'),F('Dip','Drive upright',backJDip,'rear-rack-front-view'),F('Receive','Bend knees',jCatch,'front-bar',{arrow:'up'}),F('Stand','Stable overhead',pressHigh,'front-bar')],
 'muscle-snatch':[F('Setup','Wide grip',snatchLow,'front-bar'),F('Extend','Bar close',sElbows,'front-bar',{arrow:'up'}),F('Finish','Stand tall',wideStand,'front-bar')],
 'hang-power-snatch':[F('Hang','Brace',sHang,'front-bar'),F('Extend','Drive up',sExt,'front-bar',{arrow:'up'}),F('Receive','High squat',wideRack,'front-bar'),F('Stand','Balanced',wideStand,'front-bar')],
 'snatch-high-pull':[F('Setup','Wide grip',snatchLow,'front-bar'),F('Extend','Hips first',sExt,'front-bar'),F('Pull','Elbows up',sElbows,'front-bar',{arrow:'up'})],
 'hang-clean-high-pull':[F('Hang','Bar close',hingeLow,'side-bar'),F('Extend','Hips first',cleanExtend,'side-bar'),F('Pull','Elbows rise',cElbows,'side-bar',{arrow:'up'})],
 'hang-snatch-high-pull':[F('Hang','Wide grip',sHang,'front-bar'),F('Extend','Hips first',sExt,'front-bar'),F('Pull','Elbows rise',sElbows,'front-bar',{arrow:'up'})],
 'pause-squat':[F('Setup','Brace',EXERCISE_DIAGRAMS.squat[0].pose,'back-bar'),F('Pause','Maintain tension',EXERCISE_DIAGRAMS.squat[1].pose,'back-bar',{hold:true}),F('Stand','Drive up',EXERCISE_DIAGRAMS.squat[0].pose,'back-bar',{arrow:'up'})],
 'pause-bench':[F('Lower','Chest touch',benchLow,'side-bar',{support:'bench'}),F('Pause','Stay tight',benchLow,'side-bar',{support:'bench',hold:true}),F('Press','Control',benchHigh,'side-bar',{support:'bench',arrow:'up'})],
 'pause-incline':[F('Lower','Upper chest',inclineLow,'side-bar',{support:'incline-bench'}),F('Pause','Maintain tension',inclineLow,'side-bar',{support:'incline-bench',hold:true}),F('Press','Control',inclineHigh,'side-bar',{support:'incline-bench',arrow:'up'})],
 'zercher-squat':[F('Setup','Bar in elbow crooks',zTop,'zercher-bar'),F('Lower','Brace',zDown,'zercher-bar',{arrow:'down'}),F('Stand','Secure bar',zTop,'zercher-bar')],
 'front-rack-lunge':[F('Stand','Stable rack',flTop,'front-rack-bar'),F('Step back','Elbows up',flDown,'front-rack-bar',{arrow:'down'}),F('Stand','Drive up',flTop,'front-rack-bar')],
 'power-shrug':[F('Dip','Soft knees',psDip,'front-bar'),F('Extend','Hip drive + shrug',psTop,'front-bar',{arrow:'up'}),F('Reset','Control',shrugDown,'front-bar')]
})

const ergCatch=P([108,48],[99,62],[86,104],[112,83],[125,118],[119,67],[139,75])
const ergDrive=P([72,50],[66,65],[49,104],[84,111],[125,118],[90,70],[113,75])
const ergFinish=P([34,48],[43,64],[47,104],[84,111],[125,118],[22,85],[50,82])
const ergRecovery={...ergFinish,h:[68,50],s:[61,65],e:[86,70],w:[111,75]}
const walkA=P([80,24],[80,39],[80,82],[99,109],[111,138],[65,62],[52,78],{k2:[61,110],a2:[47,138],e2:[99,59],w2:[109,74]})
const walkB={...walkA,k:[76,109],a:[76,138],k2:[94,108],a2:[105,125],e:[94,61],w:[102,76],e2:[67,64],w2:[57,80]}
const runA=P([92,26],[87,41],[76,82],[111,93],[115,117],[62,59],[84,64],{k2:[52,105],a2:[29,126],e2:[103,62],w2:[126,48]})
const runB={...runA,k:[80,109],a:[76,138],k2:[50,93],a2:[34,81],e:[107,63],w:[125,48],e2:[66,61],w2:[86,67]}
const bikeA=P([91,33],[80,46],[58,83],[92,97],[77,123],[99,58],[119,62],{k2:[76,67],a2:[77,99]})
const bikeB={...bikeA,k:[76,67],a:[77,99],k2:[92,97],a2:[77,123]}
const sledA=P([102,57],[89,66],[49,85],[28,112],[15,138],[112,79],[137,91],{k2:[72,109],a2:[62,138]})
const sledB={...sledA,k:[69,109],a:[62,138],k2:[29,111],a2:[16,138]}
const dragA=P([55,25],[60,40],[70,83],[78,108],[96,138],[88,64],[116,72],{k2:[51,108],a2:[37,138]})
const dragB={...dragA,k:[57,109],a:[45,138],k2:[82,111],a2:[98,138]}
const tbarLow=P([101,51],[89,64],[48,88],[67,112],[62,138],[90,88],[87,112])
const tbarHigh={...tbarLow,e:[61,77],w:[83,88]}
const frenchTop={...inclineHigh,e:[54,40],w:[65,16],e2:[60,42],w2:[71,18]}
const frenchLow={...frenchTop,w:[33,33],w2:[39,35]}
const spiderEzLow={...rowLow,e:[99,90],w:[99,117],e2:[104,90],w2:[104,117]}
const spiderEzHigh={...spiderEzLow,w:[122,79],w2:[127,79]}
const blockLow={...snatchLow,h:[80,43],s:[80,57],p:[80,83],e:[49,86],w:[31,113],e2:[111,86],w2:[129,113]}
const krocLow={...supportedRdlEnd,k2:[45,111],a2:[34,138],e2:[119,80],w2:[129,91]}
const krocHigh={...krocLow,e:[80,79],w:[96,94]}
Object.assign(EXERCISE_DIAGRAMS,{
 'indoor-row':[F('Catch','Arms long',ergCatch,'erg-handle',{support:'rowing-erg'}),F('Drive','Legs first',ergDrive,'erg-handle',{support:'rowing-erg',arrow:'left'}),F('Finish','Handle to ribs',ergFinish,'erg-handle',{support:'rowing-erg'}),F('Recovery','Arms then knees',ergRecovery,'erg-handle',{support:'rowing-erg',arrow:'right'})],
 walk:[F('Step','Relaxed shoulders',walkA),F('Shift','Comfortable stride',walkB)],
 run:[F('Stride','Relaxed arms',runA),F('Land','Controlled stride',runB)],
 'stationary-bike':[F('Pedal','Smooth stroke',bikeA,'bike-frame'),F('Cycle','Switch legs',bikeB,'bike-frame')],
 'sled-push':[F('Brace','Secure grip',sledA,'sled-push'),F('Step','Controlled drive',sledB,'sled-push',{arrow:'right'})],
 'sled-drag':[F('Brace','Clear path behind',dragA,'sled-drag'),F('Step back','Even tension',dragB,'sled-drag',{arrow:'left'})],
 'tbar-row':[F('Hinge','Bar anchored',tbarLow,'landmine-bar'),F('Row','Elbows back',tbarHigh,'landmine-bar',{arrow:'up'}),F('Lower','Control',tbarLow,'landmine-bar')],
 'incline-french-press':[F('Start','Upper arms steady',frenchTop,'side-bar',{support:'incline-bench'}),F('Lower','Bend elbows',frenchLow,'side-bar',{support:'incline-bench'}),F('Extend','Control',frenchTop,'side-bar',{support:'incline-bench',arrow:'up'})],
 'ez-spider-curl':[F('Start','Chest supported',spiderEzLow,'side-bar',{support:'spider-bench'}),F('Curl','Elbows steady',spiderEzHigh,'side-bar',{support:'spider-bench',arrow:'up'})],
 'block-snatch-dl':[F('Setup','Plates on blocks',blockLow,'front-bar',{support:'snatch-blocks'}),F('Stand','Bar close',snatchHigh,'front-bar',{support:'snatch-blocks',arrow:'up'}),F('Reset','Control',blockLow,'front-bar',{support:'snatch-blocks'})],
 'kroc-row':[F('Reach','Stable support',krocLow,'db-single',{support:'hand-bench'}),F('Row','Elbow toward hip',krocHigh,'db-single',{support:'hand-bench',arrow:'up'}),F('Lower','Control',krocLow,'db-single',{support:'hand-bench'})],
 'rkc-plank':[F('Set','Elbows under shoulders',plank),F('Hold','Squeeze glutes; breathe',plank,'none',{hold:true})]
})

const highRowStart={...machineRowStart,e:[92,35],w:[117,23]}
const highRowEnd={...machineRowStart,e:[71,77],w:[84,67]}
const lowRowStart={...machineRowStart,e:[86,79],w:[116,93]}
const lowRowEnd={...machineRowEnd,e:[36,84],w:[66,91]}
const singleLatStart={...latBase,e2:[97,95],w2:[96,110]}
const singleLatEnd={...latPull,e2:[97,95],w2:[96,110]}
const machineInclineLow={...machinePressStart,e:[66,74],w:[79,55]}
const machineInclineHigh={...machinePressStart,e:[84,47],w:[105,30]}
const adductWide=P([80,24],[80,39],[80,100],[42,112],[30,138],[54,73],[48,100],{k2:[118,112],a2:[130,138],e2:[106,73],w2:[112,100]})
const adductClose={...adductWide,k:[70,114],a:[68,138],k2:[90,114],a2:[92,138]}
const machineCurlStart={...preacherStart,e:[86,83],w:[113,103]}
const machineCurlEnd={...machineCurlStart,w:[83,54]}
const machineTriStart={...preacherStart,e:[86,83],w:[82,54]}
const machineTriEnd={...machineTriStart,w:[113,103]}
const oneLegBent={...sledBent,k2:[79,110],a2:[88,138]}
const oneLegStraight={...sledStraight,k2:[79,110],a2:[88,138]}
const reverseLatStart={...latBase,e:[65,43],w:[65,17],e2:[95,43],w2:[95,17]}
const reverseLatEnd={...latPull,e:[61,85],w:[65,62],e2:[99,85],w2:[95,62]}
Object.assign(EXERCISE_DIAGRAMS,{
 'machine-high-row':[F('Reach','Chest supported',highRowStart,'high-row-machine',{support:'machine-row-seat'}),F('Pull','Elbows down and back',highRowEnd,'high-row-machine',{support:'machine-row-seat',arrow:'down'})],
 'machine-low-row':[F('Reach','Torso steady',lowRowStart,'low-row-machine',{support:'machine-row-seat'}),F('Pull','Toward waist',lowRowEnd,'low-row-machine',{support:'machine-row-seat',arrow:'left'})],
 'single-lat-machine':[F('Reach','One handle',singleLatStart,'single-lat-machine',{support:'lat-seat'}),F('Pull','Elbow down',singleLatEnd,'single-lat-machine',{support:'lat-seat',arrow:'down'})],
 'machine-incline':[F('Start','Back supported',machineInclineLow,'incline-press-machine',{support:'pressseat'}),F('Press','Up and forward',machineInclineHigh,'incline-press-machine',{support:'pressseat',arrow:'up'})],
 'machine-shoulder':[F('Start','Handles near shoulders',seatedPressLow,'shoulder-press-machine',{support:'pec-seat'}),F('Press','Stable torso',seatedPressHigh,'shoulder-press-machine',{support:'pec-seat',arrow:'up'})],
 'smith-squat':[F('Setup','Set stops',EXERCISE_DIAGRAMS.squat[0].pose,'smith-back-bar',{support:'smith-rails'}),F('Lower','Feet planted',EXERCISE_DIAGRAMS.squat[1].pose,'smith-back-bar',{support:'smith-rails',arrow:'down'}),F('Stand','Secure hooks',EXERCISE_DIAGRAMS.squat[0].pose,'smith-back-bar',{support:'smith-rails'})],
 'smith-deadlift':[F('Setup','Bar close',deadLow,'side-bar',{support:'smith-rails'}),F('Stand','Hips tall',hingeHigh,'side-bar',{support:'smith-rails',arrow:'up'}),F('Lower','Control',deadLow,'side-bar',{support:'smith-rails'})],
 'single-leg-press':[F('Lower','Pelvis supported',oneLegBent,'sled-platform',{support:'sled-seat'}),F('Press','One working leg',oneLegStraight,'sled-platform',{support:'sled-seat',arrow:'up'})],
 'adductor-machine':[F('Start','Comfortable width',adductWide,'adductor-pads',{support:'pec-seat'}),F('Close','Bring knees inward',adductClose,'adductor-pads',{support:'pec-seat'})],
 'machine-curl':[F('Start','Elbows supported',machineCurlStart,'curl-machine',{support:'preacher-pad'}),F('Curl','Control',machineCurlEnd,'curl-machine',{support:'preacher-pad',arrow:'up'})],
 'machine-triceps':[F('Start','Elbows supported',machineTriStart,'curl-machine',{support:'preacher-pad'}),F('Extend','Control',machineTriEnd,'curl-machine',{support:'preacher-pad',arrow:'down'})],
 'reverse-lat':[F('Reach','Palms toward you',reverseLatStart,'lat-machine',{support:'lat-seat'}),F('Pull','To upper chest',reverseLatEnd,'lat-machine',{support:'lat-seat',arrow:'down'})]
})

const pinSquatBottom=EXERCISE_DIAGRAMS.squat[1].pose
const doorLow=P([68,44],[63,59],[46,100],[66,119],[84,138],[88,65],[120,65])
const doorHigh={...doorLow,h:[93,42],s:[88,57],p:[68,98],e:[81,82],w:[120,65]}
const childCenter=P([111,111],[98,115],[52,118],[75,138],[25,138],[123,123],[149,126])
const childSide=P([80,57],[80,73],[80,114],[64,127],[71,139],[104,49],[121,25],{e2:[94,54],w2:[112,29],k2:[96,127],a2:[89,139]})
const wallStretch=P([112,66],[99,73],[49,78],[48,109],[40,138],[120,67],[140,65])
const wallReach={...wallStretch,h:[112,75],s:[99,82],p:[41,80],e:[120,72],w:[140,65]}
const kneeRaise={...hang,k:[109,89],a:[104,117],k2:[101,89],a2:[96,117]}
const kneesElbows={...hang,p:[84,99],k:[103,49],a:[111,80],k2:[95,49],a2:[103,80]}
const wideLatStart={...latBase,e:[45,43],w:[35,17],e2:[115,43],w2:[125,17]}
const wideLatEnd={...latPull,e:[42,83],w:[35,62],e2:[118,83],w2:[125,62]}
const calfPressLow={...sledStraight,a:[137,82]}
const calfPressHigh={...sledStraight,a:[143,75]}
Object.assign(EXERCISE_DIAGRAMS,{
 'pin-squat':[F('Set','Bar resting on pins',pinSquatBottom,'back-bar',{support:'squat-pins'}),F('Stand','Brace and drive',EXERCISE_DIAGRAMS.squat[0].pose,'back-bar',{support:'squat-pins',arrow:'up'}),F('Reset','Lower evenly',pinSquatBottom,'back-bar',{support:'squat-pins'})],
 'pin-bench':[F('Set','Bar resting on pins',benchLow,'side-bar',{support:'bench-pins'}),F('Press','Maintain position',benchHigh,'side-bar',{support:'bench-pins',arrow:'up'}),F('Reset','Lower evenly',benchLow,'side-bar',{support:'bench-pins'})],
 'doorway-row':[F('Reach','Secure support',doorLow,'none',{support:'doorway'}),F('Pull','Chest toward support',doorHigh,'none',{support:'doorway',arrow:'right'})],
 'squat-hold':[F('Lower','Comfortable depth',squatDown),F('Hold','Feet planted; breathe',squatDown,'none',{hold:true}),F('Stand','Control',squatTop,'none',{arrow:'up'})],
 'child-side-stretch':[F('Reach','Hips toward heels',childCenter),F('Reach to side','Follow prescribed side',childSide,'none',{hold:true,topView:true,support:'prone-mat'})],
 'wall-down-dog':[F('Set','Hands on wall',wallStretch,'none',{support:'right-wall'}),F('Hold','Gentle hip hinge',wallReach,'none',{support:'right-wall',hold:true})],
 'hanging-knee':[F('Hang','Secure grip',hang,'pull-bar'),F('Raise','Knees upward',kneeRaise,'pull-bar',{arrow:'up'}),F('Lower','Avoid swinging',hang,'pull-bar')],
 'knees-elbows':[F('Hang','Brace',hang,'pull-bar'),F('Raise','Knees toward elbows',kneesElbows,'pull-bar',{arrow:'up'}),F('Lower','Control',hang,'pull-bar')],
 'wide-lat':[F('Reach','Comfortable wide grip',wideLatStart,'lat-machine',{support:'lat-seat'}),F('Pull','To upper chest',wideLatEnd,'lat-machine',{support:'lat-seat',arrow:'down'})],
 'calf-press':[F('Start','Forefeet secure',calfPressLow,'sled-platform',{support:'sled-seat'}),F('Raise','Move ankles only',calfPressHigh,'sled-platform',{support:'sled-seat',arrow:'up'})]
})
// Smith-machine side-view bar remains on its fixed guide rail in every frame.
const smithSquatTop=P([81,24],[75,39],[75,82],[78,108],[69,138],[59,59],[69,40])
const smithSquatBottom=P([87,46],[75,59],[49,95],[88,105],[69,138],[59,76],[69,60])
const smithDeadBottom={...deadLow,w:[77,124],e:[88,101],a:[69,138]}
EXERCISE_DIAGRAMS['smith-squat']=[F('Setup','Set stops',smithSquatTop,'smith-back-bar',{support:'smith-squat-rail'}),F('Lower','Feet planted',smithSquatBottom,'smith-back-bar',{support:'smith-squat-rail',arrow:'down'}),F('Stand','Secure hooks',smithSquatTop,'smith-back-bar',{support:'smith-squat-rail'})]
EXERCISE_DIAGRAMS['smith-deadlift']=[F('Setup','Bar close',smithDeadBottom,'side-bar',{support:'smith-deadlift-rail'}),F('Stand','Hips tall',hingeHigh,'side-bar',{support:'smith-deadlift-rail',arrow:'up'}),F('Lower','Control',smithDeadBottom,'side-bar',{support:'smith-deadlift-rail'})]

const latSeatLow={...seatedCurlBase,e:[61,67],w:[59,96],e2:[99,67],w2:[101,96]}
const latSeatHigh={...latSeatLow,e:[49,44],w:[23,47],e2:[111,44],w2:[137,47]}
const bbRaiseLow={...stand,e:[82,61],w:[83,88]}
const bbRaiseHigh={...stand,e:[103,41],w:[132,43]}
const revPecReach=P([80,29],[80,44],[80,98],[63,113],[63,138],[66,56],[74,30],{e2:[94,56],w2:[86,30],k2:[97,113],a2:[97,138]})
const revPecOpen={...revPecReach,e:[48,44],w:[22,46],e2:[112,44],w2:[138,46]}
const abMachineStart=P([61,26],[61,41],[61,103],[92,113],[108,138],[87,53],[79,42])
const abMachineCurl={...abMachineStart,h:[91,52],s:[82,64],e:[103,82],w:[94,67]}
const diamondTop={...pushTop,e2:[113,114],w2:[116,138]}
const diamondLow={...pushLow,e2:[91,138],w2:[116,138]}
const diamondHandView=P([80,24],[80,40],[80,89],[67,116],[66,139],[58,61],[77,56],{e2:[102,61],w2:[83,56],k2:[93,116],a2:[94,139]})
const childSetup=P([60,38],[60,53],[63,102],[94,135],[37,138],[78,79],[108,103])
const butterflySit=P([80,24],[80,39],[80,101],[42,119],[76,138],[50,81],[71,127],{e2:[110,81],w2:[89,127],k2:[118,119],a2:[84,138]})
const vStart=P([20,129],[35,137],[80,137],[110,137],[145,137],[23,112],[12,108])
const vFinish=P([49,66],[57,80],[80,137],[108,105],[130,75],[84,79],[111,82])
Object.assign(EXERCISE_DIAGRAMS,{
 'seated-lateral':[F('Start','Sit tall',latSeatLow,'db-pair',{support:'flat-seat-front'}),F('Raise','Soft elbows',latSeatHigh,'db-pair',{support:'flat-seat-front',arrow:'up'}),F('Lower','Control',latSeatLow,'db-pair',{support:'flat-seat-front'})],
 'bar-front-raise':[F('Start','Bar near thighs',bbRaiseLow,'side-bar'),F('Raise','No swing',bbRaiseHigh,'side-bar',{arrow:'up'}),F('Lower','Control',bbRaiseLow,'side-bar')],
 'reverse-pec-deck':[F('Reach','Face chest pad',revPecReach,'reverse-pec-machine',{support:'front-chest-seat'}),F('Open','Arms out; chest supported',revPecOpen,'reverse-pec-machine',{support:'front-chest-seat'}),F('Return','Control',revPecReach,'reverse-pec-machine',{support:'front-chest-seat'})],
 'machine-crunch':[F('Set','Hips supported',abMachineStart,'ab-machine',{support:'flat-seat-side'}),F('Curl','Ribs toward pelvis',abMachineCurl,'ab-machine',{support:'flat-seat-side',arrow:'down'}),F('Return','Control',abMachineStart,'ab-machine',{support:'flat-seat-side'})],
 'diamond-pushup':[F('Hand position','Comfortable close grip',diamondHandView,'diamond-hands',{topView:true}),F('Lower','Body straight',diamondLow),F('Press','Brace trunk',diamondTop,'none',{arrow:'up'})],
 'child-pose':[F('Kneel','Use padding if needed',childSetup),F('Rest','Hips toward heels; breathe',childCenter,'none',{hold:true})],
 'butterfly-stretch':[F('Set','Sit tall; soles together',butterflySit),F('Hold','Let knees relax; breathe',butterflySit,'none',{hold:true})],
 'v-up':[F('Start','Brace on mat',vStart),F('Lift','Torso and legs together',vFinish,'none',{arrow:'up'}),F('Lower','Control',vStart)]
})

const kbSplitTop={...splitTop,e:[92,57],w:[82,48],e2:[68,57],w2:[82,48]}
const kbSplitLow={...splitDown,e:[98,78],w:[88,69],e2:[76,78],w2:[88,69]}
const benchRaiseLow=P([21,95],[37,103],[90,103],[117,103],[146,103],[58,106],[76,106])
const benchRaiseHigh={...benchRaiseLow,k:[93,67],a:[97,35]}
const elevatedBridgeLow=P([21,129],[37,136],[78,136],[103,96],[120,109],[59,137],[78,138],{k2:[80,91],a2:[100,81]})
const elevatedBridgeHigh={...elevatedBridgeLow,p:[77,112],k:[101,91],k2:[79,70],a2:[100,61]}
Object.assign(EXERCISE_DIAGRAMS,{
 'kb-single-leg-rdl':[F('Stand','Soft knee; bell in one hand',freeRdlStart,'kb-single'),F('Hinge','Reach free leg back; hips level',freeRdlEnd,'kb-single',{arrow:'down'}),F('Return','Balance',freeRdlStart,'kb-single')],
 'kb-bulgarian':[F('Setup','Secure rear support; goblet hold',kbSplitTop,'kb-goblet',{support:'rear-bench'}),F('Lower','Front foot flat',kbSplitLow,'kb-goblet',{support:'rear-bench',arrow:'down'}),F('Rise','Drive through front foot',kbSplitTop,'kb-goblet',{support:'rear-bench'})],
 'bench-legraise':[F('Setup','Back supported',benchRaiseLow,'none',{support:'bench'}),F('Lift','Control pelvis',benchRaiseHigh,'none',{support:'bench',arrow:'up'}),F('Lower','Stop before back arches',benchRaiseLow,'none',{support:'bench'})],
 'elevated-single-bridge':[F('Setup','One heel supported',elevatedBridgeLow,'none',{support:'bridge-step'}),F('Lift','Hips level; free foot clear',elevatedBridgeHigh,'none',{support:'bridge-step',arrow:'up'}),F('Lower','Control',elevatedBridgeLow,'none',{support:'bridge-step'})]
})


// Separate archive movement records; side-view EZ-bar drawings intentionally
// show the bar end, not an invented front-view grip geometry.
const reverseCrunchStart=P([24,129],[41,137],[82,137],[82,92],[121,94],[61,137],[85,138])
const reverseCrunchLift={...reverseCrunchStart,p:[73,124],k:[60,83],a:[99,87]}
Object.assign(EXERCISE_DIAGRAMS,{
 'ez-preacher':[F('Setup','Upper arms supported; angled grip',preacherStart,'side-bar',{support:'preacher-pad'}),F('Curl','Keep elbows on pad',preacherEnd,'side-bar',{support:'preacher-pad',arrow:'up'}),F('Lower','Control',preacherStart,'side-bar',{support:'preacher-pad'})],
 'ez-pullover':[F('Setup','EZ bar above chest',pulloverStart,'side-bar',{support:'bench'}),F('Lower','Soft elbows; comfortable range',pulloverEnd,'side-bar',{support:'bench'}),F('Return','Ribs controlled',pulloverStart,'side-bar',{support:'bench'})],
 'close-ez-curl':[F('Setup','Inner angled grips', {...ezStart,w:[70,88],w2:[90,88]},'front-bar'),F('Curl','Elbows close', {...ezEnd,w:[70,40],w2:[90,40]},'front-bar',{arrow:'up'}),F('Lower','Control', {...ezStart,w:[70,88],w2:[90,88]},'front-bar')],
 'reverse-crunch':[F('Setup','Knees above hips',reverseCrunchStart),F('Curl','Lift tailbone gently',reverseCrunchLift,'none',{arrow:'up'}),F('Lower','No leg swing',reverseCrunchStart)]
})
