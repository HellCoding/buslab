"use strict";
const PI=Math.PI,cos=Math.cos,sin=Math.sin,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
// Hyundai New Super Aero City F/L, high floor: the bus Seobu's large-vehicle
// test is described as using (unofficial record, docs/seobu-audit.md). Metres.
// Length 10.955, width 2.49, height 3.18, wheelbase 5.4 and the treads are
// published figures. The rear overhang is that of the bare chassis and the
// front one is what is left of the length. 'front' is from the rear axle.
const wb=5.4,back=3.22,front=10.955-back,halfWidth=2.49/2,bodyHeight=3.18;
// Steering wheel turns from the middle to either lock: two and a half, the
// owner's choice (published advice differs, and the ratio is not published).
const wheelLock=900;
// Nominal unloaded 275/70 R22.5 radius, shared by motion and rendering.
const tyreRadius=.275*.70+22.5*.0254/2;
const shiftLength=40;
// Gearbox M10S5, rear axle 3.909 and the 290 PS / 2,000 rpm C6AC engine of the
// Super Aero City in Hyundai's bare chassis sheet (2012). That Seobu's bus has
// this set is an assumption: the sheet lists others within a few per cent, and
// one with a 4.875 axle. Engine rpm per m/s of road speed, by gear.
const ratedRpm=2000,axleRatio=3.909;
const boxRatio=Object.freeze({'1':6.571,'2':4.436,'3':2.631,R:6.240});
const gearRpm=Object.freeze(Object.fromEntries(Object.entries(boxRatio).map(([g,k])=>[g,k*axleRatio*60/(2*PI*tyreRadius)])));
// Engine speed of the courses without a clutch: that of the wheels, and the
// idle below it. The blend between the two is an assumption.
const roadRpm=(g,v)=>(750**4+((gearRpm[g==='D'?'2':g]||0)*Math.abs(v))**4)**.25;
// Training assumptions. These are not Seobu telemetry or measured sensor positions.
const model=Object.freeze({
  // First and third end at the rated engine speed: 14.0 and 35.1 km/h. Second
  // would at 20.8; it stops short of the 20 km/h limit, since a key or the
  // on-screen pedal cannot hold a speed. Reverse is kept slow for the bays.
  gearCap:Object.freeze({'1':ratedRpm/gearRpm['1'],'2':5.4,D:5.4,'3':ratedRpm/gearRpm['3'],R:1.6}),
  // The pedal is on or off. Ordinary stops use a firm service brake; while a
  // sudden-stop alarm is waiting for the stop the same press is a full one.
  brake:4.3,panicBrake:6,
  frontHalfTread:.1375,rearHalfTread:.275,
  curveRadius:10,curveAngle:135,traceOffset:3.7,
  // The direction-change bay opens to the left of the entry lane (negative x).
  tLine:-9.6,parkingLine:5.6,lineHalfWidth:.10,
  rampEnd:11.3
});
const curveRearRadius=Math.sqrt(model.curveRadius**2-model.traceOffset**2);
// Advisory only. Project the visible tyre width across the axle, at wheel steer.
function treadAtRisk(p,i,x,y){
 const half=i<2?model.frontHalfTread:model.rearHalfTread;
 const a=p.a+(i<2?wheelSteer(p.turn,i===0?-1:1):0);
 const dx=sin(a)*half,dy=cos(a)*half;
 return !contains(x-dx,y+dy,0)||!contains(x+dx,y-dy,0);
}
const speedOverLimit=v=>Math.abs(v)*3.6>20+1e-9;
// Annex 2 of the Enforcement Rule: on a round red light a vehicle may turn
// right after stopping just before the stop line. Only a separate right-turn
// light forbids it, and annex 23 gives this junction four-colour heads. The
// 3 m that count as "just before" are an assumed value.
const redStopReach=3;
// Forward travel in metres that counts as having set off. Less is a twitch of
// the bus: it neither stops the 20 and 30 s counts nor settles the indicator
// check. An assumption; the annex only says "set off".
const startTravel=1;
// How far past the finish line the bumper may stop, in metres. An assumption,
// the same as in the mock exam, where the road ends there.
const finishReach=2.5;
function redPenalty(red,penalty,right=false,stopped=false){
 // One observed crossing. The simulator has no separate stop-signal sensor.
 if(red&&!(right&&stopped))penalty(5,right?'적색 우회전 · 일시정지 불이행':'신호 위반');
}
function tConfirmed(ws){
 return ws.slice(2).some(([x,y])=>Math.abs(y)<=2.48&&Math.abs(x-model.tLine)<=model.lineHalfWidth+1e-9);
}
// Annex 23 of the Enforcement Rule: the front and rear wheels touch the
// confirmation line at the same time. A tyre touches the line when any part
// of its width is on it. The front tyre is 27.5 cm wide and the rear pair
// 55 cm, so on the 20 cm line the wheel centre may be up to 23.75 cm and
// 37.5 cm from the middle of the line. Returns for the right front and right
// rear wheel how far the tyre is from touching: 0 on the line, negative
// short of it, positive past it, NaN outside the bay's length.
function parkingReach(ws){
 return [ws[1],ws[3]].map(([x,y],i)=>{
   const d=y-model.parkingLine,reach=model.lineHalfWidth+(i?model.rearHalfTread:model.frontHalfTread);
   return Math.abs(x)>7.5?NaN:Math.abs(d)<=reach+1e-9?0:d-Math.sign(d)*reach;
 });
}
function parkingConfirmed(ws){return parkingReach(ws).every(d=>d===0)}
function parkingEntry(c,y,motion){
 if(!c.entered&&y>2.5&&motion!==0){c.entered=true;c.forwardEntry=motion>0}
}
function parkingHint(c,ws){
 if(c.hit)return '확인 완료 · 좌우를 살피고 전진 출차하세요.';
 if(c.entered&&ws){
   const say=d=>d===0?'닿음':isNaN(d)?'주차칸 밖':Math.max(.01,Math.abs(d)).toFixed(2)+(d<0?'m 못 미침':'m 지남');
   const [f,r]=parkingReach(ws);
   return '흰 선 · 오른쪽 앞바퀴 '+say(f)+' · 뒷바퀴 '+say(r)+' · 둘이 동시에 닿으면 확인됩니다.';
 }
 if(c.entered)return '차체를 평행하게 맞춰 오른쪽 앞뒤 바퀴를 흰 선에 동시에 대세요.';
 return '오른쪽 주차칸을 지나 정지 후 R · 오른쪽으로 감으며 후진하세요.';
}
const frontTrack=2.01/2,rearTrack=1.86/2;
// The maker quotes the minimum turning radius at the outside of the front
// bumper (10.8 m, low-floor specification sheet; none is published for the
// high-floor bus, so the same figure is assumed). The rear axle centre then
// turns on 6.29 m, with the inner front wheel at 45.6 degrees.
const outerRadius=10.8,turnRadius=Math.sqrt(outerRadius**2-front**2)-halfWidth,maxSteer=Math.atan(wb/turnRadius);
let idx,course,bus,gear,light,clock,score,run,events,moved,done,phaseFrom=0,showTrail=true,traces,lastTrace;
const compactMap = matchMedia('(max-width: 940px), (max-height: 580px) and (orientation: landscape)');
let courseOverview = false;
// A screen this large shows the map beside the cab view instead of in its
// place. sideMap is true while that map panel is on screen.
const splitScreen = matchMedia('(min-width: 1100px) and (min-height: 581px)');
let driverView = false, sideMap = false;
let zoom=1,road,dirty=true,practice,auto,held={},returning,grip=null,hideTime,phase;
const timed=()=>[3,4,5,9].includes(idx),gears=()=>exam?.auto?['D','N','R']:exam||idx===clutchCourse?['1','2','3','N','R']:idx===8?['1','2','3','N']:['1','D','N','R'];
// Signed curvature of the rear axle midpoint. Positive is right.
const curvatureOf=turn=>Math.tan(turn*maxSteer)/wb;
function wheelSteer(turn,side){
 const k=curvatureOf(turn);
 return Math.atan2(wb*k,1-side*frontTrack*k);
}
// Signed tyre travel about the same instantaneous turn centre as step().
// Angle order follows wheels(): FL, FR, RL, RR. In the forward/up plane
// the tread at ground level moves backward relative to the axle.
// Only commit accepted movement. Geometry previews also use step().
function rollWheels(p,d){
 const k=curvatureOf(p.turn),angle=-d/tyreRadius;
 const frontSide=frontTrack*k,rearSide=rearTrack*k;
 p.roll=[
   p.roll[0]+angle*Math.hypot(1+frontSide,wb*k),
   p.roll[1]+angle*Math.hypot(1-frontSide,wb*k),
   p.roll[2]+angle*(1+rearSide),
   p.roll[3]+angle*(1-rearSide)
 ];
}
function step(p,d,turn){
 const k=curvatureOf(turn);
 if(Math.abs(k)<1e-7){p.x+=d*cos(p.a);p.y+=d*sin(p.a)}
 else{let a=p.a+d*k;p.x+=(sin(a)-sin(p.a))/k;p.y+=(cos(p.a)-cos(a))/k;p.a=a}
}
function local(p,x,y=0){return [p.x+x*cos(p.a)-y*sin(p.a),p.y+x*sin(p.a)+y*cos(p.a)]}
function wheels(p){return [local(p,wb,-frontTrack),local(p,wb,frontTrack),local(p,0,-rearTrack),local(p,0,rearTrack)]}
// Split a tight quarter-turn around a short reverse correction. Distances
// refer to the rear axle. The three signed heading changes total 90 degrees.
function correctedTurn(sign,first,reverse){
 return [[first,sign],[-reverse,-sign],[turnRadius*PI/2-first-reverse,sign]];
}
// Mirror the same correction at both corners. Solve the reverse arc
// for the desired lateral offset at the next straight.
const zGap=.30,zStart=front-2.35+zGap,zFirst=2.35,zOff=.8;
const zAngle=zFirst/turnRadius;
const zCorrected=Math.asin(sin(zAngle)+(turnRadius-zStart+zOff)/(2*turnRadius));
const zReverse=(zCorrected-zAngle)*turnRadius;
const zEnd=turnRadius-zOff-2*turnRadius*(cos(zAngle)-cos(zCorrected));
function bendHint({x,y,a},reverse){
 const second=y< -9,sign=second?1:-1;
 const angle=sign*(a+(second?PI/2:0));
 const left=second?'우':'좌',opposite=second?'좌':'우';
 // Project the bumper midpoint onto the direction of approach. The mark
 // is the inner edge of the yellow line, the same boundary as in the demo.
 const remaining=(second?19.7+y:-x)-zStart+front*(1-cos(angle));
 if(!second&&angle>1.49)return '중앙 복귀 · 우회전까지 '+(19.7+y-zStart).toFixed(1)+'m';
 if(angle>1.49)return '중앙 복귀 후 도착선까지 직진하세요.';
 if(Math.abs(angle)<.15&&remaining>1e-7){
   if(remaining>3)return left+'회전까지 '+remaining.toFixed(1)+'m · '+opposite+'측 미러 확대 → 물받이와 노란선 간격 확인';
   if(remaining>1)return left+'회전까지 '+remaining.toFixed(1)+'m · 볼록거울로 앞범퍼 확인';
   return '서행 · '+left+'회전 지점까지 '+Math.ceil(remaining*100-1e-6)+'cm (시범 기준 선 30cm 전)';
 }
 if(Math.abs(angle)<.015&&!reverse)return left+'측 끝까지 감으세요 · '+(remaining<-.05?'기준점 '+Math.round(-100*remaining)+'cm 지남':'선 30cm 앞 기준');
 if(angle<zAngle-.01&&!reverse)return left+'측 끝까지 감고 '+opposite+'측 물받이와 앞바퀴를 보세요.';
 // The cue in the glass is where the demonstration ends its reverse.
 if(angle<zCorrected-.01)return reverse?opposite+'측 끝까지 감고 후진 · 볼록거울의 '+(second?'와이퍼가':'번호판이')+' 노란선에 닿으면 정지':'시범 보정 지점 · 정지 후 '+opposite+'측으로 감고 후진';
 return reverse?'정지 후 전진 기어로 바꾸세요.':left+'측 끝까지 감고 전진 · 안쪽 뒷바퀴 확인';
}
// Clutch practice, the thirteenth entry of the course list. It has its own
// drivetrain; the other courses have no clutch and keep their simpler model.
// The gears and the engine's rated speed are from the chassis sheet above. The
// rest is an assumption: no idle speed, clutch travel or idle torque of the
// test bus was found. At this idle the bus creeps at about 5.3, 7.8 and 13.2
// km/h in the first three gears.
const clutchCourse=12;
const clutchModel=Object.freeze({
 idle:750,stall:380,limit:ratedRpm+150,
 // Engine rpm per m/s of road speed with the clutch locked.
 ratio:gearRpm,
 // Acceleration of the bus at peak engine torque, m/s²: 110 kgf·m through the
 // gears at 90% for a bus of 11.6 t (both assumed).
 pull:Object.freeze(Object.fromEntries(Object.entries(boxRatio).map(([g,k])=>[g,4.5*k/boxRatio['1']]))),
 // Pedal travel, 1 at the floor: where the plate starts to drag and where
 // it is fully clamped. The drag grows with the square of the way between.
 biteFrom:.75,biteTo:.25,
 // Torque the clamped plate carries, as a share of peak engine torque, and
 // the slip in rpm over which its drag builds up.
 grip:1.6,soft:40,
 // rpm/s of the free engine at peak torque.
 spin:2600,
 // Torque the governor can add to hold the idle, and the drop in rpm that
 // calls up all of it. Weaker than this, second gear cannot pull away on the
 // idle; stronger, a half pressed brake never beats the engine.
 idleTorque:.48,droop:120,
 roll:.12,brake:4.3
});
// Engine torque as a share of its peak, less its own friction. An all-speed
// governor, as on a diesel bus: the pedal asks for an engine speed, and the
// engine gives what torque it has until it gets there. With the pedal up it
// holds the idle with part of that torque only.
function engineTorque(rpm,gas){
 const m=clutchModel,drag=.05+.05*rpm/m.limit;
 const full=rpm<1100?.75+.25*Math.max(0,rpm-600)/500:rpm<1400?1:rpm<ratedRpm?1-.06*(rpm-1400)/(ratedRpm-1400):Math.max(0,.94*(m.limit-rpm)/150);
 const wanted=m.idle+gas*(m.limit-150-m.idle);
 return clamp((wanted+15-rpm)/m.droop,0,1)*(m.idleTorque+(full-m.idleTorque)*Math.min(1,gas*4))-drag;
}
// One step of engine, clutch plate and bus. `c` holds the engine (rpm, on,
// stalls), `input` the pedals from 0 to 1 and `grade` the slope ahead, rise
// over run. Returns the distance travelled.
function clutchStep(c,b,g,input,grade,dt){
 const m=clutchModel,k=m.ratio[g]||0,dir=g==='R'?-1:1,pull=m.pull[g]||0;
 const hold=k?clamp((m.biteFrom-input.clutch)/(m.biteFrom-m.biteTo),0,1):0;
 // The plate is stiff: step well inside its response time.
 const n=Math.max(1,Math.ceil(dt/.002)),h=dt/n;
 let distance=0,through=0;
 for(let i=0;i<n;i++){
  // Torque passed from the engine to the wheels through the slipping plate.
  through=c.on?m.grip*hold*hold*Math.tanh((c.rpm-k*b.v*dir)/m.soft):0;
  if(c.on){
   c.rpm=Math.max(0,c.rpm+(engineTorque(c.rpm,input.gas)-through)*m.spin*h);
   if(c.rpm<m.stall){c.on=false;c.rpm=0;c.stalls++;through=0}
  }
  const push=dir*pull*through-9.81*grade;
  // A dead engine in gear holds the wheels like a brake.
  const rub=m.roll+m.brake*input.brake+(c.on?0:m.grip*hold*hold*pull);
  if(Math.abs(b.v)<1e-4&&Math.abs(push)<=rub)b.v=0;
  else{
   const s=b.v?Math.sign(b.v):Math.sign(push),next=b.v+(push-s*rub)*h;
   b.v=b.v&&next*b.v<0?0:next;
  }
  distance+=b.v*h;
 }
 c.hold=hold;c.load=through;
 // Lugging: the engine pulled below its idle by the plate.
 c.judder=c.on&&through>.05?clamp((m.idle-80-c.rpm)/250,0,1):0;
 return distance;
}
// Height of the hill along its road, from the first white stop marking:
// 12% up for 13 m, a 4 m crest and 8% down. The views draw the same profile.
const rampProfile=[[-1,0],[12,1.56],[16,1.56],[35.5,0]];
function rampHeight(x){
 for(let i=1;i<rampProfile.length;i++){
  const [a,za]=rampProfile[i-1],[b,zb]=rampProfile[i];
  if(x>=a&&x<=b)return za+(zb-za)*(x-a)/(b-a);
 }
 return 0;
}
// Markings of the clutch course along its road, at the front bumper: the
// stretch to creep through, the stop line, and the hill's stop zone, which
// is the one of the hill course.
const clutchLane=Object.freeze({creep:-34,creepEnd:-22,stop:-14,hill:-6});
let clutch={rpm:750,on:true,stalls:0,pedal:0,hold:0,load:0,judder:0};
// Travel of an analogue clutch trigger, set by the controller code each
// frame; null when the clutch is a key or a plain button.
let clutchAxis=null;
// The clutch course, or a mock exam taken in the manual box with a controller.
const clutchLive=()=>exam?exam.clutch:idx===clutchCourse;
function clutchFree(g){
 // The lever moves into a gear only with the plate free.
 if(g==='N'||clutch.pedal>=.85)return true;
 tell('클러치를 끝까지 밟고 변속하세요. 클러치는 컨트롤러 LT 또는 키보드 Z입니다.',true);return false;
}
function clutchStart(){
 if(!clutchLive()||clutch.on||done)return;
 if(gear!=='N'&&clutch.pedal<.85){tell('클러치를 끝까지 밟거나 중립에 두고 시동을 거세요.',true);return}
 clutch.on=true;clutch.rpm=clutchModel.stall+40;if(exam)exam.engine=true;dirty=true;
}
// A trigger is the pedal itself. A key or a plain button cannot be held
// part way, so the pedal comes up fast to the bite, slowly through it and
// fast again: enough to pull away, not to hold the bus on the hill.
function clutchDrive(b,dt,travel){
 const c=clutch,m=clutchModel;
 if(clutchAxis!==null)c.pedal=clutchAxis;
 else if(held.clutch)c.pedal=Math.min(1,c.pedal+5*dt);
 else c.pedal=Math.max(0,c.pedal-(c.pedal<=m.biteFrom&&c.pedal>m.biteTo?.35:5)*dt);
 // Both hills are the same ramp, from the first white stop marking.
 const hill=exam?exam.layout.marks.find(k=>k.kind==='hill'):{x:clutchLane.hill,y:0,a:0};
 const [rear,side]=examLocal(hill,b.x,b.y),ahead=wb*cos(b.a-hill.a);
 const grade=side>-5.25&&side<2.6?(rampHeight(rear+ahead)-rampHeight(rear))/wb:0;
 // A sudden stop is braked as hard as in the other box.
 const brake=travel('brake')*(exam?.alarm===1?model.panicBrake/m.brake:1),stalls=c.stalls;
 const distance=clutchStep(c,b,gear,{clutch:c.pedal,gas:travel('gas'),brake},grade,dt);
 if(c.stalls>stalls)(exam?examDeduct:deduct)(5,'시동 꺼짐');
 if(c.judder>0&&typeof padRumble==='function'){
  c.buzz=(c.buzz||0)-dt;
  if(c.buzz<=0){c.buzz=.12;if(!padRumble(140,.2+.7*c.judder)&&!auto)deviceBuzz(Math.round(30+60*c.judder))}
 }
 if(b.v)moved=true;
 return distance;
}
function scenario(j){
 const c={spawn:[-18,0,0],goal:[14,0,0],box:[-22,-5,17,5],cones:[],roadWidth:5.2};
 if(j===3){

  Object.assign(c,{spawn:[-19,zOff,0],goal:[15,-19.7,0],box:[-23,-23.4,18,4.5],cones:[[-6,-3.1],[-3.1,-6],[3.15,2.95],[3.1,-13.7],[6,-16.6],[-3.1,-22.75],[-12,3.1],[10,-22.8]],plan:[[19-zStart,0],...correctedTurn(-1,zFirst,zReverse),[19.7-zEnd-zStart,0],...correctedTurn(1,zFirst,zReverse),[15,0]]});
 }else if(j===4){
  const R=curveRearRadius,a=model.curveAngle*PI/180,arc=R*a,turn=Math.atan(wb/R)/maxSteer;
  const x=2*R*sin(a),y=-2*R*(1-cos(a));
  Object.assign(c,{spawn:[-16,0,0],goal:[x+13,y,0],box:[-20,y-5,x+18,5],
    plan:[[16,0],[arc,-turn],[arc,turn],[18,0]],roadWidth:4.2,exit:[x,y]})
 }else if(j===5){
  // Seobu course diagram: the entry lane runs straight to a dead end and
  // the bay opens on its left. Swing right at the end, reverse on left
  // lock into the bay, back straight onto the line and leave on right
  // lock: the sequence driving schools teach, with no correction on the
  // way in. Arc lengths refer to the rear axle. 'over' is how far past
  // square the bus stands in the bay. The 8 m arms and these distances
  // are training assumptions, not measurements.
  const quarter=turnRadius*PI/2,swingAt=-2.41,swing=1.99,over=-.084,forward=2.33,spawn=[-1.08,16,-PI/2];
  const plan=[[spawn[1]-swingAt,0],[swing,1],[swing-quarter-turnRadius*over,-1]];
  const p={x:spawn[0],y:spawn[1],a:spawn[2]};
  for(const [d,t] of plan)step(p,d,t);
  plan.push([(model.tLine-p.x)/cos(p.a),0],[forward,0],[quarter-turnRadius*over,1],[8,0]);
  Object.assign(c,{spawn,goal:[0,13,PI/2],swingAt,box:[-14.5,-12.5,6,20.5],cones:[[-3.4,-11.4],[3.4,-11.4],[-11.4,-3.4],[-11.4,3.4]],plan})
 }else if(j===6){
  c.spawn=[-23,0,0];c.goal=[[16,0,0],[0,-16,-PI/2],[0,16,PI/2]][phase];c.box=[-27,-20,20,20]
 }else if(j===9){
  // Back in on half right lock, a turn and a quarter of the wheel, then full left.
  const k=.5,r=wb/Math.tan(k*maxSteer),ang=Math.acos(1-4.62/(r+turnRadius)),from=(r+turnRadius)*sin(ang)-4.9;
  Object.assign(c,{plan:[[18+from,0],[-r*ang,k],[-turnRadius*ang,-1],[turnRadius*ang,-1],[r*ang,k],[18,0]],spawn:[-18,0,0],goal:[21,0,0],reverseAt:from,box:[-22,-6,25,10],cones:[[-8.15,6.1],[8.15,6.1]]})
 }else if(j===8){c.spawn=[-23,0,0];c.goal=[52,0,0];c.box=[-27,-6,55,6]}
 else if(j===clutchCourse){c.spawn=[-50,0,0];c.box=[-54,-5,17,5]}
 return c;
}
function start(j,series=false,keep=false,nextPhase=0){
 if(series)return examBrief();
 busAudio.clear();
 if(exam)leaveExam();
 drawer(false);if(typeof padMenu!=='undefined')padMenu(false);
 if(!keep){score=100;events=[];phaseFrom=nextPhase}
 phase=nextPhase;run=series;idx=j;course=scenario(idx);
 let [x,y,a]=course.spawn;bus={x,y,a,v:0,turn:0,roll:[0,0,0,0]};
 clock=0;gear=idx===8?'2':idx===clutchCourse?'N':'D';clutch={rpm:750,on:true,stalls:0,pedal:0,hold:0,load:0,judder:0};light='';moved=done=returning=false;auto=null;zoom=1;courseOverview=false;updateCameraButton();
 practice={edge:false,over:false,stopped:0,alarm:-9,trigger:-5+Math.random()*6,stage:0,limit:120,hit:false,startScore:score,log:events.length,red:true,peak:0,result:[null,null,null,null],mark:0};
 traces=[[],[],[],[]];lastTrace=null;clearKeys();id('toast').style.display='none';clearTimeout(hideTime);id('deduction').hidden=true;clearTimeout(deductionTimeout);
 $('h1').textContent=courses[idx][0];id('badge').textContent=num(idx);id('hint').textContent=idx===8?shiftHint(practice,shiftPosition()):idx===3?bendHint(bus,false):idx===6?['직진','좌회전','우회전'][phase]+' ('+(phase+1)+'/3) · 적색 신호에 정지하세요.':courses[idx][2];
 drawGearButtons();
 menu();drawButtons();dirty=true;if(typeof makeRoad==='function')makeRoad();updateHud();
}
function reset(){
 if(exam){examBrief();return}
 score=practice.startScore;events.length=practice.log;start(idx,run,true,phase)
}
function drawButtons(){
 id('demo').style.display=!exam&&course.plan?'flex':'none';
 id('demo').setAttribute('aria-label',auto?'시범 중지':'시범 주행');id('demo').innerHTML=auto?icon('stop')+'시범 중지':icon('play')+'시범 주행';
 id('trail').classList.toggle('on',showTrail);id('trail').setAttribute('aria-pressed',showTrail);
}
let deductionTimeout;
// `note` is shown but not spoken.
function showDeduction(reason,points,note=''){
 const notice=id('deduction');
 const message=reason+' −'+points+'점'+(note?' · '+note:'');
 notice.textContent=notice.hidden?message:notice.textContent+' · '+message;
 notice.hidden=false;clearTimeout(deductionTimeout);
 deductionTimeout=setTimeout(()=>notice.hidden=true,2600);
 busAudio.cue('penalty',reason+'. '+points+'점 감점입니다.');if(!padRumble(220,.9)&&!auto)deviceBuzz(220,1);
}
function tell(msg,warn=false,cue=''){
 let e=id('toast');e.textContent=msg;e.className=warn?'warn':'';e.style.display='block';clearTimeout(hideTime);
 hideTime=setTimeout(()=>e.style.display='none',2100);if(cue)busAudio.cue(cue,cue==='alarm'?'돌발! 돌발!':'확인되었습니다.');else if(warn)busAudio.cue('warn')
}
// Sudden-stop alert that works with the sound off: the screen edge flashes, a
// banner shows the action and the time left, and the control to press is ringed.
// Returns [stage 1..3, seconds allowed, seconds used] or null.
function alarmState(){
 if(done)return null;
 const e=exam,p=practice;
 if(e)return e.alarm>0&&e.alarm<4?[e.alarm,[0,2,3,0][e.alarm],e.alarmTime]:null;
 if(idx!==10||!p||!(p.stage>0&&p.stage<4))return null;
 return [p.stage,[0,2,3,0][p.stage],clock-(p.stage===1?p.alarm:p.stopAt)];
}
let alarmShown=0;
function updateAlarm(){
 const state=alarmState(),stage=state?state[0]:0,box=id('alarm');
 if(stage!==alarmShown){
  alarmShown=stage;box.hidden=!stage;box.dataset.stage=stage;
  id('brake').classList.toggle('need',stage===1);id('hazard').classList.toggle('need',stage>1);
  if(stage){
   setText('alarm-title',['','돌발! 정지','비상등 켜기','비상등 끄고 출발'][stage]);
   // Reaching the hazard step with the lights on means they were on before the alarm.
   setText('alarm-step',['','브레이크 · 2초 안에 완전히 정지',light==='hazard'?'미리 켜 둔 비상등은 인정되지 않습니다. 껐다가 다시 켜세요':'멈춘 채로 3초 안에 켜세요','비상등을 끈 다음 가속하세요'][stage]);
   if(!auto)try{if(navigator.vibrate)deviceBuzz(stage===1?[260,90,260,90,260]:[90],2);else switchTick()}catch{}
  }
 }
 if(stage)id('alarm-bar').style.transform='scaleX('+(state[1]?Math.max(0,Math.min(1,1-state[2]/state[1])):0)+')';
}
const laneNote='실제 시험은 실격';
function deduct(n,why,note){
 if(auto)return;
 events.push([idx,n,why]);score=Math.max(0,score-n);showDeduction(why,n,note);
}
// The banner says what to do; a toast saying it again would lie over it.
function alarmCue(){id('toast').style.display='none';busAudio.cue('alarm','돌발! 돌발!');padRumble(500,1)}
// What to do about each deduction or disqualification, looked up by part of
// its name, first match first. These describe this simulator, not the official
// answer. The names themselves are spoken and have recorded clips.
const fixes=[
 ['검지선 접촉','속도를 줄이고 거울에서 뒷바퀴와 노란선 사이를 본 뒤, 간격이 없어지기 전에 멈춰 핸들을 고치세요.'],
 ['차로 이탈','차로 가운데에서 서행하고 회전할 때는 안쪽 뒷바퀴를 보세요. 실제 시험은 차로 이탈이 실격입니다.'],
 ['역주행','버스 전체가 중앙선을 넘기 전에 핸들을 풀어 자기 차로로 돌아오세요.'],
 ['전체 지정시간','머뭇거린 구간을 시간표에서 찾아 따로 연습하세요. 직선에서는 15km/h 안팎을 유지하세요.'],
 ['지정시간 2분','한 번에 넣으려 하지 말고, 틀어지면 바로 멈춰 한 번만 보정하세요.'],
 ['20km/h 초과','가속을 짧게 끊어 밟고 18km/h쯤에서 발을 떼세요.'],
 ['지정속도 초과','변속 구간 밖에서는 가속을 짧게 끊어 밟고 18km/h쯤에서 발을 떼세요.'],
 ['미출발','안내가 나오면 좌측 지시등을 켜고 바로 1m 넘게 움직이세요.'],
 ['출발 지연','코스가 열리면 좌측 지시등을 켜고 20초 안에 1m 넘게 움직이세요.'],
 ['지시등 미소등','차로에 들어가면 바로 좌측 지시등을 끄세요.'],
 ['종료 시 우측','종료선에 닿기 전에 우측 지시등을 켜고, 완전히 설 때까지 켜 두세요.'],
 ['회전 방향지시등','정지선을 넘기 전에 도는 쪽 지시등을 켜세요.'],
 ['좌측 지시등 미점등','움직이기 전에 좌측 지시등부터 켜세요.'],
 ['정지선 앞','앞범퍼가 선을 넘기 전, 선 앞 1m 안에서 완전히 멈추세요.'],
 ['경사로 50cm','브레이크를 놓으면서 바로 가속하세요. 클러치를 쓰면 반클러치를 먼저 잡으세요.'],
 ['3초 정지','빗금 구간에 앞범퍼를 넣고 정지 시간이 3초가 될 때까지 브레이크를 밟으세요.'],
 ['경사면 이탈','경사로에서는 브레이크를 먼저 밟고, 가속과 함께 놓으세요.'],
 ['경사로 정지 후','정지 확인이 나오면 30초 안에 정상을 넘으세요.'],
 ['일시정지 불이행','적색이면 우회전이라도 정지선 앞 3m 안에서 완전히 멈췄다가 가세요.'],
 ['신호 위반','적색이면 정지선 앞에서 기다렸다가 신호가 바뀐 뒤 들어가세요.'],
 ['교차로 안','정지선을 넘었으면 멈추지 말고 교차로를 빠져나가세요.'],
 ['2초 안에 정지','테두리가 붉어지면 다른 조작을 멈추고 브레이크를 끝까지 밟으세요.'],
 ['비상등을 켜기 전에','완전히 멈춘 채로 비상등을 먼저 켜세요.'],
 ['3초 안에 비상등','브레이크를 밟으면서 비상등을 함께 누르면 늦지 않습니다.'],
 ['비상등을 끄지','비상등을 끈 다음 브레이크를 놓으세요.'],
 ['돌발','정지, 비상등 켜기, 비상등 끄기, 출발 순서를 끝까지 하세요.'],
 ['차고 확인선','후진으로 차고 안쪽 흰 선에 뒷바퀴가 닿을 때까지 들어가세요.'],
 ['방향전환 과제','왼쪽 차고에 후진으로 들어갔다가 전진으로 나오세요.'],
 ['평행주차 전진','주차칸을 지나 멈춘 뒤 R을 넣고 후진으로 들어가세요.'],
 ['주차 확인선','주차칸에 후진으로 들어가 오른쪽 앞뒤 바퀴를 흰 선에 함께 올리세요.'],
 ['평행주차','주차칸에 후진으로 들어가 오른쪽 앞뒤 바퀴를 흰 선에 함께 올리세요.'],
 ['2→3단','앞범퍼가 시작선을 지난 뒤 2단에서 3단으로 올리세요.'],
 ['3→2단','20km/h를 넘기면 바로 가속을 떼고 종료선 전에 2단으로 내리세요.'],
 ['20km/h 미달','3단으로 올린 뒤 계기판이 20km/h를 넘을 때까지 가속을 유지하세요.'],
 ['시동 꺼짐','1단으로 출발하고, 클러치를 쓰면 멈추기 전에 클러치부터 끝까지 밟으세요.'],
 ['4,000 RPM','중립에서는 가속을 밟지 마세요.'],
 ['안전띠','시작 창에서 안전띠 착용을 켜고 시작하세요.'],
 ['지정 경로','과제를 마칠 때까지 지도의 화살표를 따라가세요.'],
 ['점수 미달','가장 크게 감점된 구간부터 따로 연습하세요.']
];
const fixFor=why=>fixes.find(([part])=>why.includes(part))?.[1]||'';
const fixLine=why=>{const tip=fixFor(why);return tip?'<small class="fix">'+tip+'</small>':''};
// The bus ran past the finish: no result and no score, only another try.
function overrun(){
 done=true;bus.v=0;clearKeys();updateHud();busAudio.cue('warn');
 show('종료선을 지나쳤습니다','<p>앞범퍼가 종료선을 '+finishReach+'m 넘게 지나쳐 이번 주행은 점수로 남기지 않습니다. 종료선이 보이면 일찍 속도를 줄여 선에 맞춰 멈추세요.</p><p><small>'+finishReach+'m는 연습용으로 정한 거리입니다.</small></p>',[['다시 연습',reset]]);
}
function finish(){
 done=true;bus.v=0;clearKeys();updateHud();busAudio.cue('pass',auto?'시범 주행을 마쳤습니다.':'연습을 마쳤습니다. '+score+'점입니다.');
 const more=idx===6&&phase<2,final=run&&idx===11,example=!!auto;
 // The junction is one course of three drives: its score counts when all three
 // were driven in a row, not when only the last one was.
 const whole=!more&&phaseFrom===0,counted=!example&&whole&&idx!==clutchCourse;
 if(counted)keepBest(idx,score);
 const list=events.slice(final?0:practice.log);
 let html=example?'<p>시범 주행이 끝났습니다. 같은 코스를 직접 운전해 보세요. 정지한 상태에서 핸들을 감고 푸는 시점을 연습할 수 있습니다.</p>':'<h3>'+score+'점 <small>연습 점수 · '+clockText(clock)+(timed()?' / 2:00':'')+(counted?' · 최고 '+best[idx]+'점':'')+'</small></h3>'+(list.length?list.map(([j,n,why])=>'<div>'+courses[j][0]+' · '+why+' <strong>−'+n+'점</strong>'+fixLine(why)+'</div>').join(''):'<p>감점 없이 통과했습니다.</p>')+'<p><small>시뮬레이터의 간이 판정입니다. 실제 시험의 실격 여부와 합격을 판단할 수 없습니다.'+(idx===6&&!more&&!whole?' 신호 교차로의 점수는 직진부터 세 가지를 이어서 하면 남습니다.':'')+'</small></p>';
 if(idx===clutchCourse&&!example)html=clutchReport()+html;
 const actions=example?[['직접 연습',reset]]:idx===clutchCourse?[['출발 코스로',()=>start(0)],['다시 연습',reset]]:[['다시 연습',reset],[more?['좌회전 연습','우회전 연습'][phase]:idx===11?'처음부터':'다음 코스',()=>more?start(idx,run,true,phase+1):start((idx+1)%12,run,run&&!final)]];
 // The last button is the main one, for the A button of a controller too.
 if(list.length&&actions.length===2&&idx!==clutchCourse)actions.reverse();
 show(example?'시범 주행 완료':final?'전체 코스 완료':courses[idx][0]+' 완료',html,actions)
}
modal.addEventListener('close',()=>{if(done&&!exam&&!modal.open)reset()});
function drawGearButtons(){
 const panel=$('.gears');
 panel.replaceChildren(...gears().map(g=>{
   const button=document.createElement('button');
   button.textContent=g;press(button,()=>setGear(g));
   return button;
 }));
}
// The painted lines and the driving cue use the same front-bumper midpoint.
// Use a continuous projection here, not the exam route's sampled cursor.
function shiftPosition(){
 const bumper=local(bus,front);
 const x=exam?examLocal(exam.section.shiftLine,...bumper)[0]:bumper[0];
 return Math.abs(x)<1e-8?0:Math.abs(x-shiftLength)<1e-8?shiftLength:x;
}
const insideShift=x=>x>=0&&x<shiftLength;
const speedDisplay=kmh=>kmh<20?Math.min(19,Math.round(kmh)):
 kmh>20+1e-9&&kmh<20.5?'20+':Math.round(kmh);
