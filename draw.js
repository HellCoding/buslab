"use strict";
const canvas=id('map'),ctx=canvas.getContext('2d'),bg=document.createElement('canvas'),art=bg.getContext('2d'),mask=document.createElement('canvas').getContext('2d');
const plan=id('plan-map'),planCtx=plan.getContext('2d');
let g=art,W,H,pixel,cam,prng=1,trees,curve,planW=0,planH=0;
function rand(){prng=prng*16807%2147483647;return prng/2147483647}
function poly(pts,r){
 let p=new Path2D(),n=pts.length;
 p.moveTo((pts[0][0]+pts[n-1][0])/2,(pts[0][1]+pts[n-1][1])/2);
 pts.forEach(([x,y],i)=>p.arcTo(x,y,...pts[(i+1)%n],Array.isArray(r)?r[i]:r));p.closePath();return p
}
function makeRoad(){
 road=new Path2D();curve=false;
 if(idx===3)road=poly([[-65,-2.35],[-2.35,-2.35],[-2.35,-22.05],[65,-22.05],[65,-17.35],[2.35,-17.35],[2.35,2.35],[-65,2.35]],1.5);
 else if(idx===5)road=poly([[-2.6,60],[-2.6,2.6],[-10.6,2.6],[-10.6,-2.6],[-2.6,-2.6],[-2.6,-10.6],[2.6,-10.6],[2.6,60]],1.5);
 else if(idx===6)road=poly([[-60,-2.6],[-2.6,-2.6],[-2.6,-60],[2.6,-60],[2.6,-2.6],[60,-2.6],[60,2.6],[2.6,2.6],[2.6,60],[-2.6,60],[-2.6,2.6],[-60,2.6]],6);
 else if(idx===9)road=poly([[-60,-2.6],[60,-2.6],[60,2.5],[7.5,2.5],[7.5,6],[-7.5,6],[-7.5,2.5],[-60,2.5]],.12);
 else if(idx===4){
  curve=true;road.moveTo(-60,0);let p={x:-16,y:0,a:0};
  for(const [d,t] of course.plan){let n=Math.ceil(d/.13);for(let i=0;i<n;i++){step(p,d/n,t);road.lineTo(...local(p,model.traceOffset))}}
  road.lineTo(75,course.exit[1])
 }else road.rect(-100,-2.6,210,5.2);
 mask.lineJoin='round';dirty=true;
 // Fixed seed keeps landmarks stable during zoom and follow.
 prng=105+idx;trees=[];
 for(let i=0;i<1850;i++){
  let x=rand()*160-74,y=rand()*136-77,r=rand()*1.6+1;
  if(contains(x,y,r+1.25)||trees.some(t=>(x-t[0])**2+(y-t[1])**2<(r+t[2]+2)**2))continue;
  trees.push([x,y,r,rand()]);
  if(rand()<.65){let xx=x+r*1.25,yy=y+r*.67;if(!contains(xx,yy,r+1))trees.push([xx,yy,r*.74,rand()])}
 }
}
function contains(x,y,pad){
 if(exam)return examContains(x,y,pad);
 if(!curve&&mask.isPointInPath(road,x,y))return true;
 if(!curve&&pad===0)return false;
 mask.lineWidth=(curve?course.roadWidth:0)+2*pad;return mask.isPointInStroke(road,x,y)
}
function onRoad(x,y){return contains(x,y,exam?0:.015)}
function nearRoad(x,y){return contains(x,y,.68)}
function rect(x,y,w,h,color,r=0){
 g.fillStyle=color;if(r){g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}else g.fillRect(x,y,w,h)
}
function dot(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,PI*2);g.fill()}
function stroke(path,c,w,dash=[]){g.strokeStyle=c;g.lineWidth=w;g.setLineDash(dash);g.stroke(path);g.setLineDash([])}
function line(pts,c,w,dash=[]){let p=new Path2D();pts.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));stroke(p,c,w,dash)}
function at(x,y,a,fn){g.save();g.translate(x,y);g.rotate(a);fn();g.restore()}
function label(x,y,txt,c='#243942',size=13){
 at(x,y,-cam.rot,()=>{
  g.scale(1/cam.s,1/cam.s);g.font='bold '+size+'px Arial,sans-serif';g.textAlign='center';g.textBaseline='middle';
  let w=g.measureText(txt).width+23;rect(-w/2,-13,w,26,c,8);g.fillStyle='#fff';g.fillText(txt,0,1)
 })
}
function tree(x,y,r,k){
 at(x,y,k*.8,()=>{
  g.scale(r,r);
  dot(.31,.24,1.05,'#37563827');dot(.19,.16,1,'#324d322c');
  const colors=k<.34?['#44875d','#5da16c','#75b578','#91c988']:k>.7?['#518b53','#73a953','#8ac069','#abd77a']:['#3e835a','#539b62','#6bb370','#8ac681'];
  dot(0,0,.96,colors[0]);
  for(let i=0;i<7;i++){let a=i*PI*2/7;dot(cos(a)*.58,sin(a)*.58,.44,colors[0])}
  for(let i=0;i<7;i++){let a=i*PI*2/7;dot(-.09+cos(a)*.57,-.1+sin(a)*.57,.426,colors[1])}
  dot(-.2,-.19,.7,colors[2]);dot(.27,-.43,.34,colors[2]);dot(-.51,.18,.31,colors[2]);dot(-.56,-.37,.29,colors[3]);dot(-.18,-.64,.21,colors[3]);dot(.02,-.28,.13,colors[3])
 })
}
function cone(x,y){
 at(x,y,0,()=>{
  rect(-.25,-.25,.73,.71,'#32432c4d',.1);rect(-.37,-.37,.74,.74,'#ab4a21',.13);rect(-.36,-.4,.69,.69,'#ff813e',.11);
  dot(0,0,.28,'#d64b10');dot(-.02,-.05,.225,'white');dot(-.04,-.1,.154,'#fb651c');dot(-.06,-.12,.076,'#ffb671')
 })
}
function arrow(x,y,a=0){
 at(x,y,a,()=>{
  g.beginPath();g.moveTo(1.32,0);for(let pt of [[.27,-.7],[.27,-.22],[-1.22,-.22],[-1.22,.22],[.27,.22],[.27,.7]])g.lineTo(...pt);g.closePath();
  // The dark rim keeps the arrow readable on pale concrete.
  g.lineJoin='round';g.lineWidth=.1;g.strokeStyle='#353c41b0';g.stroke();g.fillStyle='#f6f7efdc';g.fill()
 })
}
function crossing(x){
 rect(x,-2.45,.3,4.9,'#fff');for(let y=-2.3;y<=2.2;y+=.82)rect(x+2.3,y,idx===1?4:2,.5,'#f6f7f2')
}
function shiftSign(x,y,minimum){
 // Ground preview of the two roadside signs, both 10 m before the corresponding gate.
 at(x,y,0,()=>{
  dot(0,0,.68,minimum?'#1765b8':'#ba3026');
  if(!minimum)dot(0,0,.55,'#fff');
  g.rotate(PI/2);g.font='bold .62px sans-serif';g.textAlign='center';g.textBaseline='middle';
  g.fillStyle=minimum?'#fff':'#172334';g.fillText('20',0,0);
  if(minimum)rect(-.37,.33,.74,.055,'white');
 });
}
function roadArt(groundOnly=false){
 if(exam){drawExamRoad(groundOnly);return}
 const groundLabel=groundOnly?()=>{}:label;
 g.lineJoin='round';g.lineCap='butt';
 // Task courses are concrete with the yellow line, detection line and kerb
 // of the test site (courseEdge); the other courses keep the asphalt road.
 const sensed=[3,4,5,9].includes(idx),surface=sensed?courseConcrete:'#606b75';
 const edge=sensed?[[1.9,'#4f6a4b38'],...courseEdge.map(([reach,c])=>[2*reach,c])]
  :[[2.06,'#57735438'],[1.77,'#829286'],[1.59,'#d6d9d2'],[1.59,'#a3ada6',[1.15,1.15]],[1.25,'#eff0e8'],[1.03,'#454f56'],[.85,'#68727b'],[.31,'#ffd260']];
 for(let [w,c,d] of edge)stroke(road,c,w+(curve?course.roadWidth:0),d);
 if(curve)stroke(road,surface,course.roadWidth-.032);
 else{g.fillStyle=surface;g.fill(road)}
 if(idx===3){
  arrow(-6.4,0);arrow(0,-9.85,-PI/2);arrow(7.1,-19.7)
 }else if(idx===4){arrow(-3,0);const [x,y]=course.exit;
  const mid={x:0,y:0,a:0};step(mid,...course.plan[1]);arrow(...local(mid,model.traceOffset),mid.a);arrow(x+5,y)}
 else if(idx===1)crossing(0);
 else if(idx===2||idx===clutchCourse){
  if(idx===clutchCourse){
   const lane=clutchLane;
   rect(lane.creep,-2.5,lane.creepEnd-lane.creep,5,'#32d29944');
   for(const x of [lane.creep,lane.creepEnd])rect(x-.14,-2.5,.28,5,'#fff');
   rect(lane.stop,-2.48,.3,4.96,'white');
   groundLabel((lane.creep+lane.creepEnd)/2,-4.2,'클러치만으로 서행');groundLabel(lane.stop,-4.2,'정지선');arrow(-28,0);
  }
  rect(-6,-2.5,model.rampEnd,5,'#ffdd692f');rect(-6,-2.5,.3,5,'white');rect(5,-2.5,.3,5,'white');
  for(let x=-5;x<4.5;x+=1.1)line([[x,-2.32],[x+.9,2.32]],'#fff3bc66',.21);groundLabel(-.5,-4.2,'3초 정지')
 }else if(idx===7){
  rect(0,-2.48,.3,4.96,'white');
  for(let y=-70;y<70;y+=.35)rect(2.3,y,2.3,.14,'#765d4c');
  for(let x of [2.7,4.2]){rect(x,-70,.24,140,'#414851');rect(x,-70,.16,140,'#d0d6d5')}
 }else if(idx===5){
  rect(model.tLine-model.lineHalfWidth,-2.48,2*model.lineHalfWidth,4.96,'white');groundLabel(model.tLine,-4.7,'확인선');arrow(0,8,-PI/2)
 }else if(idx===6){
  for(let a=0;a<6;a+=PI/2)at(0,0,a,()=>crossing(-9));
  if(!groundOnly)at(-8,-5,-cam.rot,()=>{rect(-2.6,-.96,5.2,1.92,'#202c32',.4);[-1.68,-.56,.56,1.68].forEach((x,i)=>{const color=(practice.red?i===0:i===(phase===1?2:3))?i===0?'#ff5249':'#3aee8c':'#52636a';
   // The third lens of a four-colour head is the left-turn arrow.
   if(i===2){line([[x+.42,0],[x-.36,0]],color,.2);line([[x,-.4],[x-.4,0],[x,.4]],color,.2)}else dot(x,0,.48,color)})});
  arrow(-4,0,phase===1?-PI/2:phase===2?PI/2:0)
 }else if(idx===8){
  rect(0,-2.5,shiftLength,5,'#32d29944');
  for(let x of [0,shiftLength]){rect(x-.14,-2.5,.28,5,'#fff');groundLabel(x,-5,x?'종료':'시작')}
  arrow(12,0);arrow(28,0);shiftSign(-10,2.25,true);shiftSign(shiftLength-10,2.25,false)
 }else if(idx===9){
  rect(-7.5,model.parkingLine-model.lineHalfWidth,15,2*model.lineHalfWidth,'#fff');line([[-7.5,2.5],[7.5,2.5]],'#ffffffaa',.12,[.62,.55]);groundLabel(0,7.8,'평행주차')
 }else{arrow(-5,0);arrow(6,0)}
 if(!groundOnly)for(let p of course.cones)cone(...p);
 const [x,y,a]=course.goal;
 at(x,y,a,()=>{
  let width=course.roadWidth-.24,t=width/10;
  if(idx!==5||practice.hit||practice.entered){
   for(let i=0;i<10;i++)for(let j=0;j<2;j++)rect(j*t,-width/2+i*t,t+.012,t+.012,(i+j)%2?'#f7faf4':'#303b45');
   if(!groundOnly)groundLabel(.35,(idx===3?1:-1)*(width/2+1.15+(cam.rot?29:18)/cam.s),'도착')
  }
  if(!groundOnly){cone(0,-width/2-.9);cone(0,width/2+.9)}
 });
}
// Mobile HUD and controls occupy their own grid rows. All camera dimensions
// below are the actual unobstructed canvas, including after mirror resizing.
const portraitScreen = matchMedia('(orientation: portrait)');
function mobileCamera(){
 const rot=exam?-bus.a-Math.PI/2:portraitScreen.matches&&idx!==5?-Math.PI/2:0;
 const c=Math.cos(rot), s=Math.sin(rot);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 function include(x,y){
  const u=x*c-y*s,v=x*s+y*c;
  minX=Math.min(minX,u);maxX=Math.max(maxX,u);
  minY=Math.min(minY,v);maxY=Math.max(maxY,v);
 }
 function includeBus(pose,sideMargin){
  for(const longitudinal of [-back-.25,front+.25]){
   for(const lateral of [-sideMargin,sideMargin])include(...local(pose,longitudinal,lateral));
  }
 }
 includeBus(bus,2.35);
 const dir=Math.abs(bus.v)>.03?Math.sign(bus.v):(gear==='R'?-1:1);
 const preview={...bus};
 for(let i=0;i<3;i++){step(preview,dir*2,bus.turn);includeBus(preview,2.35)}
 if(courseOverview){
  const [x0,y0,x1,y1]=course.box;
  include(x0,y0);include(x0,y1);include(x1,y0);include(x1,y1);
 }
 // On a large screen the exam panel lies over the bottom of the map.
 const foot=compactMap.matches?0:62,open=H-foot;
 const pad=Math.min(14,Math.min(W,open)*.06);
 const fit=Math.min((W-pad*2)/(maxX-minX),(open-pad*2)/(maxY-minY));
 const scale=courseOverview?fit:Math.min(fit,Math.min(W/24,open/21,23)*zoom);
 const midX=(minX+maxX)/2,midY=(minY+maxY)/2;
 return {rot,s:Math.max(.01,scale),cx:midX*c+midY*s,cy:-midX*s+midY*c,X:W/2,Y:open/2};
}
function camera(){
 if(exam||compactMap.matches)return mobileCamera();
 let [x0,y0,x1,y1]=course.box,vertical=W/H<1.02&&idx!==5;
 let rot=vertical?-PI/2:0;
 let mw=vertical?y1-y0:x1-x0,mh=vertical?x1-x0:y1-y0;
 let top=vertical?20:H<380?35:12,bottom=vertical?60:H<380?29:13;
 if(!vertical&&[3,4,5,6].includes(idx)){
  top=H<380?46:Math.min(H*.14,84);bottom=H<380?46:Math.min(H*.14,79);
 }
 if(idx===5&&W<690&&H>380)bottom=62;
 if(W<690&&H>380&&W/H>=1.02)bottom=60;
 let s=Math.max(4,Math.min((W-24)/mw,(H-top-bottom)/mh));
 if(idx===8)s=Math.max(s,Math.min(W,H)/26);
 let f=clamp((zoom-1)*1.8,0,1);
 let cx=(x0+x1)/2,cy=(y0+y1)/2;
 const [tx,ty]=local(bus,3.6);
 if(idx===8){cx=tx;cy=0}
 if(zoom<=1&&idx!==8){
  let ax=(vertical?H-top-bottom:W)/s/2-4.35,ay=(vertical?W:H-top-bottom)/s/2-4.35;
  cx=clamp(cx,tx-ax,tx+ax);cy=clamp(cy,ty-ay,ty+ay)
 }
 return {rot,s:s*zoom,cx:cx*(1-f)+tx*f,cy:cy*(1-f)+ty*f,X:W/2,Y:(H+top-bottom)/2}
}
const cacheMargin=64;
let cachedCamera=null;
function transform(extra=0){
 g.setTransform(pixel,0,0,pixel,0,0);g.translate(cam.X+extra,cam.Y+extra);g.rotate(cam.rot);g.scale(cam.s,cam.s);g.translate(-cam.cx,-cam.cy)
}
function landscape(){
 g=art;transform(cacheMargin);prng=1321;rect(-1000,-1000,2000,2000,'#c3dfae');
 for(let i=0;i<3100;i++){
  const x=rand()*135-65,y=rand()*110-67,k=rand(),size=rand();
  if(Math.hypot(x-cam.cx,y-cam.cy)>Math.hypot(W+2*cacheMargin,H+2*cacheMargin)/cam.s*.66)continue;
  if(k<.18){dot(x,y,.3+size*.7,'#96c67b30');dot(x+.55,y-.3,.36,'#98c67c30')}
  else if(k<.48){line([[x-.19,y-.22],[x,y],[x+.12,y-.32]],'#87b86e87',.082);line([[x+.26,y-.05],[x+.4,y-.19]],'#85b4698a',.078)}
  else if(k<.57){dot(x,y,.112,'#fffbdc');dot(x+.27,y+.18,.09,'#fffff2');dot(x+.33,y-.14,.11,'#ffde70')}
  else dot(x,y,size*.117+.045,'#94bc7b80')
 }
 for(let t of trees)if(Math.hypot(t[0]-cam.cx,t[1]-cam.cy)<Math.hypot(W+2*cacheMargin,H+2*cacheMargin)/cam.s*.67+4)tree(...t);
 roadArt();
}
function drawTrails(){
 let colors=['#6feaff','#6feaff','#ffab54','#ffab54'];
 g.lineCap='round';
 if(showTrail){
  traces.forEach((t,i)=>line(t,colors[i],.115));
  let pred=[[],[],[],[]],p={...bus};
  for(let j=0;j<44;j++){
   wheels(p).forEach((w,i)=>pred[i].push(w));step(p,gear==='R'?-.22:.22,bus.turn)
  }
  pred.forEach((t,i)=>line(t,colors[i],.11,[.32,.3]))
 }
}
function wheelMarker(i,x,y){
 const b=exam?.boundary;
 if(b?.edge.includes(i))return 'red';
 if(b?.crossed.includes(i))return b.departure?'red':'yellow';
 if(!exam&&!onRoad(x,y))return 'red';
 if(timed()&&treadAtRisk(bus,i,x,y))return 'tread';
 return '';
}
// Plan view shows the upper tread advancing toward the nose. The exposed
// shoulder and the optional trajectory overlay share the 3D wheel phase.
function planTyre(i){
 const half=i<2?model.frontHalfTread:model.rearHalfTread;
 const phase=bus.roll[i];
 const r=tyreRadius;
 g.fillStyle='#142432';g.beginPath();g.roundRect(-r,-half,2*r,2*half,.075);g.fill();
 g.save();g.clip();
 for(let j=0;j<8;j++){
   const a=phase+j*PI/4;
   if(sin(a)<=0)continue;
   const x=r*cos(a);
   const width=(j===0 ? .145 : .068)*sin(a);
   rect(x-width/2,-half,width,2*half,j===0?'#cad3d9':'#64737c');
 }
 if(i>=2)rect(-r,-.025,2*r,.05,'#08131b');
 g.restore();
}
function drawBus(){
 const {x,y,a,turn}=bus;
 at(x,y,a,()=>{
  rect(-back+.2,-.95,front+back+.13,2.57,'#16212755',.36);rect(-back+.08,-1.1,front+back+.11,2.55,'#18263355',.37);
  for(let i of [-1,1]){
   for(let u of [0,wb]){
    at(u,i*(u?frontTrack:rearTrack),u?wheelSteer(turn,i):0,()=>planTyre((u?0:2)+(i>0?1:0)));
   }
   line([[6.9,i*1.15],[7.3,i*1.58],[7.72,i*1.58]],'#15232b',.104);
   rect(7.47,i*1.56-.108,.54,.216,'#172a36',.075)
  }
  rect(-back,-halfWidth,front+back,2*halfWidth,'#2e3740',.32);rect(-back+.06,-1.21,front+back-.14,2.42,'#ffac19',.29);
  rect(-2.55,-1.225,9.54,2.45,'#253949',.22);
  for(let i=-2;i<6.9;i+=1.05)rect(i,-1.23,.08,2.46,'#15212e');
  rect(-2.51,-1.06,9.1,2.12,'#ffd257',.24);
  rect(-2.4,-.91,8.88,1.85,'#ffbf26',.22);
  rect(6.58,-1.13,.73,2.26,'#162839',.19);rect(6.68,-1.04,.44,2.06,'#375164',.13);
  line([[6.75,-.85],[6.75,.93]],'#76929c',.055);
  rect(-2.62,-.87,.21,1.74,'#233443',.05);
  rect(-.65,-.777,3.85,1.59,'#c88d28',.18);rect(-.7,-.81,3.81,1.54,'#fff2c9',.16);
  rect(-.45,-.6,2.04,1.2,'#e3dcc5',.08);
  for(let i=-.31;i<1.52;i+=.22)rect(i,-.48,.09,.96,'#9e9e91',.035);
  dot(2.31,0,.51,'#eee4c7');dot(2.31,0,.39,'#b6b6a6');dot(2.31,0,.27,'#d8d3be');
  for(let u of [-1.8,4.7]){rect(u,-.55,.83,1.13,'#de9c1c',.115);rect(u-.04,-.56,.75,1.03,'#ffe194',.12);rect(u+.075,-.45,.53,.81,'#ffcd58',.07)}
  for(let i of [-1,1]){
   rect(7.36,i*.89-.21,.18,.43,'#fff9d9',.08);
   rect(-back+.01,i*.89-.21,.19,.43,held.brake?'#ff332c':'#b94225',.04);
   if((light==='hazard'||light===(i>0?'right':'left'))&&performance.now()%850<425)for(let u of [-back+.11,front-.2]){dot(u,i*1.2,.44,'#ffca3699');dot(u,i*1.2,.21,'#fff865')}
  }
 });
 if(showTrail||exam?.boundary)wheels(bus).forEach(([u,w],i)=>{
   const marker=wheelMarker(i,u,w);
   if(marker){
     // Keep warnings visible at low zoom and with predicted paths off.
     const r=Math.max(.24,5/cam.s);
     dot(u,w,r*1.4,'#192636');dot(u,w,r,marker==='red'?'#ff4636':marker==='tread'?'#e89aff':'#ffe100');
   }else if(showTrail){
     if(cam.s>=12)at(u,w,a+(i<2?wheelSteer(turn,i?1:-1):0),()=>planTyre(i));
     dot(u,w,.191,'#23384e');dot(u,w,.129,i<2?'#60deff':'#ffa348');
   }
 });
}
function paint(){
 if(W<1||H<1)return;
 if(driverView){
  drivingViews.windshield();
  // Map beside the cab view: the same drawing, sized for its own canvas.
  if(sideMap&&planW>0&&planH>0){const w=W,h=H;W=planW;H=planH;try{paintMap(planCtx)}finally{W=w;H=h}}
  dirty=false;return
 }
 paintMap(ctx)
}
function paintMap(out){
 cam=camera();
 let shiftX=0,shiftY=0;
 if(cachedCamera){
  const dx=cachedCamera.cx-cam.cx,dy=cachedCamera.cy-cam.cy;
  shiftX=cam.X-cachedCamera.X+cam.s*(dx*cos(cam.rot)-dy*sin(cam.rot));
  shiftY=cam.Y-cachedCamera.Y+cam.s*(dx*sin(cam.rot)+dy*cos(cam.rot));
 }
 if(dirty||!cachedCamera||cam.s!==cachedCamera.s||cam.rot!==cachedCamera.rot||
    Math.max(Math.abs(shiftX),Math.abs(shiftY))>cacheMargin-2){
  landscape();cachedCamera=cam;shiftX=shiftY=0;dirty=false;
 }
 g=out;g.setTransform(1,0,0,1,0,0);
 g.drawImage(bg,Math.round((shiftX-cacheMargin)*pixel),Math.round((shiftY-cacheMargin)*pixel));
 transform();drawTrails();drawBus()
}
function resize(){
 W=canvas.clientWidth;H=canvas.clientHeight;pixel=Math.min(window.devicePixelRatio||1,2.5);
 canvas.width=Math.round(W*pixel);canvas.height=Math.round(H*pixel);
 planW=plan.clientWidth;planH=plan.clientHeight;
 if(planW&&planH){plan.width=Math.round(planW*pixel);plan.height=Math.round(planH*pixel)}
 // The cab view does not use the cached landscape, so the side map has it.
 const w=planW&&planH?planW:W,h=planW&&planH?planH:H;
 bg.width=Math.ceil((w+cacheMargin*2)*pixel);bg.height=Math.ceil((h+cacheMargin*2)*pixel);
 cachedCamera=null;dirty=true
}
let last=performance.now();
function frame(now){
 const elapsed=Math.max(0,(now-last)/1000);let dt=Math.min(.1,elapsed);last=now;
 if(typeof pollPad!=='undefined')pollPad(dt);
 if(!modal.open&&!document.body.classList.contains('open')&&!done){
  smoothSteering(dt);
  if(moved||idx===0||idx===clutchCourse||held.gas||held.brake||held.left||held.right||returning||auto){
   if(exam&&elapsed>dt)examTick(elapsed-dt,0);
   while(dt>.000001&&!done){let t=Math.min(dt,1/60);drive(t);dt-=t}
   updateHud();paint()
  }else if(dirty||light){updateHud();paint()}
 }
 if(done){updateAlarm();if(dirty)paint()}
 if(typeof drivingViews!=='undefined'&&!modal.open&&!document.body.classList.contains('open'))drivingViews.render(now);
 requestAnimationFrame(frame)
}
start(3);resize();{const watch=new ResizeObserver(resize);watch.observe(canvas);watch.observe(plan)}requestAnimationFrame(frame);
