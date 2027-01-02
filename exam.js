"use strict";
let exam=null,examLayout=null;
const isTask=s=>[3,4,5,9].includes(s.idx);
function getExamLayout(){if(!examLayout){examLayout=buildExamRoute();prepareExamWorld(examLayout)}return examLayout}
function examStarts(layout){
 const starts=[];
 layout.sections.forEach((task,i)=>{
   if(task.idx<0)return;
   const index=layout.sections[i-1]?.idx===-1?i-1:i;
   const entry=layout.sections[index],distance=layout.length-layout.points[entry.from].s;
   const timedCount=layout.sections.slice(index).filter(isTask).length;
   const number=starts.length+1;
   starts.push({number,title:task.title,index,entry,task,distance,limit:index?distance/(15/3.6)+timedCount*120+40:layout.limit});
 });
 return starts;
}
// The gearbox of the mock exam, remembered on the device. The manual box has a
// clutch only when a controller is in use: a screen cannot hold a pedal part
// way, so touch and keys change gear without one, as before.
let gearbox='manual';
try{if(localStorage.getItem('busLabGearbox')==='auto')gearbox='auto'}catch{}
function setGearbox(box){gearbox=box;try{localStorage.setItem('busLabGearbox',box)}catch{}examBoxShow()}
const padReady=()=>padList().some(g=>pad.awake.has(g.index));
const boxName=e=>e.auto?'자동':e.clutch?'수동 · 클러치':'수동 · 클러치 없음';
// The choice in the start dialog. It follows a controller that wakes up while
// the dialog is open.
function examBoxShow(){
 const box=id('start-box');if(!box)return;
 for(const b of box.querySelectorAll('button')){const on=String(b.dataset.box===gearbox);if(b.getAttribute('aria-pressed')!==on)b.setAttribute('aria-pressed',on)}
 const ready=padReady();
 setText('box-note',gearbox==='auto'?'D · N · R. 시동이 꺼지지 않습니다. 실제 시험처럼 자동변속기는 기어변속을 감점하지 않습니다.':
   ready?'1 · 2 · 3단. LT 클러치, 오른쪽 스틱 ↓ 브레이크, 누르면 비상등. 시동이 꺼지면 5점 감점입니다.':
   '1 · 2 · 3단. 클러치 없이 기어만 바꿉니다. 클러치를 쓰려면 컨트롤러의 버튼을 누르세요.');
 setText('box-keys',ready?'컨트롤러 · X 변속기 · Y 안전띠 · LB / RB 번호 · 메뉴 버튼 시작 · 스틱으로 이동해 A로 선택':'');
}
function examBrief(){
 const l=getExamLayout(),starts=examStarts(l);
 let chosen=starts[0];
 const buttons=starts.map(s=>'<button type="button" aria-pressed="false"><b>'+s.number+'</b>'+s.title+'</button>').join('');
 show('1종 대형 모의시험',
   '<div class="start-grid"><div id="start-box" role="group" aria-label="변속기"><strong>변속기</strong><span><button type="button" data-box="auto">자동</button><button type="button" data-box="manual">수동</button></span><div><p id="box-note" aria-live="polite"></p><p id="box-keys"></p></div></div>'+
   '<div class="start-instruction">시작할 번호를 선택하세요</div><canvas id="exam-plan"></canvas>'+
   '<div id="start-choices" role="group" aria-label="시작 코스">'+buttons+'</div></div><div class="cards">'+
   '<section><h4>합격 기준</h4><ul><li>실격 없이 80점 이상이면 합격입니다.</li><li>굴절·곡선·방향전환·평행주차는 각각 2분입니다.</li><li>전체 시간을 넘기면 5초마다 1점, 조작 코스의 검지선 접촉은 5점 감점입니다. 신호대기는 시간에서 뺍니다.</li></ul></section>'+
   '<section><h4>코스 순서</h4><ul><li>1번은 전체 응시입니다. 다른 번호는 그 구간 앞에서 100점으로 출발해 종료까지 이어집니다.</li><li>경사로 뒤 왼쪽으로 두 번 돌아 굴절로 들어갑니다.</li><li>교차로는 직진 → 직진 → 좌회전 → 우회전 순서이고, 마지막에 한 번 더 우회전하면 평행주차입니다.</li></ul></section>'+
   '</div><details><summary>판정, 시간 산정과 코스 출처</summary><div class="cards small"><section><h4>차로 판정</h4><ul><li>실제 시험은 차로를 한 번이라도 벗어나면 실격입니다.</li><li>대형 채점표에는 중앙선 항목이 없고, 서부 응시 후기는 크게 돌 때 바퀴가 중앙선을 넘어도 실격이 아니라고 전합니다. 그래서 노란선을 넘으면 바퀴만 노란색이 되고 감점은 없습니다.</li><li>바퀴가 포장 밖으로 나가거나, 버스 전체가 차로를 벗어난 채 10m 넘게 달리면(역주행) 실격입니다. 10m는 연습용 기준입니다.</li></ul></section><section><h4>색과 선</h4><ul><li>빨간색 · 검지선 접촉이나 차로 이탈</li><li>보라색 · 타이어 폭을 고려한 경고. 점수와 무관합니다.</li><li>노란 중앙선은 지금 도로와 바로 다음 도로 것만 표시합니다.</li><li>검지선은 굴절·곡선·방향전환·평행주차의 황색 실선 바로 바깥 검은 선이고, 연결도로에는 없습니다.</li></ul></section><section><h4>시간 산정</h4><p>중간 시작 연습은 남은 거리 ÷ 15km/h에 남은 조작 코스당 2분과 여유 40초를 더합니다. 전체 지정시간은 이 지도의 거리 ÷ 15km/h에 8분 40초를 더해 산출합니다. 전체 시간 초과 매 5초에 1점, 조작 코스 검지선 접촉에 5점씩 감점됩니다.</p></section><section><h4>코스 출처</h4><p><a href="https://m.blog.naver.com/surf0105/221423353131?view=img_2" target="_blank" rel="noopener">2018년 서부시험장 코스도</a>와 <a href="https://youtu.be/Cc59OOUyCqI" target="_blank" rel="noopener">서부 응시 영상</a>을 참고한 추정 동선입니다. 항공사진(Esri World Imagery)으로 연결도로를 추정하고 <a href="https://www.law.go.kr/flDownload.do?flSeq=164337223" target="_blank" rel="noopener">도로교통법 시행규칙 별표 23</a>의 과제 규격을 참고했습니다. </p></section><section><h4>거리와 모델</h4><p>출발선에서 횡단보도 정지선까지 약 24m, 이어 경사로 첫 선까지 약 27m입니다. 표기 거리는 후진 보정을 포함한 모의 경로 기준입니다. 지도 번호는 교차로를 나눠 표시한 연습용 순서입니다. 현장 실측 거리·센서 위치·신호 주기에는 차이가 있습니다. </p><p>수동에서 컨트롤러를 쓰면 클러치와 시동 꺼짐을 추정값으로 계산하고, 그 밖에는 시동·회전수가 간이 모델입니다. 자동은 연습용 선택입니다.</p><p><a href="https://mediahub.seoul.go.kr/archives/2013773" target="_blank" rel="noopener">공단 일반 예시도 · 서울시</a></p></section></div>'+sources+'</details>',
   [['응시 기록',()=>examHistory.view(examBrief)],['시험 시작',()=>{const belt=id('exam-ready-belt').checked;leaveAsk(()=>beginExam(belt,null,chosen.number))}]],true);
 const canvas=id('exam-plan'),choices=[...id('start-choices').children],actions=$('.actions');
 const launch=actions.lastElementChild;
 const summary=document.createElement('div');
 summary.className='start-summary';
 summary.innerHTML='<div aria-live="polite"></div><label><input id="exam-ready-belt" type="checkbox"> 안전띠 착용</label>';
 actions.prepend(summary);
 function select(number){
   chosen=starts[number-1];
   choices.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===number-1)));
   const {entry,task,title,distance,limit}=chosen;
   summary.firstElementChild.innerHTML='<strong>'+number+'번 '+(entry.idx<0&&task.idx!==6?entry.title:title)+'부터</strong><br>'+ (distance/1000).toFixed(2)+'km · '+timeText(Math.ceil(limit));
   launch.textContent=number===1?'시험 시작':number+'번부터 시작';
   examMap(canvas,l,entry.from,number);
 }
 choices.forEach((el,i)=>el.onclick=()=>select(i+1));
 canvas.addEventListener('click',event=>{
   const rect=canvas.getBoundingClientRect(),px=event.clientX-rect.left,py=event.clientY-rect.top;
   let best=20,number=0;
   examMapViews.get(canvas).badges.forEach(([x,y],i)=>{
     const d=Math.hypot(x-px,y-py);
     if(d<best){number=i+1;best=d}
   });
   if(number)select(number);
 });
 for(const b of id('start-box').querySelectorAll('button'))b.onclick=()=>setGearbox(b.dataset.box);
 examBoxShow();select(1);
}
// Anything that would end an exam under way asks first. Carrying on is the
// main button, so a stray press or the A button of a controller keeps it.
function leaveAsk(next){
 if(!exam||done){next();return}
 show('시험을 끝낼까요?','<p>'+exam.section.title+' · 시험 '+timeParts(exam.total,exam.layout.limit).join('')+' · '+score+'점</p><p>끝내면 이번 응시는 <strong>중단</strong>으로 기록됩니다.</p>',[['시험 끝내기',next],['시험 계속',()=>{}]]);
}
function beginExam(belt,retry=null,number=1,box=gearbox,foot=box==='manual'&&padReady()){
 if(exam)leaveExam();start(0);
 const base=getExamLayout(),selection=examStarts(base)[(retry?.number??number)-1];
 const index=retry?.index??selection.index,cursor=base.sections[index].from;
 const layout=selection.index?{...base,limit:selection.limit}:base;
 const locations=layout.sections.slice(index).filter(s=>s.idx===-1&&layout.points[s.to].s-layout.points[s.from].s>45);
 exam={layout,selection,cursor,index,total:0,wait:0,overdue:0,engine:true,rpm:750,revTime:0,belt,auto:retry?retry.auto:box==='auto',clutch:retry?retry.clutch:foot,step:1,
   emergencyAt:locations.length?layout.points[locations[Math.floor(Math.random()*locations.length)].from].s+22:Infinity,alarm:0,red:false,log:[],laps:[],attempt:examHistory.begin()};
 exam.attempt.box=boxName(exam);exam.attempt.timeBase='exam';if(retry)exam.attempt.retry=true;setText('exam-box',exam.auto?'자동':'수동');
 if(selection.index)exam.attempt.startLabel=selection.number+'번 '+selection.title+'부터';
 bus={...layout.points[cursor],turn:0,v:0,roll:[0,0,0,0]};gear=exam.auto?'D':exam.clutch?'N':'2';clock=0;score=100;events=[];done=false;moved=true;
 course={box:layout.box,goal:[0,0,0],spawn:[bus.x,bus.y,bus.a],cones:[],roadWidth:3.5};
 road=layout.all;curve=false;
 document.body.classList.add('exam-mode');id('exam-panel').hidden=false;
 drawGearButtons();
 if(retry){
   Object.assign(exam,{total:retry.total,wait:retry.wait,overdue:retry.overdue,emergencyAt:retry.emergencyAt,
     alarm:retry.alarm,log:retry.log.slice(),laps:retry.laps.slice(),retry:true});
   score=retry.score;clock=retry.clock;
 }
 exam.attempt.laps=exam.laps;
 enterSection(index);drawButtons();dirty=true;updateHud();
 if(!belt)endExam('출발 지시 시 안전띠 미착용');
 else busAudio.cue('start',retry?'재도전을 시작합니다.':selection.index?'선택 구간 연습을 시작합니다.':'시험을 시작하겠습니다. 출발하세요.');
}
function leaveExam(){
 if(!done&&exam.section){closeLap(true);examHistory.event('응시를 마치기 전에 다른 주행을 시작했습니다.','중단')}
 exam=null;document.body.classList.remove('exam-mode');id('exam-panel').hidden=true}
