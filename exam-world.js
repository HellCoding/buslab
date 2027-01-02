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
// Ground and facilities of the site, after a 2026 ride video of the Seobu
// large-vehicle test (filmed from a rear seat in winter) and the course
// diagram: dry straw-coloured lawn on the islands, pale worn asphalt with
// concrete kerbs, a low yellow-and-black concrete barrier round the outer
// road, a green noise wall behind it on the south and east, bare trees, white
// booths with yellow roofs, warning signs, cones and yellow-painted tyres.
// Colours are read off the video by eye. Positions and sizes are assumed: the
// passenger's view is distorted and is not used to measure anything.
// The map and the cab views paint the ground with the same colours; mirrors.js
// adds grain to the six lawn and asphalt tones by their exact values. Those
// six end in the same two bits in each channel (red 10, green 01, blue 11),
// which lets it turn away other texels with one test: keep that when
// changing one.
const siteInk={lawn:'#c6bd9f',lawnDark:'#beb193',lawnLight:'#cec5a7',asphalt:'#8a8d8f',patch:'#82858b',patchLight:'#929597',
  crack:'#63676b',kerb:'#cbc9bf',kerbShade:'#8f8e87',edge:'#e9bc50',barrier:'#f0c63c',barrierInk:'#25282b',fence:'#5ab293'};