function recordShift(c,from,to){
 if(c.closed||!insideShift(shiftPosition()))return;
 if(from!=='N')c.lastGear=from;
 if(to==='N')return;
 if(c.lastGear==='2'&&to==='3'){c.up=true;c.down=false}
 if(c.up&&c.lastGear==='3'&&to==='2')c.down=true;
 c.lastGear=to;
}
function shiftFailure(c){
 // Annex 24 no. 1 ga(5) and na(2) leave vehicles with an automatic gearbox out
 // of the gear change item, so the automatic loses no points here.
 if(exam?.auto)return '';
 const missing=[];
 if(!c.up)missing.push('2→3단 누락');
 else if(!c.down)missing.push('3→2단 누락');
 if(!c.speed)missing.push('20km/h 미달 (최고 '+(Math.floor((c.peak||0)*10)/10).toFixed(1)+')');
 return missing.join(' · ');
}
function checkShift(c,x,penalty){
 if(c.closed)return;
 if(insideShift(x)){
  c.peak=Math.max(c.peak||0,bus.v*3.6);
  if(c.peak>=20)c.speed=true;
 }else if(x>=shiftLength){
  c.closed=true;
  if(gear!=='2')c.down=false;
  const reason=shiftFailure(c);
  if(reason)penalty(10,reason);
  if(exam?.auto&&!c.speed)examNote('20km/h 미달 (최고 '+(Math.floor((c.peak||0)*10)/10).toFixed(1)+') · 자동은 감점 없음');
 }
}
function shiftHint(c,x){
 if(exam?.auto){
  if(x<0)return '시작선까지 '+(-x).toFixed(1)+'m · 구간 안에서 20km/h를 넘겨 보세요 (자동은 감점 없음)';
  if(c.closed||x>=shiftLength)return (c.speed?'속도 통과':'구간 종료')+' · 20km/h 이하로 주행';
  return (!c.speed?'20km/h 도달까지 가속':bus.v*3.6>20?'20km/h 도달 · 종료선 전에 감속':'조건 충족 · 그대로 통과하세요')+' · 남은 '+(shiftLength-x).toFixed(1)+'m';
 }
 if(x<0)return '시작선까지 '+(-x).toFixed(1)+'m · 2단 유지';
 if(c.closed||x>=shiftLength)return (shiftFailure(c)?'구간 종료':'변속 통과')+' · 20km/h 이하로 주행';
 const left=' · 남은 '+(shiftLength-x).toFixed(1)+'m';
 if(!c.up&&gear!=='2'&&!(gear==='N'&&c.lastGear==='2'))return '먼저 2단으로 맞추세요'+left;
 if(!c.up)return '지금 2단 → 3단으로 변속'+left;
 if(!c.speed)return (gear==='3'?'20km/h 도달까지 가속':'3단으로 다시 가속하세요')+left;
 if(c.down&&gear!=='2')return '종료선 전 2단으로 복귀하세요'+left;
 if(!c.down)return (gear==='3'||gear==='N'&&c.lastGear==='3'?'20km/h 도달 · 가속 떼고 2단':'3단 → 2단으로 변속')+left;
 if(bus.v*3.6>20)return '변속 완료 · 20km/h 이하로 감속'+left;
 return '조건 충족 · 2단으로 통과하세요'+left;
}
function setGear(g){
 if(exam){examGear(g);return}
 if(auto||!gears().includes(g)||gear===g)return;
 if(idx===clutchCourse){
  if(!clutchFree(g))return;
  if(g==='R'&&bus.v>.05){tell('완전히 멈춘 다음 후진 기어를 넣으세요.');return}
  gear=g;dirty=true;return;
 }
 const forward=g!=='N'&&g!=='R'&&gear!=='N'&&gear!=='R';
 if(idx!==8&&!forward&&Math.abs(bus.v)>.01){tell('완전히 멈춘 다음 기어를 바꾸세요.');return}
 const previous=gear;gear=g;dirty=true;
 if(idx===8){recordShift(practice,previous,g);hint(shiftHint(practice,shiftPosition()))}
}
function signal(k){if(auto)return;light=light===k?'':k;dirty=true}
function hint(msg){if(auto&&!msg.startsWith('시범'))return;setText('hint',msg)}
// The four drills of the clutch course, in the order of the road: pull
// away, creep on the clutch alone, stop, and start on the hill. A drill
// counts when it is done without a stall; `mark` is the stall count at its
// start. Only a stall (5) and rolling back half a metre on the hill (10)
// cost points, as in the test.
const clutchDrills=['출발','서행','정지','경사로'];
function clutchJudge(p,fx,x,still,dt){
 const c=clutch,lane=clutchLane,clean=()=>c.stalls===p.mark;
 const next=(i,ok)=>{p.result[i]=ok;p.stage=i+1;p.mark=c.stalls;if(ok)tell(clutchDrills[i]+' 확인',false,'confirm')};
 if(p.stage===0&&fx>=lane.creep)next(0,clean());
 if(p.stage===1){
  if(held.gas)p.gasUsed=true;if(held.brake)p.brakeUsed=true;
  if(fx>=lane.creepEnd)next(1,clean()&&!p.gasUsed&&!p.brakeUsed);
 }
 if(p.stage===2){
  const d=lane.stop-fx;
  if(still&&d>=0&&d<=1&&c.on)next(2,clean());
  else if(d<0)next(2,false);
 }
 if(p.stage===3){
  const end=lane.hill+model.rampEnd;
  if(fx>=lane.hill&&fx<=end&&!p.held){
   p.stopped=still?p.stopped+dt:0;
   if(p.stopped>=3){p.held=true;p.at=x;p.mark=c.stalls;tell('정지 확인 · 밀리지 않게 출발하세요.',false,'confirm')}
  }
  if(p.held&&!p.rolled&&p.at-x>=.5-1e-9){p.rolled=true;deduct(10,'경사로 50cm 이상 밀림')}
  if(fx>end)next(3,!!p.held&&!p.rolled&&clean());
 }
 hint(clutchHint(p,fx,x,still));
}
function clutchHint(p,fx,x,still){
 const c=clutch,m=clutchModel,lane=clutchLane;
 if(!c.on)return '시동 꺼짐 · 클러치를 끝까지 밟고 시동을 거세요 (A 버튼 · Enter)';
 // On the brake with the plate engaged the governor pushes against it.
 if(!still&&held.brake&&gear!=='N'&&c.pedal<m.biteFrom)return '엔진이 밀고 있어 브레이크가 약합니다 · 클러치를 끝까지 밟으세요';
 // Pulling away from rest: the same steps wherever the bus stands.
 const away=then=>gear==='N'?(c.pedal<.85?'클러치를 끝까지 밟으세요 (LT · Z)':'1단을 넣으세요 (RB · 1)')
  :c.pedal>=m.biteFrom?'클러치를 천천히 떼세요 · 회전수가 떨어지기 시작하면 반클러치'
  :c.pedal>m.biteTo?'반클러치 · '+then:still?'브레이크를 놓으세요':'클러치를 다 뗐습니다 · 그대로 진행하세요';
 if(p.stage===3&&fx>=lane.hill){
  if(!p.held)return still?'브레이크로 정지 유지 · '+p.stopped.toFixed(1)+' / 3초':'빗금 구간 안에서 정지 · 클러치를 밟고 브레이크';
  return away('브레이크를 놓고 가속을 조금 밟으며 마저 떼세요')+' · 밀림 '+Math.max(0,p.at-x).toFixed(2)+'m';
 }
 if(still)return away('차가 움직일 때까지 그대로 유지');
 if(p.stage===0)return c.pedal>m.biteTo?'움직입니다 · 클러치를 마저 천천히 떼세요':'가속 없이 그대로 서행 구간으로 들어가세요';
 if(p.stage===1)return p.gasUsed||p.brakeUsed?'페달을 밟았습니다 · 이 구간은 클러치만으로 지나갑니다':'클러치만으로 서행 · 가속과 브레이크 없이 '+Math.max(0,lane.creepEnd-fx).toFixed(1)+'m';
 if(p.stage===2)return '정지선까지 '+Math.max(0,lane.stop-fx).toFixed(2)+'m · 클러치를 먼저 끝까지 밟고 브레이크';
 if(p.stage===3)return '경사로 빗금 구간에서 정지 · 클러치를 밟고 브레이크';
 return '내리막 · 기어를 넣은 채 도착선까지 직진하세요';
}
function clutchReport(){
 return '<p>'+['출발','클러치만으로 서행','시동을 꺼뜨리지 않고 정지','경사로 출발'].map((n,i)=>(practice.result[i]?'✓ ':'✗ ')+n).join('<br>')+'</p><p>시동 꺼짐 '+clutch.stalls+'회</p>';
}
// 도로교통법 시행규칙 별표 24 제1호 가목 (11)
function gradeFinishSignal(penalize){
 if(light!=='right')penalize(5,'종료 시 우측 방향지시등 미점등');
}
function judge(dt){
 const p=practice,{x,y,v,a}=bus,[fx,fy]=local(bus,front),still=Math.abs(v)<.012,ws=wheels(bus);
 const edge=ws.findIndex(([u,w])=>!onRoad(u,w));
 // Only the four narrow courses have a detection line. Anywhere else a wheel
 // off the road is leaving the lane, which ends the real test.
 if(edge>=0&&!p.edge){
  if(timed())deduct(5,(edge%2?'오른쪽 ':'왼쪽 ')+(edge<2?'앞':'뒷')+'바퀴 검지선 접촉');
  else deduct(5,'차로 이탈',laneNote);
  p.edge=true;
 }
 if(edge<0)p.edge=false;
 if(timed()&&clock>p.limit){p.limit+=120;deduct(5,'지정시간 2분 초과')}
 const pos=idx===8?shiftPosition():-1;
 const over=!insideShift(pos)&&speedOverLimit(v);
 if(over&&!p.over)deduct(1,'20km/h 초과');p.over=over;
 if(idx===0){
  if(!p.stage&&!p.late&&clock>20){p.late=true;deduct(5,'출발 지연')}
  if(!p.stage&&x-course.spawn[0]>=startTravel){if(light!=='left')deduct(5,'출발 시 좌측 지시등 미점등');p.stage=1}
  if(x>-11){hint(light==='left'?'진입했습니다. 좌측 지시등을 끄세요.':'그대로 직진해 도착선을 통과하세요.');if(light==='left')p.leftOn=true}
 }else if([1,7].includes(idx)){
  const d=-fx;
  if(still&&d>=0&&d<=1&&!p.hit){p.hit=true;tell('정지 위치 확인 · '+d.toFixed(2)+'m',false,'confirm')}
  if(d<0&&!p.hit){p.hit=true;deduct(5,'정지선 앞 일시정지 미이행')}
  hint(p.hit?'좌우를 확인하고 직진하세요.':'정지선까지 '+Math.max(0,d).toFixed(2)+'m · 선 앞 1m 이내에 정지하세요.')
 }else if(idx===clutchCourse){clutchJudge(p,fx,x,still,dt)
 }else if(idx===2){
  if(fx>=-6&&fx<=model.rampEnd-6&&!p.stage){
   p.stopped=still?p.stopped+dt:0;hint('브레이크로 정지 유지 · '+p.stopped.toFixed(1)+' / 3초')
   if(p.stopped>=3){p.stage=1;p.at=x;tell('정지 확인 · 가속해 출발하세요.',false,'confirm')}
  }
  if(p.stage===1&&fx<=model.rampEnd-6){hint('브레이크를 풀며 가속하세요. 후방 밀림 '+Math.max(0,p.at-x).toFixed(2)+'m');if(p.at-x>=.5-1e-9){p.stage=2;deduct(10,'경사로 50cm 이상 밀림')}}
  if(fx>model.rampEnd-6){if(!p.stage){p.stage=2;deduct(10,'연습 과제 · 3초 정지 누락')}hint('내리막을 천천히 통과하세요.')}
 }else if(idx===3){

  hint(bendHint(bus,gear==='R'))
 }else if(idx===4){
  const [ex,ey]=course.exit;
  if(x<0&&y>-.1)hint('첫 곡선까지 '+(-x).toFixed(1)+'m · 왼쪽 조향 준비');
  else if(y>ey/2)hint('좌회전 · 오른쪽 앞바퀴와 왼쪽 뒷바퀴의 여유를 보세요.');
  else if(x<ex||a<-.05)hint('반대쪽으로 조향 · 왼쪽 앞바퀴와 오른쪽 뒷바퀴를 확인하세요.');
  else hint('뒷바퀴가 빠져나오는지 확인하며 핸들을 푸세요.');
 }else if(idx===5){
  if(v<0||gear==='R')p.aligned=true;
  if(v<0&&tConfirmed(ws)&&!p.hit){p.hit=true;tell('차고 확인선 접촉',false,'confirm')}
  if(p.hit)hint(x< -8.5?'전진으로 바꿔 차고를 빠져나오세요.':'오른쪽으로 감아 들어온 길로 나가세요.')
  else if(p.aligned)hint(x> -2.6?'왼쪽으로 끝까지 감고 후진 · 좁으면 전진으로 한 번 보정하세요.':'차고 진입 · 흰 선까지 '+Math.max(0,x-model.tLine).toFixed(1)+'m')
  else if(y<course.swingAt)hint('오른쪽으로 끝까지 감아 비스듬히 세우고 정지 · R을 넣으세요.')
  else hint('우측 조향 지점까지 '+(y-course.swingAt).toFixed(1)+'m · 왼쪽에 붙여 서행하세요.')
  if(y<6&&!p.entered){p.entered=true;dirty=true}
 }else if(idx===6){
  let red=clock%21<6;
  if(red!==p.red)dirty=true;p.red=red;
  const turn=['직진','좌회전','우회전'][phase];
  if(!p.stage&&red&&still&&fx<=-9&&fx>=-9-redStopReach)p.redStop=true;
  if(!p.stage&&fx> -9){
   redPenalty(red,deduct,phase===2,p.redStop);
   if(phase&&light!==['','left','right'][phase])deduct(5,'회전 방향지시등 미점등');
   p.stage=1;
  }
  if(p.stage&&still&&Math.hypot(x,y)<8){p.stopped+=dt;if(p.stopped>=20&&!p.delay){p.delay=true;deduct(5,'교차로 안 20초 정차')}}else p.stopped=0;
  let tip=phase===0?'직진하세요.':(phase===1?'좌측':'우측')+' 지시등을 켜세요.';
  if(!p.stage&&red)tip=phase===2?p.redStop?'정지 확인 · 우측 지시등을 켜고 우회전하세요.':'적색 신호 · 정지선 앞에 멈춘 뒤 우회전하세요.':'적색 신호 · 정지선 앞 대기';
  else if(phase&&p.stage){
   // A turn and a half of the wheel carries the bus round the 6 m kerb onto
   // the middle of the side road, also when it starts half a metre late. On
   // full lock the bus turns too tightly for the corner and a wheel leaves
   // the lane.
   const around=wb/Math.tan(540/wheelLock*maxSteer);
   if(x< -around-.13)tip='회전까지 '+(-around-x).toFixed(1)+'m · 서행하세요.';
   else tip=Math.abs(a)<1.49?(phase===1?'왼쪽':'오른쪽')+'으로 한 바퀴 반 감으세요 · 끝까지 감으면 차로를 벗어납니다.':'중앙으로 풀고 직진하세요.'
  }
  hint(turn+' ('+(phase+1)+'/3) · '+tip)
 }else if(idx===8){
  checkShift(p,pos,deduct);
  hint(shiftHint(p,pos));
 }else if(idx===9){
  parkingEntry(p,y,v);
  if(!p.hit&&p.entered&&parkingConfirmed(ws)){p.hit=true;tell('앞뒤 확인선 접촉 · 전진 출차',false,'confirm')}
  hint(!p.entered&&x<course.reverseAt-.15&&v>=0?'시범 후진 시작점까지 '+(course.reverseAt-x).toFixed(1)+'m · 오른쪽 주차칸 확인':parkingHint(p,ws))
 }else if(idx===10){
  if(!p.stage&&x>=p.trigger){p.stage=1;p.alarm=clock;p.stale=light==='hazard';alarmCue()}
  // Hazard lights left on from before the alarm are not a response to it;
  // switched on after it, they count whether the bus has stopped yet or not.
  if(light!=='hazard')p.stale=false;
  const fail=why=>{if(!p.failed){p.failed=true;deduct(10,'돌발 · '+why)}};
  if(p.stage===1){hint('돌발! 즉시 브레이크를 밟으세요.');if(clock-p.alarm>2)fail('2초 안에 정지하지 못함');if(still){p.stage=2;p.stopAt=clock}}
  if(p.stage===2){hint('정지 상태에서 비상등을 켜세요.');if(!still)fail('비상등을 켜기 전에 출발');else if(clock-p.stopAt>3)fail('정지 후 3초 안에 비상등을 켜지 않음');if(light==='hazard'&&!p.stale&&still)p.stage=3}
  if(p.stage===3){hint('비상등을 끈 다음 출발하세요.');if(light!=='hazard')p.stage=4;else if(!still)fail('비상등을 끄지 않고 출발')}
  if(p.stage===4)hint('직진해 도착선을 통과하세요.')
 }
 const [gx,gy,ga]=course.goal,d=(x-gx)*cos(ga)+(y-gy)*sin(ga),side=(y-gy)*cos(ga)-(x-gx)*sin(ga);
 if(idx===11){
  // Use the bumper for the signal check in both modes. A rolling finish is incomplete.
  if(fx>=gx-.6&&Math.abs(fy)<1.8){
   if(!p.finishChecked){p.finishChecked=true;gradeFinishSignal(deduct)}
   hint('오른쪽에 붙여 완전히 정차하세요.');
   if(still&&fx<=gx+finishReach){finish();return}
  }
  if(fx>gx+finishReach)overrun();
  return;
 }
 if(d>=0&&Math.abs(side)<course.roadWidth/2&&cos(a-ga)>.8&&v>0&&(idx!==5||p.entered)){
  if(idx===0&&light==='left')deduct(5,'좌측 지시등 미소등');
  if(idx===5&&!p.hit)deduct(5,'차고 확인선 미접촉');
  if(idx===9&&(!p.hit||p.forwardEntry))deduct(10,p.forwardEntry?'평행주차 전진 진입':'후진 주차 확인선 미접촉');
  if(idx===10&&!p.failed&&p.stage!==4)deduct(10,'돌발 과제 미완료');
  finish()
 }
}
// Integrate only until the target speed is reached, then cruise or hold.
// Using the final velocity for the entire step made stopping distance vary
// with the display refresh rate.
function approachSpeed(b,target,rate,dt){
 const from=b.v,delta=target-from;
 const duration=Math.min(dt,Math.abs(delta)/rate);
 b.v=Math.abs(delta)<=rate*dt?target:from+Math.sign(delta)*rate*dt;
 return (from+b.v)*.5*duration+b.v*(dt-duration);
}

