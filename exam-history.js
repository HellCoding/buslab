"use strict";
const examHistory=(()=>{
 const prefix='busLab.exam.v1.', memory=new Map(), limit=20;
 let saved=true,sampled={};
 // A record as read back: whatever is not of the expected form is left out line
 // by line, so that one bad line does not hide the rest. Older records have no
 // section times.
 function tidy(row){
   const number=(o,...keys)=>keys.every(k=>Number.isFinite(o[k])),rows=list=>Array.isArray(list)?list.filter(x=>x&&typeof x==='object'):[];
   const state=s=>number(s,'at','score','speed','wheel','routeM','x','y')&&typeof s.section==='string';
   return {...row,status:String(row.status??''),events:rows(row.events).filter(e=>state(e)&&typeof e.message==='string'),samples:rows(row.samples).filter(state),
     laps:rows(row.laps).filter(l=>typeof l.title==='string'&&number(l,'idx','time','limit','lost')),last:row.last&&state(row.last)?row.last:null};
 }
 function records(){
   const rows=new Map();
   try{
     for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
       try{
         const row=JSON.parse(localStorage.getItem(key));
         if(row&&key===prefix+row.id&&Number.isFinite(row.started))rows.set(row.id,tidy(row));
       }catch{}
     }
   }catch{}
   for(const [id,row] of memory)rows.set(id,tidy(row));
   return [...rows.values()].sort((a,b)=>b.started-a.started);
 }
 function write(row){
   memory.set(row.id,row);
   try{localStorage.setItem(prefix+row.id,JSON.stringify(row));saved=true}catch{saved=false}
 }
 function begin(){
   const row={id:crypto.randomUUID?.()||Date.now()+'-'+Math.random(),started:Date.now(),status:'종료 기록 없음',events:[],samples:[]};
   for(const old of records().slice(limit-1)){
     memory.delete(old.id);
     try{localStorage.removeItem(prefix+old.id)}catch{}
   }
   write(row);return row;
 }
 function snapshot(){
   const at=practiceOf(exam.index),q=exam.layout.points[exam.cursor],round=n=>Math.round(n*10)/10;
   // The time of the exam, as in the result: waiting at red lights is left out.
   return {at:round(exam.total),course:at.idx,phase:at.phase,section:exam.section.title,score,x:round(bus.x),y:round(bus.y),routeM:round(q.s),
     speed:round(Math.abs(bus.v)*3.6),gear,wheel:Math.round(bus.turn*wheelLock)};
 }
 function event(message,status,extra){
   const row=exam.attempt,state=snapshot();
   if(status)row.status=status;
   row.events.push({...state,message,...extra});row.last=state;write(row);
 }
 function sample(force=false){
   if(!exam?.attempt||!exam.section||done)return;
   const row=exam.attempt;
   if(!force&&sampled.row===row&&clock-sampled.at<2)return;
   sampled={row,at:clock};row.last=snapshot();row.samples.push(row.last);
   if(row.samples.length>10)row.samples.shift();
   write(row);
 }
 function describe(s){
   return clockText(s.at)+' · '+s.section+' · '+s.score+'점 · '+s.speed+' km/h · 기어 '+s.gear+' · 핸들 '+(s.wheel<0?'좌 ':s.wheel>0?'우 ':'')+Math.abs(s.wheel)+'° · 경로 '+s.routeM+'m · 좌표 ('+s.x+', '+s.y+')';
 }
 function appendLog(parent,items,format){
   const list=document.createElement('ol');
   for(const item of items){const li=document.createElement('li');li.textContent=format(item);list.append(li)}
   parent.append(list);
 }
 function fold(parent,name,open=false){
   const box=document.createElement('details'),label=document.createElement('summary');
   box.open=open;label.textContent=name;box.append(label);parent.append(box);return box;
 }
 // What an event took off or ended the exam with. Records of before 2027-01-01
 // hold the sentence only, so it is read back out of that.
 function fault(row,e){
   if(e.kind)return e.kind==='deduct'||e.kind==='end'&&e.why?e.why:'';
   const cut=/^(.+) −\d+점$/.exec(e.message);
   return cut?cut[1]:e===row.events.at(-1)&&/실격$/.test(row.status)?e.message:'';
 }
 // The course to practise for an event, from its section's title in old records.
 function courseOf(e){
   if(Number.isInteger(e.course)&&e.course>=0&&e.course<12)return [e.course,[1,2].includes(e.phase)?e.phase:0];
   const at=getExamLayout().sections.findIndex(s=>s.title===e.section);
   if(at<0)return null;
   const s=practiceOf(at);return [s.idx,s.phase];
 }
 // Faults by course and kind, most frequent first. The wheel, the measured
 // speed and the sentence after a disqualification are left out of the kind.
 // Going over the whole time belongs to no course and comes every 5 s, so it
 // counts once per exam.
 function mistakes(rows){
   const found=new Map();
   for(const row of rows){
     let late=false;
     for(const e of row.events){
       const why=fault(row,e);
       if(!why||why.startsWith('합격 기준'))continue;
       const whole=why.startsWith('전체 지정시간');
       if(whole&&late)continue;
       late=late||whole;
       const course=whole?null:courseOf(e);
       const kind=whole?'전체 지정시간 초과':/^(차로 이탈|역주행)/.exec(why)?.[0]||why.replace(/^.*바퀴 (?=검지선)/,'').replace(/ \([^)]*\)/g,'');
       const key=(course?course.join():'')+'|'+kind,m=found.get(key)||{course,kind,n:0};
       m.n++;found.set(key,m);
     }
   }
   return [...found.values()].sort((a,b)=>b.n-a.n);
 }
 function summary(parent,rows){
   const full=rows.filter(r=>!r.startLabel&&!/^재도전/.test(r.status)&&!r.retry),passed=full.filter(r=>r.status==='합격').length,rest=rows.length-full.length;
   const box=document.createElement('div'),head=document.createElement('p'),strong=document.createElement('strong');
   box.id='history-summary';strong.textContent='전체 응시 '+full.length+'회 · 합격 '+passed+'회';
   head.append(strong,rest?' · 중간 시작과 재도전 '+rest+'회':'');box.append(head);
   const top=mistakes(rows).slice(0,3);
   if(top.length){
     const label=document.createElement('p');label.textContent='자주 틀린 항목';box.append(label);
     for(const m of top){
       const line=document.createElement('div'),text=document.createElement('span');
       const name=m.course?courses[m.course[0]][0]+(m.course[0]===6?' '+['직진','좌회전','우회전'][m.course[1]]:''):'';
       text.textContent=(name&&!m.kind.startsWith(name)?name+' · ':'')+m.kind+' '+m.n+'회';line.append(text);
       if(m.course){
         const go=document.createElement('button');go.type='button';go.textContent='연습';go.setAttribute('aria-label',name+' 연습');
         go.onclick=()=>{modal.close();leaveAsk(()=>start(m.course[0],false,false,m.course[1]))};line.append(go);
       }
       box.append(line);
     }
   }
   parent.append(box);
 }
 // Only the exam records: best scores and settings have keys of their own.
 function clear(){
   memory.clear();
   try{for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix)))localStorage.removeItem(key)}catch{}
 }
 function view(back,selected){
   show('모의 응시 기록','<p id="history-note"></p><div id="attempt-list"></div>',[['돌아가기',back]]);
   id('history-note').textContent=saved?'이 브라우저의 최근 20회 기록입니다.':'브라우저 저장을 사용할 수 없어 이번 화면에서만 기록을 볼 수 있습니다.';
   const rows=records().slice(0,limit),list=id('attempt-list');
   if(!rows.length){list.textContent='아직 응시 기록이 없습니다.';return}
   summary(list,rows);
   for(const r of rows){
     const status=exam?.attempt?.id===r.id&&!done?'응시 중':r.status;
     const details=fold(list,new Date(r.started).toLocaleString('ko-KR')+' · '+(r.startLabel?r.startLabel+' · ':'')+(r.box?r.box+' · ':'')+status+(r.last?' · '+r.last.score+'점':''),r.id===selected);
     const told=r.events.filter(e=>fault(r,e)||e.kind==='note'||e.kind==='end');
     if(told.length)appendLog(details,told,e=>clockText(e.at)+' · '+e.section+' · '+e.message);
     else{const none=document.createElement('p');none.textContent='감점 기록 없음';details.append(none)}
     const basis=document.createElement('p');basis.className='basis';
     basis.textContent=r.timeBase==='exam'?'시각은 신호대기를 뺀 시험 시간입니다.':'이전 기록이라 시각에 신호대기가 들어 있습니다.';details.append(basis);
     if(r.laps.length)fold(details,'구간별 시간표').append(lapTable(r.laps));
     const more=fold(details,'자세히');
     appendLog(more,r.events,s=>s.message+' — '+describe(s));
     if(r.samples.length)appendLog(fold(more,'최근 주행 위치'),r.samples,describe);
   }
   const wipe=document.createElement('button');wipe.type='button';wipe.id='history-clear';wipe.textContent='기록 지우기';
   wipe.onclick=()=>show('응시 기록을 지울까요?','<p>이 브라우저에 저장된 모의시험 응시 기록을 모두 지웁니다. 되돌릴 수 없습니다.</p><p>코스별 최고 점수와 설정은 그대로 남습니다.</p>',
     [['기록 지우기',()=>{clear();view(back)}],['취소',()=>view(back,selected)]]);
   list.append(wipe);
 }
 addEventListener('pagehide',()=>sample(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sample(true)});
 return {begin,event,sample,view,clear};
})();