// Facility sizes in metres (assumed). gap: the barrier stands this far outside
// the straight edge of the outer road. In the video it stands at the road
// edge, but on the reference route the front corner of the bus swings over
// the verge outside the bends (2 m beyond the road edge where it turns onto
// the road of the level crossing) and the signs need room in front of it, so
// it is kept clear: examScenery() moves a side further out where the body
// reaches further. sign: a sign post's distance to the right of the lane's
// centre, which leaves 1.3 m between the plate and the side of a bus in
// mid-lane (tests/scenery-probe.js).
const siteFacility={gap:2.1,corner:11,barrier:.8,fence:4.2,fenceBack:5,sign:3.1,clear:.5};
function newScene(){return {walls:[],props:[],trees:[],lawn:[],wear:[]}}
// Soft patches of lighter and darker lawn, one path for each tone.
function lawnPatches(scene,x0,y0,x1,y1){
 scene.lawnBox=[x0,y0,x1,y1];
 for(const tone of [siteInk.lawnDark,siteInk.lawnLight]){
   const path=new Path2D(),n=Math.round((x1-x0)*(y1-y0)/260);
   for(let i=0;i<n;i++){
     const x=x0+rand()*(x1-x0),y=y0+rand()*(y1-y0),rx=1.8+rand()*4.2,ry=1+rand()*2,turn=rand()*PI;
     path.moveTo(x+rx*cos(turn),y+rx*sin(turn));path.ellipse(x,y,rx,ry,turn,0,2*PI);
   }
   scene.lawn.push([path,tone]);
 }
}
// Repair patches and sealed cracks of old asphalt. `spots` are poses on the
// asphalt and `inside` tells whether a point is asphalt with room to spare:
// a mark is kept only if all of it is.
function asphaltWear(scene,spots,inside){
 const dark=new Path2D(),light=new Path2D(),cracks=new Path2D();
 for(const q of spots){
   const k=rand(),c=cos(q.a),s=sin(q.a);
   if(k<.55){
     const l=1.6+rand()*3.4,w=.8+rand()*.9,box=[[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]].map(([u,v])=>[q.x+u*c-v*s,q.y+u*s+v*c]);
     if(!box.every(([x,y])=>inside(x,y)))continue;
     const path=k<.33?dark:light;box.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));path.closePath();
   }else{
     const line=[];let v=rand()*.6-.3;
     for(let u=0,n=4+Math.floor(rand()*5);n>0;n--,u+=.7+rand()*.6){v+=rand()*.5-.25;line.push([q.x+u*c-v*s,q.y+u*s+v*c])}
     if(!line.every(([x,y])=>inside(x,y)))continue;
     line.forEach(([x,y],i)=>i?cracks.lineTo(x,y):cracks.moveTo(x,y));
   }
 }
 scene.wear.push([dark,siteInk.patch,0],[light,siteInk.patchLight,0],[cracks,siteInk.crack,.06]);
}
// A wall is a line on the ground: kind 'barrier' (yellow and black) or
// 'fence' (green noise wall). Its face is painted in straight pieces of at
// most 12 m; `inward` is a point on the side it is seen from.
function siteWall(scene,kind,pts,closed,inward){
 const path=new Path2D(),pieces=[];pts.forEach(([x,y],i)=>i?path.lineTo(x,y):path.moveTo(x,y));if(closed)path.closePath();
 for(let i=closed?0:1;i<pts.length;i++){
   const [ax,ay]=pts[(i||pts.length)-1],[bx,by]=pts[i],l=Math.hypot(bx-ax,by-ay),n=Math.max(1,Math.ceil(l/12));
   let nx=(by-ay)/l,ny=-(bx-ax)/l;if((inward[0]-ax)*nx+(inward[1]-ay)*ny>0){nx=-nx;ny=-ny}
   for(let j=0;j<n;j++)pieces.push(ax+(bx-ax)*j/n,ay+(by-ay)*j/n,ax+(bx-ax)*(j+1)/n,ay+(by-ay)*(j+1)/n,l/n,nx,ny);
 }
 scene.walls.push({kind,path,pieces:new Float32Array(pieces),height:kind==='fence'?siteFacility.fence:siteFacility.barrier});
}
// Quarter arcs of a rectangle with rounded corners, clockwise on the map
// from the north-east corner. `corners` picks which of the four to trace.
function siteRing(x0,y0,x1,y1,r,corners=[0,1,2,3]){
 const pts=[],centre=[[x1-r,y0+r],[x1-r,y1-r],[x0+r,y1-r],[x0+r,y0+r]],n=Math.ceil(r*PI/2/1.2);
 for(const k of corners)for(let i=0;i<=n;i++){const a=(k-1)*PI/2+PI/2*i/n;pts.push([centre[k][0]+r*cos(a),centre[k][1]+r*sin(a)])}
 return pts;
}
// Trees: [x, y, crown radius, shade 0..1, beyond the barrier]. A shade above
// 0.78 is a pine; the others are bare.
function siteTree(scene,x,y,r,outside=0){
 if(scene.trees.some(t=>Math.hypot(x-t[0],y-t[1])<(r+t[2])*.8)||scene.props.some(q=>Math.hypot(x-q.x,y-q.y)<r+2.5))return;
 scene.trees.push([x,y,r,rand(),outside]);
}
function examScenery(layout){
 const scene=newScene(),{site}=layout,{gap,corner,sign,clear}=siteFacility,[bx0,by0,bx1,by1]=layout.box;
 const asphalt=layout.surfaces.filter(path=>!layout.sensors.includes(path));
 const paved=(x,y,margin)=>{mask.lineWidth=Math.max(.01,2*margin);return layout.surfaces.some(path=>mask.isPointInPath(path,x,y)||mask.isPointInStroke(path,x,y))};
 const onCourse=(x,y,margin)=>{mask.lineWidth=Math.max(.01,2*margin);return layout.sensors.some(path=>mask.isPointInPath(path,x,y)||mask.isPointInStroke(path,x,y))};
 prng=20260101;mask.lineJoin='round';
 lawnPatches(scene,bx0-12,by0-12,bx1+12,by1+12);
 // Wear follows the lane that the bus drives, a little ahead of the rear axle.
 const spots=[];for(let s=4+rand()*8,k=0;s<layout.length;s+=5+rand()*9){
   while(k<layout.points.length-1&&layout.points[k].s<s)k++;
   const q=layout.points[k],[x,y]=local(q,3,rand()*2.2-1.1);if(q.dir>0)spots.push({x,y,a:q.a+rand()*.08-.04});
 }
 asphaltWear(scene,spots,(x,y)=>!onCourse(x,y,1.2)&&[[0,0],[.35,0],[-.35,0],[0,.35],[0,-.35]].every(([dx,dy])=>asphalt.some(path=>mask.isPointInPath(path,x+dx,y+dy))));
 // Barrier round the outer road; the pavement edge is 1.75 m outside the
 // bus's path there. Where a corner of the body swings further out than
 // that on a bend, the whole side stands 1 m beyond its furthest reach.
 // Noise wall behind it from the north-east round to the south; west of
 // that stands the waiting room (the diagram's 대기실).
 const body=[1e9,1e9,-1e9,-1e9];
 for(const q of layout.points)for(const u of [front,-back])for(const v of [halfWidth,-halfWidth]){
   const [x,y]=local(q,u,v);body[0]=Math.min(body[0],x);body[1]=Math.min(body[1],y);body[2]=Math.max(body[2],x);body[3]=Math.max(body[3],y);
 }
 const x0=Math.min(site.west-1.75-gap,body[0]-1),x1=Math.max(site.east+1.75+gap,body[2]+1),y0=Math.min(site.north-1.75-gap,body[1]-1),y1=Math.max(site.south+1.75+gap,body[3]+1),behind=siteFacility.fenceBack,mid=[(x0+x1)/2,(y0+y1)/2];
 const ring=siteRing(x0,y0,x1,y1,corner);
 siteWall(scene,'barrier',ring,true,mid);
 siteWall(scene,'fence',[[18,y0-behind],...siteRing(x0-behind,y0-behind,x1+behind,y1+behind,corner+behind,[0,1]),[-24,y1+behind]],false,mid);
 const inRing=(x,y,d=0)=>{
   const cx=clamp(x,x0+corner,x1-corner),cy=clamp(y,y0+corner,y1-corner);
   return x>x0+d&&x<x1-d&&y>y0+d&&y<y1-d&&(x===cx||y===cy||Math.hypot(x-cx,y-cy)<corner-d);
 };
 // Everything below stands on lawn, clear of every pavement and of the body
 // of a bus on the reference route: 1.3 m for what is tall enough to show in
 // a mirror, 0.5 m for a cone, 0.9 m for the thin signal mast (it stands
 // where mirrors.js has always drawn the post of the lit signal, 2.6 m from
 // the lane's centre). A thing that would not is left out, so a changed
 // route cannot put one in the way. Returns whether it was placed.
 const swept=(x,y)=>{
   let least=Infinity;
   for(const q of layout.points){const [u,v]=examLocal(q,x,y),d=Math.hypot(Math.max(-back-u,0,u-front),Math.max(Math.abs(v)-halfWidth,0));if(d<least)least=d}
   return least;
 };
 const reach={booth:1.35,sign:.5,cone:.37,mast:.2};
 const put=(kind,base,dx,dy,more={},room=clear)=>{
   const [x,y]=local(base,dx,dy);
   if(kind!=='hut'&&(!inRing(x,y,.4)||swept(x,y)<reach[kind]+(kind==='cone'?.5:kind==='mast'?.9:1.3))||paved(x,y,room)||onCourse(x,y,room+.9))return false;
   scene.props.push({kind,x,y,a:base.a,...more});return true;
 };
 // A sign is tried at its place and then a little nearer or further along.
 const post=(type,base,dx)=>[0,3,-3,5,-6].some(shift=>put('sign',base,dx+shift,sign,{type}));
 const marks=kind=>layout.marks.filter(m=>m.kind===kind),task=k=>layout.tasks.find(t=>t.idx===k).base;
 put('hut',{x:-38,y:y1+behind+2.5,a:0},0,0,{w:17,d:6,h:3.6},0);
 for(const m of marks('start'))post('limit20',m,7);
 for(const m of marks('cross')){post('cross',m,-13);post('stop',m,-1.2)}
 for(const m of marks('hill'))post('slope',m,-8);
 // The signal head hangs 15 m past the stop line (mirrors.js): its mast
 // stands there beside the exit road, and a warning sign before the line.
 for(const m of marks('signal')){post('signal',m,-13);put('mast',m,15,2.6,{},.2)}
 // The front of the bus swings wide over the verge as it turns onto the
 // road of the level crossing. Where that leaves no room for the warning
 // sign, it goes above the stop sign (`up` metres) on the same post, like
 // the pair at the crosswalk in the video.
 for(const m of marks('rail')){
   const ahead=post('rail',m,-5.5);
   if(post('stop',m,-1.2)&&!ahead)scene.props.push({...scene.props[scene.props.length-1],type:'rail',up:.95});
 }
 for(const m of marks('shiftStart'))post('min20',m,-10);
 for(const m of marks('shiftEnd'))post('limit20',m,-10);
 // Crank: booths on the two lawns inside its corners, cones off the corners.
 const crank=task(3),bay=task(5),park=task(9);
 put('booth',crank,9,-8.5,{},1.5);put('booth',crank,-10.5,-11,{},1.5);
 for(const [x,y] of [[-4.2,-4.2],[4.2,-15.5],[-13,-4.6]])put('cone',crank,x,y);
 // Direction change: a booth beside the mouth, cones off the garage arm.
 put('booth',bay,-11.5,9.5,{},1.5);
 for(const [x,y] of [[-11.9,-4],[-11.9,4],[4.6,0]])put('cone',bay,x,y);
 // Parallel parking: the blue parking sign past the bay, a booth across the
 // lane and cones off the back corners of the bay.
 put('sign',park,9.6,4.7,{type:'park'});put('booth',park,-2,-9,{},1.5);
 for(const [x,y] of [[-8.7,7.2],[8.7,7.2]])put('cone',park,x,y);
 // Yellow tyres stand in front of the barrier round the south-east and
 // north-east bends and along the level crossing, as in the video.
 const tyres=[...siteRing(x0+.55,y0+.55,x1-.55,y1-.55,corner-.55,[0,1])];
 for(let y=site.rail-9;y<site.rail+9;y+=1.5)tyres.push([x1-.55,y]);
 let last=null;for(const [x,y] of tyres){
   if(last&&Math.hypot(x-last[0],y-last[1])<1.45)continue;last=[x,y];
   if(!paved(x,y,.9)&&swept(x,y)>.43+.5)scene.props.push({kind:'tyre',x,y,a:Math.atan2(y-mid[1],x-mid[0])});
 }
 // Bare trees and pines outside the barrier: one row in front of the line of
 // the noise wall (marked 1) and two behind it (marked 2), so that the cab
 // views can paint them in that order. A few small ones on wide lawns.
 [[3.2,7.5,1.5],[behind+4,6,2.1],[behind+9,7,2.4]].forEach(([off,stepLen,size],row)=>{
   const line=siteRing(x0-off,y0-off,x1+off,y1+off,corner+off);let run=rand()*stepLen;
   line.forEach(([x,y],i)=>{
     const [ax,ay]=line[(i||line.length)-1],l=Math.hypot(x-ax,y-ay);
     for(;run<l;run+=stepLen*(.75+rand()*.5)){
       const px=ax+(x-ax)*run/l+rand()*2-1,py=ay+(y-ay)*run/l+rand()*2-1;
       if(Math.abs(px+38)<11&&Math.abs(py-y1-behind-2.5)<5.5)continue;
       siteTree(scene,px,py,size*(.8+rand()*.5),row?2:1);
     }
     run-=l;
   });
 });
 for(let i=0;i<260&&scene.trees.filter(t=>!t[4]).length<16;i++){
   const x=x0+rand()*(x1-x0),y=y0+rand()*(y1-y0);
   if(inRing(x,y,5)&&!paved(x,y,7.5)&&swept(x,y)>4.5)siteTree(scene,x,y,1.1+rand()*.7);
 }
 return scene;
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
 layout.scene=examScenery(layout);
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
 // A concrete kerb outside the yellow edge line, then worn asphalt.
 // (Its 5 cm shade is for the map: in the ground texture it is under a texel.)
 if(!groundOnly)for(const path of roads)stroke(path,siteInk.kerbShade,.84);
 for(const path of roads)stroke(path,siteInk.kerb,.74);
 for(const path of roads)stroke(path,siteInk.edge,.26);
 for(const [reach,colour] of courseEdge)for(const path of layout.sensors)stroke(path,colour,2*reach);
 g.fillStyle=siteInk.asphalt;for(const path of roads)g.fill(path);
 for(const [path,colour,width] of layout.scene.wear){if(width)stroke(path,colour,width);else{g.fillStyle=colour;g.fill(path)}}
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
     // Parapets on both edges of the ramp; the cab views raise their own.
     if(!groundOnly)for(const y of [-5.47,1.97])barrierLine([[rampProfile[0][0],y],[rampProfile.at(-1)[0],y]]);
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
