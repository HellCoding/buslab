"use strict";

// Cameras share the driving model's world coordinates and course texture.
const drivingViews = (() => {
  const strip = id('mirrors');
  const toggle = id('mirror-toggle');
  const main = document.querySelector('main');
  const mapPanel=main.querySelector('.map');
  const planPanel=id('plan'),topline=id('topline'),coach=main.querySelector('.coach'),stats=main.querySelector('.stats'),controls=main.querySelector('.map-controls');
  const driverSeat={x:front-1.08,y:-.72,z:2.23};
  const lenses = [...strip.querySelectorAll('button')].map(button => {
    const surface = button.querySelector('canvas');
    return {button, surface, context: surface.getContext('2d'),
      side: Number(button.dataset.side), view: button.dataset.view};
  });
  let focused = null;
  let previous = '';
  let nextFrame = 0;
  const atlas = document.createElement('canvas');
  const terrain = atlas.getContext('2d', {willReadFrequently: true});
  const pixelsPerMetre = 17;
  const atlasSpan = 144;
  atlas.width = atlas.height = atlasSpan * pixelsPerMetre;
  let originX = 0, originY = 0, texels, atlasRoad, goalVisible, atlasProgress;

  function applyLayout() {
    const open = !strip.hidden;
    toggle.setAttribute('aria-pressed', String(open));
    main.classList.toggle('mirrors-off', !open);
    main.classList.toggle('mirrors-focused', open && Boolean(focused));
    strip.classList.toggle('focused', Boolean(focused));
    for (const lens of lenses) {
      const selected = lens === focused;
      lens.button.hidden = Boolean(focused) && !selected;
      lens.button.setAttribute('aria-pressed', String(selected));
      const name = lens.button.querySelector('.mirror-label').textContent;
      lens.button.setAttribute('aria-label', name + (selected ? ' 축소' : ' 확대'));
      lens.button.title = lens.button.getAttribute('aria-label');
    }
    previous = '';
    nextFrame = 0;
    dirty = true;
  }
  function toggleMirrors() {
    strip.hidden = !strip.hidden;
    try {localStorage.setItem('busLabMirrors', strip.hidden ? 'off' : 'on')} catch {}
    applyLayout();
  }
  toggle.addEventListener('click', toggleMirrors);
  for (const lens of lenses) lens.button.addEventListener('click', () => {
    focused = focused === lens ? null : lens;
    applyLayout();
  });
  window.addEventListener('keydown', event => {
    if (!orbit.active && keyLetter(event) === 'M' && !event.repeat && !event.metaKey && !event.ctrlKey &&
        !event.altKey && !modal.open && !document.body.classList.contains('open')) toggleMirrors();
  });
  // A shared cab link should show all mirrors without overwriting preferences.
  const query=new URLSearchParams(window.location.search);
  const openCab=query.get('view')==='cab';
  try {strip.hidden = !openCab && localStorage.getItem('busLabMirrors') === 'off'} catch {}
  applyLayout();
  new ResizeObserver(() => {previous = ''; nextFrame = 0}).observe(strip);

  // Render the original course markings into a world-space texture. This stays
  // independent of the overhead camera, screen size, map zoom and rotating view.
  function updateTerrain() {
    const showGoal = idx !== 5 || practice.entered || practice.hit;
    const progress=exam?Math.floor(exam.cursor/28):-1;
    if (atlasProgress===progress && road === atlasRoad && goalVisible === showGoal &&
        Math.abs(bus.x - originX - atlasSpan / 2) < 27 &&
        Math.abs(bus.y - originY - atlasSpan / 2) < 27) return;
    atlasProgress=progress;atlasRoad = road;
    goalVisible = showGoal;
    originX = Math.floor(bus.x) - atlasSpan / 2;
    originY = Math.floor(bus.y) - atlasSpan / 2;
    const previousContext = g;
    terrain.save();
    try {
      g = terrain;
      terrain.setTransform(pixelsPerMetre, 0, 0, pixelsPerMetre,
        -originX * pixelsPerMetre, -originY * pixelsPerMetre);
      terrain.fillStyle = siteInk.lawn;
      terrain.fillRect(originX, originY, atlasSpan, atlasSpan);
      const [lawn,lx,ly,lw,lh]=lawnImage(scenery());
      terrain.imageSmoothingEnabled=false;terrain.drawImage(lawn,lx,ly,lw,lh);
      roadArt(true);sceneArt(true);
      for(const xy of course.cones) cone(...xy);
    } finally {
      terrain.restore();
      g = previousContext;
    }
    const image = terrain.getImageData(0, 0, atlas.width, atlas.height);
    texels = new Uint32Array(image.data.buffer);
  }

  // A single virtual image for each side. Fit vertically so expanding the
  // mirror or a wide map strip never crops the near axle. Aim relative to
  // the rear flank, allowing room for the swept front tread at both locks.
  function lensCamera(side, width, height) {
    // Approximate framing from the supplied driver-side reference: rear
    // corner high in the glass and the front splash guard near the bottom.
    const eyeX=front+.64,eyeY=1.98,eyeZ=2.66;
    const [x,y]=local(bus,eyeX,side*eyeY);
    const pitch=.48,flat=cos(pitch),tilt=sin(pitch);
    const focal=height*1.13;
    const rearDepth=eyeX*flat+(eyeZ-.5)*tilt;
    const flank=focal*(eyeY-halfWidth)/rearDepth;
    // A slanted image plane keeps the lower, near sidewall clear of the
    // bezel. Apply the same offset to ground rays and all visible geometry.
    const skew=side*.065;
    const inset=Math.min(.57*width,.302*height);
    const centre=(side>0?0:width)+side*(inset+flank)+skew*.27*height;
    const fx=-cos(bus.a),fy=-sin(bus.a);
    return {x,y,z:eyeZ,forwardX:fx,forwardY:fy,rightX:fy,rightY:-fx,
      tilt,flat,skew,centre,horizon:height/2,focal};
  }
  function toCamera(camera, x, y, z) {
    const dx = x - camera.x, dy = y - camera.y;
    const lateral=dx*camera.rightX+dy*camera.rightY;
    const d=dx*camera.forwardX+dy*camera.forwardY,u=z-camera.z;
    return camera.tilt?[lateral,d*camera.flat-u*camera.tilt,d*camera.tilt+u*camera.flat]:[lateral,d,u];
  }
  function project(camera, point) {
    const down=-camera.focal*point[2]/point[1];
    return [camera.centre+camera.focal*point[0]/point[1]+(camera.skew||0)*down,
      camera.horizon+down];
  }
  function bodyPoints(camera,vertices){
    // Clip polygons crossing the mounting point before perspective division.
    return vertices.map(([x,y,z])=>toCamera(camera,...local(bus,x,y),
      z+(camera.bodyZ||0)+x*(camera.pitch||0)));
  }
  function drawBodyFace(context,camera,vertices,colour){
    fillProjected(context,camera,bodyPoints(camera,vertices),colour);
  }
  function fillProjected(context,camera,vertices3d,colour){
    context.beginPath();
    if(!appendProjected(context,camera,vertices3d))return;
    context.fillStyle=colour;
    context.fill();
  }
  function appendProjected(context,camera,vertices3d){
    const clipped = [];
    let tail = vertices3d.at(-1);
    for (const head of vertices3d) {
      const near = .22;
      if ((tail[1] >= near) !== (head[1] >= near)) {
        const t = (near-tail[1])/(head[1]-tail[1]);
        clipped.push([tail[0]+t*(head[0]-tail[0]),near,tail[2]+t*(head[2]-tail[2])]);
      }
      if (head[1] >= near) clipped.push(head);
      tail = head;
    }
    if (clipped.length < 3) return false;
    clipped.forEach((p,i) => {
      const xy = project(camera,p);
      if (i) context.lineTo(...xy); else context.moveTo(...xy);
    });
    context.closePath();
    return true;
  }
  // Shared with the orbit view. Offset both sidewalls normal to each wheel.
  function tyrePoint(axle,side,u,z,wall=1){
    const turn=axle?wheelSteer(bus.turn,side):0;
    const width=wall*side*(axle?model.frontHalfTread:model.rearHalfTread);
    return [axle+u*cos(turn)-width*sin(turn),
      side*(axle?frontTrack:rearTrack)+width*cos(turn)+u*sin(turn),z];
  }
  // The outer panel is opaque down to its sill, except for the two arches.
  // Its silhouette is projected with the same camera as the tyre surfaces.
  const sill=.36,archCentre=.53,archRadius=.60;
  function wheelArch(axle,side){
    const y=side*halfWidth;
    const edge=[[axle-archRadius,y,sill]];
    for(let i=0;i<=20;i++){
      const a=PI*(1-i/20);
      edge.push([axle+archRadius*cos(a),y,archCentre+archRadius*sin(a)]);
    }
    edge.push([axle+archRadius,y,sill]);
    return edge;
  }
  // The reference is the lower white return AHEAD of the wheel opening.
  // Fixed to the body, not the rotating tyre. Dimensions are visual estimates.
  const guardX=wb+archRadius,guardBottom=.22;
  function guardTip(side){return [guardX,side*halfWidth,guardBottom]}
  function guardProfile(side){
    const y=side*halfWidth;
    return [guardTip(side),[guardX+.18,y,guardBottom],[front-.35,y,.27],
      [front-.24,y,sill]];
  }
  function sidePanel(side){
    const y=side*halfWidth;
    return [[-back,y,sill],...wheelArch(0,side),...wheelArch(wb,side),...guardProfile(side),
      [front,y,sill],[front,y,bodyHeight],[-back,y,bodyHeight]];
  }
  // A steered tyre can protrude beyond the side panel. Split those faces
  // in vehicle coordinates before perspective division.
  function outsidePanel(vertices,side){
    const out=[];
    let a=vertices.at(-1),da=a[1]*side-halfWidth;
    for(const b of vertices){
      const db=b[1]*side-halfWidth;
      if((da>=0)!==(db>=0)){
        const f=da/(da-db);
        out.push([a[0]+f*(b[0]-a[0]),side*halfWidth,a[2]+f*(b[2]-a[2])]);
      }
      if(db>=0)out.push(b);
      a=b;da=db;
    }
    return out;
  }
  function mirrorWheel(camera,axle,side){
    const turn=axle?wheelSteer(bus.turn,side):0;
    const [cx,cy]=local(bus,axle,side*(axle?frontTrack:rearTrack));
    const dx=camera.x-cx,dy=camera.y-cy,normal=bus.a+turn;
    const along=dx*cos(normal)+dy*sin(normal);
    const above=camera.z-(camera.bodyZ||0)-axle*(camera.pitch||0)-tyreRadius;
    const ring=(r,wall=1)=>Array.from({length:32},(_,i)=>{
      const a=i*PI/16;
      return tyrePoint(axle,side,r*cos(a),tyreRadius+r*sin(a),wall);
    });
    const phase=bus.roll?.[(axle?0:2)+(side>0?1:0)]??0;
    // Keep the contact patch and the circular silhouette fixed. Only the
    // surface detail rotates, so a polygon vertex cannot lift the axle.
    const polar=(r,a,wall=1)=>tyrePoint(axle,side,r*cos(a),tyreRadius+r*sin(a),wall);
    const outer=ring(tyreRadius),inner=ring(tyreRadius,-1),faces=[];
    for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length,a=(i+.5)*PI/16;
      if(along*cos(a)+above*sin(a)<=tyreRadius)continue;
      faces.push([[outer[i],outer[j],inner[j],inner[i]],sin(a)>.35?'#303942':'#232c33']);
    }
    // Grooves on the shoulder remain visible when the hub turns away.
    // Uneven spacing and a single valve give a once-per-revolution cue.
    for(let i=0;i<14;i++){
      const a=phase+i*PI/7+.055*sin(i*PI/7);
      if(along*cos(a)+above*sin(a)<=tyreRadius)continue;
      const edge=(angle,wall)=>polar(tyreRadius,angle,wall);
      const width=i===0 ? .12 : .065;
      faces.push([[edge(a,1),edge(a+.075,0),edge(a,-1),edge(a+width,-1),
        edge(a+.075+width,0),edge(a+width,1)],i===0?'#63707a':'#121c24']);
    }
    // Never expose the axle-side cap, or a hub facing away from the glass.
    const facing=side*(dy*cos(normal)-dx*sin(normal));
    if(facing>(axle?model.frontHalfTread:model.rearHalfTread)){
      // Rear hub trim projects from the recessed dual tyres, inside the
      // body width. Keep the ground contact and outside tyre width unchanged.
      faces.push([outer,'#10171d'],[ring(.434),'#27313b'],[ring(.343),'#141e26']);
      // Sidewall embossing, with a long and short group so speed and
      // direction can be read even when several studs pass between frames.
      function band(r0,r1,offset,span,wall,colour){
        const sweep=(r,i)=>polar(r,phase+offset+span*i/4,wall);
        const strip=[];
        for(let i=0;i<=4;i++)strip.push(sweep(r1,i));
        for(let i=4;i>=0;i--)strip.push(sweep(r0,i));
        faces.push([strip,colour]);
      }
      band(.362,.411,.06,.49,1,'#939da4');
      band(.362,.411,.60,.14,1,'#939da4');
      band(.365,.397,3.2,.29,1,'#626f79');
      const rim=axle?1:(halfWidth-rearTrack-.008)/model.rearHalfTread;
      const lip=ring(.306,rim);
      if(!axle){
        const base=ring(.306);
        for(let j=0;j<base.length;j++){
          const k=(j+1)%base.length;
          faces.push([[base[j],base[k],lip[k],lip[j]],'#667680']);
        }
      }
      faces.push([lip,'#c7d0d4'],[ring(.277,rim),'#81919d'],
        [ring(.249,rim),'#adbac3'],[ring(.145,rim),'#53616e'],
        [ring(.113,rim),'#293744'],[ring(.074,rim),'#556570']);
      function detail(r,a,size,colour){
        const x=r*cos(a),z=tyreRadius+r*sin(a);
        const poly=Array.from({length:8},(_,j)=>tyrePoint(axle,side,
          x+size*cos(j*PI/4),z+size*sin(j*PI/4),rim));
        faces.push([poly,colour]);
      }
      for(let i=0;i<8;i++){
        const a=phase+i*PI/4;
        detail(.203,a,.041,'#14212b');
        detail(.125,a+PI/8,.017,'#e6edf0');
      }
      band(.252,.300,.27,.26,rim,'#303d47');
      detail(.269,phase+PI/8,.018,'#f6c25f');
    }
    return faces;
  }
  function drawBusSide(context,camera,side,glass,flashing=false) {
    const face = (x1,x2,z1,z2,colour) => drawBodyFace(context,camera,
      [[x1,side*halfWidth,z1],[x2,side*halfWidth,z1],[x2,side*halfWidth,z2],[x1,side*halfWidth,z2]],colour);
    // Contact shadows follow the same wheel pose as the tread and lane lines.
    for(const axle of [0,wb]){
      const shadow=Array.from({length:24},(_,i)=>{
        const a=i*PI/12;
        return tyrePoint(axle,side,.31*cos(a),.005,1.27*sin(a));
      });
      drawBodyFace(context,camera,shadow,'#080f17a8');
    }
    const paint=(points,colour)=>drawBodyFace(context,camera,points,colour);
    // One livery, arch opening, lamp and splash-guard profile for both
    // mirror views and the exterior camera. The right step follows the lip.
    const white=glass?'#eaf0f4':'#c9d9e5';
    face(-back,front,sill,bodyHeight,'#f2ae34');
    face(-back,front,2.94,bodyHeight,'#ffe18a');
    face(-back,front,sill,1.205,white);
    face(-back,front,sill,sill+.05,'#8199ab');
    face(-back,front,1.205,1.24,'#b58426');
    face(-back+.08,front-.10,1.55,2.90,'#132531');
    for(let x=-back+.15;x<front-.4;x+=1.31){
      const end=Math.min(x+1.22,front-.13);
      face(x,end,1.64,2.80,glass||'#425e70');
      face(x,end,2.43,2.47,'#223541');
      face(x,end,2.62,2.78,'#d7f1ff36');
    }
    for(const x of [1.4,2.72,4.10,guardX+.18])face(x,x+.017,sill,1.20,'#889dad');
    if(side===1)for(const x of [1.28,guardX+.22]){
      face(x,x+1.25,sill,2.86,'#13202b');
      for(const l of [x+.04,x+.65]){
        face(l,l+.56,.41,2.79,white);
        face(l+.045,l+.515,.56,2.67,glass||'#243c4c');
        face(l+.045,l+.515,1.12,1.18,'#aec5ce');
      }
      face(x,x+1.25,sill,sill+.038,'#738797');
    }
    face(-back,-back+.10,.38,2.92,'#684f30');
    face(-back+.04,-back+.27,.65,1.18,'#b02f1e');
    face(-back+.04,-back+.27,.86,.95,'#ffe68b');
    for(let i=0;i<5;i++)face(-back+.46,-1.17,.62+i*.098,.67+i*.098,'#516675');
    for(const x of [-2.74,2.72,guardX-.035]){
      face(x-.014,x+.142,1,1.088,'#6b5c4f');
      face(x,x+.128,1.01,1.078,flashing?'#fff286':'#e86c12');
      face(x+.02,x+.10,1.052,1.069,'#ffb63d');
    }
    const y=side*halfWidth;
    paint([[guardX,y,sill+.05],...guardProfile(side),[front-.24,y,sill+.05]],white);
    if(side===1)face(guardX+.22,front-.36,.26,.35,'#718697');
    face(guardX,guardX+.17,guardBottom,.43,'#f3f8fc');
    face(guardX,guardX+.029,guardBottom,.72,'#9fb6c7');
    face(guardX+.036,guardX+.075,guardBottom,1.00,'#f4f9fe');
    face(guardX+.17,guardX+.185,guardBottom+.015,.57,'#8296a4');
    face(guardX,guardX+.17,guardBottom,guardBottom+.016,'#506577');
    const faces=[];
    for(const axle of [0,wb]){
      paint(wheelArch(axle,side),'#131c23');
      faces.push(...mirrorWheel(camera,axle,side));
    }
    context.save();
    context.beginPath();
    context.rect(0,0,context.canvas.width,context.canvas.height);
    appendProjected(context,camera,bodyPoints(camera,sidePanel(side)));
    context.clip('evenodd');
    for(const [poly,colour] of faces)paint(poly,colour);
    context.restore();
    // Only the portion physically outside the body can cover a painted panel.
    for(const [poly,colour] of faces){
      const visible=outsidePanel(poly,side);
      if(visible.length>=3)paint(visible,colour);
    }
  }
  // Distances along the ramp are relative to the first white stop marking.
  // The first and last stop stripes are 1 m inside the 13 m ascent.
  // 12% uphill, a 4 m crest and 8% downhill.
  const ramp=rampProfile;
  function roadHeight(x){
    for(let i=1;i<ramp.length;i++){
      const [a,za]=ramp[i-1],[b,zb]=ramp[i];
      if(x>=a&&x<=b)return za+(zb-za)*(x-a)/(b-a);
    }
    return 0;
  }
  function applyGrade(camera){
    const base=exam?exam.layout.marks.find(m=>m.kind==='hill'):idx===2||idx===clutchCourse?{x:-6,y:0,a:0}:null;
    if(!base)return;
    const [rear,side]=examLocal(base,bus.x,bus.y);
    if(rear< -60||rear>65||Math.abs(side)>12)return;
    const forward=cos(bus.a-base.a);
    const ahead=(camera.x-bus.x)*cos(bus.a)+(camera.y-bus.y)*sin(bus.a);
    const rearZ=roadHeight(rear);
    const pitch=(roadHeight(rear+wb*forward)-rearZ)/wb;
    // Lift the body on its axles and rotate the horizon with the chassis.
    if(side>=(exam?-5.25:-2.6)&&side<=(exam?1.75:2.6)){
      camera.bodyZ=rearZ;camera.pitch=pitch;
      camera.z+=rearZ+ahead*pitch;
      camera.horizon+=camera.focal*pitch*(camera.forwardX*cos(bus.a)+camera.forwardY*sin(bus.a));
    }
    camera.ramp=base;
  }
  function drawRamp(context,camera){
    const base=camera.ramp;
    if(!base)return;
    const left=exam?-5.25:-2.6,right=exam?1.75:2.6;
    const reverse=camera.forwardX*cos(base.a)+camera.forwardY*sin(base.a)<0;
    function face(vertices,colour){
      const points=vertices.map(([x,y,z=0])=>toCamera(camera,...local(base,x,y),roadHeight(x)+z));
      fillProjected(context,camera,points,colour);
    }
    const stripe=(a,b,l,r,colour)=>face([[a,l],[b,l],[b,r],[a,r]],colour);
    for(const i of reverse?[1,2,3]:[3,2,1]){
      const a=ramp[i-1][0],b=ramp[i][0];
      for(const y of [left,right]){
        face([[a,y,-roadHeight(a)],[b,y,-roadHeight(b)],[b,y],[a,y]],'#7d898b');
      }
      stripe(a,b,left,right,['','#697782','#606b76','#55616b'][i]);
      if(exam&&examLineShown(exam.layout.dividers[0]))stripe(a,b,-1.82,-1.68,'#ffc750');
      if(i===1){
        const width=exam?1.72:2.5;
        stripe(0,.3,-width,width,'#fff');
        stripe(11,11.3,-width,width,'#fff');
        for(let x=1;x<10;x+=1.5){
          face([[x,-width],[x+.19,-width],[x+.99,width],[x+.8,width]],'#e4dfbc');
        }
      }
      for(const y of [left,right]){
        const inner=y===left?1:-1;
        stripe(a,b,y,y+inner*.13,'#ffce59');
        // Yellow-and-black parapet, like the barrier round the site.
        face([[a,y],[b,y],[b,y,.75],[a,y,.75]],siteInk.barrier);
        for(let x=Math.ceil(a/1.5)*1.5;x<b-.05;x+=1.5){
          const end=Math.min(x+.75,b),lean=Math.min(.3,b-end);
          face([[x,y],[end,y],[end+lean,y,.75],[x+lean,y,.75]],siteInk.barrierInk);
        }
        face([[a,y,.75],[b,y,.75],[b,y-inner*.22,.75],[a,y-inner*.22,.75]],'#cfae33');
      }
    }
  }

  // The six lawn and asphalt tones as texels (ABGR). Ground of exactly these
  // colours gets grain; lines, kerbs and blended edges are left as painted.
  const texel=hex=>{const n=parseInt(hex.slice(1),16);return (0xff000000|(n&255)<<16|n&0xff00|n>>>16)>>>0};
  const tones=[siteInk.lawn,siteInk.lawnDark,siteInk.lawnLight,siteInk.asphalt,siteInk.patch,siteInk.patchLight].map(texel),[lawn0,lawn1,lawn2,tar0,tar1,tar2]=tones;
  // The bits on which the six agree, and their values there. One test on
  // them turns away nearly every other texel (the concrete of the task
  // courses, the lines) before the six comparisons.
  const toneBits=tones.reduce((bits,tone)=>bits&~(tone^tar0),-1)|0,toneSame=tar0&toneBits;
  // The lawn's patches, painted once for a scene at 6 px/m and stretched
  // into the ground texture without smoothing, so that a texel stays one of
  // the tones. Filling their paths there at 17 px/m cost a sixth of each
  // rebuild. Returns the picture and where it lies.
  let lawnOf=null,lawnArt=null;
  function lawnImage(sc){
    const [x0,y0,x1,y1]=sc.lawnBox;
    if(lawnOf!==sc){
      lawnOf=sc;lawnArt=document.createElement('canvas');lawnArt.width=(x1-x0)*6;lawnArt.height=(y1-y0)*6;
      const c=lawnArt.getContext('2d');
      c.fillStyle=siteInk.lawn;c.fillRect(0,0,lawnArt.width,lawnArt.height);c.setTransform(6,0,0,6,-x0*6,-y0*6);
      for(const [path,tone] of sc.lawn){c.fillStyle=tone;c.fill(path)}
    }
    return [lawnArt,x0,y0,x1-x0,y1-y0];
  }
  // Interpolate the two colour pairs in parallel to soften magnified texture edges.
  function mixPixels(a,b,t){
    const mask=0xff00ff,inv=256-t;
    const rb=(((a&mask)*inv+(b&mask)*t)>>>8)&mask;
    const green=(((a&0xff00)*inv+(b&0xff00)*t)>>>8)&0xff00;
    return 0xff000000|rb|green;
  }
  function terrainPixel(x,y){
    const stride=atlas.width;
    if(x<0||y<0||x>=stride-1||y>=stride-1)return lawn0;
    const u=x|0,v=y|0,at=v*stride+u;
    const fx=((x-u)*256)|0,fy=((y-v)*256)|0;
    const top=texels[at],bottom=texels[at+stride];
    if(top===bottom&&top===texels[at+1]&&top===texels[at+stride+1])return top;
    return mixPixels(mixPixels(top,texels[at+1],fx),mixPixels(bottom,texels[at+stride+1],fx),fy);
  }

  // One seamless cylindrical backdrop. Sample columns by ray heading so the
  // skyline stays registered to the same world directions in all three views.
  // Column 0 looks east, 1024 south, 2048 west and 3072 north. After the
  // video: a hazy winter sky, red-brick apartment blocks beyond the trees to
  // the south and east, a low wooded hill to the west and north, bare trees
  // all round. The last rows continue the lawn where the ground texture ends.
  let skyline;
  function buildSky(){
    const sky=document.createElement('canvas'),w=4096,h=480;
    sky.width=w;sky.height=h;
    const c=sky.getContext('2d');
    let seed=103;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    // Paint at x and at its two wrapped copies, so nothing is cut at the seam.
    const wrap=(x,paint)=>{for(const a of [x,x-w,x+w]){c.save();c.translate(a,0);paint();c.restore()}};
    const grad=c.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#5b95cf');grad.addColorStop(.5,'#a9cdea');grad.addColorStop(.86,'#e4ebec');grad.addColorStop(1,'#eeeee4');
    c.fillStyle=grad;c.fillRect(0,0,w,h);
    for(let i=0;i<26;i++){
      const x=rand()*w,y=190+rand()*190;
      for(let j=0;j<12;j++){
        const dx=rand()*230-115,r=12+rand()*(40-Math.abs(dx)*.3);
        const f=c.createRadialGradient(0,0,0,0,0,r);
        f.addColorStop(0,'#ffffff8c');f.addColorStop(.7,'#ffffff3a');f.addColorStop(1,'#ffffff00');
        wrap(x+dx,()=>{c.translate(0,y-r*.28);c.scale(2.1,.5);c.fillStyle=f;c.fillRect(-r,-r,2*r,2*r)});
      }
    }
    for(let i=0;i<2;i++){
      c.fillStyle=['#aab6b8','#98a5a2'][i];
      c.beginPath();c.moveTo(0,h);
      for(let x=0;x<=w;x+=2){
        const a=2*PI*x/w;
        c.lineTo(x,424+i*16+15*sin(a*9+i*7)+8*sin(a*16+i)+4*cos(a*45)+rand()*3);
      }
      c.lineTo(w,h);c.fill();
    }
    // 1 where the hill stands (south-west round to north-east), 0 elsewhere.
    const hill=x=>clamp(Math.min(x-1560,3560-x)/260,0,1);
    c.fillStyle='#8e8377';c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w;x+=2){const a=2*PI*x/w;c.lineTo(x,h-hill(x)*(46+20*sin(a*5+1)+9*sin(a*13)+rand()*3))}
    c.lineTo(w,h);c.fill();
    for(let i=0;i<2600;i++){
      const x=1560+rand()*2000,a=2*PI*x/w,top=h-hill(x)*(46+20*sin(a*5+1)+9*sin(a*13)),y=top+rand()*(h-top)*.8;
      c.fillStyle=rand()>.8?'#55694f':rand()>.5?'#7a6f63':'#a09384';c.fillRect(x,y-5-rand()*7,1.5,6+rand()*8);
    }
    for(let i=0;i<17;i++){
      const x0=(3560+i*94+rand()*30)%w,floors=7+Math.floor(rand()*9),near=rand()>.45,wide=44+rand()*22;
      const y=h-12-floors*(near?8:6),wall=near?['#a65a49','#b3705d','#9c5140'][i%3]:'#c9cbc6';
      wrap(x0,()=>{
        c.fillStyle=near?'#7f4033':'#a9aeaa';c.fillRect(wide,y+3,9,h-y);
        c.fillStyle=wall;c.fillRect(0,y,wide,h-y);
        c.fillStyle=near?'#6e3a30':'#9aa19f';c.fillRect(-1,y-2,wide+2,3);c.fillRect(wide*.4,y-7,wide*.22,6);
        for(let k=y+4;k<h;k+=near?8:6)for(let m=3;m<wide-5;m+=7){c.fillStyle=rand()>.5?'#d8d6cb':'#8f9ea6';c.fillRect(m,k,4.5,3)}
      });
    }
    for(let x=0;x<w;x+=3){
      const pine=rand()>.86,r=7+rand()*11,y=h-4-rand()*9;
      c.fillStyle=pine?'#4f6a50':rand()>.5?'#8d8174d0':'#a19586c4';
      c.beginPath();if(pine){c.moveTo(x-r*.5,y+4);c.lineTo(x,y-r*1.7);c.lineTo(x+r*.5,y+4)}else c.arc(x,y,r,0,2*PI);c.fill();
    }
    c.fillStyle=siteInk.lawn;c.fillRect(0,h-3,w,3);
    return new Uint32Array(c.getImageData(0,0,w,h).data.buffer);
  }
  // Tree pictures for the cab views: three bare trees and a pine. A tree's
  // shade (0..1) picks one, as on the map.
  const crownCache=[];
  function crown(tint){
    const key=tint>.78?3:Math.floor(tint*3.8)%3;
    if(crownCache[key])return crownCache[key];
    const s=document.createElement('canvas');s.width=180;s.height=230;
    const c=s.getContext('2d');
    let seed=88+key;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    if(key===3){
      for(let i=0;i<7;i++){
        const y=8+i*27,half=14+i*10.5;
        c.fillStyle=['#3f5f45','#4b6d4e','#456649'][i%3];
        c.beginPath();c.moveTo(90,y-14);c.lineTo(90+half,y+44);c.lineTo(90-half,y+44);c.fill();
        c.fillStyle='#6b8b6244';c.beginPath();c.moveTo(90,y-14);c.lineTo(90-half*.25,y+44);c.lineTo(90-half,y+44);c.fill();
      }
    }else{
      c.lineCap='round';
      const branch=(x,y,a,l,width,depth)=>{
        const x1=x+cos(a)*l,y1=y+sin(a)*l;
        c.strokeStyle=depth>2?'#5d5146':depth?'#6f6256':'#85786a';c.lineWidth=width;
        c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.stroke();
        if(depth)for(const turn of [-.5-rand()*.3,rand()*.24-.12,.5+rand()*.3]){
          if(depth<4&&rand()<.14)continue;
          branch(x1,y1,a+turn,l*(.62+rand()*.16),Math.max(1.1,width*.6),depth-1);
        }
      };
      branch(90,230,-PI/2+rand()*.1-.05,64,8.5,5);
    }
    return crownCache[key]=s;
  }
  function groundPerspective(lens,camera) {
    if(!camera.tilt)applyGrade(camera);
    const {surface,context} = lens;
    const width = surface.width, height = surface.height;
    if (!lens.image || lens.image.width !== width || lens.image.height !== height) {
      lens.image = context.createImageData(width,height);
      lens.colours = new Uint32Array(lens.image.data.buffer);
    }
    const out = lens.colours;
    skyline ||= buildSky();
    const heading=Math.atan2(camera.forwardY,camera.forwardX);
    const skyCentre=camera.centre-(camera.skew||0)*camera.focal*(camera.tilt||0)/(camera.flat||1);
    const handed=camera.forwardX*camera.rightY-camera.forwardY*camera.rightX;
    const columns=new Uint16Array(width);
    for(let x=0;x<width;x++)columns[x]=Math.floor((heading+handed*Math.atan((x-skyCentre)/camera.focal))*4096/(PI*2))&4095;

    for (let y=0;y<height;y++) {
      const rowY=(y+.5-camera.horizon)/camera.focal;
      const flat=camera.flat??1,tilt=camera.tilt??0;
      const vertical=tilt+flat*rowY;
      const depth=camera.z/vertical,distance=depth*(flat-tilt*rowY);
      if (vertical<=0 || distance>61) {
        const row=4096*clamp(Math.floor(480+vertical*650),0,479);
        for(let x=0;x<width;x++)out[y*width+x]=skyline[row+columns[x]];
        continue;
      }
      const step = depth / camera.focal;
      const dx = camera.rightX*step*pixelsPerMetre, dy = camera.rightY*step*pixelsPerMetre;
      const centre=camera.centre+(camera.skew||0)*(y+.5-camera.horizon);
      let tx = (camera.x-originX+distance*camera.forwardX)*pixelsPerMetre + (.5-centre)*dx;
      let ty = (camera.y-originY+distance*camera.forwardY)*pixelsPerMetre + (.5-centre)*dy;
      for (let x=0,offset=y*width;x<width;x++,tx+=dx,ty+=dy) {
        const color=terrainPixel(tx-.5,ty-.5);
        // Fixed grain in world coordinates, faded in the distance: coarser
        // on the dry lawn than on the asphalt.
        // The plain tones come first: they are most of the picture. A lawn
        // tone is the one with more red (low byte) than blue.
        if((color&toneBits)===toneSame&&(color===tar0||color===lawn0||color===tar1||color===tar2||color===lawn1||color===lawn2)){
          const grain=(((Math.imul(tx*3|0,73856093)^Math.imul(ty*3|0,19349663))>>>8)&15)-7;
          const noise=distance>14?0:distance>6?grain>>2:(color&255)>(color>>>16&255)+20?grain:grain>>1;
          out[offset+x]=color+noise*65793;
        }else out[offset+x]=color;
      }
    }
    context.putImageData(lens.image,0,0);
  }
  // Walls of the scene (exam-world.js). The face of a straight piece is one
  // quad, and all quads of a colour are one path. A piece is cut where it
  // passes behind the camera. The noise wall is painted from inside the site
  // only, so that it never stands between an outside camera and the bus.
  const wallLive=[];
  function drawWall(context,camera,wall){
    const p=wall.pieces,h=wall.height,fence=wall.kind==='fence',{focal,centre,horizon}=camera;
    const tilt=camera.tilt||0,flat=camera.tilt?camera.flat:1,skew=camera.skew||0,width=context.canvas.width;
    const least=(.3-Math.min(camera.z,camera.z-h)*tilt)/flat,far=160;
    let live=0;
    for(let k=0;k<p.length;k+=7){
      const ax=p[k]-camera.x,ay=p[k+1]-camera.y,bx=p[k+2]-camera.x,by=p[k+3]-camera.y;
      if(fence&&ax*p[k+5]+ay*p[k+6]<=0)continue;
      const da=ax*camera.forwardX+ay*camera.forwardY,db=bx*camera.forwardX+by*camera.forwardY;
      if(da<least&&db<least||da>far&&db>far)continue;
      const la=ax*camera.rightX+ay*camera.rightY,lb=bx*camera.rightX+by*camera.rightY;
      const t0=da<least?(least-da)/(db-da):0,t1=db<least?(least-da)/(db-da):1;
      // Skip a piece that lies wholly to one side of the picture.
      const ua=centre+focal*(la+(lb-la)*t0)/((da+(db-da)*t0)*flat+camera.z*tilt),ub=centre+focal*(la+(lb-la)*t1)/((da+(db-da)*t1)*flat+camera.z*tilt);
      if(ua<0&&ub<0||ua>width&&ub>width)continue;
      wallLive[live++]=[la,da,lb,db,t0,t1,k];
    }
    if(!live)return;
    const point=(l,d,z,move)=>{
      const u=z-camera.z,depth=d*flat-u*tilt,down=-focal*(d*tilt+u*flat)/depth,x=centre+focal*l/depth+skew*down;
      if(move)context.moveTo(x,horizon+down);else context.lineTo(x,horizon+down);
    };
    // A band of the face between two heights; `lean` slants its top edge.
    const quad=(q,from,to,z0,z1,lean=0)=>{
      const [la,da,lb,db]=q,at=(t,z,move)=>point(la+(lb-la)*t,da+(db-da)*t,z,move);
      at(from,z0,true);at(to,z0);at(to+lean,z1);at(from+lean,z1);context.closePath();
    };
    const band=(z0,z1,colour)=>{
      context.beginPath();for(let i=0;i<live;i++)quad(wallLive[i],wallLive[i][4],wallLive[i][5],z0,z1);
      context.fillStyle=colour;context.fill();
    };
    // Marks repeated along each piece every `pitch` metres, `part` of it wide.
    const marks=(pitch,part,z0,z1,lean,reach,colour)=>{
      context.beginPath();
      for(let i=0;i<live;i++){
        const q=wallLive[i],n=Math.max(1,Math.round(p[q[6]+4]/pitch));
        if(Math.min(q[1],q[3])>reach)continue;
        for(let j=0;j<n;j++){const from=j/n,to=(j+part)/n;if(from>=q[4]&&to+lean/n<=q[5])quad(q,from,to,z0,z1,lean/n)}
      }
      context.fillStyle=colour;context.fill();
    };
    if(fence){
      band(0,.6,'#b3b1a6');band(.6,h-.2,siteInk.fence);band(h-.2,h,'#3c8b72');
      band(2.4,2.47,'#49a184');
      marks(3,.06,.6,h-.2,0,60,'#3f9077');
    }else{
      if(camera.z>h){
        // Top of the barrier, 0.24 m deep.
        context.beginPath();
        for(let i=0;i<live;i++){
          const [la,da,lb,db,t0,t1,k]=wallLive[i],nl=.24*(p[k+5]*camera.rightX+p[k+6]*camera.rightY),nd=.24*(p[k+5]*camera.forwardX+p[k+6]*camera.forwardY);
          const at=(t,off,move)=>point(la+(lb-la)*t+off*nl,da+(db-da)*t+off*nd,h,move);
          if(Math.min(da,db)+Math.min(nd,0)<least+.3)continue;
          at(t0,0,true);at(t1,0);at(t1,1);at(t0,1);context.closePath();
        }
        context.fillStyle='#cfae33';context.fill();
      }
      band(0,h,siteInk.barrier);marks(1.2,.5,0,h,.3,95,siteInk.barrierInk);
    }
  }
  // A box on the ground: four walls in bands of colour, painted where they
  // face the camera. `bands` are [from, to, colour, inset along the wall].
  function drawBox(context,camera,q,w,d,bands){
    const c=cos(q.a),s=sin(q.a),corner=(u,v,z)=>toCamera(camera,q.x+u*c-v*s,q.y+u*s+v*c,z);
    for(const [u0,v0,u1,v1] of [[-w,-d,w,-d],[w,-d,w,d],[w,d,-w,d],[-w,d,-w,-d]]){
      const mu=(u0+u1)/2,mv=(v0+v1)/2,nx=mu*c-mv*s,ny=mu*s+mv*c;
      if((camera.x-q.x-nx)*nx+(camera.y-q.y-ny)*ny<=0)continue;
      for(const [z0,z1,colour,inset=0] of bands){
        const a=[u0+(u1-u0)*inset,v0+(v1-v0)*inset],b=[u1-(u1-u0)*inset,v1-(v1-v0)*inset];
        fillProjected(context,camera,[corner(...a,z0),corner(...b,z0),corner(...b,z1),corner(...a,z1)],colour);
      }
    }
    return corner;
  }
  // Booth of the course staff: white, with a yellow skirt and a yellow hipped roof.
  function drawBooth(context,camera,q){
    const corner=drawBox(context,camera,q,.95,.95,[[0,.85,'#efc12f'],[.85,2.35,'#f3f2ea'],[1.05,2.02,'#566f7a',.13],[1.5,1.56,'#f3f2ea',.13]]);
    const eave=[[-1.2,-1.2],[1.2,-1.2],[1.2,1.2],[-1.2,1.2]].map(([u,v])=>corner(u,v,2.35)),top=corner(0,0,3);
    const sides=eave.map((a,i)=>[a,eave[(i+1)%4],i]).sort((a,b)=>b[0][1]+b[1][1]-a[0][1]-a[1][1]);
    if(camera.z<2.35)fillProjected(context,camera,eave,'#b98f1c');
    for(const [a,b,i] of sides)fillProjected(context,camera,[a,b,top],i%2?'#f3c83a':'#dfae25');
  }
  function drawHut(context,camera,q){
    const corner=drawBox(context,camera,q,q.w/2,q.d/2,[[0,.5,'#9a9b95'],[.5,q.h,'#dad7cd'],[1.25,2.45,'#6d8490',.05],[q.h-.25,q.h,'#8c9297']]);
    if(camera.z>q.h)fillProjected(context,camera,[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>corner(u*q.w/2,v*q.d/2,q.h)),'#9ea4a7');
  }
  // Signal mast: a post beside the road and an arm to the driver's line,
  // where drawSignal() hangs the lit head during the junction stage.
  function drawMast(context,camera,q){
    const at=(side,z)=>toCamera(camera,...local(q,0,side),z),reach=driverSeat.y-2.6,top=signalHead.height;
    const rod=(from,to,width)=>{
      if(from[1]<.4||to[1]<.4)return;
      context.lineWidth=width*camera.focal*2/(from[1]+to[1]);
      context.beginPath();context.moveTo(...project(camera,from));context.lineTo(...project(camera,to));context.stroke();
    };
    context.save();context.strokeStyle='#586665';context.lineCap='round';
    rod(at(0,0),at(0,top+.5),.2);rod(at(0,top+.3),at(reach,top+.3),.13);
    const head=at(reach,top);
    if(head[1]>.4&&(camera.x-q.x)*cos(q.a)+(camera.y-q.y)*sin(q.a)<0){
      const [x,y]=project(camera,head),size=signalHead.size*camera.focal/head[1];
      context.translate(x,y);context.scale(size,size);
      context.fillStyle='#172226';context.beginPath();context.roundRect(-.94,-.28,1.88,.56,.1);context.fill();
      context.fillStyle='#46575a';for(let i=0;i<4;i++){context.beginPath();context.arc(-.66+i*.44,0,.157,0,2*PI);context.fill()}
    }
    context.restore();
  }
  // Things standing on the ground, far ones first. Trees beyond the barrier
  // go behind the walls: those marked 2 behind the noise wall as well.
  function roadsideObjects(context,camera,width) {
    const sc=scenery(),layers=[[],[],[]];
    function collect(x,y,size,kind,tint=0,layer=0,q=null) {
      const point=toCamera(camera,x,y,0);
      if(point[1]<.6 || point[1]>(kind==='hut'?95:55) || (camera.tilt && kind==='tree' && point[1]<Math.hypot(camera.x-bus.x,camera.y-bus.y))) return;
      const [u,v]=project(camera,point), scale=camera.focal/point[1];
      if (u+size*scale<0 || u-size*scale>width) return;
      layers[layer].push({u,v,scale,size,kind,tint,depth:point[1],q,layer});
    }
    for(const [x,y,r,tint,outside] of sc.trees) collect(x,y,r,'tree',tint,outside||0);
    for(const q of sc.props) collect(q.x,q.y,q.kind==='hut'?q.w:q.kind==='booth'?1.8:q.kind==='mast'?4:.6,q.kind,0,0,q);
    for(const [x,y] of course.cones) collect(x,y,.36,'cone');
    const [gx,gy,ga]=course.goal;
    if(!exam)for(const s of [-1,1]) collect(...local({x:gx,y:gy,a:ga},0,s*((course.roadWidth-.24)/2+.9)),.36,'cone');
    function paint(objects){
      objects.sort((a,b)=>b.depth-a.depth);
      for(const obj of objects) {
        const {u,v,scale,size,kind,q}=obj;
        if(kind==='booth'){drawBooth(context,camera,q);continue}
        if(kind==='hut'){drawHut(context,camera,q);continue}
        if(kind==='mast'){drawMast(context,camera,q);continue}
        context.save();
        context.translate(u,v);
        context.scale(scale,scale);
        if(kind==='tree') {
          // (No shadow for a tree beyond the barrier: the wall hides the ground there.)
          if(!obj.layer){context.fillStyle='#3a33251f';context.beginPath();context.ellipse(size*.2,0,size*.8,size*.16,0,0,2*PI);context.fill()}
          context.fillStyle='#5d5146';context.fillRect(-size*.06,-size*.62,size*.12,size*.62);
          context.drawImage(crown(obj.tint),-size*1.1,-size*3.36,size*2.2,size*2.8);
        } else if(kind==='sign') {
          // The face shows from the side the traffic comes from; the back is bare.
          if(!q.up){context.fillStyle='#6f7779';context.fillRect(-.04,-2.1,.08,2.1)}
          context.translate(0,-2.45-(q.up||0));
          if((camera.x-q.x)*cos(q.a)+(camera.y-q.y)*sin(q.a)<0)signFace(context,q.type);
          else{context.fillStyle='#8c9496';context.beginPath();context.arc(0,0,.44,0,2*PI);context.fill()}
        } else if(kind==='tyre') {
          // Half-buried tyre, painted yellow.
          context.fillStyle='#142c2830';context.beginPath();context.ellipse(.1,0,.5,.09,0,0,2*PI);context.fill();
          context.fillStyle='#e3be2f';context.beginPath();context.arc(0,0,.43,PI,0);context.arc(0,0,.2,0,PI,true);context.fill();
          context.fillStyle='#b5942099';context.beginPath();context.arc(0,0,.43,PI,PI*1.25);context.arc(0,0,.2,PI*1.25,PI,true);context.fill();
        } else {
          context.fillStyle='#142c283c';context.beginPath();context.ellipse(size*.2,0,size*.96,size*.22,0,0,2*PI);context.fill();
          context.fillStyle='#bc542b';context.fillRect(-.33,-.09,.66,.09);
          context.fillStyle='#ff843e';context.beginPath();context.moveTo(-.27,-.08);
          context.lineTo(-.052,-.75);context.lineTo(.052,-.75);context.lineTo(.27,-.08);context.fill();
          context.fillStyle='#fff2dd';context.beginPath();context.moveTo(-.17,-.38);
          context.lineTo(-.12,-.53);context.lineTo(.12,-.53);context.lineTo(.17,-.38);context.fill();
        }
        context.restore();
      }
    }
    const fence=sc.walls.filter(wall=>wall.kind==='fence'),barrier=sc.walls.filter(wall=>wall.kind!=='fence');
    paint(layers[2]);for(const wall of fence)drawWall(context,camera,wall);
    paint(layers[1]);for(const wall of barrier)drawWall(context,camera,wall);
    paint(layers[0]);
  }
  function projectedGuard(camera,side){
    const [point]=bodyPoints(camera,[guardTip(side)]);
    return point[1]>.22?project(camera,point):null;
  }
  // Read the road layer before body paint. A match means apparent alignment
  // in this glass, not wheel contact or a sufficient turning clearance.
  function stripeBehindGuard(lens,point){
    if(idx!==3||!point)return false;
    const x=Math.floor(point[0]),y=Math.floor(point[1]),{width,height}=lens.surface;
    if(x<0||x>=width||y<0||y>=height)return false;
    return yellowLine(lens.colours[y*width+x]);
  }
  // The yellow solid line. The black detection line lies just outside it.
  function yellowLine(rgb){return (rgb&255)>186 && (rgb>>>8&255)>145 && (rgb>>>16&255)<111}
  function guardCallout(c,point,direction,scale,aligned=false,ringOnly=false,name='물받이'){
    if(!point)return;
    const w=c.canvas.width/scale,h=c.canvas.height/scale;
    const x=point[0]/scale,y=point[1]/scale;
    if(x<4||x>w-4||y<5||y>h-4)return;
    c.save();
    c.scale(scale,scale);
    const font=clamp(w*.083,10,14);
    c.font='bold '+font+'px system-ui,sans-serif';
    const label=aligned?(name==='물받이'?'':name+' · ')+'선 겹침':name;
    const bw=c.measureText(label).width+12,bh=font+9;
    const bx=clamp(x+direction*(bw/2+22),bw/2+6,w-bw/2-6);
    const by=clamp(y-Math.min(h*.17,52),bh/2+4,h-bh/2-4);
    const dx=bx-x,dy=by-y,d=Math.hypot(dx,dy);
    const r=clamp(h*.025,5,11),ink=aligned?'#ffcb4a':'#f5fcff';
    // Leave the centre open so the driver can see the stripe pass the tip.
    c.beginPath();c.arc(x,y,r,0,PI*2);
    if(ringOnly){
      // Small mirror: the ring alone, yellow while the line passes behind it.
      c.lineWidth=3;c.strokeStyle='#101d2cd9';c.stroke();
      c.lineWidth=1.5;c.strokeStyle=ink;c.stroke();
      c.restore();return;
    }
    if(d>r){
      c.moveTo(x+dx*r/d,y+dy*r/d);c.lineTo(bx,by);
    }
    c.lineWidth=3.5;c.strokeStyle='#101d2cd9';c.stroke();
    c.lineWidth=1.6;c.strokeStyle=ink;c.stroke();
    c.fillStyle='#0a1d2df2';c.beginPath();c.roundRect(bx-bw/2,by-bh/2,bw,bh,6);c.fill();
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';c.fillText(label,bx,by+.5);
    c.restore();
  }
  function rearView(lens) {
    const {surface,context,side}=lens;
    const camera=lensCamera(side,surface.width,surface.height);
    applyGrade(camera);
    if(camera.pitch){
      // Mounted to the chassis. Rotate the side lenses down with the
      // uphill pitch instead of shifting their off-axis projection centre.
      const pitch=Math.atan2(camera.tilt,camera.flat)+Math.atan(camera.pitch);
      camera.tilt=sin(pitch);camera.flat=cos(pitch);
      camera.horizon=surface.height/2;
    }
    groundPerspective(lens,camera);
    roadsideObjects(context,camera,surface.width);
    drawRamp(context,camera);
    drawBusSide(context,camera,side);
    // The splash guard is ringed in every side mirror; the enlarged mirror
    // adds the label.
    const tip=projectedGuard(camera,side);
    guardCallout(context,tip,side,surface.width/Math.max(1,surface.clientWidth),stripeBehindGuard(lens,tip),lens!==focused);
  }
  // Front mirror in metres. Estimated training fit, not a measured Seobu
  // lens. Intersect the sphere first, then reflect from its local normal.
  function frontOptics(eye) {
    const radius=.245,halfW=.107,halfH=.136;
    const ex=eye.x,ey=eye.y,ez=eye.z;
    // Looking across the cab to a right-front mirror makes the reflected
    // bumper run diagonally. Do not rotate a finished, flat rendering.
    const mx=front+.48,my=1.16,mz=2.90;
    const unit=(x,y,z)=>{const d=Math.hypot(x,y,z);return [x/d,y/d,z/d]};
    const [fx,fy,fz]=unit(mx-ex,my-ey,mz-ez);
    const [tx,ty,tz]=unit(front+.85-mx,-.95-my,-mz);
    // Vertex normal bisects the directions toward the eye and the aim point.
    const [nx,ny,nz]=unit(tx-fx,ty-fy,tz-fz);
    const cx=mx-radius*nx,cy=my-radius*ny,cz=mz-radius*nz;
    const ox=ex-cx,oy=ey-cy,oz=ez-cz;
    const offset=ox*ox+oy*oy+oz*oz-radius*radius;
    const [rx,ry]=unit(-fy,fx,0);
    const ux=-fz*ry,uy=fz*rx,uz=fx*ry-fy*rx;
    const [ax,ay]=unit(ny,-nx,0);
    const bx=nz*ay,by=-nz*ax,bz=ny*ax-nx*ay;
    // Determine the apparent glass outline from the driver's perspective.
    const rim=[];
    let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
    for(let i=0;i<128;i++){
      const u=halfW*cos(i*PI/64),v=halfH*sin(i*PI/64);
      const sag=Math.sqrt(radius*radius-u*u-v*v)-radius;
      const x=mx-ex+ax*u+bx*v+nx*sag,y=my-ey+ay*u+by*v+ny*sag,z=mz-ez+bz*v+nz*sag;
      const d=x*fx+y*fy+z*fz,X=(x*rx+y*ry)/d,Y=(x*ux+y*uy+z*uz)/d;
      rim.push([X,Y]);
      l=Math.min(l,X);r=Math.max(r,X);b=Math.min(b,Y);t=Math.max(t,Y);
    }
    function trace(u,v,out,i){
      const X=l+(r-l)*u,Y=t-(t-b)*v;
      const dx=fx+X*rx+Y*ux,dy=fy+X*ry+Y*uy,dz=fz+Y*uz;
      const a=1+X*X+Y*Y,q=ox*dx+oy*dy+oz*dz,disc=q*q-a*offset;
      if(disc<=0)return false;
      const k=(-q-Math.sqrt(disc))/a;
      const x=ex+k*dx,y=ey+k*dy,z=ez+k*dz;
      const h=x-mx,j=y-my,g=z-mz;
      if(((h*ax+j*ay)/halfW)**2+((h*bx+j*by+g*bz)/halfH)**2>1)return false;
      const A=(x-cx)/radius,B=(y-cy)/radius,C=(z-cz)/radius;
      const twice=2*(A*dx+B*dy+C*dz);
      out[i]=x;out[i+1]=y;out[i+2]=z;
      out[i+3]=dx-twice*A;out[i+4]=dy-twice*B;out[i+5]=dz-twice*C;
      return true;
    }
    const outline=rim.map(([x,y])=>((x-l)*100/(r-l)).toFixed(2)+'% '+((t-y)*100/(t-b)).toFixed(2)+'%');
    return {trace,radius,aspect:(r-l)/(t-b),outline:'polygon('+outline.join(',')+')'};
  }
  // Where a point of the front panel appears in the glass, and the road point
  // that the same sight line would reach if the body were not in the way.
  // `offset` is measured from the centre line to the right.
  function noseSight(optics,offset,height){
    const probe=[];
    // Offset of the reflected ray from the point, on the front panel.
    const miss=(u,v)=>{
      if(!optics.trace(u,v,probe,0)||probe[3]>=0)return null;
      const d=(front-probe[0])/probe[3];
      return [probe[1]+probe[4]*d-offset,probe[2]+probe[5]*d-height];
    };
    let best=Infinity,u=0,v=0;
    for(let a=.0125;a<1;a+=.025)for(let b=.0125;b<1;b+=.025){
      const e=miss(a,b),size=e?Math.hypot(...e):Infinity;
      if(size<best){best=size;u=a;v=b}
    }
    // The panel is seen at a shallow angle, so step with both slopes at once.
    let e=miss(u,v);
    for(let i=0;e&&i<12;i++){
      const p=miss(u+1e-4,v),q=miss(u,v+1e-4);
      if(!p||!q)break;
      const a=(p[0]-e[0])*1e4,b=(q[0]-e[0])*1e4,c=(p[1]-e[1])*1e4,d=(q[1]-e[1])*1e4,det=a*d-b*c;
      if(Math.abs(det)<1e-9)break;
      const nu=u-(e[0]*d-b*e[1])/det,nv=v-(a*e[1]-e[0]*c)/det,next=miss(nu,nv);
      if(!next||Math.hypot(...next)>=Math.hypot(...e))break;
      u=nu;v=nv;e=next;
    }
    e=miss(u,v);
    if(!e||Math.hypot(...e)>.005||probe[5]>-.001)return null;
    return {u,v,x:probe[0]-probe[2]*probe[3]/probe[5],y:probe[1]-probe[2]*probe[4]/probe[5]};
  }
  const optics=frontOptics(driverSeat);
  strip.style.setProperty('--glass',optics.aspect);
  strip.style.setProperty('--glass-rim',optics.outline);
  // Front panel as a convex mirror shows it. The pivots at the foot of the
  // windscreen are the wiper cluster that drivers line up with a road line,
  // and the plate is the other mark. Sizes are visual estimates.
  const noseMarks=[['와이퍼',.55,1.14],['번호판',0,.56]];
  function nosePaint(lateral,height){
    const side=Math.abs(lateral);
    let colour=height<.38?0xff3c403e:height<.73?0xff32adf2:height<.81?0xff6dd7ff:height<1.14?0xff43bdf5:0xff64503b;
    if(height>.6&&height<.82&&side>.83&&side<1.17)colour=0xffccf4ff;
    if(height>.48&&height<.64&&side<.34){
      const digit=side<.27&&height>.525&&height<.595&&(side*100|0)%7<4;
      colour=side>.315||height<.495||height>.625||digit?0xff3a2c20:0xffdae5ea;
    }
    if(height>1.02&&height<1.14||height>=1.14&&side>1.16)colour=0xff2d2313;
    if(height>1.14&&height<2.47&&(side>.026&&side<.052||
        height<1.76&&Math.abs(side-(.55-.8*(height-1.14)))<.033))colour=0xff1b1408;
    if(height>.85&&height<.95&&side>.83&&side<1.17)colour=0xff1564d9;
    if(Math.abs(side-.55)<.085&&height>1.06&&height<1.2)
      colour=Math.abs(side-.55)<.035&&height>1.1&&height<1.165?0xffd6cabd:0xff8d7d6e;
    return colour;
  }
  function prepareGlass(w,h,context){
    const image=context.createImageData(w,h),colours=new Uint32Array(image.data.buffer);
    const rays=new Float32Array(w*h*6),ground=new Float32Array(w*h*2);
    const visible=new Uint32Array(w*h);
    let count=0;
    for(let j=0,i=0;j<h;j++)for(let k=0;k<w;k++,i++){
      const n=i*6;
      if(!optics.trace((k+.5)/w,(j+.5)/h,rays,n))continue;
      const x=rays[n],y=rays[n+1],z=rays[n+2],dx=rays[n+3],dy=rays[n+4],dz=rays[n+5];
      const d=dx<0?(front-x)/dx:Infinity;
      const lateral=y+dy*d,height=z+dz*d;
      if(d>0&&height>=.25&&height<=bodyHeight&&Math.abs(lateral)<=halfWidth)colours[i]=nosePaint(lateral,height);
      else if(dz<-.001){
        visible[count++]=i;ground[i*2]=x-z*dx/dz;ground[i*2+1]=y-z*dy/dz;
      }else colours[i]=0xffe8d2ad;
    }
    const marks=[];
    for(const [name,offset,height] of noseMarks){
      const sight=noseSight(optics,offset,height);
      if(sight)marks.push({name,...sight});
    }
    return {image,colours,rays,ground,visible,count,marks};
  }
  function frontMirror(lens){
    const {surface,context}=lens,w=surface.width,h=surface.height;
    if(!lens.cache||lens.cache.image.width!==w||lens.cache.image.height!==h)
      lens.cache=prepareGlass(w,h,context);
    const {image,colours,rays,ground,visible,count,marks}=lens.cache;
    const c=cos(bus.a),s=sin(bus.a);
    const grade={x:bus.x,y:bus.y,z:0,focal:1,horizon:0,forwardX:c,forwardY:s};
    applyGrade(grade);
    const base=grade.ramp,angle=base?bus.a-base.a:0;
    const ca=cos(angle),sa=sin(angle);
    const [rear,side]=base?examLocal(base,bus.x,bus.y):[0,0];
    const pitch=grade.pitch||0,up=1/Math.hypot(1,pitch);
    for(let p=0;p<count;p++){
      const i=visible[p],n=6*i;
      let x=ground[i*2],y=ground[i*2+1];
      if(base){
        // Transform the ray with the chassis and intersect the ramp profile.
        const X=(rays[n]-pitch*rays[n+2])*up,Z=(grade.bodyZ||0)+(rays[n+2]+pitch*rays[n])*up;
        const dx=(rays[n+3]-pitch*rays[n+5])*up,dz=(rays[n+5]+pitch*rays[n+3])*up;
        let d=-Z/dz;
        for(let j=0;j<4;j++){
          x=X+d*dx;y=rays[n+1]+d*rays[n+4];
          const lateral=side+x*sa+y*ca;
          const height=lateral>=(exam?-5.25:-2.6)&&lateral<=(exam?1.75:2.6)?roadHeight(rear+x*ca-y*sa):0;
          d=(height-Z)/dz;
        }
      }
      const tx=(bus.x-originX+x*c-y*s)*pixelsPerMetre,ty=(bus.y-originY+x*s+y*c)*pixelsPerMetre;
      colours[i]=terrainPixel(tx-.5,ty-.5);
    }
    context.putImageData(image,0,0);
    // Ring the wiper cluster and the plate like the splash guard. Yellow
    // means that the yellow line, hidden under the nose, lies on that sight
    // line: the visible part of the line points at the ring.
    const scale=w/Math.max(1,Math.min(surface.clientWidth,surface.clientHeight*optics.aspect));
    const cue=idx===3&&bus.y>=-9?1:0;
    marks.forEach((mark,i)=>{
      // Where the rings would touch in a small glass, keep the one that the
      // guide names: the plate at the first corner of the zigzag, else the wiper.
      if(i!==cue&&lens!==focused&&Math.hypot((marks[1].u-marks[0].u)*w,(marks[1].v-marks[0].v)*h)<11*scale)return;
      const tx=(bus.x-originX+mark.x*c-mark.y*s)*pixelsPerMetre,ty=(bus.y-originY+mark.x*s+mark.y*c)*pixelsPerMetre;
      guardCallout(context,[mark.u*w,mark.v*h],i?-1:1,scale,
        idx===3&&!base&&yellowLine(terrainPixel(tx-.5,ty-.5)),lens!==focused,mark.name);
    });
  }

  const windowSurface=document.createElement('canvas');
  const windowLens={surface:windowSurface,context:windowSurface.getContext('2d')};
  let lastWindowState='',lastWindowRoad=null;
  // Signal head on a mast arm over the far side of the junction, on the
  // driver's own sight line, so that it stays in the middle of the windscreen
  // all the way to the stop line. A head beside the stop line slides out of
  // view as the bus draws up. Distance, height and the 1.5 times lens size
  // are chosen for legibility on a phone, not measured at Seobu.
  const signalHead={ahead:15,height:4.6,size:1.5};
  function drawSignal(context,camera){
    if(idx!==6)return;
    const stop=exam?exam.section.stop:{x:-9,y:0,a:0},post=exam?2.6:3.4;
    const at=(side,z)=>toCamera(camera,...local(stop,signalHead.ahead,side),z);
    const head=at(driverSeat.y,signalHead.height);
    if(head[1]<.4)return;
    const rod=(from,to,width)=>{
      if(from[1]<.4||to[1]<.4)return;
      context.lineWidth=width*camera.focal*2/(from[1]+to[1]);
      context.beginPath();context.moveTo(...project(camera,from));context.lineTo(...project(camera,to));context.stroke();
    };
    context.save();context.strokeStyle='#586665';context.lineCap='round';
    rod(at(post,0),at(post,signalHead.height+.5),.2);
    rod(at(post,signalHead.height+.3),at(driverSeat.y,signalHead.height+.3),.13);
    const [x,y]=project(camera,head),s=signalHead.size*camera.focal/head[1];
    context.translate(x,y);context.scale(s,s);
    context.fillStyle='#172226';context.beginPath();context.roundRect(-.94,-.28,1.88,.56,.1);context.fill();
    for(let i=0;i<4;i++){
      const lit=practice.red?i===0:i===(phase===1?2:3),colour=i?'#4df697':'#ff5147';
      context.fillStyle=lit?colour:'#526261';
      context.beginPath();
      if(i===2){
        // The third lens of a four-colour head is the left-turn arrow.
        for(const [px,py] of [[-.2,0],[-.01,-.19],[-.01,-.065],[.18,-.065],[.18,.065],[-.01,.065],[-.01,.19]])context.lineTo(-.66+i*.44+px,py);
        context.closePath();
      }else context.arc(-.66+i*.44,0,.157,0,2*Math.PI);
      context.fill();
      if(lit){
        // Halo: keeps the state readable when the lens is a few pixels wide.
        context.globalAlpha=.3;context.beginPath();context.arc(-.66+i*.44,0,.34,0,2*Math.PI);context.fill();context.globalAlpha=1;
      }
    }
    context.restore();
  }
  function drawCabFrame(c,w,h){
    const unit=Math.min(w*.106,h*.107),floor=h-unit*2.04;
    function gradient(x,y,X,Y,...colors){
      const f=c.createLinearGradient(x,y,X,Y);colors.forEach((v,i)=>f.addColorStop(i/(colors.length-1),v));return f;
    }
    function panel(points,color){
      c.fillStyle=color;c.beginPath();for(const p of points)c.lineTo(...p);c.closePath();c.fill();
    }
    c.save();
    c.fillStyle=gradient(0,0,0,h*.32,'#07335072','#438d9e20','#ffffff00');c.fillRect(0,0,w,h*.32);
    for(const side of [0,1]){
      c.save();c.translate(side*w,0);c.scale(side?-1:1,1);
      panel([[0,0],[w*.036,0],[w*.018,floor],[0,h]],gradient(0,0,w*.034,0,'#141c20','#57646b','#151d23','#070e14'));
      c.restore();
    }
    // Split bus windshield, two upright blades with articulated arms.
    const mid=w*.615;
    for(const s of [-1,1]){
      c.save();c.translate(mid,floor);c.scale(s,1);c.lineCap='round';
      const r=Math.min(w*.0045,h*.0057),x=2.3*r;
      function rod(a,b,d,e,size,color){
        c.beginPath();c.moveTo(a,b);c.lineTo(d,e);c.lineWidth=size;c.strokeStyle=color;c.stroke();
      }
      rod(x,-floor*.075,x,-floor*.85,1.9*r,'#121b22');
      rod(x-r*.42,-floor*.085,x-r*.42,-floor*.84,.33*r,'#879099');
      for(const offset of [0,4*r]){
        rod(w*.158+offset,0,x+offset*.38,-floor*.36,1.65*r,'#12191e');
        rod(w*.158+offset,-r,x+offset*.38,-floor*.36,.32*r,'#81898c');
      }
      rod(x,-floor*.57,x+r*1.3,-floor*.37,1.45*r,'#171f25');
      rod(x,-floor*.18,x+r*1.3,-floor*.37,1.45*r,'#171f25');
      c.fillStyle='#11191f';c.fillRect(x-r,-floor*.39,3.5*r,6*r);c.restore();
    }
    c.fillStyle=gradient(0,floor,0,h,'#11181d','#69767d','#39434c','#202830','#0c141b');c.fillRect(0,floor,w,h-floor);
    for(let i=0;i<2;i++){
      const x=w*(.08+i*.67);
      c.fillStyle='#172027';for(let k=0;k<22;k++)c.fillRect(x+w*k*.006,floor+unit*.25,w*.003,unit*.16);
    }
    const cx=w*.445,cy=h-unit*.93;
    c.translate(cx,cy);c.scale(unit,unit);
    c.fillStyle=gradient(0,-1.25,0,.5,'#89959b','#354048','#12191e','#070e14');
    c.beginPath();c.roundRect(-3.12,-1.18,6.24,2.25,.86);c.fill();
    c.fillStyle='#08131d';c.beginPath();c.roundRect(-2.87,-1.02,5.74,2,.74);c.fill();
    function dial(x,value,max){
      c.save();c.translate(x,-.05);
      c.lineWidth=.055;c.strokeStyle='#768a9a';c.beginPath();c.arc(0,0,.87,0,2*PI);c.stroke();
      for(let i=0;i<=24;i++){
        c.save();c.rotate(-2.3+i*4.6/24);c.fillStyle=i>20?'#f96753':'#caeafa';
        c.fillRect(-.018,-.77,.036,i%4?.07:.16);c.restore();
      }
      c.textAlign='center';c.fillStyle='#e1eff7';
      for(let j=0;j<=6;j++){
        const a=-2.3+j*4.6/6;
        tinyText(c,'bold % sans-serif',.205,String(j*(max===60?10:5)),.49*sin(a),.067-.49*cos(a));
      }
      tinyText(c,'% sans-serif',.16,max===60?'km/h':'×100 rpm',0,.47);
      c.rotate(-2.3+4.6*clamp(value/max,0,1));
      panel([[-.052,.12],[0,-.72],[.052,.12]],'#ff633d');
      c.fillStyle='#afbdc3';c.beginPath();c.arc(0,0,.092,0,PI*2);c.fill();c.restore();
    }
    const speed=Math.abs(bus.v)*3.6;
    dial(-1.68,exam?exam.rpm:clutchLive()?clutch.rpm:roadRpm(gear,bus.v),3000);dial(1.68,speed,60);
    c.textAlign='center';c.fillStyle='#ecfcff';tinyText(c,'bold % monospace',.56,String(speedDisplay(speed)),-.23,-.18);
    c.fillStyle='#68f8dc';tinyText(c,'bold % monospace',.43,gear,.44,-.21);
    tinyText(c,'% sans-serif',.24,'km/h',-.22,.12);
    if(light&&Math.floor(clock*2)%2===0){
      c.fillStyle='#5aff97';
      if(light!=='right')tinyText(c,'bold % sans-serif',.34,'◀',-.5,-.7);
      if(light!=='left')tinyText(c,'bold % sans-serif',.34,'▶',.5,-.7);
    }
    c.translate(0,3.08);
    const trim=gradient(0,-4.47,0,-4.04,'#0b1116','#49555f','#212b34','#0b1015');
    c.lineWidth=.4;c.strokeStyle=trim;c.beginPath();c.arc(0,0,4.25,0,2*PI);c.stroke();
    c.rotate(bus.turn*wheelLock*PI/180);c.strokeStyle='#ffbf4a';c.beginPath();c.arc(0,0,4.25,-1.598,-1.544);c.stroke();
    c.restore();
  }
  // Use the same rear-axle origin, wheelbase, overhangs and track as the scorer.
  const orbit={active:false,yaw:.76,elevation:.49,zoom:1,target:'all',touches:new Map()};
  function orbitCamera(w,h){
    const {yaw,elevation,zoom,target}=orbit;
    const full=target==='all',axle=target==='front'?wb:0;
    const focus=full?(front-back)/2:axle;
    const angle=bus.a+yaw,fx=cos(angle),fy=sin(angle);
    const tilt=sin(elevation),flat=cos(elevation);
    const range=full?16:11;
    const [cx,cy]=local(bus,focus);
    const cam={x:cx-range*flat*fx,y:cy-range*flat*fy,z:0,
      forwardX:fx,forwardY:fy,rightX:-fy,rightY:fx,tilt,flat,
      centre:w*.5,horizon:h*.425,focal:Math.min(w*1.07,h*(full?1.01:1.25))*zoom*(full?1:1.7)};
    applyGrade(cam);
    cam.horizon=h*.425;
    cam.z=range*tilt+(full?1.35:.62)+(cam.bodyZ||0)+focus*(cam.pitch||0);
    cam.hlx=focus-range*flat*cos(yaw);cam.hly=-range*flat*sin(yaw);
    return cam;
  }
  function exterior(c,cam){
    const face=(pts,color)=>drawBodyFace(c,cam,pts,color);
    function surface(map){
      return (a,b,d,e,color)=>face([[a,b],[d,b],[d,e],[a,e]].map(p=>map(...p)),color);
    }
    const roof=surface((x,y)=>[x,y,bodyHeight]);
    const shadow=surface((x,y)=>[x,y,.012]);
    shadow(-back-.09,-1.32,front+.33,1.53,'#0c182638');
    shadow(-back,-1.23,front,1.27,'#09162470');
    const glass=c.createLinearGradient(0,0,0,c.canvas.height);
    glass.addColorStop(0,'#9fbeca');glass.addColorStop(.38,'#334e60');glass.addColorStop(.75,'#132534');
    const blink=light&&Math.floor(clock*2)%2===0;
    const flashing=s=>blink&&(light==='hazard'||light===(s<0?'left':'right'));
    function circle(map,x,y,r,color,n=24){
      face(Array.from({length:n},(_,i)=>map(x+r*cos(2*PI*i/n),y+r*sin(2*PI*i/n))),color);
    }
    for(const s of [-1,1]){
      if(cam.hly*s<=halfWidth)continue;
      drawBusSide(c,cam,s,glass,flashing(s));
    }
    for(const nose of [true,false]){
      const x=nose?front:-back;
      if(nose?cam.hlx<=x:cam.hlx>=x)continue;
      const end=surface((y,z)=>[x,y,z]);
      end(-halfWidth,.35,halfWidth,bodyHeight,'#fcb740');
      end(-halfWidth,.34,halfWidth,.49,'#243444');
      end(-halfWidth,1.02,halfWidth,2.92,'#13232d');
      end(-1.16,nose?1.14:1.48,1.16,2.65,glass);
      end(-.34,.48,.34,.64,'#ffe589');
      if(!nose)for(let j=0;j<4;j++)end(-.72,.75+j*.13,.72,.81+j*.13,'#22333d');
      for(const s of [-1,1]){
        end(.83*s,.6,1.17*s,.82,nose?'#def5ff':held.brake?'#ff4133':'#ad2927');
        end(.83*s,.85,1.17*s,.95,flashing(s)?'#fff381':'#d96415');
        end(.85*s,2.94,1.14*s,3.02,'#ffedaa');
        if(nose){
          end(.026*s,1.18,.052*s,2.47,'#08141b');
          face([[x,.52*s,1.14],[x,.57*s,1.14],[x,.04*s,1.76],[x,.04*s,1.7]],'#101b24');
        }
      }
    }
    if(cam.z>bodyHeight+(cam.bodyZ||0)+cam.hlx*(cam.pitch||0)){
      roof(-back,-halfWidth,front,halfWidth,'#ffca59');
      roof(-back+.22,-1.1,front-.26,1.1,'#ffde8b');
      for(const x of [-2.2,5.75]){
        roof(x,-.54,x+.85,.54,'#aa8439');roof(x+.05,-.51,x+.81,.51,'#fef1c9');
      }
      roof(.22,-.92,4.43,.92,'#bd953e');roof(.16,-.98,4.36,.86,'#f0f1e7');
      for(const x of [.82,1.92,3.02])for(const s of [-1,1]){
        const top=(a,b)=>[a,b,3.09];
        circle(top,x,s*.39,.31,'#50616b');
        for(const r of [.23,.16,.08])circle(top,x,s*.39,r,r===.16?'#465662':'#80939a');
      }
      for(let i=0;i<7;i++)roof(3.56+i*.09,-.7,3.61+i*.09,.65,'#77848b');
    }
    for(const s of [-1,1]){
      if(cam.hlx<front&&cam.hly*s<halfWidth)continue;
      const m=surface((y,z)=>[front+.1,y*s,z]);
      m(1.23,2.52,1.61,2.59,'#192633');m(1.49,1.97,1.74,2.62,'#1a2632');
      m(1.53,2.02,1.7,2.56,'#76909c');
    }
    if(orbit.target==='front'&&Math.abs(cam.hly)>halfWidth+.2){
      const side=Math.sign(cam.hly);
      guardCallout(c,projectedGuard(cam,side),side,c.canvas.width/Math.max(1,canvas.clientWidth));
    }
  }

  const orbitButton=document.createElement('button'),bar=document.createElement('div');
  orbitButton.id='orbit-toggle';orbitButton.textContent='3인칭';
  orbitButton.title='버스 주위 360° 보기';
  toggle.before(orbitButton);
  bar.id='orbit-bar';mapPanel.append(bar);
  const presets=[];
  function control(label,title,action){
    const b=document.createElement('button');b.textContent=label;b.title=title;
    b.setAttribute('aria-label',title);bar.append(b);
    b.onclick=()=>{action();dirty=true;refreshOrbit()};return b;
  }
  function refreshOrbit(){
    for(const [key,b] of presets)b.setAttribute('aria-pressed',String(orbit.target===key));
  }
  function zoomBy(f){orbit.zoom=clamp(orbit.zoom*f,.62,2.6);dirty=true}
  control('−','카메라 축소',()=>zoomBy(1/1.22));
  for(const [key,label] of [['front','앞바퀴'],['all','전체'],['rear','뒷바퀴']]){
    presets.push([key,control(label,label+' 중심 보기',()=>{
      orbit.target=key;orbit.zoom=1;
      if(key==='all'){orbit.yaw=.76;orbit.elevation=.49}
      else{orbit.yaw=sin(orbit.yaw)<0?-PI/2:PI/2;orbit.elevation=.29}
    })]);
  }
  control('+','카메라 확대',()=>zoomBy(1.22));
  refreshOrbit();
  const touches=orbit.touches;
  const separation=()=>{const [a,b]=touches.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  canvas.addEventListener('pointerdown',e=>{
    if(!orbit.active||e.button!==0||touches.size>=2)return;
    canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  });
  canvas.addEventListener('pointermove',e=>{
    const p=touches.get(e.pointerId);if(!p||!orbit.active)return;
    const before=touches.size===2?separation():0;
    if(!before){
      orbit.yaw+=(e.clientX-p.x)*2*PI/canvas.clientWidth;
      orbit.elevation=clamp(orbit.elevation+(e.clientY-p.y)*1.6/canvas.clientHeight,.14,1.45);
    }
    p.x=e.clientX;p.y=e.clientY;
    if(before)zoomBy(separation()/before);
    dirty=true;
  });
  for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,e=>touches.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{if(orbit.active){e.preventDefault();zoomBy(Math.exp(-e.deltaY*.001))}},{passive:false});
  // A glance changes only the camera. Keep the dash and mirrors mounted.
  let glance=null,look=0;
  canvas.addEventListener('pointerdown',e=>{
    if(orbit.active||!driverView||glance||e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    glance={id:e.pointerId,x:e.clientX};
  });
  canvas.addEventListener('pointermove',e=>{
    if(glance?.id!==e.pointerId)return;
    look=clamp((glance.x-e.clientX)/canvas.clientWidth*2.6,-1.18,1.18);
    dirty=true;
  });
  function faceForward(){glance=null;look=0;dirty=true}
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(name,e=>{if(glance?.id===e.pointerId)faceForward()});
  }
  window.addEventListener('blur',()=>{touches.clear();faceForward()});
  function windshield(){
    const scale=Math.min(pixel,1120/W,820/H);
    const w=Math.max(1,Math.round(W*scale)),h=Math.max(1,Math.round(H*scale));
    const state=[w,h,canvas.width,canvas.height,orbit.active,orbit.yaw,orbit.elevation,orbit.target,orbit.zoom,held.brake,look,bus.x,bus.y,bus.a,bus.turn,...bus.roll,bus.v,gear,light,exam?.rpm,clutchLive()&&Math.round(clutch.rpm/20),light&&Math.floor(clock*2),phase,practice.red,practice.entered,practice.hit].join('|');
    if(!dirty&&state===lastWindowState&&lastWindowRoad===road)return;
    lastWindowState=state;lastWindowRoad=road;
    if(windowSurface.width!==w||windowSurface.height!==h){windowSurface.width=w;windowSurface.height=h}
    updateTerrain();
    const [x,y]=local(bus,driverSeat.x,driverSeat.y);
    const fx=Math.cos(bus.a+look),fy=Math.sin(bus.a+look);
    const camera=orbit.active?orbitCamera(w,h):{x,y,z:driverSeat.z,forwardX:fx,forwardY:fy,rightX:-fy,rightY:fx,
      centre:w*.5,horizon:h*.355,focal:Math.min(w*.57,h*.93)};
    const context=windowLens.context;
    groundPerspective(windowLens,camera);
    roadsideObjects(context,camera,w);
    drawRamp(context,camera);
    drawSignal(context,camera);
    if(orbit.active)exterior(context,camera);else drawCabFrame(context,w,h);
    ctx.setTransform(1,0,0,1,0,0);
    ctx.drawImage(windowSurface,0,0,canvas.width,canvas.height);
  }
  const viewButton=id('view-toggle');
  let mapShown=true;
  // Course guide and score. On a large screen they have a row of their own, so
  // that they cover neither the road on the map nor the left mirror. The
  // compact layout already has a row for them inside the map panel.
  function placeTopline(){
    topline.hidden=compactMap.matches;
    // The mock exam is one press away where the header has room for it.
    if(compactMap.matches)document.querySelector('.asideBottom').append(id('all'));
    else document.querySelector('header .space').after(id('all'));
    if(!compactMap.matches)topline.append(coach,stats);
    else if(coach.parentNode!==mapPanel)canvas.after(coach,stats);
  }
  compactMap.addEventListener('change',placeTopline);
  function setView(inCab,outside=false){
    touches.clear();orbit.active=outside;
    main.classList.toggle('orbit-mode',outside);
    toggle.disabled=outside;
    orbitButton.setAttribute('aria-pressed',String(outside));
    faceForward();
    canvas.title=inCab?'전면 유리를 좌우로 밀어 옆을 보고, 놓으면 정면으로 돌아옵니다.':'';
    driverView=inCab;main.classList.toggle('cab-mode',inCab);
    // A large screen keeps the cab view and puts the map on its left. The map
    // buttons go with the map.
    sideMap=inCab&&mapShown&&splitScreen.matches;
    main.classList.toggle('split',sideMap);planPanel.hidden=!sideMap;
    if(sideMap)planPanel.append(controls);
    else if(controls.parentNode!==mapPanel)mapPanel.insertBefore(controls,id('toast'));
    placeTopline();
    if(inCab)mapPanel.append(strip);
    else main.insertBefore(strip,main.querySelector('.dash'));
    focused=null;applyLayout();
    if(splitScreen.matches&&!outside){
      viewButton.textContent='지도';
      viewButton.setAttribute('aria-pressed',String(mapShown));
      viewButton.title=(mapShown?'지도 끄기':'운전석 옆에 지도 켜기')+' (V)';
    }else{
      viewButton.textContent=inCab&&!outside?'지도':'운전석';
      viewButton.setAttribute('aria-pressed',String(inCab&&!outside));
      viewButton.title=(inCab&&!outside?'지도':'운전석')+' 시점으로 전환 (V)';
    }
    viewButton.setAttribute('aria-label',viewButton.title.replace(' (V)',''));
    canvas.setAttribute('aria-label',inCab?'버스 운전석에서 바라본 전방 주행 화면':'버스와 코스를 위에서 바라본 주행 화면');
    if(outside){
      canvas.title='좌우로 회전 · 위아래로 높이 조절 · 두 손가락으로 확대';
      canvas.setAttribute('aria-label','3인칭 버스 주변 360도 주행 화면');
    }
    dirty=true;
  }
  let returnCab=false;
  orbitButton.addEventListener('click',()=>{
    if(orbit.active)setView(returnCab);
    else{ returnCab=driverView;setView(true,true);tell('좌우 회전 · 상하 높이 · 두 손가락 확대') }
  });
  // Small screens show the map or the cab view; large ones always show the
  // cab view and the map beside it when it is switched on.
  const showView=()=>setView(splitScreen.matches||!mapShown);
  viewButton.addEventListener('click',()=>{
    if(!orbit.active)mapShown=!mapShown;
    else if(!splitScreen.matches)mapShown=false;
    showView();
    try{localStorage.setItem('busLabView',mapShown?'map':'cab')}catch{}
  });
  splitScreen.addEventListener('change',()=>{if(orbit.active)setView(true,true);else showView()});
  try{mapShown=!openCab&&localStorage.getItem('busLabView')!=='cab'}catch{mapShown=!openCab}
  showView();
  if(query.get('view')==='wheel'){
    returnCab=driverView;
    orbit.target='front';orbit.yaw=PI/2;orbit.elevation=.29;orbit.zoom=1.55;
    setView(true,true);refreshOrbit();
  }
  if(openCab&&['left','right'].includes(query.get('mirror'))){
    const side=query.get('mirror')==='left'?-1:1;
    focused=lenses.find(lens=>lens.side===side&&lens.view==='rear');
    applyLayout();
  }
  function render(now) {
    if(orbit.active || strip.hidden || now<nextFrame) return;
    const active=lenses.filter(lens=>!lens.button.hidden);
    const state=[driverView,bus.x,bus.y,bus.a,bus.turn,...bus.roll,idx,phase,practice.entered,practice.hit,
      ...active.flatMap(lens=>[lens.surface.clientWidth,lens.surface.clientHeight])].join('|');
    if(previous===state && atlasRoad===road) return;
    previous=state;
    // Aim for 30 fps on a 60 Hz display instead of 20 when rounding
    // the old 24 fps interval up to a full animation frame.
    nextFrame=now+1000/30-1;
    updateTerrain();
    for(const lens of active) {
      const limit=lens===focused?960:480;
      const density=Math.min(Math.max(window.devicePixelRatio||1,1.5),2,
        limit/Math.max(1,lens.surface.clientWidth,lens.surface.clientHeight*.6));
      const convex=lens.view==='convex';
      const width=Math.max(1,Math.round(density*(convex?Math.min(lens.surface.clientWidth,lens.surface.clientHeight*optics.aspect):lens.surface.clientWidth)));
      const height=Math.max(1,Math.round(convex?width/optics.aspect:lens.surface.clientHeight*density));
      if(lens.surface.width!==width || lens.surface.height!==height) {
        lens.surface.width=width; lens.surface.height=height;
      }
      if(lens.view==='rear') rearView(lens);
      else frontMirror(lens);
    }
  }
  return {render,windshield};
})();