// Time and points of each section, for the result and the records. The time is
// that of the exam: waiting at a red light is left out and kept beside it, so
// the sections add up to the total. `cut` marks the one the exam ended in.
function closeLap(cut=false){
 const e=exam,s=e.section,round=n=>Math.round(n*1000)/1000,wait=round(e.wait-e.lapWait);
 e.laps.push({title:s.title,idx:s.idx,time:round(e.total-e.lapFrom),limit:isTask(s)?120:0,lost:e.lapLost,
   ...(wait?{wait}:{}),...(e.lapNote?{note:e.lapNote}:{}),...(cut?{cut}:{})});
}
// Shown once and kept with the section, without touching the score.
function examNote(text){exam.lapNote=text;examHistory.event(text,'',{kind:'note'});tell(text)}
function lapTable(laps){
 const table=document.createElement('table');table.className='laps';
 const row=(cells,tag='td')=>{const tr=document.createElement('tr');for(const c of cells){const td=document.createElement(tag);td.append(...[].concat(c));tr.append(td)}table.append(tr);return tr};
 const small=text=>{const e=document.createElement('small');e.textContent=text;return e};
 row(['구간','시간','제한','감점'],'th');
 for(const l of laps){
   const extra=[l.wait?'신호대기 '+clockText(l.wait)+' 제외':'',l.note||'',l.cut?'여기서 끝남':''].filter(Boolean).join(' · ');
   const tr=row([extra?[l.title,small(extra)]:l.title,clockText(l.time),l.limit?clockText(l.limit):'–',l.lost?'−'+l.lost:'0']);
   if(l.idx<0)tr.className='link';
   if(timeState(l.time,l.limit)==='over')tr.children[1].className='late';
   if(l.lost)tr.children[3].className='late';
 }
 const sum=k=>laps.reduce((n,l)=>n+(l[k]||0),0);
 row(['합계',clockText(sum('time')),'',sum('lost')?'−'+sum('lost'):'0']).className='sum';
 return table;
}
function enterSection(index){
 const e=exam,s=e.layout.sections[index];e.index=index;e.section=s;e.elapsed=0;
 e.lapFrom=e.total;e.lapWait=e.wait;e.lapLost=0;e.lapNote='';e.nextTaskPenalty=120;e.check={};
 idx=s.idx<0?0:s.idx;phase=s.phase;practice.red=e.red;dirty=true;setText('badge',e.retry?'재도전':e.selection.index?'연습':'시험');$('h1').textContent=s.title;
 // A task reached by a connector shares its approach checkpoint.
 if(!e.checkpoint||e.checkpoint.index!==index-1||e.layout.sections[index-1]?.idx!==-1||s.idx===-1){
   e.checkpoint={number:e.selection.number,index,score,clock,total:e.total,wait:e.wait,overdue:e.overdue,log:e.log.slice(),laps:e.laps.slice(),auto:e.auto,clutch:e.clutch,
     emergencyAt:e.emergencyAt,alarm:e.alarm===4?4:0};
 }
 const first=e.attempt.events.length===0;
 examHistory.event(first&&e.retry?'진입로 재도전 시작':first&&e.selection.index?e.attempt.startLabel+' 연습 시작':index===0?'응시 시작':'구간 진입');
}
function examDeduct(n,why){
 if(done)return;exam.log.push({at:exam.total,where:exam.section.title,why,n});
 exam.lapLost+=n;score=Math.max(0,score-n);examHistory.event(why+' −'+n+'점','',{kind:'deduct',why,n});showDeduction(why,n);if(score<80)endExam('합격 기준 점수 미달',false);
}
function endExam(reason,disqualified=true){
 if(done)return;
 const e=exam,ok=!reason&&score>=80,status=ok?(e.selection.index?'완주':'합격'):disqualified?'실격':'불합격';
 closeLap(!ok);examHistory.event(reason||'종료선 정차',e.retry?'재도전 · '+status:status,{kind:'end',why:ok?'':reason});
 busAudio.cue('result',ok?(e.selection.index?'연습을 마쳤습니다. '+score+'점입니다.':'축하합니다. '+score+'점으로 합격하셨습니다.'):reason+'. '+status+'입니다.');
 done=true;bus.v=0;clearKeys();updateHud();showExamResult(status,reason);
}
// The course to practise for a section: an approach belongs to what follows.
function practiceOf(index){const all=getExamLayout().sections;return all[index].idx===-1?all[index+1]:all[index]}
function showExamResult(status,reason){
 const e=exam;
 const rows=e.log.map(v=>'<li>'+clockText(v.at)+' · '+v.where+' · '+v.why+' <b>−'+v.n+'점</b>'+fixLine(v.why)+'</li>').join('');
 const target=practiceOf(e.index);
 const actions=[
   ['응시 기록',()=>examHistory.view(()=>showExamResult(status,reason),e.attempt.id)],
   ['구간 연습',()=>start(target.idx,false,false,target.phase)],
   [e.selection.index?'시작 코스 선택':'처음부터',examBrief]
 ];
 let resume='';
 if(status!=='합격'&&status!=='완주'&&e.checkpoint.index>0){
   const cp=e.checkpoint,entry=e.layout.sections[cp.index];
   resume='<p class="retry-note">'+entry.title+' 초입 · '+cp.score+'점 · 시험 시간 '+clockText(cp.total)+'부터 재개</p>';
   actions.push([entry.idx===-1?'진입로부터 재도전':'구간 초입부터 재도전',()=>beginExam(true,cp)]);
 }
 show((e.selection.index?e.selection.number+'번부터 연습 ':e.retry?'재도전 ':'모의시험 ')+status,
   '<h3>'+e.section.title+' · '+(reason||'종료선 정차')+'</h3><p>최종 '+score+'점'+(status==='실격'?' · 점수와 별도로 실격 조건이 적용됐습니다.':'')+'</p>'+
   (status==='실격'&&fixFor(reason)?'<p>'+fixLine(reason)+'</p>':'')+
   '<p>시험 시간 '+timeParts(e.total,e.layout.limit).join('')+(e.wait>=1?' · 신호대기 '+clockText(e.wait)+' 제외':'')+' · 변속기 '+boxName(e)+'</p>'+
   (rows?'<ol>'+rows+'</ol>':'<p>감점 기록 없음</p>')+resume+'<details id="result-laps" open><summary>구간별 시간표</summary></details>'+
   '<p><small>비공식 연습이며 실제 시험의 합격을 예측하지 않습니다. 고치는 법은 이 시뮬레이터 기준입니다.</small></p>',actions);
 id('result-laps').append(lapTable(e.laps));
}
// The route folds back over itself where the bus reverses into a bay and
// drives out over the same ground. A driver who backs in less far than the
// reference, or shunts on the way out, skips part of the fold, and the nearby
// points alone would hold the cursor inside the bay until the bus is 12 m
// away. Once the bus has backed in, look as far as the end of the section.
function routeProgress(d){
 if(!d)return;const e=exam,s=e.section,pts=e.layout.points,old=e.cursor,cur=pts[old];let best=old,cost=Infinity;
 const backed=s.idx===5?e.check.reverse:s.idx===9&&e.check.entered;
 for(let i=Math.max(0,old-18);i<=Math.min(pts.length-1,Math.max(old+20,backed?s.to:0));i++){
  const q=pts[i],n=(q.x-bus.x)**2+(q.y-bus.y)**2+1.2*(1-cos(bus.a-q.a))+.05*Math.abs(q.s-cur.s-d*q.dir)+(Math.sign(d)!==q.dir?.35:0);
  if(n<cost){cost=n;best=i}
 }e.cursor=best;
}
function examGear(g){
 if(!gears().includes(g)||g===gear)return;
 if((gear==='R'||g==='R')&&Math.abs(bus.v)>.02){tell('정지 후 전·후진을 바꾸세요.');return}
 if(clutchLive()&&!clutchFree(g))return;
 if(exam.section.idx===8)recordShift(exam.check,gear,g);
 gear=g;dirty=true;
}
// Only driving stalls the engine. No button or key stops one that runs: with
// nothing to learn from it, a slip of the finger would cost five points.
function engineStall(){exam.engine=false;exam.rpm=0;examDeduct(5,'시동 꺼짐')}
function engineStart(){
 if(!exam||done||exam.engine)return;
 if(exam.clutch){clutchStart();return}
 exam.engine=true;exam.rpm=750;exam.revTime=0;
}
function examSlope(){const s=exam.section;if(!s.slope)return false;const [x]=examLocal(s.slope,...local(bus,front));return x>=0&&x<=model.rampEnd}
function updateEngine(dt){
 const e=exam;
 if(e.clutch){e.engine=clutch.on;e.rpm=clutch.rpm;return}
 if(!e.engine)return;
 if(e.auto&&gear==='D'){
   // Shift points are assumed. They only move the engine speed and its sound.
   const v=Math.abs(bus.v);
   e.step=v>(e.step===3?4:5)?3:v>(e.step>1?2.2:3.4)?2:1;
   e.rpm=roadRpm(String(e.step),v);return;
 }
 e.rpm=gear==='N'&&held.gas?Math.min(4650,e.rpm+dt*2600):roadRpm(gear,bus.v);
 if(e.rpm>=4000&&!e.highRpm)examDeduct(5,'엔진 4,000 RPM 이상');e.highRpm=e.rpm>=4000;
 e.revTime=gear==='3'&&held.gas&&Math.abs(bus.v)<1?e.revTime+dt:0;if(e.revTime>.45)engineStall();
}
function emergency(dt,dist){
 const e=exam,still=Math.abs(bus.v)<.012;
 if(!e.alarm&&dist>=e.emergencyAt){e.alarm=1;e.alarmTime=0;e.alarmStale=light==='hazard';alarmCue()}
 if(!e.alarm||e.alarm===4)return;e.alarmTime+=dt;
 // The rule asks for the hazard lights within 3 s of the stop. Switching them
 // on while still braking meets it. Lights left on from before the alarm are
 // not a response until they have been switched off and on again.
 if(light!=='hazard')e.alarmStale=false;
 const answered=light==='hazard'&&!e.alarmStale;
 function missed(why){if(!e.alarmFail){e.alarmFail=true;examDeduct(10,'돌발 · '+why)}}
 if(e.alarm===1){if(e.alarmTime>2)missed('2초 안에 정지하지 못함');if(still){e.alarm=2;e.alarmTime=0}else if(e.alarmTime>5)e.alarm=4}
 if(e.alarm===2){
   if(!still)missed('비상등을 켜기 전에 출발');else if(e.alarmTime>3)missed('정지 후 3초 안에 비상등을 켜지 않음');
   if(still&&answered){e.alarm=3;e.alarmTime=0}else if(!still)e.alarm=4;
 }else if(e.alarm===3){if(!still&&light==='hazard')missed('비상등을 끄지 않고 출발');if(light!=='hazard'||!still)e.alarm=4}
}
function completeExamSection(s,c){
 if(isTask(s)){busAudio.cue('pass');tell(s.title+' '+durationText(exam.elapsed))}
 if(s.idx===0&&light==='left')examDeduct(5,'진입 후 좌측 지시등 미소등');
 if(s.idx===5&&!c.reverse)return endExam('방향전환 과제 미이행');
 if(s.idx===5&&!c.hit)examDeduct(5,'차고 확인선 미접촉');
 if(s.idx===9&&!c.entered)return endExam('평행주차 과제 미이행');
 if(s.idx===9&&(!c.hit||c.forwardEntry))examDeduct(10,'평행주차 진입 또는 확인선 오류');
 if(s.idx===8)checkShift(c,shiftLength,examDeduct);
}
const examWheelNames=['왼쪽 앞바퀴','오른쪽 앞바퀴','왼쪽 뒷바퀴','오른쪽 뒷바퀴'];
// Use one classification across approach and signal sections: the route
// changes section halfway through a turn, without a change of pavement.
// Annex 24 of the Enforcement Rule has no centre-line item for the large
// vehicle test: a candidate is disqualified for leaving the lane even once.
// Seobu candidates report that a wheel over the centre line on a wide turn
// is not penalised. So leaving the pavement ends the exam, a wheel over a
// yellow line is only pointed out, and the whole bus beyond its own lane for
// more than examWrongWay metres counts as driving on the wrong side.
// The distance is a practice assumption, not a published figure.
const examWrongWay=10;
function examBoundaries(ws,task){
 const crossed=[],edge=[];
 let outside=-1;
 for(let i=0;i<ws.length;i++){
   // The edge of a task course is a detection line wherever the bus meets
   // it, including a mouth it turns through outside the task section.
   const [x,y]=ws[i],sensed=task||!onRoad(x,y)&&examSensed(x,y);
   if(!examContains(x,y,sensed?.65:.15)){
     if(outside<0)outside=i;
     edge.push(i);
   }else if(sensed){
     if(!onRoad(x,y))edge.push(i);
   }else if(!examContains(x,y,.15,true))crossed.push(i);
 }
 const departure=outside>=0?examWheelNames[outside]+'가 코스 도로 밖으로 나갔습니다.':'';
 return {crossed,edge,departure};
}
function examTick(dt,d){
 const e=exam;if(done)return;routeProgress(d);
 const s=e.section,c=e.check,pts=e.layout.points,dist=pts[e.cursor].s,still=Math.abs(bus.v)<.012,bump=local(bus,front),ws=wheels(bus);
 const line=s.stop?examLocal(s.stop,...bump)[0]:0;
 const red=s.idx===6&&((clock+7)%24)<9;if(e.red!==red)dirty=true;e.red=practice.red=red;
 clock+=dt;e.elapsed+=dt;if(red&&still&&line<=0&&line>=-10)e.wait+=dt;else e.total+=dt;
 while(!done&&e.total>=e.layout.limit+5*(e.overdue+1)){e.overdue++;examDeduct(1,'전체 지정시간 5초 초과')}
 const shiftX=s.idx===8?shiftPosition():-1;
 const inShift=insideShift(shiftX);
 const speeding=!inShift&&speedOverLimit(bus.v);
 if(speeding&&!e.speeding)examDeduct(1,'지정속도 초과');e.speeding=speeding;
 if(done)return;
 if(isTask(s)&&e.elapsed>e.nextTaskPenalty){e.nextTaskPenalty+=120;examDeduct(5,'과제 지정시간 2분 초과')}
 if(d){
   const task=isTask(s),connector=s.idx===-1;
   const previous=e.boundary;
   const boundary=e.boundary=examBoundaries(ws,task);
   const {crossed,edge,departure}=boundary;
   if(departure){dirty=true;return endExam('차로 이탈 · '+departure)}
   e.wrongWay=crossed.length===4?(e.wrongWay||0)+Math.abs(d):0;
   if(e.wrongWay>examWrongWay){
     boundary.departure='버스 전체가 차로를 벗어나 '+examWrongWay+'m 넘게 주행했습니다.';
     dirty=true;return endExam('역주행 · '+boundary.departure);
   }
   c.center=crossed.length>0;
   if(c.center&&!previous?.crossed.length){
     examHistory.event('중앙선 걸침 안내 · '+crossed.map(i=>examWheelNames[i]).join(', '));
   }
   // Kept across sections: a wheel may sit on a line while the section changes.
   if(edge.length&&!e.contact)examDeduct(5,examWheelNames[edge[0]]+' 검지선 접촉');
   e.contact=edge.length>0;
   c.offRoute=Math.hypot(bus.x-pts[e.cursor].x,bus.y-pts[e.cursor].y)>12;
   if(c.offRoute&&!connector)return endExam('지정 경로 이탈 또는 과제 미이행');
   if(c.offRoute&&!c.routeLogged){examHistory.event('연결도로 경로 복귀 안내');c.routeLogged=true}
 }
 if(s.idx===0){
   if(!c.started&&clock>20&&!c.late){c.late=true;examDeduct(5,'20초 내 미출발')}
   if(!c.started&&clock>=30)return endExam('30초 내 미출발');
   c.gone=(c.gone||0)+Math.max(0,d);
   if(!c.started&&c.gone>=startTravel){c.started=true;if(light!=='left')examDeduct(5,'출발 좌측 지시등 미점등')}
 }else if(s.idx===1||s.idx===7){
   if(!c.hit&&still&&line>=-1&&line<=0){c.hit=true;busAudio.cue('confirm')}
   if(line>0&&!c.crossed){c.crossed=true;if(!c.hit)examDeduct(5,'정지선 앞 정위치 정지 미이행')}
 }else if(s.idx===2){
   const [x]=examLocal(s.slope,...bump);
   if(x>=0&&x<=model.rampEnd){
     if(!c.held){c.stop=still?(c.stop||0)+dt:0;if(c.stop>=3){c.held=true;c.at=x;c.time=clock;busAudio.cue('confirm','정지 확인되었습니다.')}}
   }
   if(c.held&&x< -1)return endExam('후진으로 경사면 이탈');
   // Rollback is measured from the stop, even across the lower stripe.
   if(c.held&&!c.cleared){
     if(clock-c.time>30)return endExam('경사로 정지 후 30초 초과');
     if(x>model.rampEnd)c.cleared=true;
     if(!c.rolled&&c.at-x>=.5-1e-9){c.rolled=true;examDeduct(10,'경사로 50cm 이상 후퇴')}
   }
   if(x>model.rampEnd&&!c.held)return endExam('경사로 3초 정지 미이행');
 }else if(s.idx===6){
   if(!c.crossed&&red&&still&&line<=0&&line>=-redStopReach)c.redStop=true;
   if(!c.crossed&&line>0){c.crossed=true;redPenalty(red,examDeduct,s.phase===2,c.redStop);if(s.phase&&light!==(s.phase===1?'left':'right'))examDeduct(5,'회전 방향지시등 미점등')}
   c.stop=Math.abs(bus.x)<8&&Math.abs(bus.y)<8&&still?(c.stop||0)+dt:0;
   if(c.stop>=20&&!c.delay){c.delay=true;examDeduct(5,'교차로 안 20초 정차')}if(c.stop>=30)return endExam('교차로 안 30초 정차');
 }else if(s.idx===5){
   const [x,y]=examLocal(s.base,bus.x,bus.y);if(d<0&&x< -2.6&&Math.abs(y)<2.6)c.reverse=true;
   if(!c.hit&&c.reverse&&d<0&&tConfirmed(ws.map(w=>examLocal(s.base,...w)))){c.hit=true;busAudio.cue('confirm','확인되었습니다.')}
 }else if(s.idx===8){checkShift(c,shiftX,examDeduct)}
 else if(s.idx===9){
   parkingEntry(c,examLocal(s.base,bus.x,bus.y)[1],d);
   if(!c.hit&&c.entered&&parkingConfirmed(ws.map(w=>examLocal(s.base,...w)))){c.hit=true;busAudio.cue('confirm','확인되었습니다.')}
 }else if(s.idx===11){
   const [x,y]=examLocal(s.finish,...bump);
   if(x>=-.6&&Math.abs(y)<1.8){
     // Check once on entry, before the driver can change signals at rest.
     if(!c.finishChecked){c.finishChecked=true;gradeFinishSignal(examDeduct)}
     if(done)return;
     if(still)return endExam('',false);
   }
 }
 if(done)return;updateEngine(dt);emergency(dt,dist);if(done)return;
 examHistory.sample();
 if(!c.offRoute&&e.cursor>=s.to&&e.index<e.layout.sections.length-1){completeExamSection(s,c);if(!done){closeLap();enterSection(e.index+1)}}
}
function approachTip(e){
 const next=e.layout.sections[e.index+1];
 const entry={
   3:'굴절 입구 오른쪽 간격을 확인하고 첫 좌회전을 준비하세요.',
   4:'곡선 입구에 차체를 맞추고 첫 좌회전을 준비하세요.',
   5:'방향전환 입구 · 왼쪽에 붙여 막다른 끝까지 직진하세요.',
   8:e.auto?'곧 변속 구간입니다. 구간 안에서 20km/h를 넘겨 보세요.':'변속 구간에 들어가기 전에 2단으로 맞추세요.',
   7:'철길 정지선 앞에 정차할 준비를 하세요.',
   9:'오른쪽 주차칸과 평행하게 맞춘 뒤 직진하세요.'
 };
 const signal=['직진 신호와 정지선을 확인하세요.','좌측 지시등을 켜고 좌회전 신호를 확인하세요.','우측 지시등을 켜세요. 적색이면 정지선 앞에 멈춘 뒤 우회전합니다.'];
 const points=e.layout.points,here=points[e.cursor];
 const remaining=points[e.section.to].s-here.s;
 const finalTip=next.idx===6?signal[next.phase]:entry[next.idx];
 if(remaining<7)return finalTip;
 if(here.s-points[e.section.from].s<6){
   if(next.idx===3)return '전방에서 두 번 좌회전해 굴절 코스로 진입하세요.';
   if(e.section.title.startsWith('굴절 출구'))return '우회전 준비 · 오른쪽 뒷바퀴가 연석을 지났는지 확인하세요.';
   if(e.section.title.startsWith('방향전환 출구'))return '연속 우회전 · 오른쪽 뒷바퀴와 연석 간격을 보세요.';
 }
 // Use the route heading, even when the driver has already started steering.
 for(let i=e.cursor+1;i<=e.section.to&&points[i].s-here.s<=22;i++){
   const delta=points[i].a-here.a;
   if(Math.abs(delta)<.09)continue;
   const side=delta>0?'오른쪽':'왼쪽',turn=delta>0?'우회전':'좌회전';
   const distance=Math.max(0,Math.round(points[i].s-here.s-1.5));
   return distance>3?distance+'m 앞 '+turn+' · 미리 속도를 줄이세요.':turn+' · '+side+' 뒷바퀴와 경계선 간격을 보세요.';
 }
 if(remaining>25)return '차로 중앙으로 직진하세요. 다음은 '+next.title+'입니다.';
 return finalTip;
}
// What the left foot has to do now, ahead of the course's own hint.
function examClutchTip(tip){
 const c=clutch,m=clutchModel,s=exam.section;
 if(!c.on)return '시동 꺼짐 · 클러치를 끝까지 밟고 시동을 거세요 (A · Enter)';
 if(held.brake&&c.judder>.15)return '시동이 꺼지려 합니다 · 클러치를 끝까지 밟으세요';
 if(s.idx===0&&!exam.check.started){
   const lamp=light==='left'?'':'좌측 지시등 (X) · ';
   return lamp+(gear==='N'?c.pedal<.85?'클러치를 끝까지 밟으세요 (LT)':'1단을 넣으세요 (RB)':c.pedal>=m.biteFrom?'클러치를 천천히 떼세요':'반클러치 · 차가 움직일 때까지 유지');
 }
 return tip;
}
function examHud(){
 const e=exam,s=e.section,c=e.check,wait=e.wait-e.lapWait;
 showTime(id('time'),e.total,e.layout.limit,'전체');
 showTime(id('exam-clock'),e.total-e.lapFrom,isTask(s)?120:0,s.title+(wait>=1?' · 대기 '+clockText(wait):''));
 // The clutch gauge has the engine speed already.
 setText('exam-rpm',e.engine&&!e.clutch?Math.round(e.rpm/100)*100+' RPM':'');
 if(id('exam-engine').hidden!==e.engine)id('exam-engine').hidden=e.engine;
 const remain=Math.max(0,Math.ceil(e.layout.points[s.to].s-e.layout.points[e.cursor].s));
 let tip=s.idx===-1?approachTip(e):s.idx===6?(e.red?'적색 신호 · 정지':'진행 신호 · '+s.title):courses[s.idx][2];
 if(s.idx===6&&!e.red&&s.phase&&!c.crossed)tip=s.phase===1?'좌회전 신호 · 좌측 방향지시등 확인':'우측 방향지시등 · 보행자 확인 후 우회전';
 // A right turn on red goes on after the stop, so it is not told to wait.
 if(s.idx===6&&e.red&&s.phase===2)tip=c.crossed?'보행자 확인 · 우회전하세요.':c.redStop?'정지 확인 · 우측 지시등을 켜고 우회전하세요.':'적색 신호 · 정지선 앞에 멈춘 뒤 우회전하세요.';
 if(s.idx===11)tip=c.finishChecked?'종료선에 정차하세요.':'우측 방향지시등을 켜고 종료선에 정차하세요.';
 if(s.idx===3){
   const [x,y]=examLocal(s.base,bus.x,bus.y),angle=bus.a-s.base.a;
   tip=bendHint({x,y,a:Math.atan2(sin(angle),cos(angle))},gear==='R');
 }
 if(s.idx===5){
   if(c.hit)tip='차고 확인 · 전진 출차 후 오른쪽으로 돌아 나오세요.';
   else if(c.reverse||gear==='R')tip='왼쪽으로 감으며 후진 · 왼쪽 차고의 흰 확인선에 뒷바퀴를 대세요.';
 }
 if(s.idx===4)tip=remain>22?'좌회전 · 오른쪽 앞바퀴와 왼쪽 뒷바퀴 확인':'반대쪽 조향 · 왼쪽 앞바퀴와 오른쪽 뒷바퀴 확인';
 if((s.idx===1||s.idx===7)&&c.hit)tip=s.idx===1?'정지 확인 · 보행자를 확인한 뒤 출발하세요.':'정지 확인 · 좌우 열차를 확인한 뒤 출발하세요.';
 if(s.idx===9)tip=parkingHint(c,wheels(bus).map(w=>examLocal(s.base,...w)));
 if(s.idx===4&&remain<12)tip='곡선 끝까지 뒷바퀴를 확인하고 우회전을 준비하세요.';
 if(s.idx===8)tip=shiftHint(c,shiftPosition());
 if(s.idx===2){
   const x=examLocal(s.slope,...local(bus,front))[0];
   if(x>=0&&!c.held)tip='브레이크로 정지 유지 · '+(c.stop||0).toFixed(1)+' / 3초';
   if(c.held)tip=x>16?'내리막 · 브레이크로 속도를 조절하세요.':'정지 확인 · 경사로 출발';
   if(remain<9)tip='경사로 통과 후 두 번 좌회전해 굴절로 진입하세요.';
 }
 if(s.idx===0&&c.started)tip='차로 진입 후 좌측 지시등을 끄세요.';
 if(e.boundary?.crossed.length){
   const wheel=examWheelNames[e.boundary.crossed[0]];
   const action=s.idx===6&&e.red&&!(s.phase===2&&(c.redStop||c.crossed))?'적색 신호 · 정지':s.idx===7||s.idx===1?'정지선 확인':'차로 복귀';
   tip=e.boundary.crossed.length===4?'역주행 · '+Math.max(0,examWrongWay-e.wrongWay).toFixed(0)+'m 안에 차로로 복귀':wheel+' 중앙선 걸침 · '+action;
 }
 if(c.offRoute)tip='지도 화살표를 따라 지정 경로로 돌아오세요.';
 if(e.clutch)tip=examClutchTip(tip);
 else if(!e.engine)tip='시동 꺼짐 · 재시동을 누르세요 (A · Enter)';
 if(e.alarm>0&&e.alarm<4&&(!e.clutch||clutch.on))tip=['','돌발! 2초 이내 정지','정지 후 3초 이내 비상등','비상등을 끄고 출발'][e.alarm];
 hint(s.idx===8?tip:tip+' · '+(s.idx===-1?'구간 끝 ':'')+remain+'m');
}
btn('exam-engine',engineStart);
btn('exam-course-map',()=>{show('전체 주행 경로','<canvas id="exam-plan"></canvas>',[['주행 계속',()=>{}]]);examMap(id('exam-plan'),exam.layout,exam.cursor)});
