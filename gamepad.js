"use strict";
// Game controller, laid out like a racing game on an Xbox pad: the triggers
// are the pedals and the left stick steers. Buttons are read at the Gamepad
// API's "standard" indices. Chrome on Android gives those indices to pads it
// does not know as well (its UnknownGamepadMappings), only without calling the
// mapping standard, so the flag is not relied on. The dead zones and curves
// are assumed values. The accelerator was eased from 1.8 to 1.2 after the
// owner found part travel of an 8BitDo Ultimate 2 too slow (2026-12-23).
const padButton={A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,view:8,menu:9,L3:10,R3:11,up:12,down:13,left:14,right:15};
const padDead=.14,padEdge=.06,padSlack=.06,padGasCurve=1.2,padSteerCurve=1.5,padFlick=.6;
const pad={awake:new Set(),was:{},owns:{},steer:false,look:'',forward:'',used:-Infinity,analog:false,simple:false,swap:false,clutch:false,signed:new Set(),live:new Set(),trace:[],stamps:[],stamp:0,buzz:'',hid:null,hidNext:null,hidBusy:false,hidStop:0,hidWait:false,steps:{},stuck:false,stuckTold:false,shown:false,scene:null,spot:null,back:null,at:null,dir:'',repeat:0};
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
// A browser on Linux without a layout for the pad hands over the kernel's own
// numbering. The owner's LG TV (webOS 26, Chromium 132) does so for the 8BitDo
// Ultimate 2 Wireless: no mapping, eight axes (photo, 2026-12-28), LB and RB
// at 6 and 7. The places are those of SDL's gamecontrollerdb.txt for 2dc8:6012
// on Linux; the clicks of the triggers at 8 and 9 are not listed there, they
// follow from the kernel's order of the codes, and RT did act as button 9.
// Android has at most six axes for this pad, so eight tell the two apart.
const padLinux={A:0,B:1,X:3,Y:4,LB:6,RB:7,view:10,menu:11,L3:13,R3:14},padLinuxHat={left:[6,-1],right:[6,1],up:[7,-1],down:[7,1]};
function padIsLinux(g){return g.mapping!=='standard'&&g.axes.length===8&&padHidIs(g)}
function padLinuxPress(g,k){
 if(k==='LT')return padLinuxTrigger(g,5,8);
 if(k==='RT')return padLinuxTrigger(g,4,9);
 const hat=padLinuxHat[k];
 return hat?(g.axes[hat[0]]*hat[1]>.5?1:0):padValue(g,padLinux[k]);
}
// The kernel's triggers rest at -1, but the TV showed 0 at rest. Whether that
// is their rest or only no value yet is not known, so a trigger runs from 0
// until it has once been below it. The click counts only while the axis has
// never moved; otherwise it would cut a part press short to a full one.
function padLinuxTrigger(g,axis,click){
 const key=g.index+':'+axis,v=g.axes[axis];
 if(v<-.05)pad.signed.add(key);
 if(Math.abs(v)>.02)pad.live.add(key);
 if(!pad.live.has(key))return padValue(g,click);
 return clamp(pad.signed.has(key)?(v+1)/2:v,0,1);
}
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
 if(padIsLinux(g))return padLinuxPress(g,k);
 return Math.max(padValue(g,padButton[k]),!side&&(k==='LT'||k==='RT')?padAxisTrigger(g,k==='LT'?4:5):0);
}
// A pad on its USB receiver reaches Android through the xpad driver, whose
// triggers come as the axes Z and RZ. Chrome 155 and later adds those after
// the sticks, resting at -1, and leaves buttons 6 and 7 at 0. An axis counts
// as such a trigger once it has been seen at rest; exactly 0 means it has not
// reported yet. Read from the sources, not from a device. Over Bluetooth the
// same places repeat the triggers from 0 to 1 and never go negative.
function padAxisTrigger(g,i){
 if(g.mapping==='standard'||!(i<g.axes.length))return 0;
 const key=g.index+':'+i,v=g.axes[i];
 if(v<-.9)pad.signed.add(key);
 return pad.signed.has(key)&&v?Math.max(0,Math.min(1,(v+1)/2)):0;
}
// The owner's 8BitDo Ultimate 2 Wireless got into a state where its reports
// kept coming 63 times a second but the triggers in them changed only every
// 0.4 to 1 s, while the buttons stayed prompt (reports recorded on macOS,
// 2026-12-24). Nothing the page can send is known to end it; turning the pad
// off and on did. What starts it is unknown. A part press that rests and then
// jumps, three times without the small quick changes of a moving finger, is
// taken as that state. The limits were tried on those recordings.
function padStep(s,v,now){
 const gap=now-(s.seen??now);s.seen=now;
 if(s.v===undefined||gap>120){s.v=v;s.at=now;return s.n>=3}
 if(v!==s.v){
   const from=s.v,rest=now-s.at,part=x=>x>.03&&x<.97;s.v=v;s.at=now;
   if(rest<60){if(part(from)&&part(v))s.n=Math.max(0,(s.n||0)-1)}
   else if(rest>=250&&part(from)&&Math.abs(v-from)>=.06){s.n=(now-(s.last??now)>20000?0:s.n||0)+1;s.last=now}
 }
 return s.n>=3;
}
function padStuck(pads){
 const now=performance.now();let stuck=false;
 for(const g of pads)for(const k of ['LT','RT'])if(padStep(pad.steps[g.index+k]??={},padPress(g,k),now))stuck=true;
 pad.stuck=stuck;
 if(stuck&&!pad.stuckTold){pad.stuckTold=true;tell('LT·RT 값이 띄엄띄엄 들어옵니다 · 컨트롤러를 완전히 껐다 켜세요.',true)}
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
 for(const i of [...pad.awake])if(!seen.has(i)){pad.awake.delete(i);for(const a of [':4',':5']){pad.signed.delete(i+a);pad.live.delete(i+a)}delete pad.steps[i+'LT'];delete pad.steps[i+'RT'];pad.stuckTold=false;lost=true}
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
 padStuck(pads);xboxAsk(!list.length);
 if(fresh.length){
   const sides=pads.map(padSide).join('');
   if(sides==='L'||sides==='R')tell((sides==='L'?'왼쪽':'오른쪽')+' 조이콘만 연결됐습니다 · 반대쪽도 연결하세요.',true);
   else if(sides)tell('조이콘 연결 · ZR 가속 · ZL 브레이크 · 왼쪽 스틱 조향');
   else tell(clutchLive()?'컨트롤러 연결 · LT 클러치 · RT 가속 · 오른쪽 스틱 ↓ 브레이크':'컨트롤러 연결 · RT 가속 · LT 브레이크 · 왼쪽 스틱 조향');
   padHidWake();
 }
 if(lost){
   padRelease();padMenu(false);pad.steer=false;if(!padHidNeed())padHidAsk(false);
   tell('컨트롤러 연결이 끊겼습니다.',true);
   if((moved||idx===0)&&!done&&!modal.open)pause('컨트롤러 연결이 끊겨 멈췄습니다.');
 }
 if(modal.open)examBoxShow();
 // The help dialog shows what the browser reports, for a pad that misbehaves.
 const box=modal.open&&id('pad-state');
 if(box){
   const text=list.length?list.map(g=>'#'+g.index+' '+g.id+'\n   배치 '+(padIsLinux(g)?'리눅스·TV':g.mapping||'없음')+' · '+(pad.awake.has(g.index)?'사용 중':'대기')+(padSide(g)?' · 조이콘 '+padSide(g)+(pad.simple?' 단순 모드':''):'')+
     '\n   버튼 '+(g.buttons.map((b,i)=>b.pressed||b.value>.1?i+(b.value>0&&b.value<1?'('+b.value.toFixed(2)+')':''):'').filter(Boolean).join(' ')||'-')+
     ' · 축 '+[...g.axes].map(v=>v.toFixed(2)).join(' ')+'\n   진동 '+(padHidOn(g)?'직접 연결됨':g.vibrationActuator?'지원':'브라우저가 지원하지 않음')).join('\n'):'연결된 컨트롤러가 없습니다. 컨트롤러의 버튼을 한 번 누르세요.'+(onXbox?'\n엑스박스에서는 메뉴 버튼(☰)을 길게 눌러 게임 컨트롤로 바꾸세요.':'');
   if(box.textContent!==text)box.textContent=text;
   const keys=padKeyText();if(id('pad-keys').textContent!==keys)id('pad-keys').textContent=keys;
   padHidName();padMonitor(pads);
 }else if(pad.trace.length){pad.trace=[];pad.stamps=[];pad.buzz=''}
 return pads;
}
// Five seconds of both triggers under the status, and how often the browser
// got new values. A steady pull that draws steps comes from the pad or its
// link, not from the pedal response of the simulator.
function padMonitor(pads){
 const now=performance.now(),span=5000,read=k=>Math.max(0,...pads.map(g=>padPress(g,k)));
 const stamp=Math.max(0,...pads.map(g=>g.timestamp||0));
 if(stamp!==pad.stamp){pad.stamp=stamp;pad.stamps.push(now)}
 pad.trace.push([now,read('LT'),read('RT')]);
 while(pad.trace.length&&now-pad.trace[0][0]>span)pad.trace.shift();
 while(pad.stamps.length&&now-pad.stamps[0]>1000)pad.stamps.shift();
 const note='LT '+read('LT').toFixed(2)+' · RT '+read('RT').toFixed(2)+' · 새 값 초당 '+pad.stamps.length+'회'+(pad.stuck?' · 값이 띄엄띄엄 들어옴, 컨트롤러를 껐다 켜세요':'')+(pad.buzz?' · '+pad.buzz:'');
 if(id('pad-note').textContent!==note)id('pad-note').textContent=note;
 const c=id('pad-graph'),q=c.getContext('2d'),w=c.width,h=c.height;
 q.clearRect(0,0,w,h);q.lineWidth=3;
 q.strokeStyle='#8899a855';q.beginPath();for(const v of [0,.5,1]){const y=h-4-v*(h-8);q.moveTo(0,y);q.lineTo(w,y)}q.stroke();
 for(const [i,color] of [[1,'#e08a1e'],[2,'#17a589']]){
   q.strokeStyle=color;q.beginPath();
   for(const p of pad.trace)q.lineTo(w-(now-p[0])/span*w,h-4-p[i]*(h-8));
   q.stroke();
 }
}
// The test button in the help dialog. It reports the browser's own answer,
// since a pad without a motor known to Android stays silent.
function padBuzz(){
 if(pad.hid?.opened){
   pad.buzz='진동 보내는 중';
   padHidBuzz(600,1).then(()=>{pad.buzz='진동 신호 보냄 (직접 연결)'},e=>{pad.buzz='진동 실패 ('+e.name+')'});return;
 }
 const g=padList().filter(g=>pad.awake.has(g.index)),can=g.filter(g=>g.vibrationActuator?.playEffect);
 if(!can.length){pad.buzz=g.length?'진동을 보낼 수 없는 연결입니다':'컨트롤러의 버튼을 먼저 누르세요';return}
 pad.buzz='진동 보내는 중';
 for(const p of can)try{
   p.vibrationActuator.playEffect('dual-rumble',{duration:600,strongMagnitude:1,weakMagnitude:1}).then(r=>{pad.buzz='진동 신호 보냄 ('+r+')'},e=>{pad.buzz='진동 실패 ('+e.name+')'});
 }catch(e){pad.buzz='진동 실패 ('+e.name+')'}
}
// Android gives the browser no motor for this pad over Bluetooth, so the page
// can send the rumble report itself through WebHID, which Chrome 158 and later
// has on Android 17. Report 5 with the left and right strengths is what SDL's
// SDL_hidapi_8bitdo.c sends, from firmware 1.03. The owner felt it work from
// Chrome on macOS over Bluetooth (2026-12-23); Android is not confirmed. The motors run until told to stop, so every buzz ends
// with a zero.
const padHidIds={vendorId:0x2dc8,productId:0x6012},padHidReport=5;
function padHidIs(g){return /2dc8.{0,24}6012/i.test(g.id||'')}
function padHidOn(g){return !!pad.hid?.opened&&padHidIs(g)}
function padHidHas(d){const look=c=>(c.outputReports||[]).some(r=>r.reportId===padHidReport)||(c.children||[]).some(look);return (d.collections||[]).some(look)}
// One report at a time: a slow link gets the newest strength, not a queue.
async function padHidSend(strong,weak){
 pad.hidNext=[strong,weak];if(pad.hidBusy)return;
 pad.hidBusy=true;
 try{while(pad.hidNext&&pad.hid?.opened){const v=pad.hidNext;pad.hidNext=null;await pad.hid.sendReport(padHidReport,new Uint8Array([...v.map(x=>Math.round(clamp(x,0,1)*255)),0,0]))}}
 finally{pad.hidNext=null;pad.hidBusy=false}
}
function padHidBuzz(ms,strength){
 clearTimeout(pad.hidStop);pad.hidStop=setTimeout(()=>padHidSend(0,0).catch(()=>{}),ms);
 return padHidSend(strength,strength*.6);
}
async function padHidOpen(list){
 const own=list.filter(d=>d.vendorId===padHidIds.vendorId&&d.productId===padHidIds.productId),d=own.find(padHidHas)||own[0];
 if(!d)return false;
 if(!d.opened)await d.open();
 pad.hid=d;return true;
}
// Linked by itself unless the owner turned it off: '0' is remembered.
function padHidKeep(on){try{localStorage.setItem('busLabPadHid',on?'1':'0')}catch{}}
function padHidOff(){try{return localStorage.getItem('busLabPadHid')==='0'}catch{return false}}
function padHidName(){const b=id('pad-link'),t=pad.hid?'진동 끊기':'진동 연결';if(b&&b.textContent!==t)b.textContent=t}
function padHidNeed(){return !!navigator.hid&&!padHidOff()&&!(pad.android<17)&&padList().some(g=>pad.awake.has(g.index)&&padHidIs(g)&&!g.vibrationActuator)}
// The press that wakes the pad also links its motors, if the browser remembers
// the choice. The first choice needs a click on the page: Chrome opens the
// device list for nothing else, so a button on the screen asks for it.
async function padHidWake(){
 if(pad.hidWait||!padHidNeed())return;
 pad.hidWait=true;
 try{
   for(const ms of [0,700]){
     // The device can turn up a little after the gamepad does.
     if(ms){await new Promise(r=>setTimeout(r,ms));if(pad.hid?.opened)return}
     if(!pad.hid?.opened)try{await padHidOpen(await navigator.hid.getDevices())}catch{}
     if(pad.hid?.opened){padHidAsk(false);padHidBuzz(180,.6).catch(()=>{});return}
   }
   if(padHidNeed())padHidAsk(true);
 }finally{pad.hidWait=false}
}
// Edge on an Xbox keeps the controller to itself as a mouse until the player
// holds the Menu button or the page asks for it. Setting this property is the
// way Microsoft gave for apps on the console; whether the current Edge heeds it
// is not known, so the button to hold is named as well. It waits for a click,
// because without the cursor nothing on the page can be clicked any more, and
// the browser gives full screen and sound only to a page that was clicked.
let xboxClosed=false;
function xboxTake(){
 // Set afresh each time: the player may have switched back by hand.
 try{navigator.gamepadInputEmulation='mouse';navigator.gamepadInputEmulation='gamepad'}catch{}
}
function xboxAsk(on){
 let box=id('xbox-ask');
 if(!on||!onXbox||xboxClosed){box?.remove();return}
 if(box)return;
 box=document.createElement('div');box.id='xbox-ask';
 box.innerHTML='<p>지금은 컨트롤러가 <b>마우스 커서</b>로 쓰입니다. 아래에서 시작하세요. 그래도 운전이 안 되면 <b>메뉴 버튼(☰)을 길게</b> 누르세요. 다시 길게 누르면 커서로 돌아옵니다.</p><div><button>전체 화면으로 시작</button><button>이대로 시작</button><button>닫기</button></div>';
 const [full,plain,no]=box.querySelectorAll('button');
 full.onclick=()=>{if(!document.fullscreenElement)toggleFullscreen();xboxTake()};
 plain.onclick=xboxTake;
 no.onclick=()=>{xboxClosed=true;xboxAsk(false)};
 document.body.append(box);
}
function padHidAsk(on){
 let box=id('pad-ask');
 if(!on){box?.remove();return}
 if(box)return;
 box=document.createElement('div');box.id='pad-ask';
 box.innerHTML='<button>컨트롤러 진동 켜기</button><button aria-label="진동 없이 쓰기">×</button>';
 const [yes,no]=box.children;
 yes.onclick=async()=>{await padHidLink();if(pad.hid)tell('컨트롤러 진동을 켰습니다.');else if(pad.android===undefined)tell(pad.buzz,true)};
 no.onclick=()=>{padHidKeep(false);padHidAsk(false);tell('진동 없이 씁니다 · 조작법에서 다시 켤 수 있습니다.')};
 document.body.append(box);
}
// The button in the help dialog: choose the pad once, or let it go again in
// case holding it open takes the sticks and buttons away from the browser.
async function padHidToggle(){
 if(pad.hid){
   const d=pad.hid;clearTimeout(pad.hidStop);padHidKeep(false);
   try{await padHidSend(0,0)}catch{}
   pad.hid=null;try{await d.close()}catch{}
   pad.buzz='진동 직접 연결을 끊었습니다';return;
 }
 await padHidLink();
}
// Chrome on Android always has navigator.hid. Before Android 17, or without the
// HID permission for Chrome, it answers with an empty list and may show no
// chooser (blink-dev, Intent to Ship: Support for WebHID, 2026-11-02). Closing
// the list looks the same, so the steps are shown for that too. The version is
// 0 when the browser does not tell it, as with the desktop site turned on.
async function padAndroid(){
 const a=navigator.userAgentData;
 if(a?.platform!=='Android')return a?.platform==='Linux'&&navigator.maxTouchPoints>0?0:undefined;
 try{return parseInt((await a.getHighEntropyValues(['platformVersion'])).platformVersion)||0}catch{return 0}
}
function padHidHelp(){
 const old=pad.android>0&&pad.android<17;
 pad.buzz=old?'안드로이드 '+pad.android+'에서는 진동을 보낼 수 없습니다':'크롬이 컨트롤러를 주지 않았습니다';padHidAsk(false);
 show('컨트롤러 진동을 켜지 못했습니다',old?
   '<p>이 기기는 <strong>안드로이드 '+pad.android+'</strong>입니다. 크롬이 이 컨트롤러에 진동을 보내려면 <b>안드로이드 17</b> 이상이어야 합니다. 업데이트하기 전까지는 진동 없이 쓰세요. 조작은 그대로 됩니다.</p>':
   '<p>'+(pad.android?'이 기기는 안드로이드 '+pad.android+'입니다. ':'안드로이드 버전을 확인하지 못했습니다. 안드로이드 17 이상이어야 합니다. ')+'목록이 뜨지 않았다면 크롬에 권한이 없는 것일 수 있습니다.</p><p>1. 기기 설정에서 <b>특별한 앱 액세스</b>를 검색합니다.<br>2. <b>HID 기기 권한</b>에서 <b>Chrome</b>을 켭니다.<br>3. 크롬을 완전히 닫았다가 다시 엽니다.<br>4. 컨트롤러 버튼을 누르고 <b>컨트롤러 진동 켜기</b>를 누릅니다.</p><p>메뉴 이름은 기기마다 다를 수 있습니다. 메뉴가 없으면 이 기기에서는 아직 진동을 보낼 수 없습니다.</p>',[['확인',()=>{}]]);
}
async function padHidLink(){
 pad.buzz='컨트롤러를 고르세요';
 try{
   if(!await padHidOpen(await navigator.hid.requestDevice({filters:[padHidIds]}))){pad.buzz='고른 컨트롤러가 없습니다';if(pad.android!==undefined)padHidHelp();return}
   padHidKeep(true);padHidAsk(false);padHidBuzz(180,.6).catch(()=>{});
   pad.buzz=padHidHas(pad.hid)?'직접 연결됨 · 진동 시험을 누르세요':'직접 연결됨 · 진동 명령이 보이지 않습니다. 펌웨어를 확인하세요';
 }catch(e){pad.buzz='진동 연결 실패 ('+e.name+')'}
}
if(navigator.hid){
 padAndroid().then(v=>{pad.android=v;if(!padHidNeed())padHidAsk(false)});
 const again=list=>{if(!padHidOff()&&!pad.hid?.opened)padHidOpen(list).then(on=>{if(on)padHidAsk(false)},()=>{})};
 navigator.hid.getDevices().then(again,()=>{});
 navigator.hid.addEventListener('connect',e=>again([e.device]));
 navigator.hid.addEventListener('disconnect',e=>{if(e.device===pad.hid){clearTimeout(pad.hidStop);pad.hid=null}});
 addEventListener('pagehide',()=>{if(pad.hid)padHidSend(0,0).catch(()=>{})});
}
function padHold(k,v){
 if(v>0){held[k]=v;pad.owns[k]=true}
 else if(pad.owns[k]){delete held[k];pad.owns[k]=false}
}
function padRelease(){for(const k of ['gas','brake','left','right','clutch'])padHold(k,0);clutchAxis=null}
// True when a controller in use has a motor to send to. Otherwise the caller
// may use the device's own.
function padRumble(ms,strength){
 if(!pad.awake.size||performance.now()-pad.used>20000)return false;
 let sent=false;
 if(pad.hid?.opened){sent=true;padHidBuzz(ms,strength).catch(()=>{})}
 for(const g of padList())if(pad.awake.has(g.index)&&!padHidOn(g)&&g.vibrationActuator?.playEffect)try{
   sent=true;g.vibrationActuator.playEffect('dual-rumble',{duration:ms,strongMagnitude:strength,weakMagnitude:strength*.6})?.catch?.(()=>{});
 }catch{}
 return sent;
}
// Up and down through the gears in the order of a shift gate.
function padShift(step){
 const order=['R','N','1','2','D','3'].filter(g=>gears().includes(g)),next=order[order.indexOf(gear)+step];
 if(next)setGear(next);
}
// One button between reverse and the forward gear last used, for the
// back-and-forth of the bay and the parking space.
function padReverse(){
 if(exam&&!done&&!exam.engine){engineStart();return}
 const list=gears();
 if(gear==='R'&&clutchLive())setGear('1');
 else if(gear==='R')setGear(list.includes(pad.forward)?pad.forward:list.includes('D')?'D':'2');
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
// Choosing things on the screen with the controller. The same moves work in a
// dialog, in the course drawer and, once "화면 메뉴" in the pause dialog has
// been chosen, over the page itself with the drive held still. What is chosen
// gets a ring, and a line at the bottom names it, its state and the buttons.
// The controls of the dash are left out: each has a button on the controller.
function padMenu(on){
 if(document.body.classList.contains('pad-menu')===on)return;
 clearKeys();padRelease();document.body.classList.toggle('pad-menu',on);dirty=true;
 pad.scene=null;if(!on)pad.back=null;
}
function padMenuOn(){return document.body.classList.contains('pad-menu')}
function padScope(){return modal.open?modal:document.body.classList.contains('open')?$('aside'):padMenuOn()?document.body:null}
function padSpots(root){
 return [...root.querySelectorAll('button,summary,input[type=checkbox]')].filter(e=>!e.disabled&&!e.closest('.dash,#pad-bar')&&
   e.getClientRects().length&&(e.checkVisibility?.({visibilityProperty:true})??true));
}
function padFrame(e){return e.closest('label')||e}
// The nearest control in a direction. The one in the same part of the screen
// goes first, because the heading and the buttons of a dialog stay in view
// over its text and would always be nearer than what is still to be scrolled.
function padNext(from,dir,spots){
 const box=e=>padFrame(e).getBoundingClientRect(),part=e=>e.closest('.modalTop,.actions,article,header,aside')||main;
 const main=$('main'),a=box(from),across=dir==='left'||dir==='right',back=dir==='left'||dir==='up';
 const [lo,hi,lo2,hi2]=across?['left','right','top','bottom']:['top','bottom','left','right'];
 let best=null,least=Infinity;
 for(const e of spots){
   if(e===from)continue;
   const b=box(e),gap=back?a[lo]-b[hi]:b[lo]-a[hi];
   if(gap< -.4*Math.min(a[hi]-a[lo],b[hi]-b[lo]))continue;
   const aside=Math.max(0,b[lo2]-a[hi2],a[lo2]-b[hi2]),centre=Math.abs(a[lo2]+a[hi2]-b[lo2]-b[hi2])/2;
   const cost=Math.max(0,gap)+2*aside+.2*centre+(part(e)===part(from)?0:1e5);
   if(cost<least){least=cost;best=e}
 }
 return best;
}
function padName(e){
 const read=n=>n.nodeType===3?n.data:n.nodeType!==1||n.getAttribute('aria-hidden')==='true'?'':[...n.childNodes].map(read).join(' ');
 const text=read(padFrame(e)).replace(/\s+/g,' ').trim(),name=text||(e.getAttribute('aria-label')||e.title).replace(/ \([A-Z]\)$/,'');
 const on=e.type==='checkbox'?e.checked:e.tagName==='SUMMARY'?null:e.getAttribute('aria-pressed');
 if(on===null||!text)return [name,''];
 const yes=String(on)==='true';
 return [name,e.closest('dialog [role=group],dialog span')&&e.type!=='checkbox'?yes?'선택됨':'':yes?'켜짐':'꺼짐'];
}
function padMark(e,root){
 let bar=id('pad-bar');
 const old=$('[data-pad-on]'),next=e&&padFrame(e);
 if(old&&old!==next)delete old.dataset.padOn;
 if(!root||!pad.shown){bar?.remove();if(old)delete old.dataset.padOn;return}
 if(next&&!('padOn' in next.dataset))next.dataset.padOn='';
 if(!bar){bar=document.createElement('div');bar.id='pad-bar';bar.innerHTML='<b></b><i></i><span></span>'}
 // A dialog lies over everything else on the page, so the line goes inside it.
 const home=modal.open?modal:document.body;
 if(bar.parentNode!==home)home.append(bar);
 const [name,state]=e?padName(e):['선택할 항목으로 이동하세요',''];
 const how='스틱 · 십자키 이동　A(아래) 선택　'+(id('pad-state')&&modal.open?'메뉴 버튼 닫기':modal.open||document.body.classList.contains('open')?'B(오른쪽) 닫기':'B(오른쪽) 주행으로');
 [name,state,how].forEach((t,i)=>{if(bar.children[i].textContent!==t)bar.children[i].textContent=t});
}
// Some things the browser allows only after a real touch, click or key.
function padPick(e){
 const page=!modal.open,active=navigator.userActivation;
 if(active&&!active.isActive){
   if(e.id==='pad-link'&&!pad.hid){pad.buzz='진동 연결은 화면을 직접 눌러야 합니다';return}
   if(e.closest('#pad-ask')&&e.nextElementSibling){tell('진동 켜기는 화면을 직접 눌러야 합니다.',true);return}
   if(e.id==='sound'&&!active.hasBeenActive){tell('소리는 화면을 한 번 누른 뒤에 켤 수 있습니다.',true);return}
 }
 if(page)pad.back=e;
 // These two mean going back to the drive.
 if(e.id==='demo'||e.id==='pause')padMenu(false);
 e.click();
}
function padRoam(dt,x,y,ry,down,hit){
 const root=padScope(),scene=modal.open?$('article').firstChild||modal:root;
 const lean=Math.max(Math.abs(x),Math.abs(y)),far=lean>(pad.dir?.4:.55);
 const dir=['up','down','left','right'].find(k=>down[k])||(!far?'':Math.abs(x)>Math.abs(y)?x<0?'left':'right':y<0?'up':'down');
 const spots=padSpots(root);
 if(scene!==pad.scene){
   // A stick still held from steering must not move the choice.
   pad.scene=scene;pad.dir=dir;pad.repeat=Infinity;
   pad.spot=modal.open?id('pad-state')?null:$('.actions').lastElementChild:
     spots.includes(pad.back)?pad.back:[$('nav .selected'),id('menu')].find(e=>spots.includes(e))||spots[0];
   if(!modal.open)pad.spot?.scrollIntoView({block:'nearest'});
 }
 if(pad.spot&&!spots.includes(pad.spot)){
   // Redrawn or gone: take what is now nearest to where it was.
   const [px,py]=pad.at||[0,0],away=e=>{const r=padFrame(e).getBoundingClientRect();return Math.hypot(r.x+r.width/2-px,r.y+r.height/2-py)};
   pad.spot=spots.reduce((m,e)=>!m||away(e)<away(m)?e:m,null);
 }
 let go=false;
 if(dir!==pad.dir){pad.dir=dir;pad.repeat=.4;go=!!dir}
 else if(dir&&(pad.repeat-=dt)<=0){pad.repeat=.12;go=true}
 if(go){
   const next=pad.spot?padNext(pad.spot,dir,spots):spots.find(e=>e.closest('article'))||spots[0];
   if(next){pad.spot=next;padFrame(next).scrollIntoView({block:next.closest('article')?'center':'nearest'})}
   else if(modal.open&&(dir==='up'||dir==='down'))modal.scrollTop+=dir==='up'?-90:90;
 }
 if(modal.open&&Math.abs(ry)>padDead)modal.scrollTop+=ry*900*dt;
 if(hit('A')&&pad.spot)padPick(pad.spot);
 if(pad.spot?.isConnected){const r=padFrame(pad.spot).getBoundingClientRect();pad.at=[r.x+r.width/2,r.y+r.height/2]}
}
// Another control takes over: the ring goes, and so does the menu.
// In a dialog a key leaves the choice where it was, in case the key was not
// the player's.
function padYield(e){pad.shown=false;if(e.type!=='keydown'||!modal.open)pad.scene=null;padMark(null);padMenu(false)}
addEventListener('pointerdown',padYield,true);
// Edge on an Xbox seems to send the controller a second time as keys, which
// would take the menu away from it and press the pedals twice (reported by the
// owner on 2026-12-30: the choice jumped back; the keys were not seen). Keys
// that can come from a controller are dropped there while it is in use and for
// padEcho ms after, an assumed time; a letter is a real keyboard. Elsewhere a
// key only does not take over while something on the controller is held.
const padEcho=3000,padKeys={log:[],dropped:new Set()};
function padHeld(){return padList().some(g=>pad.awake.has(g.index)&&(g.buttons.some(b=>b.pressed)||[...g.axes].slice(0,4).some(v=>Math.abs(v)>padDead)))}
function padIsEcho(e,held){
 if(/^Gamepad/.test(e.key)||e.keyCode>=195&&e.keyCode<=218)return true;
 return onXbox&&(held||performance.now()-pad.used<padEcho)&&(e.key===' '||e.key.length!==1&&!/^(F\d+|Shift|Control|Alt|Meta|CapsLock)$/.test(e.key));
}
addEventListener('keydown',e=>{
 const held=padHeld(),drop=padIsEcho(e,held),name=(e.key===' '?'Space':e.key)+'('+e.keyCode+')',last=padKeys.log.at(-1),at=performance.now();
 if(last?.name===name&&last.drop===drop){last.n++;last.at=at}
 else{padKeys.log.push({name,drop,at,n:1});if(padKeys.log.length>6)padKeys.log.shift()}
 if(drop){padKeys.dropped.add(e.code+name);e.preventDefault();e.stopImmediatePropagation();return}
 if(!held)padYield(e);
},true);
addEventListener('keyup',e=>{
 if(padKeys.dropped.delete(e.code+(e.key===' '?'Space':e.key)+'('+e.keyCode+')')){e.preventDefault();e.stopImmediatePropagation()}
},true);
function padKeyText(){
 const now=performance.now();
 return (onXbox?'엑스박스로 인식됨 · ':'')+'최근에 들어온 키: '+(padKeys.log.map(k=>k.name+(k.n>1?' ×'+k.n:'')+(k.drop?' 무시함':'')+' '+Math.round((now-k.at)/1000)+'초 전').reverse().join(' · ')||'없음');
}
function pollPad(dt){
 const pads=padSources();
 // A phone held sideways gives the panel's width to the view (style.css).
 // Half a pair of Joy-Cons has only one pedal, so the panel stays for it.
 const sides=pads.map(padSide);
 document.body.classList.toggle('pad-drive',sides.includes('')||sides.includes('L')&&sides.includes('R'));
 if(!pads.length){if(id('pad-bar'))padMark(null);return}
 const value=k=>Math.max(0,...pads.map(g=>padPress(g,k)));
 const down={};for(const k in padButton)down[k]=value(k)>.5;
 const hit=k=>down[k]&&!pad.was[k];
 const [x,y,rx,ry]=padSticks(pads);
 if(gear!=='R'&&gear!=='N')pad.forward=gear;
 if(Object.values(down).some(Boolean)||Math.abs(x)>padDead||Math.hypot(rx,ry)>padDead||value('LT')>.1||value('RT')>.1||Math.abs(y)>padDead){pad.used=performance.now();pad.shown=true}
 if(modal.open){
   // A dialog: A takes what is chosen, at first the main action, Menu the main
   // action, B closes it. The controller status in the help dialog stays open
   // while buttons are tried, and nothing in it is chosen at first.
   padRelease();
   if(id('start-box')){
     if(hit('X'))setGearbox(gearbox==='auto'?'manual':'auto');
     if(hit('Y'))id('exam-ready-belt').click();
     const step=(hit('RB')?1:0)-(hit('LB')?1:0),list=[...id('start-choices').children];
     if(step){const next=list[list.findIndex(b=>b.getAttribute('aria-pressed')==='true')+step];if(next){next.click();next.scrollIntoView({block:'nearest'})}}
   }
   if(id('pad-state')){if(hit('menu'))modal.close()}
   else if(hit('menu'))$('.actions').lastElementChild?.click();
   else if(hit('B'))modal.close();
   if(modal.open)padRoam(dt,x,y,ry,down,hit);
 }else if(document.body.classList.contains('open')){
   padRelease();if(hit('B')||hit('menu'))drawer(false);else padRoam(dt,x,y,ry,down,hit);
 }else if(padMenuOn()){
   padRelease();if(hit('B')||hit('menu'))padMenu(false);else padRoam(dt,x,y,ry,down,hit);
 }else{
   if(hit('menu'))pause();
   // With a clutch the right thumb is on the brake, so pressing that stick is
   // the hazard light of a sudden stop, and the top button changes the view.
   const foot=clutchLive();
   if(hit(foot?'Y':'R3'))id('view-toggle').click();
   if(hit('view'))id('mirror-toggle').click();
   if(hit('X'))signal('left');if(hit('B'))signal('right');if(hit(foot?'R3':'Y'))signal('hazard');
   if(hit('L3'))centerSteer();
   if(hit('RB'))padShift(1);if(hit('LB'))padShift(-1);
   if(hit('A')){if(clutchLive()&&!clutch.on)clutchStart();else padReverse()}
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
   // In the clutch course the left trigger is the left foot, the clutch,
   // and the brake stays on the right stick and the D-pad. A trigger that
   // has shown part travel is the pedal itself; one that only clicks is
   // handled like a key.
   const drill=clutchLive(),lt=travel('LT');
   if(drill&&lt>.03&&lt<.97)pad.clutch=true;
   clutchAxis=drill&&free&&pad.clutch?lt:null;
   padHold('clutch',drill&&free&&!pad.clutch&&lt>.5);
   padHold('brake',free?Math.max(drill?0:lt,lever(push),down.down?1:0):0);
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
 const root=padScope();
 if(!root)pad.scene=null;
 padMark(root&&pad.scene?pad.spot:null,root&&pad.scene?root:null);
 pad.was=down;
}
