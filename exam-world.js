"use strict";
function examPolygon(vertices){
 const path=new Path2D();vertices.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();return path;
}
function ribbon(points,left,right){
 const edge=side=>points.map((p,i)=>local(p,0,typeof side==='number'?side:side[i]));return examPolygon([...edge(left),...edge(right).reverse()]);
}
// One-way lane: 3.75 m on straights. Bends gain up to 0.75 m on the inside
// and 0.4 m on the outside. The road is traced 3.7 m ahead of the rear axle,
// so the rear wheels cut the inside corner about eight points before the
// traced bend begins: the inside flare starts that early. The outside flare
// stays within the bend to keep the two lane lines apart.
// Left of the lane line lies a 1.25 m paved margin. Where the outer road and
// the inner loop run side by side the two margins meet, so the ground
// between the roads is pavement that may be crossed, like a centre line.
// Assumed values: the course diagram gives no widths.
const oneWay={left:2,right:1.75,outside:.4,inside:.75,taper:7,lag:8,margin:1.25};
function oneWayEdges(pts){
 const n=oneWay.taper,near=(list,i)=>list.slice(Math.max(0,i-n),i+n+1);
 const mean=(list,i)=>near(list,i).reduce((a,b)=>a+b,0)/near(list,i).length;
 const edge=side=>{
   const inner=pts.map((_,i)=>pts[Math.min(pts.length-1,i+oneWay.lag)].t===side?oneWay.inside:0);
   const outer=pts.map(p=>p.t===-side?oneWay.outside:0),core=outer.map((_,i)=>Math.min(...near(outer,i)));
   return pts.map((_,i)=>side*((side<0?oneWay.left:oneWay.right)+mean(inner,i)+mean(core,i)));
 };
 return [edge(-1),edge(1)];
}
function examLocal(base,x,y){const dx=x-base.x,dy=y-base.y;return [dx*cos(base.a)+dy*sin(base.a),-dx*sin(base.a)+dy*cos(base.a)]}
// Traced points of one road with the signed offsets of the pavement edges
// (left, right) and of the bus's own lane within it (lane).
function examStrip(road){
 const pts=road.points.slice();
 const extend=(q,l)=>{const [x,y]=local(q,l);return {...q,x,y,t:0}};
 // Offset along the pavement normal, not the steering direction.
 // Use central differences on the projected trace through each bend.
 for(let i=1;i<pts.length-1;i++){
   const a=pts[i-1],b=pts[i+1];
   pts[i].a=Math.atan2(b.y-a.y,b.x-a.x);
 }
 pts.unshift(extend(pts[0],-4));pts.push(extend(pts.at(-1),4));
 const flat=side=>pts.map(()=>side);
 if(road.kind==='one'){const lane=oneWayEdges(pts);return {pts,left:lane[0].map(l=>l-oneWay.margin),right:lane[1],lane}}
 if(road.kind==='curve')return {pts,left:flat(-2.1),right:flat(2.1),lane:[flat(-2.1),flat(2.1)]};
 if(road.kind==='tail')return {pts,left:flat(parkLane[0][1]),right:flat(parkLane[2][1]),lane:[flat(parkLane[0][1]),flat(parkLane[2][1])]};
 return {pts,left:flat(-3.5),right:flat(3.5),lane:[flat(-.12),flat(3.5)]};
}
// Detection lines exist only around the four task courses (crank, curve,
// direction change, parallel parking), where a wheel on one costs points.
// They are drawn black so they cannot be taken for a yellow lane line.
const sensorInk='#0c0e11';
// A task course after footage of the Seobu test site: pale concrete, a
// yellow solid line, a thin black detection line touching its outer edge,
// more concrete and then a raised kerb whose face is in shade. Each entry is
// [outer reach in metres from the driving surface, colour], outermost first.
// Widths are read off the footage by eye, and the black line is drawn about
// twice as wide as it looks there so that it survives the cab-view texture.
// A front tyre whose centre is on the inner edge of the yellow line has its
// outer face at the black line.
const courseConcrete='#a9aca6';
const courseEdge=[[.80,'#989b94'],[.64,'#565953'],[.60,courseConcrete],[.23,sensorInk],[.15,'#f2c92e']];
// Mouth of the direction-change bay in the exam, in the bay's own frame: x
// east, y south, the edge of the junction road 17.5 m south of the bay
// centre. The course diagram draws the bay opening straight onto the road
// with rounded corners. The bus turns in from the near lane and then keeps
// to the left line for the swing, so until it is straight its outer front
// wheel runs up to 0.8 m outside the 5.2 m lane: the mouth is 1.6 m wider on
// that side and narrows to the lane short of the garage arm. On the way out
// the outer front wheel swings over the centre line as far as 12.5 m west of
// the bay centre, which sets the west end. Assumed shape, sized to leave
// 0.6 m around the wheels of the reference route.
const turnBay=[[-2.6,13],[-2.6,2.6],[-10.6,2.6],[-10.6,-2.6],[-2.6,-2.6],[-2.6,-10.6],[2.6,-10.6],[2.6,13]];
const turnMouth={road:17.5,west:13.5,east:10,wide:4.2};
function cubic(a,b,c,d,n=14){
 return Array.from({length:n+1},(_,i)=>{const t=i/n,u=1-t;return [0,1].map(k=>u*u*u*a[k]+3*u*u*t*b[k]+3*u*t*t*c[k]+t*t*t*d[k])});
}
// Wound like the bay polygon so that the two overlap without a hole.
function examTurnMouth(){
 const {road,west,east,wide}=turnMouth;
 return [[2.6,4.2],...cubic([2.6,10.5],[2.6,14.5],[6,road],[east,road]),
   ...cubic([-west,road],[-8.5,road],[-wide,15.5],[-wide,12.5]),...cubic([-wide,7.4],[-wide,5.4],[-2.6,5.6],[-2.6,4.2])];
}
// Mouth of the parallel-parking lane in the exam, in the lane's own frame: x
// along the lane in the direction of travel, y to the right, the bay centre
// at the origin. The bus comes out of the junction on a half-circle and
// reaches the lane over the road that runs south from the junction, whose
// near edge is 12.5 m short of the bay centre (arm). The corner on the bay
// side is rounded for the inner rear wheel. On the other side the outer
// front wheel runs within 0.15 m of the lane edge, so the lane is 0.85 m
// wider there (wide) until the bus is straight. The last 0.3 m of the far
// side leans in to stay under the asphalt of that road, which bends away
// there. Assumed shape, sized to leave 0.6 m around the wheels of the
// reference route.
const parkLane=[[-9,-2.6],[19,-2.6],[19,2.5],[7.5,2.5],[7.5,6],[-7.5,6],[-7.5,2.5],[-9,2.5]];
const parkMouth={arm:-12.5,wide:-3.45,front:[[-19.5,-3.75],[-12.5,-3.75],[-12.5,11.75],[-19.5,11.75]]};
function examParkMouth(){
 const {arm,wide}=parkMouth;
 return [...cubic([-8.6,2.5],[-10.4,2.5],[arm,6.25],[arm,10.25]),[arm,-2.75],[arm-.3,wide],...cubic([-4,wide],[-2.5,wide],[-2,-2.6],[-.5,-2.6])];
}
// A yellow line is drawn only for the strip being driven and the one ahead.
// The route passes the junction four times and leaves the direction-change
// bay beside the road it came in on; with every strip's line painted at once
// the lines of other passes read as the line to follow.
const examLineAhead=45,examLineExit=20,examLineBehind=8;
function examLineShown(line){const s=exam.layout.points[exam.cursor].s;return s>=line.show&&s<=line.hide}
function prepareExamWorld(layout){
 const surfaces=[],lanes=[],dividers=[],sensors=[],mouths=[],route=layout.points;
 let last=null;
 for(const road of layout.roads){
   if(road.points.length<2)continue;
   const {pts,left,right,lane}=examStrip(road);
   const surface=ribbon(pts,left,right);
   surfaces.push(surface);if(road.kind==='curve')sensors.push(surface);
   lanes.push({path:ribbon(pts,...lane),from:road.from,to:road.to});
   // Yellow line: the centre of a two-way road, the left lane line of a one-way road.
   const line=road.kind==='lane'?pts:road.kind==='one'?pts.map((p,i)=>{const [x,y]=local(p,0,lane[0][i]);return {x,y}}):null;
   if(line){
     let show=route[road.from].s-examLineAhead;
     // After a task course the line appears for the way out only: from the
     // last change of direction inside the course, or shortly before its end.
     if(last&&road.from>last.to){
       let k=road.from;while(k>last.to&&route[k-1].dir===route[road.from].dir)k--;
       show=k>last.to?route[k].s:route[road.from].s-examLineExit;
     }
     dividers.push({pts:line,from:road.from,to:road.to,show,hide:route[road.to].s+examLineBehind});
   }
   last=road;
 }
 for(const task of layout.tasks){
   let shape;
   // The mouths join straight pavement. Rounding their ends would cut
   // two notches into the road immediately before the next ribbon starts.
   if(task.idx===3)shape=poly(
     [[-16,-2.35],[-2.35,-2.35],[-2.35,-22.05],[10,-22.05],
      [10,-17.35],[2.35,-17.35],[2.35,2.35],[-16,2.35]],
     [0,1.5,1.5,0,0,1.5,1.5,0]);
   if(task.idx===5)shape=poly(turnBay,[0,1.5,1.5,1.5,1.5,1.5,1.5,0]);
   if(task.idx===9)shape=poly(parkLane,.12);
   const world=new Path2D(),q=task.base,place=new DOMMatrix().translate(q.x,q.y).rotate(q.a*180/PI);
   world.addPath(shape,place);
   // In front of a mouth the whole road width is the bus's own while it
   // turns in or out, and the centre line of the road it turns from is left
   // open as at a junction.
   const open=(mouth,front,from,to)=>{
     const path=new Path2D();path.addPath(examPolygon(front),place);
     world.addPath(examPolygon(mouth),place);mouths.push({path,from,to});lanes.push({path,from,to});
   };
   if(task.idx===5){
     const {road,west,east}=turnMouth;
     open(examTurnMouth(),[[-west,road],[east,road],[east,road+7],[-west,road+7]],task.pass.from,task.pass.to);
   }
   if(task.idx===9){
     const at=layout.sections.findIndex(s=>s.base===task.base);
     open(examParkMouth(),parkMouth.front,layout.sections[at-1].from,layout.sections[at].from);
   }
   surfaces.push(world);sensors.push(world);lanes.push({path:world});
 }
 const crossing=examPolygon([[-7,-7],[7,-7],[7,7],[-7,7]]);surfaces.push(crossing);lanes.push({path:crossing});
 layout.surfaces=surfaces;layout.lanes=lanes;layout.dividers=dividers;layout.sensors=sensors;layout.mouths=mouths;
 layout.all=new Path2D();for(const path of surfaces)layout.all.addPath(path);
 layout.arrows=examArrows(layout);
}
// Direction arrows are fixed to the ground about every 12 m. One that would
// lie on a stop line, crossing, rail or slope marking moves up to 5 m along
// the route, or is left out. Values are the painted lengths past each mark.
const examPaint={start:.5,end:.5,cross:6.3,signal:4.3,rail:4.6,hill:11.3,shiftStart:.14,shiftEnd:.14};
function examArrows(layout){
 const pts=layout.points,arrows=[];
 const clear=p=>{
   const [x,y]=local(p,2);
   return layout.marks.every(m=>{const [dx,dy]=examLocal(m,x,y);return dx<-1.8||dx>examPaint[m.kind]+1.8||dy<-6.6||dy>3.5});
 };
 let k=0;
 for(let s=6;s<layout.length;s+=12){
   while(k<pts.length-1&&pts[k].s<s)k++;
   for(const shift of [0,1,-1,2,-2,3,-3,4,-4,5,-5]){
     let i=k;
     while(i<pts.length-1&&pts[i].s<s+shift)i++;
     while(i>0&&pts[i].s>s+shift)i--;
     if(clear(pts[i])){arrows.push(i);break}
   }
 }
 return arrows;
}
// A road's lane is the bus's own from 13.5 m before the stretch it serves to
// 13.5 m after: the front wheels reach a road 5.4 m ahead of the rear axle and
// the pavement is drawn up to 7.7 m ahead of it. Drill pavements and the
// junction box always count.
const examOwnLane=30;
function examContains(x,y,margin=0,lane=false){
 const k=exam.cursor,own=l=>l.from===undefined||k>=l.from-examOwnLane&&k<=l.to+examOwnLane;
 const paths=lane?exam.layout.lanes.filter(own).map(l=>l.path):exam.layout.surfaces;mask.lineWidth=Math.max(.01,2*margin);
 return paths.some(p=>mask.isPointInPath(p,x,y)||(margin>0&&mask.isPointInStroke(p,x,y)));
}
// Off the pavement but within reach of a task course: on its detection line.
function examSensed(x,y){mask.lineWidth=1.3;return exam.layout.sensors.some(p=>mask.isPointInStroke(p,x,y))}
function drawExamRoad(groundOnly){
 const layout=exam.layout;
 // Pavement edge: a thin yellow line along the connecting roads; yellow
 // line, black detection line and kerb around the task courses. Only the
 // half of each stroke outside the pavement shows. The asphalt of the
 // connecting roads covers the course edge where a road enters a course,
 // which opens the mouth, and the concrete then covers whatever part of
 // that road reaches into the course.
 const roads=layout.surfaces.filter(path=>!layout.sensors.includes(path));
 g.lineJoin='round';
 for(const path of roads)stroke(path,'#e9bc50',.26);
 for(const [reach,colour] of courseEdge)for(const path of layout.sensors)stroke(path,colour,2*reach);
 g.fillStyle='#606b75';for(const path of roads)g.fill(path);
 g.fillStyle=courseConcrete;for(const path of layout.sensors)g.fill(path);
 for(const divider of layout.dividers){
   if(!examLineShown(divider))continue;
   const pts=divider.pts,path=new Path2D();let pen=false;for(const p of pts){
     // No centre line across the junction box, on the course concrete or,
     // for the road the bus turns from, in front of a course mouth.
     if(Math.abs(p.x)<7&&Math.abs(p.y)<7||layout.mouths.some(m=>divider.to>=m.from&&divider.from<=m.to&&mask.isPointInPath(m.path,p.x,p.y))
       ||layout.sensors.some(world=>mask.isPointInPath(world,p.x,p.y))){pen=false;continue}
     if(!pen)path.moveTo(p.x,p.y);else path.lineTo(p.x,p.y);pen=true;
   }stroke(path,'#efbd51',.13);
 }
 for(const m of layout.marks)at(m.x,m.y,m.a,()=>{
   if(m.kind==='shiftStart'||m.kind==='shiftEnd'){
     if(m.kind==='shiftStart')rect(0,-1.74,shiftLength,3.48,'#32d29944');
     rect(-.14,-1.74,.28,3.48,'#fff');
     shiftSign(-10,1.72,m.kind==='shiftStart');
   }else if(m.kind==='hill'){
     for(const x of [0,11])rect(x,-1.72,.3,3.44,'#fff');
     for(let x=1;x<10;x+=1.5)line([[x,-1.65],[x+.8,1.65]],'#eee6b67a',.13);
   }else{
     rect(0,-1.74,m.kind==='start'||m.kind==='end'?.5:.3,3.48,'#f6f5ec');
     if(m.kind==='cross'||m.kind==='signal')for(let y=-5;y<1.6;y+=.78)rect(2.3,y,m.kind==='cross'?4:2,.4,'#f6f5ec');
     if(m.kind==='rail'){for(let y=-5.25;y<1.7;y+=.35)rect(2.3,y,2.3,.14,'#8c735e');for(const x of [2.7,4.2])rect(x-.085,-5.25,.17,7,'#d5d9d5')}
   }
 });
 for(const t of layout.tasks)at(t.base.x,t.base.y,t.base.a,()=>{
   if(t.idx===5)rect(model.tLine-model.lineHalfWidth,-2.48,2*model.lineHalfWidth,4.96,'white');
   if(t.idx===9){rect(-7.5,model.parkingLine-model.lineHalfWidth,15,2*model.lineHalfWidth,'white');line([[-7.5,2.5],[7.5,2.5]],'#f5f7f3',.12,[.6,.55])}
 });
 const pts=layout.points,start=pts[exam.cursor].s;
 for(const k of layout.arrows){const p=pts[k];if(p.s>=start&&p.s<start+58)arrow(...local(p,2),p.a+(p.dir<0?PI:0))}
 if(!groundOnly&&exam.section.idx===6){const m=exam.section.stop;label(...local(m,2,2.6),exam.red?'정지 신호':exam.section.phase===1?'← 좌회전 신호':'진행 신호',exam.red?'#a64436':'#187759')}
}
