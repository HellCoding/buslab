"use strict";
function buildExamRoute(){
 // Metres in the course diagram frame. Origin = centre of the four-way
 // junction. Approximate ground control from the large-vehicle track (west
 // of the car test), World Imagery z19, 0.237 m/px at 37.58 N. Ignore
 // the perspective of the video and its cuts when measuring straight runs.
 const site={start:-43,cross:-19,hill:8,south:44,east:69,west:-66,
   north:-40,rail:-16,shift:20,finish:-54,stop:7.75};
 const p={x:site.start-front,y:site.south,a:0},points=[{...p,s:0,dir:1}],sections=[],roads=[],tasks=[],marks=[];
 let section,strip,distance=0;
 const end=()=>points.length-1;
 function sectionAt(idx,title=courses[idx][0],phase=0){
   if(section)section.to=end();
   section={idx,title,phase,from:end(),to:end()};sections.push(section);
 }
 function point(dx=0,dy=0){const [x,y]=local(p,dx,dy);return {x,y,a:p.a}}
 // 'lane' is one side of a 7 m two-way road and is traced along its centre
 // line. 'one' is a kerbed one-way lane traced along the bus path, used where
 // the course diagram draws the outer road and the inner loop as separate
 // roads. Each point keeps the turn direction so bends can be widened, and
 // each strip the route points it serves, so that its lane counts as the
 // bus's own only while the bus is on that stretch.
 function close(){if(strip)strip.to=end();strip=null}
 function path(kind='lane'){close();strip={kind,points:[],from:end(),to:end()};roads.push(strip);record()}
 function record(t=0){
   if(strip)strip.points.push({...point(model.traceOffset,strip.kind==='lane'?-1.75:0),t:Math.sign(t)});
 }
 function travel(d,t=0){
   const n=Math.ceil(Math.abs(d)/.45);
   for(let i=0;i<n;i++){
     step(p,d/n,t);distance+=Math.abs(d/n);
     points.push({...p,s:distance,dir:Math.sign(d)});record(t);
   }
 }
 function bend(degrees,r=15){travel(Math.abs(degrees)*PI/180*r,Math.sign(degrees)*Math.atan(wb/r)/maxSteer)}
 function to(axis,value){const d=(value-p[axis])/(axis==='x'?cos(p.a):sin(p.a));if(d<-.01)throw Error('연결 방향 오류 '+axis+' '+value+' '+p[axis]);if(d>.01)travel(d)}
 function mark(kind,dx=0,dy=0){const m={...point(dx,dy),kind,s:distance};marks.push(m);return m}
 // Individual drills include long lead-ins and run-outs. Only insert the
 // manoeuvre itself here, joining the actual streets on each side.
 function special(idx,lead,tail){
   const spec=scenario(idx),spawn=spec.spawn.slice();
   const plan=spec.plan.map(pair=>pair.slice());
   const trim=plan[0][0]-lead;
   spawn[0]+=trim*cos(spawn[2]);spawn[1]+=trim*sin(spawn[2]);
   plan[0][0]=lead;plan.at(-1)[0]=tail;close();
   const base={...p,a:p.a-spawn[2]};
   const [dx,dy]=local({x:0,y:0,a:base.a},spawn[0],spawn[1]);base.x-=dx;base.y-=dy;
   tasks.push({idx,base});section.base=base;
   // The Seobu parking bay is north of the westbound finishing lane.
   for(const [d,t] of plan)travel(d,t);
 }
 function signalSection(phase){
   sectionAt(6,['교차로 직진','교차로 좌회전','교차로 우회전'][phase],phase);
   // Build the stop line in the junction frame, even if the rear axle
   // is still on a bend when the signal becomes visible to the driver.
   const a=[-PI/2,PI,PI/2,0][marks.filter(m=>m.kind==='signal').length];
   const [x,y]=local({x:0,y:0,a},-site.stop,1.75);
   section.stop={x,y,a,kind:'signal',s:distance};marks.push(section.stop);
 }
 function link(title,kind){sectionAt(-1,title);path(kind)}
 sectionAt(0);path();mark('start',front);travel(10);
 sectionAt(1);section.stop=mark('cross',site.cross-p.x);to('x',site.hill-front-10);
 sectionAt(2);section.slope=mark('hill',site.hill-p.x);to('x',site.hill+33);
 // Left around the southeast apron, then west into the Z. Its axes
 // are 15 m apart between inside edges plus the 4.7 m lane width.
 link('굴절 진입로');to('x',site.east-13);bend(-90,13);
 to('y',7+13);bend(-90,13);to('x',44);
 sectionAt(3);special(3,19-zStart,4);
 link('굴절 출구 · 우회전');to('x',10.75);bend(45,9);
 signalSection(0);bend(45,9);to('y',-9);
 // Fit two 135-degree arcs between the parallel streets. The road is
 // traced 3.7 m ahead of the axle, so its circular radius is 10 m.
 const r=curveRearRadius,join=8.8,top=-34;
 const angle=model.curveAngle/2+180/PI*Math.asin((-1.75-top-2*join)/(4*r*sin(model.curveAngle*PI/360)));
 link('곡선 진입로');to('y',top+join);path('one');bend(90,join);to('x',19);bend(angle,join);
 sectionAt(4);path('curve');bend(-model.curveAngle,r);bend(model.curveAngle,r);
 link('곡선 출구 · 우회전');bend(180-angle,join);to('x',26);
 signalSection(0);to('x',-8);
 // The bay is west of the lane, 21 m north of the junction centre. It opens
 // straight onto the junction road, as the course diagram draws it: one
 // straight two-way road passes the mouth and serves the way in and the way
 // out alike. The two turns run over the bay's own flared mouth
 // (exam-world.js) and get no road strip of their own.
 sectionAt(-1,'방향전환 진입로');close();
 const pass={kind:'lane',points:[],from:end()};roads.push(pass);
 for(let x=p.x-model.traceOffset;x>-51-model.traceOffset-.01;x-=.5)pass.points.push({x,y:0,a:PI,t:0});
 to('x',-13.5);bend(90,9);travel(.25);
 sectionAt(5);special(5,10-scenario(5).swingAt,2.2);tasks.at(-1).pass=pass;
 sectionAt(-1,'방향전환 출구 · 우회전');to('y',-10.75);bend(90,9);
 // Inner loop: a one-way lane inside the outer road, 6 m from it on both
 // the west and the north side. A bend traced 3.7 m ahead of the axle
 // swings 0.7 m wide, so a closer loop would touch the outer road.
 to('x',-51);pass.to=end();path('one');bend(90,9);to('y',-25);bend(90,9);
 to('x',-10.75);bend(90,9);path();to('y',-24);
 signalSection(1);to('y',-10.25);bend(-90,12);to('x',15);
 link('철길 진입로');to('x',site.east-9.5);bend(-45,9.5);
 sectionAt(7);section.stop={kind:'rail',x:site.east,y:site.rail,a:-PI/2,s:distance};
 marks.push(section.stop);bend(-45,9.5);to('y',site.rail-6);
 // Outer road: one-way from the level crossing round to the junction road.
 link('기어변속 진입로','one');to('y',site.north+12);bend(-90,12);to('x',site.shift+front+15);
 sectionAt(8);travel(15);section.shiftStart=distance;section.shiftLine=mark('shiftStart',front);
 travel(shiftLength);section.shiftEnd=distance;mark('shiftEnd',front);travel(15);
 link('외곽로 · 좌회전','one');to('x',site.west+12);bend(-90,12);to('y',-10.25);bend(-90,12);
 path();to('x',-25);signalSection(2);to('x',-10.25);bend(90,8.5);
 // The parking lane opens onto the road south of the junction. The bus
 // comes round on a half-circle and enters over the lane's own flared mouth
 // (exam-world.js), so this turn gets no road strip either.
 sectionAt(-1,'평행주차 진입로');close();bend(90,8.5);travel(1);
 const parkingCentre=-16;
 sectionAt(9);special(9,p.x-parkingCentre+scenario(9).reverseAt,6);
 // The finishing road continues the parking lane at the lane's own width.
 sectionAt(11);path('tail');to('x',site.finish+front);section.finish=mark('end',front);
 section.to=end();close();
 const box=[Math.min(...points.map(q=>q.x))-18,Math.min(...points.map(q=>q.y))-18,Math.max(...points.map(q=>q.x))+18,Math.max(...points.map(q=>q.y))+18];
 return {site,points,sections,roads,tasks,marks,box,length:distance,limit:distance/(15/3.6)+520};
}
