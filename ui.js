"use strict";
const $=s=>document.querySelector(s),id=s=>document.getElementById(s), btn=(key,fn)=>id(key).onclick=fn;
// Driving controls act on pointer down. While one finger holds a pedal, a tap
// by another finger produces no click on phones, so a click handler alone
// would lose the hazard light pressed during braking. Click still serves the
// keyboard and assistive activation; the click that follows a pointer press is
// dropped so one press acts once.
function press(el,fn){
 let handled=false;
 el.onpointerdown=e=>{if(e.button)return;handled=true;fn(e)};
 el.onpointerup=el.onpointercancel=el.onpointerleave=()=>setTimeout(()=>handled=false,350);
 el.onclick=e=>{if(handled){handled=false;return}fn(e)};
}
const paths={
bus:'M5 18V21M19 18V21M6 3H18Q20 3 20 6V16Q20 19 17 19H7Q4 19 4 16V6Q4 3 6 3ZM4 12H20M8 15.5H9M15 15.5H16M9 6H15M1.5 8V11M22.5 8V11',
book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
mute:'M11 4L5 9H2V15H5L11 20ZM16 9L22 15M16 15L22 9',
sound:'M11 4L5 9H2V15H5L11 20ZM15 8Q19 12 15 16M18 5Q25 12 18 19',
reset:'M3 4V10H9M3.5 10A9 9 0 1 1 5 18',
pause:'M7 5H9V19H7ZM15 5H17V19H15Z',play:'M6 4L20 12L6 20Z',stop:'M5 5H19V19H5Z',
close:'M6 6L18 18M18 6L6 18',flag:'M5 22V4Q8 1 13 4T21 4V15Q17 18 13 15T5 15',
list:'M3 5H21M3 12H21M3 19H21',info:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12ZM12 11V17M12 7V7.3',
timer:'M20 14A8 8 0 1 1 4 14A8 8 0 1 1 20 14ZM10 2H14M12 2V5M12 14L15 10M18 8L20 6',
score:'M12 2L20 5V11Q20 18 12 22Q4 18 4 11V5ZM8.5 12L11 14.5L16 9.5',plus:'M5 12H19M12 5V19',minus:'M5 12H19',
focus:'M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12ZM12 2V5M12 19V22M2 12H5M19 12H22M10 12A2 2 0 1 0 14 12A2 2 0 1 0 10 12Z',
left:'M2 12L11 4V9H21V15H11V20Z',right:'M22 12L13 4V9H3V15H13V20Z',hazard:'M10.4 4Q12 1 13.6 4L22 18Q23 21 20 21H4Q1 21 2 18ZM12 9V13M12 16.5V17',
hill:'M2 19L22 8V19ZM4 11L13 6M8 5L13 6L12 11',cross:'M3 5H21M3 19H21M4 9V15M8 9V15M12 9V15M16 9V15M20 9V15',
z:'M3 20V14Q3 12 5 12H17Q19 12 19 10V3M15 7L19 3L23 7',s:'M4 18C8 24 17 19 12 12S16 0 20 6',
t:'M4 6H20M12 6V20M8 16L12 20L16 16',rail:'M8 3L5 21M16 3L19 21M5 6H19M4 12H20M3 18H21',signal:'M9 2H15Q18 2 18 5V19Q18 22 15 22H9Q6 22 6 19V5Q6 2 9 2M12 6V6.7M12 12V12.7M12 17.5V18.2',
gear:'M5 5V19M12 5V19M19 5V12H5M4 4H6M11 4H13M18 4H20M4 20H6M11 20H13',
park:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3ZM10 17V7H13A3 3 0 0 1 13 13H10',check:'M4 12L10 18L21 6',
end:'M4 21V3H20V15H4M4 9H20M9 3V15M15 3V15',
clutch:'M6 3H18Q19 3 19 4V12Q19 13 18 13H6Q5 13 5 12V4Q5 3 6 3ZM8 6.5H16M8 9.5H16M12 13V21M9 21H15'
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="'+(['pause','play','stop'].includes(k)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(e=>{if(e.title||e.textContent)e.setAttribute('aria-label',e.title||e.textContent);e.insertAdjacentHTML('afterbegin',icon(e.dataset.i))});
id('horn').innerHTML='<path d="'+paths.bus+'" stroke="#eff5fb" fill="none" stroke-width="1.8" stroke-linecap="round"/>';
const courses=[
['출발','flag','좌측 방향지시등을 켜고 가속하세요.','안전띠와 좌석, 거울을 확인하세요. 이 연습에서는 출발 코스를 여는 순간부터 시간을 잽니다. 출발 지시 후 20초 안에 좌측 방향지시등을 켜고 출발합니다. 진입 후 지시등을 끄세요.','출발 지연 또는 방향지시등 미조작 5점 감점. 특별한 사유 없이 30초 내 미출발 시 실격입니다.'],
['횡단보도','cross','앞범퍼를 정지선 앞 1m 이내에 세우세요.','흰 정지선까지 남은 거리를 보며 일찍 감속하세요. 정지선을 넘지 않고 완전히 멈춘 뒤 보행자가 없는지 확인하고 출발합니다.','일시정지 불이행이나 정지 위치 오류 시 5점 감점입니다.'],
['경사로','hill','빗금 구간에 앞범퍼를 맞추고 3초간 정지하세요.','브레이크를 밟고 정지 시간을 채우세요. 재출발할 때 브레이크를 놓으면서 가속해 뒤로 밀리지 않게 하세요.','50cm 이상 밀리면 10점 감점입니다. 정지구간 이행 후 30초 초과, 후진으로 앞범퍼가 경사면을 벗어나는 경우 등에 주의하세요.'],
['굴절 코스','z','시범 기준은 선 30cm 전입니다. 바퀴 간격을 먼저 확인하세요.','사이드미러의 흰 고리가 물받이 끝입니다. 주황색 차폭등 아래, 앞바퀴 바로 앞의 흰 모서리입니다. 미러를 누르면 확대되고 이름표가 붙습니다. 첫 진입은 오른쪽, 두 번째는 왼쪽 미러에서 노란선과 물받이 사이를 살피며 차체를 평행하게 맞추세요. 노란선 바로 바깥의 검은 선이 검지선입니다. 노란 원은 거울에서 물받이와 노란선이 겹쳐 보인다는 뜻입니다. 정지나 조향 시점은 볼록거울과 바퀴 위치도 함께 확인하세요. 볼록거울은 셋입니다. 왼쪽 사이드미러 아래의 동그란 거울은 미러 암에 달린 좌측 볼록거울입니다. 오른쪽 아래에는 우측 볼록거울과 앞범퍼 볼록거울이 나란히 있습니다. 모두 버스 앞면을 비추며, 와이퍼 뭉치(앞유리 아래 와이퍼 축)와 번호판에 고리가 있습니다. 고리가 노란색이면 앞면 아래로 들어간 노란선이 그 지점과 겹쳐 보인다는 뜻입니다. 후진으로 보정할 때 이 고리로 멈출 곳을 잡습니다. 후진할 때는 모퉁이 바깥쪽 거울을 봅니다. 시범에서는 첫 모퉁이에서 우측 볼록거울의, 두 번째 모퉁이에서 좌측 볼록거울의 와이퍼 고리가 노란선을 막 지났을 때 후진을 멈춥니다. 첫 모퉁이에서는 그때 앞범퍼 볼록거울의 번호판 고리에도 노란선이 닿습니다. 거울 위치는 추정이라 실제 차에서는 겹치는 지점이 다를 수 있습니다. 다음 수치는 이 시뮬레이터의 시범 경로에만 적용됩니다. 폭 4.7m 통로에서 후축 중심을 중앙보다 오른쪽 80cm에 맞춥니다. 앞범퍼 중앙과 정면 노란 선 안쪽 가장자리 사이가 약 30cm일 때 왼쪽 끝까지 감고 오른쪽 물받이가 노란선에 겹칠 때까지 약 2.35m 전진합니다. 정지 후 오른쪽 끝까지 감고 약 0.8m 후진한 뒤 다시 왼쪽으로 감고 전진하세요. 두 번째 모퉁이는 좌우를 바꿉니다. 이동 거리는 후축 중심 기준이며 진입 위치에 따라 보정량이 달라집니다.','2분 초과 시마다, 검지선 접촉 시마다 5점 감점입니다.'],
['곡선 코스','s','왼쪽 곡선부터 시작해 반대쪽으로 부드럽게 감으세요.','폭 4.2m의 S자 코스에서 각 곡선을 135°씩 돕니다. 앞바퀴가 바깥쪽에 여유를 두고 따라가도록 천천히 감으세요. 곡선이 바뀌기 전 핸들을 풀며 반대편 뒷바퀴를 확인하세요.','2분 초과 시마다, 검지선 접촉 시마다 5점 감점입니다.'],
['방향전환','t','왼쪽에 붙여 막다른 끝까지 직진하세요.','서부 코스도와 같이 진입로가 막다른 끝까지 곧게 이어지고 차고는 왼쪽에 있습니다. 왼쪽에 붙여 들어가 끝에서 오른쪽으로 감아 차체를 비스듬히 세우세요. 정지 후 후진 기어를 넣고 왼쪽으로 끝까지 감아 후진합니다. 차체가 차고와 나란해지면 핸들을 풀고 곧게 후진해 차고 안쪽의 흰 확인선에 뒷바퀴를 댑니다. 운전학원에서 가르치는 순서이고, 좁게 들어갔으면 전진으로 한 번 보정해도 됩니다. 전진 기어로 바꿔 오른쪽으로 끝까지 감으며 들어온 길로 나오세요. 막다른 길과 차고의 길이 8m, 시범의 이동 거리는 이 시뮬레이터의 가정입니다.','확인선 미접촉, 2분 초과 또는 검지선 접촉 시 각 5점 감점입니다.'],
['신호 교차로','signal','신호에 따라 정지선 앞에서 대기하세요.','직진, 좌회전, 우회전 순으로 각각 연습합니다. 좌우회전 전에 해당 방향지시등을 켜세요. 좌회전은 왼쪽 화살표가 켜지면 갑니다. 우회전은 적색이면 정지선 앞에 완전히 멈춘 뒤 할 수 있고, 녹색이면 멈추지 않아도 됩니다. 이 모형에는 보행자가 없지만 실제로는 보행자도 확인하세요.','회전 지시등 미조작, 정지신호 시 정지 불이행, 신호 위반, 이유 없는 교차로 안 20초 이상 정차는 각 5점 항목입니다. 30초 이상 정차는 실격입니다. 이 모형은 적색 진입 한 건을 5점으로 처리합니다. 우회전은 정지선 앞 3m 안에서 멈췄다 가면 감점하지 않습니다.'],
['철길건널목','rail','흰 선 앞에서 완전히 멈추고 좌우를 확인하세요.','앞범퍼와 정지선 사이가 1m 이내가 되도록 멈추세요. 좌우에서 열차가 오는지 확인한 다음 건널목을 한 번에 통과하세요.','일시정지 불이행이나 정지 위치 오류 시 5점 감점입니다.'],
['기어변속','gear','2단으로 접근하고 시작선을 지난 뒤 3단으로 올리세요.','두 20 표지는 각각 시작점과 종료점 10m 전입니다. 이 모형은 앞범퍼가 녹색 구간에 들어가면 3단을 누르고 가속합니다. 20km/h 도달을 확인한 뒤 감속하며 종료선 전에 2단으로 복귀하세요. 종료선 전까지 20km/h 이하로 감속합니다. 시작선 전에 3단을 눌렀다면 구간 안에서 2단으로 돌아갔다가 다시 3단으로 올리세요.','40m 구간에서 2→3단, 20km/h 도달, 3→2단을 확인합니다. 빠진 항목이 있으면 10점 감점입니다. 구간 밖에서 20km/h를 넘으면 별도로 감점됩니다.'],
['평행주차','park','주차칸을 지나 뒷바퀴를 입구 앞에 맞추세요.','모의시험과 개별 연습 모두 오른쪽에 주차칸이 있습니다. 정지 후 R로 바꿔 주차칸 쪽으로 감으며 후진합니다. 뒤가 칸 안으로 들어가면 반대로 풀어 차체를 평행하게 만드세요. 주차칸 쪽 앞뒤 바퀴를 흰 확인선에 동시에 대고 전진 출차하세요. 시범은 차로 가운데에서 오른쪽으로 한 바퀴 반 감고 후진한 뒤 왼쪽 끝까지 감습니다. 주차칸 쪽에 50cm 넘게 붙여 지나갔다면 운전학원에서 가르치는 순서(오른쪽 끝까지 감고 후진 → 핸들을 풀고 곧게 후진 → 왼쪽 끝까지 감고 후진)도 통합니다.','전진 진입 또는 확인선 미접촉은 10점, 2분 초과 시마다 또는 검지선 접촉 시마다 5점 감점입니다.'],
['돌발 상황','hazard','화면 테두리가 붉게 깜박이면 2초 안에 정지하세요.','실제 시험에서는 예고 없이 발생합니다. 소리를 꺼도 화면 테두리가 붉게 깜박이고 남은 시간 막대와 눌러야 할 버튼이 표시됩니다. 멈춘 후 3초 안에 비상등을 켜고, 출발 전에 비상등을 끄세요. 브레이크를 밟으면서 비상등을 함께 눌러도 인정됩니다. 돌발 전부터 켜 둔 비상등은 인정되지 않습니다. 이곳에서는 별도 구간으로 반복 연습합니다.','정지 지연, 비상등 점등 지연 또는 출발 시 미소등으로 10점 감점될 수 있습니다.'],
['종료','end','우측 방향지시등을 켜고 종료선에 정차하세요.','주변을 확인하고 우측 방향지시등을 켠 뒤 도로 오른쪽 가장자리에 붙여 정차하세요. 종료 안내가 나올 때까지 안전띠를 유지하세요.','종료 지점 진입 시 우측 방향지시등을 켜지 않으면 5점 감점입니다.'],
// Not one of the twelve test items: it is left out of the count, the overview and the exam.
['클러치 연습','clutch','클러치를 끝까지 밟고 1단을 넣으세요.','시험 코스가 아니라 클러치 조작 순서를 익히는 연습입니다. 클러치는 이 코스와 모의시험의 수동에서 동작하며 컨트롤러를 기준으로 만들었습니다. <strong>LT가 클러치</strong>이고 누른 만큼 밟힙니다. RT는 가속, 브레이크는 오른쪽 스틱 ↓ 또는 십자키 ↓, 기어는 RB · LB, 시동은 A입니다. 키보드는 Z 또는 왼쪽 Shift가 클러치, Enter가 시동입니다. 키와 눌림만 있는 버튼은 중간에 멈출 수 없어서, 놓으면 반클러치 구간을 천천히 지나가게 했습니다. 화면 터치용 클러치는 아직 없습니다.</p><p><strong>순서</strong>　① 출발: 클러치를 끝까지 밟고 1단을 넣은 뒤 천천히 뗍니다. 회전수가 떨어지기 시작하는 곳이 반클러치입니다. 차가 움직이면 마저 뗍니다. ② 서행: 초록 구간은 가속과 브레이크 없이 클러치만 뗀 채로 지나갑니다. ③ 정지: 클러치를 먼저 끝까지 밟고 브레이크로 정지선 앞 1m 안에 섭니다. 클러치를 밟지 않고 서면 시동이 꺼집니다. ④ 경사로: 빗금 구간에서 3초 정지한 뒤, 반클러치를 잡고 브레이크를 놓으며 가속을 조금 밟습니다.</p><p><strong>화면</strong>　위쪽 막대가 클러치 페달입니다. 왼쪽 끝이 끝까지 밟은 상태, 밝은 구간이 반클러치입니다. 엔진이 힘들어하면 막대가 붉어지고 컨트롤러가 떨립니다. 2단은 반클러치를 2초쯤 유지해야 출발하고, 3단 출발은 시동이 꺼집니다.</p><p><strong>가정</strong>　단별 속도는 현대 슈퍼 에어로시티 제원표의 변속비로 계산했습니다(1단 최고 14km/h, 2단 21km/h, 3단 35km/h). 공회전 회전수(클러치만 떼면 1단 약 5km/h, 2단 약 8km/h), 반클러치 위치, 공회전 힘은 추정값입니다. 실제 시험차의 페달 깊이와 물리는 지점은 다릅니다. 발의 감각이 아니라 조작 순서와 타이밍을 익히는 용도입니다.','시동을 꺼뜨릴 때마다 5점 감점입니다. 경사로에서 50cm 이상 밀리면 10점 감점입니다. 나머지 항목은 점수 없이 ✓ ✗로만 표시합니다.']
];
const num=i=>i>11?'＋':String(i+1).padStart(2,'0'), modal=$('dialog');
let passed=new Set();try{passed=new Set(JSON.parse(localStorage.busLab1||'[]'))}catch{}
function menu(){
 const count=[...passed].filter(j=>j<12).length;
 id('count').innerHTML='<b>'+count+'</b> / 12';id('bar').style.width=count/12*100+'%';
 $('nav').innerHTML=courses.map(([name,k],j)=>'<button class="'+(j===idx?'selected ':'')+(passed.has(j)?'done':'')+'"><span>'+num(j)+'</span>'+name+icon(passed.has(j)?'check':k)+'</button>').join('');
 document.querySelectorAll('nav button').forEach((el,j)=>el.onclick=()=>{drawer(false);start(j)});
}
function drawer(state){document.body.classList.toggle('open',state);clearKeys();if(state&&$('.selected'))$('.selected').scrollIntoView({block:'nearest'})}
btn('menu',()=>drawer(true));btn('closeMenu',()=>drawer(false));btn('veil',()=>drawer(false));
function show(title,html,actions=[['계속하기',()=>{}]]){
 clearKeys();$('.modalTop h2').textContent=title;$('article').innerHTML=html;$('.actions').replaceChildren();
 for(let [label,fn] of actions){let e=document.createElement('button');e.textContent=label;e.onclick=()=>{modal.close();fn()};$('.actions').append(e)}
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
btn('close',()=>modal.close());
// Dark theme. The page head applies the saved choice, or the system setting,
// before the first paint; the system is followed until a choice is made here.
function setTheme(dark,keep=true){
 if(dark)document.documentElement.dataset.theme='dark';else delete document.documentElement.dataset.theme;
 id('theme').classList.toggle('on',dark);id('theme').setAttribute('aria-pressed',String(dark));
 $('meta[name=theme-color]').content=dark?'#131b24':'#ffffff';
 if(keep)try{localStorage.setItem('busLabTheme',dark?'dark':'light')}catch{}
}
btn('theme',()=>setTheme(document.documentElement.dataset.theme!=='dark'));
setTheme(document.documentElement.dataset.theme==='dark',false);
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',e=>{try{if(localStorage.getItem('busLabTheme'))return}catch{}setTheme(e.matches,false)});
const sources='<p><small>기준 자료　<a target="_blank" rel="noopener" href="https://www.safedriving.or.kr/dtGuide/selectDtGuide09.do?menuCd=MN-PO-1114">한국도로교통공단</a> · <a target="_blank" rel="noopener" href="https://www.law.go.kr/LSW/flDownload.do?bylClsCd=110201&flSeq=161811805">시행규칙 별표 23</a> · <a target="_blank" rel="noopener" href="https://www.law.go.kr/LSW/flDownload.do?bylClsCd=110201&flSeq=172204777">별표 24</a></small></p>';
function detail(j){return '<p>'+courses[j][3]+'</p><p><strong>'+(j>11?'채점':'시험 기준')+'</strong>　'+courses[j][4]+'</p>'}
function overview(){
 show('전체 코스 안내','<p>출발부터 종료까지 11개 코스와 돌발 상황을 구간별로 이어서 연습합니다. 시험장별 배치와 순서는 다를 수 있습니다.</p><p><strong>실제 시험</strong>　100점 중 80점 이상이며 실격 사유가 없어야 합니다. 변속 구간 외에는 20km/h 이하를 지키세요. 차로 이탈, 안전사고, 안전띠 미착용 등은 실격 사유입니다.</p>'+courses.slice(0,12).map(([n],j)=>'<details><summary>'+num(j)+'　'+n+'</summary>'+detail(j)+'</details>').join('')+'<p><small>개별 연습에서는 일부 실격을 감점이나 안내로만 표시합니다. 전체 코스 모의시험에서는 지정시간과 실격도 판정합니다. 완주한 코스는 이 기기에 기록됩니다.</small></p>'+sources,[['닫기',()=>{}],['출발부터 시작',()=>examBrief()]])
}
btn('guide',()=>{
 if(exam?.section.idx===-1){
   const next=exam.layout.sections[exam.index+1];
   show(exam.section.title,'<p>'+approachTip(exam)+'</p><h3>'+next.title+'</h3>'+detail(next.idx),[['주행 계속',()=>{}]]);
   return;
 }
 show(courses[idx][0],detail(idx)+sources,[['전체 코스 안내',overview],[exam?'주행 계속':'연습하기',()=>{}]]);
});
btn('all',()=>examBrief());
btn('help',()=>{show('조작법','<p><strong>조향 방식</strong>　<span id="steer-mode"><button data-mode="strip">조향 띠</button><button data-mode="swipe">끌기</button></span><br><b>조향 띠</b>는 엄지의 가로 위치가 곧 핸들 각도입니다. 띠 가운데가 중앙, 양 끝이 최대 조향, 작은 눈금이 70%입니다. 누른 곳까지 핸들이 따라 돌고, 가운데를 누르면 중앙으로 돌아옵니다. <b>끌기</b>는 핸들 위에서 손가락을 좌우로 밉니다. 천천히 밀면 미세하게, 빠르게 밀면 같은 거리에서도 더 크게 돌아갑니다.</p><p><strong>핸들</strong>　초록색 테두리는 중앙, 주황색은 최대 조향입니다. 소리를 켜면 두 지점에서 클릭음이 납니다. 진동을 지원하는 브라우저에서는 반 바퀴마다 짧게 진동합니다. 아이폰은 브라우저에 진동 기능이 없어 테두리와 소리로만 알립니다. 손을 떼면 그 각도를 유지합니다. 끌기에서 마우스는 원을 그리며 돌리세요. 핸들 중앙을 톡 누르거나 중앙 복귀를 눌러 풀 수 있습니다.</p><p id="vibe"><strong>기기 진동</strong>　<span id="vibe-mode"><button data-on="1">켜기</button><button data-on="0">끄기</button></span> <button id="vibe-test">시험</button> <span id="vibe-note" role="status"></span><br>휴대폰이나 태블릿이 직접 진동합니다. 핸들이 중앙이나 끝에 닿을 때와 돌발 경고에서 울리고, 감점과 클러치 떨림은 컨트롤러가 진동하지 못할 때 대신 울립니다. 시험해도 울리지 않으면 무음 모드인지, 설정에서 미디어 진동이 꺼져 있는지 확인하세요. 컨트롤러만 쓸 때도 페이지를 연 뒤 화면을 한 번 눌러야 브라우저가 진동을 허용합니다.</p><p><strong>페달</strong>　가속을 짧게 눌러 서행하세요. 평지에서는 손을 떼면 감속합니다. 브레이크를 눌러 정지 후 전진(D)과 후진(R)을 바꾸세요. 기어변속 코스에서는 주행 중 2단과 3단을 전환할 수 있습니다. 단별 최고속도는 현대 슈퍼 에어로시티 제원표의 변속비로 계산해 1단 14km/h, 3단 35km/h입니다. 연습 D와 2단은 계산값이 20.8km/h지만 제한속도를 넘지 않게 19.44km/h로 맞췄고, 클러치를 쓸 때는 20.8km/h까지 나갑니다. 후진은 주차하기 쉽게 5.8km/h로 낮췄습니다. 좁은 코스에서는 가속을 짧게 끊어 밟으세요. 20+ 표시는 제한속도 초과입니다. N은 중립입니다.</p><p><strong>운전석 시점</strong>　상단 운전석 버튼이나 V 키로 운전석 시야로 전환합니다. 주행 중에도 전환할 수 있습니다. 지도 버튼을 누르면 위에서 보는 화면으로 돌아갑니다.</p><p><strong>거울</strong>　좌우 사이드미러 중간의 뒷바퀴와 아래쪽 앞바퀴를 함께 확인하세요. 회전할 때 안쪽 뒷바퀴와 검지선 사이의 간격, 반대쪽 차체 끝을 번갈아 보세요. 좌우 거울을 확대하면 흰 차체 하단의 물받이에 원이 표시됩니다. 굴절에서 ‘선 겹침’은 거울에 보이는 정렬 참고용이며 감점이나 조향 지시와 무관합니다. 3인칭에서 앞바퀴를 선택하면 같은 위치를 볼 수 있습니다. 거울 각도와 곡률은 추정치이며 실제 시험차와 운전 자세에 따라 시야가 달라집니다. 오른쪽 아래 끝의 앞범퍼 볼록거울에서는 범퍼 양 끝과 정지선을 확인하세요. 왼쪽 아래의 좌측 볼록거울과 앞범퍼 볼록거울 옆의 우측 볼록거울은 미러 암의 동그란 거울이며 버스 앞면과 그 앞 노면이 비칩니다. 세 볼록거울의 고리는 와이퍼 뭉치와 번호판이고, 노란선이 그 지점과 겹쳐 보이면 노란색으로 바뀝니다. 가장자리의 직선은 휘어 보입니다. 거울을 누르면 확대되고 다시 누르면 다섯 거울이 보입니다. 상단 미러 버튼이나 M 키로 거울을 접을 수 있습니다.</p><p><strong>바퀴 궤적</strong>　하늘색은 앞바퀴, 주황색은 뒷바퀴입니다. 점선은 지금 각도를 유지했을 때의 예측입니다. 회전 안쪽에서 뒷바퀴가 더 짧게 돕니다. 표시되는 내륜차는 같은 각도로 원을 그릴 때 앞뒤 차축 중심의 회전반경 차이입니다. 노란선과의 간격을 비교하세요. 검지선은 굴절·곡선·방향전환·평행주차 코스의 황색 실선 바로 바깥에 있는 검은 선입니다.</p><p><strong>키보드</strong>　한글 입력 상태에서도 같은 키로 동작합니다.<br>← → 조향 · ↑ 가속 · ↓ 또는 Space 제동<br>오른쪽 Shift 또는 C 중앙 복귀<br>D / N / R 기어 · 1 / 2 / 3 변속<br>Q 왼쪽 · F 오른쪽 · E 비상등 · P 일시정지<br>클러치 연습: Z 또는 왼쪽 Shift 클러치 · Enter 시동</p><p><strong>변속기</strong>　모의시험은 시작 창에서 자동과 수동을 고릅니다. 자동은 D · N · R이고 시동이 꺼지지 않습니다. 수동은 1 · 2 · 3단이고, 컨트롤러를 쓰면 클러치도 밟습니다. 화면 터치와 키보드만 쓰면 클러치 없이 기어만 바꿉니다. 시험 중에는 바꿀 수 없습니다.</p><p><strong>컨트롤러</strong>　컨트롤러를 연결하고 아무 버튼이나 누르면 인식됩니다. 버튼 이름은 엑스박스 기준이고, 다른 컨트롤러는 같은 위치의 버튼입니다.<br>RT 가속 · LT 브레이크 (누른 만큼) · 왼쪽 스틱 조향 (기울인 만큼, 놓으면 중앙)<br>오른쪽 스틱 ↑ 가속 · ↓ 제동 (기울인 만큼) · ← → 거울 확대<br>십자키 ← → 핸들을 돌리고 유지 · ↑ 가속 · ↓ 제동 · 왼쪽 스틱 누름 중앙 복귀<br>RB / LB 기어 올림 / 내림 (2단 → 3단은 RB, 3단 → 2단은 LB) · A(아래) 전진 ↔ 후진, 시동이 꺼졌으면 시동<br>X(왼쪽) 왼쪽 지시등 · B(오른쪽) 오른쪽 지시등 · Y(위) 비상등<br>오른쪽 스틱 누름 운전석 시점 · 보기 버튼 거울 접기 · 메뉴 버튼 일시정지<br>창이 떠 있을 때는 A가 기본 동작, B가 닫기입니다.<br><b>클러치 연습</b> 코스와 <b>모의시험의 수동</b>에서는 LT가 클러치로 바뀝니다. 브레이크는 오른쪽 스틱 ↓ 또는 십자키 ↓, 시동은 A입니다. 브레이크를 밟은 엄지로 누를 수 있게 오른쪽 스틱 누름이 비상등, Y가 시점 전환이 됩니다.</p><p><strong>조이콘</strong>　좌우를 모두 연결하면 하나의 컨트롤러로 읽습니다. ZR 가속 · ZL 브레이크 · R / L 기어 올림 / 내림 · − 거울 접기 · + 일시정지. 오른쪽 조이콘의 네 버튼은 위치대로 아래(B) 전진 ↔ 후진, 왼쪽(Y) 왼쪽 지시등, 오른쪽(A) 오른쪽 지시등, 위(X) 비상등입니다. Y와 X가 반대로 동작하면 아래의 서로 바꾸기를 고르세요. ZR과 ZL은 누른 만큼이 아니라 끝까지 밟은 것으로 들어오므로, 천천히 움직일 때는 오른쪽 스틱을 위아래로 쓰세요. 같은 이유로 클러치 연습에서 ZL은 중간에 멈출 수 없고, 놓으면 반클러치 구간을 천천히 지나갑니다.</p><p><strong>왼쪽 · 위 버튼</strong>　<span id="pad-xy"><button data-swap="0">그대로</button><button data-swap="1">서로 바꾸기</button></span><br>왼쪽 버튼이 비상등, 위 버튼이 왼쪽 지시등으로 동작하면 서로 바꾸기를 고르세요. 조이콘이 연결돼 있으면 조이콘에만 적용됩니다.</p><p><strong>컨트롤러 상태</strong>　브라우저가 알려 주는 값입니다. 이 창에서는 메뉴(+) 버튼만 창을 닫습니다.</p><pre id="pad-state"></pre><canvas id="pad-graph" width="600" height="120" aria-label="최근 5초의 트리거 값"></canvas><p id="pad-note"></p><p><span id="pad-test"><button>진동 시험</button><button id="pad-link">진동 연결</button></span><br>그래프는 최근 5초의 LT(주황)와 RT(초록)입니다. 트리거를 천천히 당겼다 놓았을 때 선이 비스듬하면 정상입니다. <b>중간에서 멈췄다 계단처럼 뛰면</b> 컨트롤러가 값을 늦게 보내는 것이니 컨트롤러를 완전히 껐다 켜세요(8BitDo는 홈 버튼을 길게 누르면 꺼집니다). <b>0과 1로만 뛰면</b> 트리거 스위치를 확인하세요. 8BitDo Ultimate 2 Wireless는 뒷면 스위치로 누른 만큼 들어오는 방식과 딸깍 방식을 바꿉니다. 진동은 브라우저가 진동 장치를 받은 컨트롤러에서만 됩니다. 8BitDo Ultimate 2 Wireless가 <b>지원하지 않음</b>으로 나오면 맥·윈도우의 크롬이나 안드로이드 17 이상의 크롬에서 <b>진동 연결</b>을 누르고 목록에서 컨트롤러를 고르세요. 안드로이드에서는 먼저 설정의 <b>특별한 앱 액세스 → HID 기기 권한</b>에서 Chrome을 켜야 합니다. 한 번 고르면 다음부터는 컨트롤러 버튼을 누를 때 함께 연결됩니다. 연결한 뒤 조작이 안 되면 <b>진동 끊기</b>를 누르세요.</p><p><strong>엔진음</strong><br><a href="https://freesound.org/people/ultradust/sounds/165119/" target="_blank" rel="noopener">Bus Ambiance: Stop and Go Traffic</a> · 녹음 ultradust · Freesound · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a><br>서울 시내를 달리는 버스의 실내에서 녹음한 소리입니다. 차종은 알려져 있지 않습니다. 네 구간을 잘라 회전수를 고르게 맞추고, 음색과 음량을 조정해 주행 상태에 따라 혼합했습니다.</p><p><small><a href="https://ko.wikipedia.org/wiki/%ED%98%84%EB%8C%80_%EC%8A%88%ED%8D%BC_%EC%97%90%EC%96%B4%EB%A1%9C%EC%8B%9C%ED%8B%B0" target="_blank" rel="noopener">현대 뉴 슈퍼 에어로시티 F/L</a> 고상 제원 참고 · 서부 시험차로 알려진 차종입니다. 전장 10.955m, 전폭 2.49m, 전고 3.18m, 축간거리 5.4m, 앞·뒤 오버행 2.335m / 3.22m, 앞·뒤 윤거 2.01m / 1.86m. 최소회전반경은 <a href="https://www.hyundai.com/ccontents/carmng/CP00000009/new-super-aerocity-2027-spec.pdf" target="_blank" rel="noopener">제작사 제원표</a>의 10.8m를 앞범퍼 바깥 기준으로 적용했습니다. 초저상의 수치이고 고상의 수치는 공개 자료를 찾지 못했습니다. 저속에서 끝까지 감으면 후축 중심 반경은 약 6.29m, 안쪽 앞바퀴는 45.6°, 바깥쪽은 36.5°입니다. 안쪽 앞뒤 바퀴 중심의 궤적 차이는 약 2.2m입니다. 핸들은 좌우 각 3회전으로 가정합니다. 서부 시험차의 연식·세부 형식은 미확인이고, 실제 버스의 회전수, 시야, 제동력과 다를 수 있습니다. 확인선은 바퀴 중심을 흰 띠에 맞추는 연습용 판정입니다. 지도에서 보라색은 그림상 타이어 폭이 경계를 벗어날 수 있다는 주의 표시입니다. 점수에는 바퀴 중심을 쓰며 실제 접지면과 센서 위치는 미확인입니다.</small></p>',[['전체 코스 안내',overview],['확인',()=>{}]]);
 // The switch stays in the open dialog, so both ways can be tried in turn.
 const mark=()=>document.querySelectorAll('#steer-mode button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===steerMode)));
 document.querySelectorAll('#steer-mode button').forEach(b=>b.onclick=()=>{setSteerMode(b.dataset.mode);mark();dirty=true});mark();
 const xy=()=>document.querySelectorAll('#pad-xy button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.swap==='1')===pad.swap)));
 document.querySelectorAll('#pad-xy button').forEach(b=>b.onclick=()=>{setPadSwap(b.dataset.swap==='1');xy()});xy();
 // Desktop browsers have the call but no motor, so only touch devices show it.
 if(navigator.vibrate&&navigator.maxTouchPoints){
   const vibe=()=>document.querySelectorAll('#vibe-mode button').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.on==='1')===deviceVibe)));
   document.querySelectorAll('#vibe-mode button').forEach(b=>b.onclick=()=>{setDeviceVibe(b.dataset.on==='1');vibe()});vibe();
   // The test also runs while the switch is off, and reports the browser's answer.
   id('vibe-test').onclick=()=>{let ok=false;try{ok=navigator.vibrate(600)}catch{}id('vibe-note').textContent=ok?'신호 보냄':'브라우저가 진동을 막았습니다'};
 }else id('vibe').remove();
 document.querySelector('#pad-test button').onclick=()=>padBuzz();
 const link=id('pad-link');
 if(navigator.hid){link.onclick=()=>padHidToggle().then(padHidName);padHidName()}else link.remove();
});
