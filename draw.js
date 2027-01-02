"use strict";
// Text sized in metres. On the owner's LG TV (webOS 26) the letters of
// fonts under 1px were piled up (photo, 2026-12-28), as if each advance were
// rounded to a whole pixel. That cause is assumed. A large font scaled down
// looks the same elsewhere and does not depend on it.
function tinyText(g,font,size,txt,x,y){
 g.save();g.translate(x,y);g.scale(size/100,size/100);g.font=font.replace('%','100px');g.fillText(txt,0,0);g.restore();
}
const canvas=id('map'),ctx=canvas.getContext('2d'),bg=document.createElement('canvas'),art=bg.getContext('2d'),mask=document.createElement('canvas').getContext('2d');
const plan=id('plan-map'),planCtx=plan.getContext('2d');
let g=art,W,H,pixel,cam,prng=1,trees,curve,planW=0,planH=0,scene=null;
// Lawn patches, asphalt wear, walls, facilities and trees of the ground in
// use: the site of the mock exam (exam-world.js) or the drill's own.
function scenery(){return exam?exam.layout.scene:scene}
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
 prng=105+idx;trees=[];scene=newScene();scene.trees=trees;
 // A drill has the ground of the exam site (siteInk) and the facilities that
 // go with its task, on lawn clear of the pavement. Positions are assumed.
 lawnPatches(scene,-80,-82,92,64);
 const sensed=[3,4,5,9].includes(idx),side=course.roadWidth/2+.85;
 const put=(kind,x,y,more={},room=siteFacility.clear)=>{if(!contains(x,y,room+(sensed?.9:0)))scene.props.push({kind,x,y,a:0,...more})};
 if(idx===1){put('sign',-13,side,{type:'cross'});put('sign',-1.2,side,{type:'stop'})}
 if(idx===2||idx===clutchCourse)put('sign',-14,side,{type:'slope'});
 if(idx===3){put('booth',9,-8.5,{},1.5);put('booth',-10.5,-11,{},1.5)}
 if(idx===5)put('booth',-11.5,9.5,{},1.5);
 if(idx===6){put('sign',-22,side,{type:'signal'});put('mast',6,3.4,{},.2)}
 if(idx===7){put('sign',-9,side,{type:'rail'});put('sign',-1.2,side,{type:'stop'})}
 if(idx===8){put('sign',-10,side,{type:'min20'});put('sign',shiftLength-10,side,{type:'limit20'})}
 if(idx===9){put('sign',9.6,4.7,{type:'park'});put('booth',-2,-9,{},1.5)}
 if(!sensed){
  const spots=[];for(let i=0;i<28;i++){
   const along=rand()*150-70,across=rand()*3.6-1.8,turn=rand()*.1-.05;
   spots.push(idx===6&&i%2?{x:across,y:along,a:PI/2+turn}:{x:along,y:across,a:turn});
  }
  asphaltWear(scene,spots,(x,y)=>[[0,0],[.4,0],[-.4,0],[0,.4],[0,-.4]].every(([dx,dy])=>mask.isPointInPath(road,x+dx,y+dy)));
 }
 for(let i=0;i<620;i++){
  let x=rand()*160-74,y=rand()*136-77,r=rand()*1.3+1.1;
  // 2.8 m from the pavement: the front of the bus swings up to 0.9 m over
  // the edge on the demo paths (tests/scenery-probe.js asks for 1.3 m more).
  if(contains(x,y,r+2.8))continue;
  siteTree(scene,x,y,r);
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
// From above: a pine (shade over 0.78) or the branches of a bare tree.
function tree(x,y,r,k){
 at(x,y,k*29,()=>{
  g.scale(r,r);
  if(k>.78){
   dot(.2,.17,.95,'#4a432e2b');
   for(const [size,colour,turn] of [[1,'#4d6b4c',0],[.72,'#5f8059',.4],[.4,'#78966b',.1]]){
    g.fillStyle=colour;g.beginPath();for(let i=0;i<14;i++){const a=turn+i*PI/7,d=size*(i%2?.62:1);g.lineTo(cos(a)*d,sin(a)*d)}g.fill()
   }
  }else{
   dot(.18,.15,.92,'#5b503c1c');
   g.beginPath();
   for(let i=0;i<7;i++){
    const a=i*PI*2/7+(i%3)*.21,l=.62+.36*((i*5)%3)/2,x1=cos(a)*l,y1=sin(a)*l;
    g.moveTo(0,0);g.lineTo(x1,y1);
    for(const fork of [-.55,.5]){g.moveTo(x1*.55,y1*.55);g.lineTo(x1*.55+cos(a+fork)*l*.42,y1*.55+sin(a+fork)*l*.42)}
   }
   g.strokeStyle='#75685a';g.lineWidth=.075;g.stroke();dot(0,0,.15,'#5f5347')
  }
 })
}
// The face of a road sign in a square of one unit, on any canvas: warning
// triangles (signal, slope, cross, rail), stop, the two speed signs of the
// gear-change stretch and the parking sign. Drawn, not copied from a sheet.
function signFace(c,type){
 const shape=(pts,colour)=>{c.fillStyle=colour;c.beginPath();for(const p of pts)c.lineTo(...p);c.closePath();c.fill()};
 const disc=(x,y,r,colour)=>{c.fillStyle=colour;c.beginPath();c.arc(x,y,r,0,PI*2);c.fill()};
 const word=(txt,size,y,colour)=>{c.fillStyle=colour;c.textAlign='center';c.textBaseline='middle';tinyText(c,'bold % Arial,sans-serif',size,txt,0,y)};
 if(type==='stop'){
  const ring=r=>Array.from({length:8},(_,i)=>[r*cos(PI/8+i*PI/4),r*sin(PI/8+i*PI/4)]);
  shape(ring(.54),'#fff');shape(ring(.49),'#d3302a');word('정지',.36,.02,'#fff')
 }else if(type==='limit20'){disc(0,0,.5,'#d3302a');disc(0,0,.38,'#fff');word('20',.44,.03,'#1c2430')}
 else if(type==='min20'){disc(0,0,.5,'#fff');disc(0,0,.46,'#1b62b5');word('20',.44,-.02,'#fff');shape([[-.24,.24],[.24,.24],[.24,.3],[-.24,.3]],'#fff')}
 else if(type==='park'){
  c.fillStyle='#fff';c.beginPath();c.roundRect(-.5,-.5,1,1,.08);c.fill();c.fillStyle='#1b62b5';c.beginPath();c.roundRect(-.46,-.46,.92,.92,.06);c.fill();
  word('주차',.24,-.27,'#fff');word('P',.56,.14,'#fff')
 }else{
  const tri=r=>[[0,-r],[r*.9,r*.56],[-r*.9,r*.56]];
  shape(tri(.62),'#d3302a');shape(tri(.44),'#f6cf2f');
  if(type==='signal'){shape([[-.075,-.24],[.075,-.24],[.075,.2],[-.075,.2]],'#1c2226');disc(0,-.15,.05,'#f0483c');disc(0,-.02,.05,'#f3c93a');disc(0,.11,.05,'#3fd07f')}
  else if(type==='slope')shape([[-.27,.16],[.27,.16],[.27,-.12]],'#1c2226');
  else if(type==='rail'){for(const y of [-.06,.1])shape([[-.28,y-.025],[.28,y-.025],[.28,y+.025],[-.28,y+.025]],'#1c2226');for(const x of [-.18,0,.18])shape([[x-.03,-.14],[x+.03,-.14],[x+.03,.18],[x-.03,.18]],'#1c2226')}
  else{disc(0,-.17,.06,'#1c2226');shape([[-.04,-.1],[.04,-.1],[.14,.17],[.07,.19],[0,.02],[-.07,.19],[-.14,.17]],'#1c2226')}
 }
}
// Yellow-and-black concrete barrier from above.
function barrierLine(pts){line(pts,'#4d4a3c',.5);line(pts,siteInk.barrier,.38);line(pts,siteInk.barrierInk,.38,[.6,.6])}
// Facilities from above, for the map. With `flat` only what lies on the
// ground is painted: the texture under the cab views, which raise the walls,
// booths and signs themselves (mirrors.js).
function sceneArt(flat=false){
 const sc=scenery();if(!sc)return;
 const reach=flat?Infinity:Math.hypot(W+2*cacheMargin,H+2*cacheMargin)/cam.s*.67+4;
 for(const wall of sc.walls){
  if(flat)stroke(wall.path,'#a19f94',wall.kind==='fence'?.5:.56);
  else if(wall.kind==='fence'){stroke(wall.path,'#2f6f5b',.5);stroke(wall.path,siteInk.fence,.3)}
  else{stroke(wall.path,'#4d4a3c',.58);stroke(wall.path,siteInk.barrier,.46);stroke(wall.path,siteInk.barrierInk,.46,[.6,.6])}
 }
 for(const q of sc.props){
  if(Math.hypot(q.x-cam?.cx,q.y-cam?.cy)>reach+(q.w||0))continue;
  if(q.kind==='cone'){cone(q.x,q.y);continue}
  at(q.x,q.y,q.a,()=>{
   if(q.kind==='booth'){
    if(flat){rect(-1.2,-1.2,2.4,2.4,'#b4b2a7');return}
    rect(-.95,-.9,2.3,2.3,'#4a432e38',.15);rect(-1.15,-1.15,2.3,2.3,'#c99a1c',.14);rect(-1.09,-1.09,2.18,2.18,'#efc22f',.12);
    line([[-1.09,-1.09],[1.09,1.09]],'#d2a11e',.06);line([[-1.09,1.09],[1.09,-1.09]],'#d2a11e',.06);dot(0,0,.14,'#f8dc6e')
   }else if(q.kind==='hut'){
    if(flat){rect(-q.w/2,-q.d/2,q.w,q.d,'#b4b2a7');return}
    rect(-q.w/2+.3,-q.d/2+.3,q.w,q.d,'#4a432e38',.2);rect(-q.w/2,-q.d/2,q.w,q.d,'#8c9297',.2);rect(-q.w/2+.3,-q.d/2+.3,q.w-.6,q.d-.6,'#aeb4b7',.1)
   }else if(q.kind==='tyre'){g.rotate(PI/2);rect(-.42,-.14,.84,.28,'#8f7a1e',.12);rect(-.4,-.12,.8,.2,'#e6c232',.1)}
   else if(q.kind==='mast'){dot(0,0,.17,'#4f585b');if(!flat){line([[0,0],[0,-3.3]],'#5b6668',.14);rect(-.16,-3.9,.32,1.2,'#1f2a2e',.08)}}
   else{dot(0,0,.09,'#4f585b');if(!flat){g.rotate(PI/2);g.translate(0,-.62-(q.up||0)*1.05);g.scale(.98,.98);signFace(g,q.type)}}
  })
 }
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
  g.rotate(PI/2);g.textAlign='center';g.textBaseline='middle';
  g.fillStyle=minimum?'#fff':'#172334';tinyText(g,'bold % sans-serif',.62,'20',0,0);
  if(minimum)rect(-.37,.33,.74,.055,'white');
 });
}
function roadArt(groundOnly=false){
 if(exam){drawExamRoad(groundOnly);return}
 const groundLabel=groundOnly?()=>{}:label;
 g.lineJoin='round';g.lineCap='butt';
 // Task courses are concrete with the yellow line, detection line and kerb
 // of the test site (courseEdge); the other courses keep the asphalt road.
 // The other courses are worn asphalt with a yellow edge line and a concrete
 // kerb, like the connecting roads of the mock exam.
 const sensed=[3,4,5,9].includes(idx),surface=sensed?courseConcrete:siteInk.asphalt;
 const edge=sensed?[[1.9,'#5b503c2b'],...courseEdge.map(([reach,c])=>[2*reach,c])]
  :[[1.02,'#5b503c2b'],[.9,siteInk.kerbShade],[.8,siteInk.kerb],[.31,siteInk.edge]].slice(groundOnly?2:0);
 for(let [w,c,d] of edge)stroke(road,c,w+(curve?course.roadWidth:0),d);
 if(curve)stroke(road,surface,course.roadWidth-.032);
 else{g.fillStyle=surface;g.fill(road)}
 for(const [path,colour,width] of scene.wear){if(width)stroke(path,colour,width);else{g.fillStyle=colour;g.fill(path)}}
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
  // Parapets of the ramp (rampProfile runs from 1 m before the first line).
  if(!groundOnly)for(const y of [-2.82,2.82])barrierLine([[-7,y],[rampProfile.at(-1)[0]-6,y]]);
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
 // On a phone the guidance may grow over the top of it by a line or two.
 const foot=compactMap.matches?0:62,head=!compactMap.matches?0:!sideways.matches?38:plain?42:18,open=H-foot-head;
 const pad=Math.min(14,Math.min(W,open)*.06);
 const fit=Math.min((W-pad*2)/(maxX-minX),(open-pad*2)/(maxY-minY));
 const scale=courseOverview?fit:Math.min(fit,Math.min(W/24,open/21,23)*zoom);
 const midX=(minX+maxX)/2,midY=(minY+maxY)/2;
 return {rot,s:Math.max(.01,scale),cx:midX*c+midY*s,cy:-midX*s+midY*c,X:W/2,Y:head+open/2};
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
 g=art;transform(cacheMargin);
 // Dry lawn with lighter and darker patches (one path for each tone), trees,
 // the road, and then the facilities beside it.
 const sc=scenery();rect(-1000,-1000,2000,2000,siteInk.lawn);
 for(const [path,tone] of sc.lawn){g.fillStyle=tone;g.fill(path)}
 for(let t of sc.trees)if(Math.hypot(t[0]-cam.cx,t[1]-cam.cy)<Math.hypot(W+2*cacheMargin,H+2*cacheMargin)/cam.s*.67+4)tree(...t);
 roadArt();sceneArt();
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
function resize(){mirrorUnits();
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
// One failed frame must not end the drive: the next one is always asked for.
// A failure that goes on for a second (an assumed time) is reported once.
let failedSince=0,failedFrames=0,failureTold=false;
function frame(now){
 try{runFrame(now);failedFrames=0}
 catch(error){
  if(!failedFrames++){failedSince=now;console.error(error)}
  if(!failureTold&&failedFrames>2&&now-failedSince>=1000){failureTold=true;window.busLabError?.(error)}
 }
 requestAnimationFrame(frame)
}
// A slow screen catches up to this much time in one frame, in steps of 1/60 s.
// What is late beyond it is dropped for the bus and the exam clock alike, so
// neither runs ahead of the other. At 4 frames a second nothing is dropped.
const longestFrame=.25;
function runFrame(now){
 let dt=Math.min(longestFrame,Math.max(0,(now-last)/1000));last=now;
 const held0=bus,turn0=bus.turn;
 if(typeof pollPad!=='undefined')pollPad(dt);
 if(!modal.open&&!document.body.classList.contains('open')&&!done){
  // The controller is choosing on the page: the drive stands still.
  if(document.body.classList.contains('pad-menu')){if(dirty){updateHud();paint()}}
  else{
  if(moved||idx===0||idx===clutchCourse||held.gas||held.brake||held.left||held.right||returning||auto){
   // The wheel turns along with the bus, not all at once before it. The
   // controller has already turned it for the whole frame: take it back and
   // share it out over the steps.
   const whole=dt,turn1=bus.turn,shared=bus===held0&&typeof pad!=='undefined'&&pad.steer&&turn1!==turn0;
   while(dt>.000001&&!done){
    const t=Math.min(dt,1/60);dt-=t;
    if(shared)bus.turn=dt>.000001?turn0+(turn1-turn0)*(1-dt/whole):turn1;
    smoothSteering(t);drive(t)
   }
   updateHud();paint()
  }else if(smoothSteering(dt),dirty||light){updateHud();paint()}
  }
 }
 if(done){updateAlarm();if(dirty)paint()}
 if(typeof drivingViews!=='undefined'&&!modal.open&&!document.body.classList.contains('open'))drivingViews.render(now);
}
start(3);resize();// A new size empties the canvas, and the browser shows it before the next frame:
// draw at once, or the view blinks.
{const watch=new ResizeObserver(()=>{resize();try{paint()}catch(error){console.error(error)}});watch.observe(canvas);watch.observe(plan)}requestAnimationFrame(frame);