// A demo leg has a fixed path length, with acceleration, optional cruise
// and braking. Short legs have a triangular speed profile. No instant
// changes of speed at reversals or when slowing down for the guard cue.
function demoMotion(b,plan,n){
 const [d,turn]=plan[n],reverse=d<0,limit=reverse?1.55:2.4;
 let length=Math.abs(d);
 if(n===plan.length-1&&!turn&&!reverse){
   // The plan extends beyond the goal for route generation. Stop at the line.
   const [gx,gy,ga]=course.goal;
   const gap=((gx-b.x)*cos(ga)+(gy-b.y)*sin(ga))/cos(b.a-ga);
   if(gap>0)length=Math.min(length,gap);
 }
 const accel=reverse?1.65:1.55,brake=2.2,phases=[];
 function leg(m,start,cap,end){
   const peak=Math.min(cap,Math.sqrt((2*accel*brake*m+brake*start**2+accel*end**2)/(accel+brake)));
   const up=(peak-start)/accel,down=(peak-end)/brake;
   const cruise=(m-(peak+start)*up/2-(peak+end)*down/2)/peak;
   if(up>0)phases.push([up,start,accel]);
   if(cruise>0)phases.push([cruise,peak,0]);
   if(down>0)phases.push([down,peak,-brake]);
 }
 if(idx===3&&(n===1||n===5)){
   leg(length-.45,0,limit,.26);leg(.45,.26,.26,0);
 }else if(idx===3&&(n===2||n===6)){
   leg(.36,0,.26,.26);leg(length-.36,.26,limit,0);
 }else leg(length,0,limit,0);
 return {length,phases,time:0};
}
function driveDemo(b,dt){
 const seg=course.plan[auto.n];
 gear=seg[0]<0?'R':'D';
 b.turn+=clamp(seg[1]-b.turn,-dt,dt);
 b.v=0;
 if(auto.wait>0){auto.wait-=dt;return 0}
 if(Math.abs(b.turn-seg[1])>1e-8)return 0;
 b.turn=seg[1];
 const motion=(auto.motion??=demoMotion(b,course.plan,auto.n));
 const dir=Math.sign(seg[0]);
 motion.time+=dt;
 let t=motion.time,pos=0;
 for(const [duration,speed,acc] of motion.phases){
   if(t<duration){
     pos+=t*(speed+acc*t/2);
     b.v=dir*(speed+acc*t);
     const delta=pos-auto.travel;
     auto.travel=pos;
     return dir*delta;
   }
   pos+=duration*(speed+acc*duration/2);
   t-=duration;
 }
 const delta=motion.length-auto.travel;
 auto.travel=0;auto.motion=null;auto.n++;auto.wait=.55;
 return dir*delta;
}
function drive(dt){
 const b=bus;
 let distance=0;
 if(auto){
  if(!course.plan[auto.n]){finish();return}
  distance=driveDemo(b,dt);
 }else{
  if(returning){b.turn-=clamp(b.turn,-dt*1.5,dt*1.5);if(!b.turn){returning=false;if(touchReturn)steerFeedback("center");touchReturn=false}}
  const dir=(held.right?1:0)-(held.left?1:0);
  if(dir){b.turn=clamp(b.turn+dir*dt*.78,-1,1);returning=false}
  let slope=exam?examSlope():idx===2&&local(b,front)[0]>=-6&&local(b,front)[0]<=model.rampEnd-6;
  // A key or an on-screen pedal is all or nothing. A controller trigger
  // gives its travel from 0 to 1: that share of the braking force, or of the
  // gear's top speed. The braking starts from that of a lifted pedal, so the
  // lightest touch already slows the bus more.
  const travel=k=>held[k]===true?1:+held[k]||0;
  if(clutchLive())distance=clutchDrive(b,dt,travel);
  else if(held.brake)distance=approachSpeed(b,0,(exam?exam.alarm===1:idx===10&&practice.stage===1)?model.panicBrake:.69+(model.brake-.69)*travel('brake'),dt);
  else if(held.gas&&gear!=='N'&&(!exam||exam.engine)){
   // The automatic box takes its third gear where 20 km/h has to be passed.
   moved=true;const max=model.gearCap[exam?.auto&&gear==='D'&&exam.section.idx===8&&insideShift(shiftPosition())?'3':gear];
   const sgn=gear==='R'?-1:1,want=max*travel('gas');
   const rate=sgn*max<b.v?1.65:gear==='1' ? .87 : 1.55;
   // Eased off below the present speed: roll down to it like a lifted pedal.
   distance=approachSpeed(b,sgn*want,want<max&&sgn*b.v>want&&sgn*b.v<=max?.69:rate,dt);
  }else if(slope&&moved)distance=approachSpeed(b,-1.5,.8,dt);
  else distance=approachSpeed(b,0,.69,dt);
 }
 if(!exam&&(moved||idx===0))clock+=dt;
 const prev={...b};step(b,distance,b.turn);
 if(!exam&&!auto&&distance&&wheels(b).some(([x,y])=>!nearRoad(x,y))){
  Object.assign(b,prev,{v:0});distance=0;if(!practice.blocked)tell('경계에 닿았습니다. 반대로 이동하거나 다시 시작하세요.',true);practice.blocked=true
 }else if(distance){practice.blocked=false;rollWheels(b,distance)}
 if(distance||!lastTrace){
  if(!lastTrace||Math.hypot(lastTrace.x-b.x,lastTrace.y-b.y)>.14){
   wheels(b).forEach((w,i)=>{traces[i].push(w);if(traces[i].length>240)traces[i].shift()});lastTrace={...b}
  }
 }
 if(exam)examTick(dt,distance);else if(moved||idx===0||idx===clutchCourse)judge(dt);
 if(auto&&!done){
  const segment=course.plan[auto.n];
  if(segment){
   const [d,t]=segment,angle=Math.abs(t*wheelLock),rotation=Math.round(angle/3.6)/100;
   const steering=t?(t<0?'왼쪽 ':'오른쪽 ')+rotation+'바퀴':'중앙 정렬';
   const action=Math.abs(b.turn-t)>.002?'정지 후 조향':d<0?'후진':'전진';
   if(idx===3&&(auto.n===1||auto.n===5)&&!auto.travel)
     hint('시범 · 선 30cm 앞 정지 · '+steering);
   else if(idx===3&&[1,2,5,6].includes(auto.n))
     hint('시범 · '+(auto.n===2?'볼록거울의 번호판과':auto.n===6?'볼록거울의 와이퍼와':(auto.n<4?'오른쪽':'왼쪽')+' 물받이와')+' 선 확인 · '+action+' · '+steering);
   else hint('시범 '+(auto.n+1)+'/'+course.plan.length+' · '+action+' · '+steering)
  }
 }
}
function timeText(sec){return [Math.floor(sec/60),Math.floor(sec%60)].map(n=>String(n).padStart(2,'0')).join(':')}
// Times on the screen: 0:35. Times in a sentence: 1분 12초.
function clockText(sec){sec=Math.max(0,Math.floor(sec));return Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')}
function durationText(sec){sec=Math.max(0,Math.round(sec));const m=Math.floor(sec/60);return (m?m+'분 ':'')+(sec%60||!m?sec%60+'초':'')}
// Every clock counts up and has its limit beside it: 0:35 / 2:00. One that
// counted down beside one that counted up read as two different things, and the
// time used is what the results and the records show. How the test centre tells
// the time could not be seen in the videos, so this form is our own.
// Orange from 30 s before the limit, red and the excess after it.
const timeState=(used,limit)=>!limit?'none':used>limit?'over':limit-used<=30?'soon':'';
function timeParts(used,limit){
 const over=limit?Math.floor(used-limit):0;
 return [clockText(used),limit?' / '+clockText(Math.ceil(limit)):'',over>0?' +'+clockText(over):''];
}
// Writes only when the text changes, about once a second, bar included.
function showTime(el,used,limit,label=''){
 const [now,cap,over]=timeParts(used,limit),key=label+now+cap+over;
 if(el.dataset.key===key)return;
 el.dataset.key=key;el.dataset.state=timeState(used,limit);
 el.style.setProperty('--used',limit?Math.min(1,used/limit).toFixed(3):0);
 const part=(cls,text)=>{const e=document.createElement('span');e.className=cls;e.textContent=text;return e};
 el.replaceChildren(...[label&&part('name',label),part('now',now),cap&&part('cap',cap),over&&part('late',over)].filter(Boolean));
}
function setText(k,s){const e=id(k);if(e.textContent!==s)e.textContent=s}
function updateHud(){
 if(!exam)showTime(id('time'),clock,timed()?120:0);
 setText('score',String(score));setText('speed',String(speedDisplay(Math.abs(bus.v)*3.6)));
 let ang=Math.round(bus.turn*wheelLock);
 const foot=clutchLive(),drill=foot&&!exam;
 id('offset').hidden=idx!==8&&!drill&&!ang;id('offset').classList.toggle('angles',idx!==8&&!drill);$('.coach').classList.toggle('checks',idx===8||drill);
 if(id('clutch').hidden===foot)id('clutch').hidden=!foot;
 if(foot){
  const c=clutch,m=clutchModel;
  id('clutch').style.setProperty('--pedal',c.pedal.toFixed(3));
  id('clutch').dataset.state=!c.on?'off':c.judder>.15?'lug':c.pedal<m.biteFrom&&c.pedal>m.biteTo?'bite':'';
  setText('clutch-state',(!c.on?'시동 꺼짐':gear==='N'?'중립':c.pedal>=m.biteFrom?'끊김':c.pedal>m.biteTo?'반클러치':'연결')+' · '+Math.round(c.rpm/10)*10+'rpm');
 }
 if(drill){
  const r=practice.result;
  setText('offset',clutchDrills.map((n,i)=>(r[i]===null?'○':r[i]?'✓':'✗')+' '+n).join('　'));
 }else if(idx===8){
  const c=exam?exam.check:practice;
  setText('offset',exam?.auto?(c.speed?'✓':'○')+' 20km/h':(c.up?'✓':'○')+' 2→3단　'+(c.speed?'✓':'○')+' 20km/h　'+(c.down?'✓':'○')+' 3→2단');
 }else if(ang){
  const r=1/Math.abs(curvatureOf(bus.turn)),outer=Math.hypot(r+frontTrack,wb);
  const degrees=side=>Math.round(Math.abs(wheelSteer(bus.turn,side))*180/PI);
  setText('offset','앞바퀴 좌 '+degrees(-1)+'° 우 '+degrees(1)+'° · 외측 반경 '+outer.toFixed(1)+'m');
 }
 setText('angle',(ang>0?'+':'')+ang+'°');id('wheel').setAttribute('aria-valuenow',ang);
 $('#wheel svg').style.transform='rotate('+ang+'deg)';
 id('strip-knob').style.setProperty('--t',bus.turn);id('strip-knob').style.setProperty('--s',Math.sign(bus.turn));
 document.querySelectorAll('.gears button').forEach(el=>el.classList.toggle('active',gear===el.textContent));
 for(let k of ['left','right','hazard'])id(k).classList.toggle('lit',light===k);
 for(let k of ['gas','brake'])id(k).classList.toggle('held',!!held[k]);
 if(exam)examHud();
 updateAlarm();
 if(timed()&&!auto&&!done&&(!exam||exam.alarm===0||exam.alarm===4)){
  const ws=wheels(bus);
  const risk=ws.findIndex(([x,y],i)=>onRoad(x,y)&&treadAtRisk(bus,i,x,y));
  if(risk>=0&&ws.every(([x,y])=>onRoad(x,y))){
   const tip=id('hint').textContent;
   if(!tip.startsWith('폭 주의'))hint('폭 주의 · '+examWheelNames[risk]+' · '+tip);
  }
 }
}
function clearKeys(){touchReturn=false;held={};grip=null;swipeTarget=null}
function pause(note){if(exam&&done){examBrief();return}if(modal.open)return;show('일시정지 · '+(exam?exam.section.title:courses[idx][0]),'<p>'+(exam?'시험 '+timeParts(exam.total,exam.layout.limit).join('')+' 경과'+(exam.wait>=1?' · 신호대기 '+clockText(exam.wait)+' 제외':''):clockText(clock)+' 주행')+'</p>'+(typeof note==='string'?'<p>'+note+'</p>':''),[...padUsed()?[['화면 메뉴',()=>padMenu(true)]]:[],['다시 시작',reset],['계속하기',()=>{}]]);if(padUsed())$('.actions').children[1].className='quiet'}
// With a controller in use the pause dialog also leads to the page's own menu.
function padUsed(){return typeof pad!=='undefined'&&pad.awake.size>0}
function centerSteer(event){
 touchReturn=!!bus.turn&&(event?.pointerType==='touch'||grip?.touch);
 returning=true;grip=null;swipeTarget=null}
btn('pause',pause);btn('reset',reset);press(id('straight'),centerSteer);
btn('trail',()=>{showTrail=!showTrail;drawButtons();dirty=true});
btn('demo',()=>{const was=!!auto;reset();if(!was){auto={n:0,travel:0};showTrail=moved=true;drawButtons()}});
function updateCameraButton(){
 const button=id('center');
 const label=compactMap.matches&&courseOverview?'차량 따라가기':'전체 보기';
 button.title=label;
 button.setAttribute('aria-label',label);
 if(compactMap.matches)button.setAttribute('aria-pressed', String(courseOverview));
 else button.removeAttribute('aria-pressed');
}
function changeZoom(factor){
 courseOverview=false;
 zoom=clamp(zoom*factor,.68,2.8);
 updateCameraButton();dirty=true;
}
btn('plus',()=>changeZoom(1.25));
btn('minus',()=>changeZoom(1/1.25));
btn('center',()=>{
 courseOverview=compactMap.matches&&!courseOverview;
 zoom=1;updateCameraButton();dirty=true;
});
compactMap.addEventListener('change',()=>{courseOverview=false;updateCameraButton();dirty=true});
for(let k of ['left','right','hazard'])press(id(k),()=>signal(k));
for(let k of ['gas','brake']){
 let el=id(k);
 el.onpointerdown=e=>{e.preventDefault();if(auto){tell('시범 중지를 누르면 직접 운전할 수 있습니다.');return}el.setPointerCapture(e.pointerId);held[k]=true};
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=()=>held[k]=false;
}
const wheel=id('wheel'),wheelPad=id('wheel-pad');
let swipeTarget=null,touchReturn=false,lastPulse=-Infinity,lastCenter=-Infinity,ring;
// Two ways to steer by touch. 'swipe' adds each drag to the wheel with a gain
// that grows with finger speed. 'strip' is position control: the finger's
// place along the strip is the wheel angle, the middle is straight ahead and
// the two ends are full lock. See docs/steering-research.md.
// Assumed values, to be tuned on a real phone: the wheel follows the finger
// at no more than stripRate locks per second, the middle stripDetent pixels
// either side hold the wheel straight, and the last stripEnd pixels at each
// end are full lock, so neither needs an exact touch.
const stripRate=1.4,stripDetent=6,stripEnd=6;
let steerMode='strip';
function setSteerMode(mode,keep=true){
 steerMode=mode==='swipe'?'swipe':'strip';
 document.body.classList.toggle('strip-mode',steerMode==='strip');
 grip=null;swipeTarget=null;
 if(keep)try{localStorage.setItem('busLabSteer',steerMode)}catch{}
}
function stripTurn(x){
 const r=id('strip').getBoundingClientRect(),half=r.width/2,dx=x-r.left-half;
 return Math.abs(dx)<=stripDetent?0:Math.sign(dx)*clamp((Math.abs(dx)-stripDetent)/(half-stripDetent-stripEnd),0,1);
}
// iOS Safari has no Vibration API. Toggling a hidden switch control played a
// system tick on iOS 17.4 to 26.4. Later versions are reported to ignore
// scripted toggles, so this stays a best-effort extra beside the ring and sound.
let hapticSwitch;
function switchTick(){
 if(!navigator.maxTouchPoints)return;
 if(!hapticSwitch){
   hapticSwitch=document.createElement('label');
   hapticSwitch.setAttribute('aria-hidden','true');hapticSwitch.style.display='none';
   const input=document.createElement('input');
   input.type='checkbox';input.setAttribute('switch','');input.tabIndex=-1;
   hapticSwitch.append(input);document.head.append(hapticSwitch);
 }
 hapticSwitch.click();
}
// The phone or tablet's own motor. A new vibration replaces the one running,
// so a wheel tick (level 0) waits for a deduction (1) or an alarm (2) to end.
// 30 to 50ms for the wheel is an assumed value: 6 to 24ms was too short to
// notice on a tablet. The motor has one strength, so clutch judder is felt as
// longer or shorter pulses.
let deviceVibe=true,vibeUntil=0,vibeLevel=0;
try{deviceVibe=localStorage.getItem('busLabVibe')!=='0'}catch{}
function setDeviceVibe(on){
 deviceVibe=on;vibeUntil=0;if(!on)try{navigator.vibrate?.(0)}catch{}
 try{localStorage.setItem('busLabVibe',on?'1':'0')}catch{}
}
function deviceBuzz(pattern,level=0){
 const now=performance.now();
 if(!deviceVibe||!navigator.vibrate||now<vibeUntil&&level<vibeLevel)return false;
 vibeLevel=level;vibeUntil=now+[].concat(pattern).reduce((a,b)=>a+b,0);
 try{return navigator.vibrate(pattern)}catch{return false}
}
function steerFeedback(kind){
 const now=performance.now();
 if(kind==='step'&&now-lastPulse<85)return;
 if(kind==='center'&&now-lastCenter<100)return;
 if(kind==='center')lastCenter=now;
 lastPulse=now;
 const lock=kind==='lock';
 try{if(navigator.vibrate)deviceBuzz(lock?50:kind==='center'?40:30);else switchTick()}catch{}
 if(kind==='step')return;
 padRumble(lock?70:40,lock?.6:.3);
 // Keep feedback visible even if the platform has no vibration support.
 ring?.cancel();
 ring=wheel.animate?.([{boxShadow:'0 0 0 4px '+(lock?'#ffb332':'#20d6a6')},
   {boxShadow:'0 0 0 4px transparent'}],{duration:260,easing:'ease-out'});
 busAudio.cue(lock?'wheelLock':'wheelCenter');
}

function smoothSteering(dt){
 if(swipeTarget===null)return;
 const prev=bus.turn,remaining=swipeTarget-prev;
 if(steerMode==='strip'){
   // The wheel turns towards the finger at a limited rate, so a tap at an end
   // of the strip winds it to full lock and a tap in the middle unwinds it.
   const most=stripRate*dt;
   bus.turn=Math.abs(remaining)<=most?swipeTarget:prev+Math.sign(remaining)*most;
   if(bus.turn===swipeTarget&&!grip)swipeTarget=null;
 }else if(Math.abs(remaining)<.0006){
   bus.turn=swipeTarget;
   swipeTarget=null;
 }else{
   bus.turn+=remaining*(1-Math.exp(-dt/.032));
 }
 if(Math.abs(bus.turn)===1&&Math.abs(prev)<1)steerFeedback('lock');
 else if(prev&&prev*bus.turn<=0)steerFeedback('center');
 else if(Math.floor(Math.abs(prev)*wheelLock/180)!==Math.floor(Math.abs(bus.turn)*wheelLock/180))steerFeedback('step');
 if(bus.turn!==prev)dirty=true;
}

// Integral of a gain ramp. The first 18 CSS pixels after each direction
// change stay precise, even when a touch arrives as one large event.
function steeringTravel(px,speed){
 const ramp=Math.min(px,18);
 const fine=.19+.19*speed,full=.50+1.00*speed;
 return fine*px+(full-fine)*(ramp*ramp/36+Math.max(0,px-18));
}
function moveSwipe(x,time){
 const g=grip;
 let dx=x-g.lastX;
 if(!g.dragging){
   if(Math.abs(dx)<4)return;
   dx-=Math.sign(dx)*3;
   g.dragging=true;
 }
 if(!dx)return;
 const dt=Math.max(4,time-g.lastTime);
 const direction=Math.sign(dx);
 const velocity=clamp((Math.abs(x-g.lastX)/dt-.08)/.75,0,1);
 if(direction!==g.direction||dt>110){
   g.distance=0;g.speed=velocity;
 }else{
   g.speed+=(velocity-g.speed)*(1-Math.exp(-dt/28));
 }
 g.direction=direction;g.lastX=x;g.lastTime=time;
 const end=g.distance+Math.abs(dx);
 const delta=steeringTravel(end,g.speed)-steeringTravel(g.distance,g.speed);
 g.target=clamp(g.target+direction*delta/g.range,-1,1);
 swipeTarget=g.target;
 g.distance=Math.abs(g.target)===1?0:end;
}

function wheelPoint(e){
 const r=wheel.getBoundingClientRect();
 const x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
 return {angle:Math.atan2(y,x),centre:Math.hypot(x,y)<r.width*.16,width:r.width};
}
wheel.onpointerdown=e=>{
 if(auto||done||grip||steerMode==='strip')return;
 e.preventDefault();
 wheel.setPointerCapture(e.pointerId);
 returning=false;
 const point=wheelPoint(e);
 const touch=e.pointerType==='touch';
 if(!touch)swipeTarget=null;
 grip={id:e.pointerId,touch,point,lastX:e.clientX,lastTime:e.timeStamp,startY:e.clientY,
       target:swipeTarget??bus.turn,range:clamp(point.width*.62,68,90),dragging:false};
};
wheel.onpointermove=e=>{
 if(grip?.id!==e.pointerId)return;
 if(grip.touch){
   if(Math.abs(e.clientY-grip.startY)>8)grip.point.centre=false;
   moveSwipe(e.clientX,e.timeStamp);
   return;
 }
 const p=wheelPoint(e);
 if(!p.centre&&!grip.point.centre){
   const delta=p.angle-grip.point.angle;
   bus.turn=clamp(bus.turn+Math.atan2(sin(delta),cos(delta))/(wheelLock*PI/180),-1,1);
   dirty=true;
 }
 grip.point=p;
};
wheel.onpointerup=e=>{
 if(grip?.id!==e.pointerId)return;
 if(grip.touch)moveSwipe(e.clientX,e.timeStamp);
 if(grip.point.centre&&!grip.dragging&&(!grip.touch||Math.abs(e.clientY-grip.startY)<=8))centerSteer();
 grip=null;
};
wheel.onpointercancel=wheel.onlostpointercapture=e=>{
 if(grip?.id===e.pointerId){grip=null;swipeTarget=null}
};
// Strip steering: the whole pad around the wheel takes the touch and only the
// horizontal position counts.
wheelPad.onpointerdown=e=>{
 if(steerMode!=='strip'||auto||done||grip)return;
 e.preventDefault();
 wheelPad.setPointerCapture(e.pointerId);
 returning=false;
 grip={id:e.pointerId,strip:true,touch:e.pointerType==='touch'};
 swipeTarget=stripTurn(e.clientX);
};
wheelPad.onpointermove=e=>{
 if(grip?.strip&&grip.id===e.pointerId)swipeTarget=stripTurn(e.clientX);
};
wheelPad.onpointerup=e=>{
 if(!grip?.strip||grip.id!==e.pointerId)return;
 swipeTarget=stripTurn(e.clientX);grip=null;
};
wheelPad.onpointercancel=wheelPad.onlostpointercapture=e=>{
 if(grip?.strip&&grip.id===e.pointerId){grip=null;swipeTarget=null}
};
// A drag that starts within about 20 px of the screen edge is taken by iOS
// Safari as a history swipe unless the touch is cancelled here (iOS 13.4+).
wheelPad.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
{
 let mode=new URLSearchParams(location.search).get('steer');
 const chosen=mode==='strip'||mode==='swipe';
 if(!chosen)try{mode=localStorage.getItem('busLabSteer')}catch{}
 setSteerMode(mode,chosen);
}
const keys={ArrowUp:'gas',ArrowDown:'brake',Space:'brake',ArrowLeft:'left',ArrowRight:'right',KeyW:'gas',KeyS:'brake',KeyA:'left',KeyZ:'clutch',ShiftLeft:'clutch'};
// Shortcuts must work whatever the input language. With Korean input the D
// key arrives as 'ㅇ' (or as 'Process'), and only the physical code still says
// which key it was. Some tablet keyboards report no code at all, so the jamo
// typed and the legacy key code are the last resorts.
const jamoKey={ㅂ:'Q',ㅃ:'Q',ㅈ:'W',ㅉ:'W',ㄷ:'E',ㄸ:'E',ㄱ:'R',ㄲ:'R',ㅁ:'A',ㄴ:'S',ㅇ:'D',ㄹ:'F',ㅊ:'C',ㅍ:'V',ㅜ:'N',ㅡ:'M',ㅔ:'P',ㅖ:'P',ㅐ:'O',ㅒ:'O'};
const plainKey={' ':'Space',Spacebar:'Space',Up:'ArrowUp',Down:'ArrowDown',Left:'ArrowLeft',Right:'ArrowRight',
 UIKeyInputUpArrow:'ArrowUp',UIKeyInputDownArrow:'ArrowDown',UIKeyInputLeftArrow:'ArrowLeft',UIKeyInputRightArrow:'ArrowRight',
 ArrowUp:'ArrowUp',ArrowDown:'ArrowDown',ArrowLeft:'ArrowLeft',ArrowRight:'ArrowRight'};
const legacyKey={32:'Space',37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown'};
const hasCode=e=>!!e.code&&e.code!=='Unidentified';
// The letter or digit a key stands for. A Latin letter is taken as typed, so
// other Latin layouts keep the keys printed on them.
function keyLetter(e){
 const k=e.key||'',c=e.code||'',n=e.keyCode;
 if(/^[a-z0-9]$/i.test(k))return k.toUpperCase();
 if(/^Key[A-Z]$/.test(c))return c[3];
 if(/^(Digit|Numpad)\d$/.test(c))return c.slice(-1);
 if(jamoKey[k])return jamoKey[k];
 if(n>=65&&n<=90||n>=48&&n<=57)return String.fromCharCode(n);
 if(n>=96&&n<=105)return String(n-96);
 return '';
}
// The pedal or steering direction a key holds down. These stay on the
// physical key; without a code the key typed stands in for it.
function keyHold(e){
 if(hasCode(e))return keys[e.code];
 const letter=keyLetter(e);
 return keys[letter?'Key'+letter:plainKey[e.key]||legacyKey[e.keyCode]];
}
// Full screen for the whole page, so that the dialogs and the alarm stay on
// top of it. The window can lose focus for a moment while the browser changes
// over; that alone must not pause the drive.
let screenSwitch=0;
// On a phone held sideways full screen also puts away the page's own menus
// (.plain in style.css). An iPhone's browser has no full screen for a page, so
// there the menus are all that can go, and that choice is remembered.
const sideways=matchMedia('(max-height: 580px) and (orientation: landscape)'),pageFull=()=>!!document.fullscreenEnabled||onXbox;
let plain=false,plainTold=false;
function setPlain(on){
 plain=on;document.body.classList.toggle('plain',on);dirty=true;showFullscreen();
 if(!pageFull())try{localStorage.setItem('busLabPlain',on?'1':'0')}catch{}
}
function toggleFullscreen(){
 if(sideways.matches){
   const on=!plain;setPlain(on);
   if(!pageFull()){
     if(on&&!plainTold&&!navigator.standalone){plainTold=true;tell('메뉴를 숨겼습니다 · 주소창까지 없애려면 공유 → 홈 화면에 추가',true)}
     return;
   }
   if(on===!!document.fullscreenElement)return;
 }
 if(!pageFull())return;
 if(!document.documentElement.requestFullscreen){tell('이 브라우저는 전체 화면을 지원하지 않습니다.',true);return}
 screenSwitch=performance.now()+1500;
 (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen({navigationUI:'hide'}))
  .catch(()=>{screenSwitch=0;if(plain&&sideways.matches)return;tell(navigator.userActivation?.isActive===false?onXbox?'전체 화면은 커서로 눌러야 켜집니다 · 메뉴 버튼(☰)을 길게 누르세요.':'컨트롤러로는 전체 화면을 켜지 못했습니다 · O 키나 마우스를 쓰세요.':'이 브라우저에서 전체 화면을 켜지 못했습니다.',true)});
}
function showFullscreen(){
 const on=!!document.fullscreenElement||plain&&sideways.matches,b=id('fullscreen'),name=on?'전체 화면 끄기':'전체 화면';
 b.innerHTML=icon(on?'shrink':'expand');b.title=name+' (O)';b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',on);
 b.hidden=!pageFull()&&!sideways.matches;
}
// The console always gets the button. Windows gets it too when the browser says
// there is no mouse, which is how the owner's Xbox seems to have lost it.
id('fullscreen').classList.toggle('keep',onXbox||/Windows NT/.test(navigator.userAgent));
btn('fullscreen',toggleFullscreen);
document.addEventListener('fullscreenchange',()=>{screenSwitch=performance.now()+1500;setPlain(!!document.fullscreenElement)});
btn('plain-off',toggleFullscreen);btn('plain-pause',()=>pause());
sideways.addEventListener('change',showFullscreen);
// Narrower than the screen: the browser has already kept the page off the cutout.
const boxed=()=>document.documentElement.classList.toggle('boxed',sideways.matches&&innerWidth<Math.max(screen.width,screen.height)-20);
addEventListener('resize',boxed);boxed();
{let kept=false;try{kept=!pageFull()&&localStorage.getItem('busLabPlain')==='1'}catch{}setPlain(kept)}
window.onkeydown=e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||modal.open)return;
 if(document.body.classList.contains('open')){if(e.key==='Escape')drawer(false);return}
 const hold=keyHold(e);
 if(hold){
   e.preventDefault();
   if(hold==='left'||hold==='right'){swipeTarget=null;grip=null}
   held[hold]=true;return;
 }
 if(e.repeat)return;
 // Some keyboards report only the modifier location, without a physical code.
 if(e.code==='ShiftRight'||(e.key==='Shift'&&e.location===2&&!hasCode(e))){
   centerSteer();return;
 }
 if(e.key==='Enter'&&clutchLive()&&!clutch.on){e.preventDefault();clutchStart();return}
 if(e.key==='Enter'&&exam&&!done&&!exam.engine){e.preventDefault();engineStart();return}
 const k=keyLetter(e);
 if(k==='V')id('view-toggle').click();
 if(k==='O')toggleFullscreen();
 if(k==='P')pause();if(k==='C')centerSteer();if(gears().includes(k))setGear(k);
 if(['Q','F','E'].includes(k))signal({Q:'left',F:'right',E:'hazard'}[k])
};
window.onkeyup=e=>{delete held[keyHold(e)]};window.onblur=()=>{clearKeys();if((moved||idx===0)&&!done&&performance.now()>screenSwitch)pause()};
document.onvisibilitychange=()=>{if(document.hidden&&(moved||idx===0)&&!done)pause()};
// A back swipe from the screen edge cannot always be cancelled from the page:
// Chrome on iOS runs its own recogniser for touches that start within 20pt of
// the edge. The layout keeps the steering area clear of that zone, and a spare
// history entry absorbs a swipe that happens anyway: going back during a drive
// lands on this same page, which pauses instead of unloading. At any other
// time back leaves as usual. The entry is added on an input event because
// browsers skip history entries made without one.
function guardBack(){try{if(history.state?.busLab!=='drive')history.pushState({busLab:'drive'},'')}catch{}}
addEventListener('pointerdown',guardBack,true);addEventListener('keydown',guardBack,true);
addEventListener('popstate',()=>{
 if(history.state?.busLab==='drive')return;
 if(!moved||done||auto||modal.open){history.back();return}
 guardBack();clearKeys();
 pause('뒤로 가기 동작이 들어와 멈췄습니다. 나가려면 이 창에서 한 번 더 뒤로 가세요.');
});
$('.dash').oncontextmenu=e=>e.preventDefault();
