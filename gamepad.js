"use strict";
// Game controller, laid out like a racing game on an Xbox pad: the triggers
// are the pedals and the left stick steers. Buttons are read at the Gamepad
// API's "standard" indices. Chrome on Android gives those indices to pads it
// does not know as well (its UnknownGamepadMappings), only without calling the
// mapping standard, so the flag is not relied on. The dead zones and curves
// are assumed values, to be tuned on a real controller.
const padButton={A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,view:8,menu:9,L3:10,R3:11,up:12,down:13,left:14,right:15};
const padDead=.14,padEdge=.06,padSlack=.06,padGasCurve=1.8,padSteerCurve=1.5,padFlick=.6;
const pad={awake:new Set(),was:{},owns:{},steer:false,look:'',forward:'',used:-Infinity,analog:false,simple:false,swap:false};
try{pad.swap=localStorage.getItem('busLabPadSwap')==='1'}catch{}
function setPadSwap(on){pad.swap=on;pad.was={};try{localStorage.setItem('busLabPadSwap',on?'1':'0')}catch{}}
function padValue(g,i){const b=g.buttons[i];return b?b.value||(b.pressed?1:0):0}
function padList(){
 let list=[];try{list=navigator.getGamepads()||[]}catch{}
 // The Joy-Con driver adds a motion sensor device, "Joy-Con (L) (IMU)"; its
 // axes are tilt, not a stick.
 return [...list].filter(g=>g&&g.connected!==false&&!/\bIMU\b/.test(g.id||''));
}
// A pair of Joy-Cons reaches Android as two controllers, each with half the
// buttons (Linux hid-nintendo, in Android's common kernels since 5.10). They
// are read together as one pad. Chrome on desktop joins them itself and calls
// the result standard; then nothing here applies.
function padSide(g){
 if(g.mapping==='standard')return '';
 const id=g.id||'';
 return /057e.{0,24}2006|joy-?con.{0,4}\(L\)|left joy-?con/i.test(id)?'L':/057e.{0,24}2007|joy-?con.{0,4}\(R\)|right joy-?con/i.test(id)?'R':'';
}
// An older kernel without that driver shows a Joy-Con in its simple Bluetooth
// mode: the stick is an eight-way hat turned for sideways play, ZL and ZR do
// not arrive, and the buttons sit at other indices. Read from the published
// report layout, not from a device.
const padSimple={L:{left:0,down:1,right:2,LB:11,L3:8,view:6},R:{B:0,Y:1,X:2,RB:11,R3:9,menu:7}};
// The value of a button named by its place on an Xbox pad.
function padPress(g,k){
 const side=padSide(g);
 if(side&&pad.simple){const i=padSimple[side][k];return i===undefined?0:padValue(g,i)}
 // The rail buttons of a Joy-Con report as the other side's shoulder buttons.
 if(side==='L'&&(k==='RB'||k==='RT')||side==='R'&&(k==='LB'||k==='LT'))return 0;
 // The left and top buttons are read as they arrive. Android's stock key
 // layout would hand over a Joy-Con's by their Nintendo letters, top as X,
 // but the owner's tablet gave them by position (2026-12-18), as its layout
 // for the Pro Controller does. The help dialog has a switch for a device
 // that differs. It acts on Joy-Cons, or on every pad when none is known.
 if(pad.swap&&(side||!padList().some(padSide)))k=k==='X'?'Y':k==='Y'?'X':k;
 return padValue(g,padButton[k]);
}
function padSticks(pads){
 const out=[0,0,0,0],take=(i,x,y)=>{if(Math.hypot(x,y)>Math.hypot(out[i],out[i+1])){out[i]=x;out[i+1]=y}};
 for(const g of pads){
   const side=padSide(g),a=i=>g.axes[i]||0,b=i=>padValue(g,i)>.5?1:0;
   if(side&&pad.simple){
     if(side==='L')take(0,b(12)-b(13),b(15)-b(14));else take(2,b(13)-b(12),b(14)-b(15));
   }else{take(0,a(0),a(1));take(2,a(2),a(3))}
 }
 return out;
}
// Android lists fingerprint readers and the like as gamepads, so a pad counts
// only once a button on it is pressed. The other Joy-Con of a pair comes with it.
function padSources(){
 const list=padList(),seen=new Set(list.map(g=>g.index)),fresh=[];
 let lost=false;
 for(const i of [...pad.awake])if(!seen.has(i)){pad.awake.delete(i);lost=true}
 for(const g of list){
   const side=padSide(g);
   if(side&&!pad.simple){
     if(Math.hypot(g.axes[0]||0,g.axes[1]||0)>.3||Math.hypot(g.axes[2]||0,g.axes[3]||0)>.3)pad.analog=true;
     else if(!pad.analog&&(side==='L'?[0,1,2,3]:[12,13,14,15]).some(i=>padValue(g,i)>.5)){
       pad.simple=true;pad.was={};
       tell('조이콘이 단순 모드로 인식됩니다 · 오른쪽 스틱 ↑↓ 가속·제동',true);
     }
   }
   if(!pad.awake.has(g.index)&&g.buttons.some(b=>b.pressed))fresh.push(g);
 }
 const joined=g=>padSide(g)&&(pad.awake.has(g.index)||fresh.includes(g));
 if(list.some(joined))for(const g of list)if(padSide(g)&&!joined(g))fresh.push(g);
 for(const g of fresh){
   pad.awake.add(g.index);
   // The press that wakes a pad is not also a command.
   for(const k in padButton)if(padPress(g,k)>.5)pad.was[k]=true;
 }
 const pads=list.filter(g=>pad.awake.has(g.index));
 if(fresh.length){
   const sides=pads.map(padSide).join('');
   if(sides==='L'||sides==='R')tell((sides==='L'?'왼쪽':'오른쪽')+' 조이콘만 연결됐습니다 · 반대쪽도 연결하세요.',true);
   else if(sides)tell('조이콘 연결 · ZR 가속 · ZL 브레이크 · 왼쪽 스틱 조향');
   else tell('컨트롤러 연결 · RT 가속 · LT 브레이크 · 왼쪽 스틱 조향');
 }
 if(lost){
   padRelease();pad.steer=false;
   tell('컨트롤러 연결이 끊겼습니다.',true);
   if((moved||idx===0)&&!done&&!modal.open)pause('컨트롤러 연결이 끊겨 멈췄습니다.');
 }
 // The help dialog shows what the browser reports, for a pad that misbehaves.
 const box=id('pad-state');
 if(box){
   const text=list.length?list.map(g=>'#'+g.index+' '+g.id+'\n   배치 '+(g.mapping||'없음')+' · '+(pad.awake.has(g.index)?'사용 중':'대기')+(padSide(g)?' · 조이콘 '+padSide(g)+(pad.simple?' 단순 모드':''):'')+
     '\n   버튼 '+(g.buttons.map((b,i)=>b.pressed||b.value>.1?i+(b.value>0&&b.value<1?'('+b.value.toFixed(2)+')':''):'').filter(Boolean).join(' ')||'-')+
     ' · 축 '+[...g.axes].map(v=>v.toFixed(2)).join(' ')).join('\n'):'연결된 컨트롤러가 없습니다. 컨트롤러의 버튼을 한 번 누르세요.';
   if(box.textContent!==text)box.textContent=text;
 }
 return pads;
}
function padHold(k,v){
 if(v>0){held[k]=v;pad.owns[k]=true}
 else if(pad.owns[k]){delete held[k];pad.owns[k]=false}
}
function padRelease(){for(const k of ['gas','brake','left','right'])padHold(k,0)}
function padRumble(ms,strength){
 if(!pad.awake.size||performance.now()-pad.used>20000)return;
 for(const g of padList())if(pad.awake.has(g.index))try{
   g.vibrationActuator?.playEffect?.('dual-rumble',{duration:ms,strongMagnitude:strength,weakMagnitude:strength*.6})?.catch?.(()=>{});
 }catch{}
}
// Up and down through the gears in the order of a shift gate.
function padShift(step){
 const order=['R','N','1','2','D','3'].filter(g=>gears().includes(g)),next=order[order.indexOf(gear)+step];
 if(next)setGear(next);
}
// One button between reverse and the forward gear last used, for the
// back-and-forth of the bay and the parking space.
function padReverse(){
 if(exam&&!done&&!exam.engine){engineOff();return}
 const list=gears();
 if(gear==='R')setGear(list.includes(pad.forward)?pad.forward:list.includes('D')?'D':'2');
 else if(list.includes('R'))setGear('R');
}
// The stick's lean is the wheel angle and letting go centres the wheel, as in
// a racing game. The wheel follows at the rate of the touch strip.
function padSteer(target,dt){
 const prev=bus.turn,most=stripRate*dt,rest=target-prev;
 bus.turn=Math.abs(rest)<=most?target:prev+Math.sign(rest)*most;
 if(Math.abs(bus.turn)===1&&Math.abs(prev)<1)steerFeedback('lock');
 else if(prev&&prev*bus.turn<=0)steerFeedback('center');
 if(bus.turn!==prev)dirty=true;
}
function pollPad(dt){
 const pads=padSources();if(!pads.length)return;
 const value=k=>Math.max(0,...pads.map(g=>padPress(g,k)));
 const down={};for(const k in padButton)down[k]=value(k)>.5;
 const hit=k=>down[k]&&!pad.was[k];
 const [x,,rx,ry]=padSticks(pads);
 if(gear!=='R'&&gear!=='N')pad.forward=gear;
 if(Object.values(down).some(Boolean)||Math.abs(x)>padDead||Math.hypot(rx,ry)>padDead)pad.used=performance.now();
 if(modal.open){
   // A dialog: A or Menu takes the main action, B closes it. The controller
   // status in the help dialog stays open while buttons are tried.
   padRelease();
   if(id('pad-state')){if(hit('menu'))modal.close()}
   else if(hit('A')||hit('menu'))$('.actions').lastElementChild?.click();
   else if(hit('B'))modal.close();
 }else if(document.body.classList.contains('open')){
   padRelease();if(hit('B')||hit('menu'))drawer(false);
 }else{
   if(hit('menu'))pause();
   if(hit('R3'))id('view-toggle').click();
   if(hit('view'))id('mirror-toggle').click();
   if(hit('X'))signal('left');if(hit('B'))signal('right');if(hit('Y'))signal('hazard');
   if(hit('L3'))centerSteer();
   if(hit('RB'))padShift(1);if(hit('LB'))padShift(-1);
   if(hit('A'))padReverse();
   // Right stick sideways: a flick enlarges the mirror on that side.
   const look=Math.abs(rx)>padFlick&&Math.abs(rx)>Math.abs(ry)?(rx<0?'-1':'1'):'';
   if(look&&look!==pad.look&&id('mirrors').offsetParent)$('.mirror-view[data-side="'+look+'"]')?.click();
   if(look||Math.hypot(rx,ry)<padFlick*.6)pad.look=look;
   const free=!auto&&!done&&!modal.open;
   const travel=k=>{const v=value(k);return v<=padSlack?0:(v-padSlack)/(1-padSlack)};
   // Right stick up and down is a second pair of pedals, by its lean: the
   // only analogue ones on a pad whose triggers are plain buttons.
   const push=Math.abs(ry)>Math.abs(rx)?ry:0,lever=v=>v<=padDead?0:Math.min(1,(v-padDead)/(1-padDead-padEdge));
   // The D-pad is the arrow keys: full pedal, and a wheel that stays put.
   padHold('gas',free?Math.max(travel('RT')**padGasCurve,lever(-push)**padGasCurve,down.up?1:0):0);
   padHold('brake',free?Math.max(travel('LT'),lever(push),down.down?1:0):0);
   padHold('left',free&&down.left?1:0);padHold('right',free&&down.right?1:0);
   const lean=Math.abs(x);
   if(hit('left')||hit('right')){swipeTarget=null;grip=null;pad.steer=false}
   if(free&&lean>padDead){
     returning=false;swipeTarget=null;grip=null;pad.steer=true;
     padSteer(Math.sign(x)*clamp((lean-padDead)/(1-padDead-padEdge),0,1)**padSteerCurve,dt);
   }else if(pad.steer){
     // Back to the middle, unless another control has taken the wheel.
     if(!free||grip||swipeTarget!==null||held.left||held.right||returning)pad.steer=false;
     else{padSteer(0,dt);if(!bus.turn)pad.steer=false}
   }
 }
 pad.was=down;
}
