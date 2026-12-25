"use strict";
const examHistory=(()=>{
 const prefix='busLab.exam.v1.', memory=new Map(), limit=20;
 let saved=true;
 function records(){
   const rows=new Map();
   try{
     for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
       try{
         const row=JSON.parse(localStorage.getItem(key));
         if(row&&key===prefix+row.id&&Array.isArray(row.events)&&Array.isArray(row.samples))rows.set(row.id,row);
       }catch{}
     }
   }catch{}
   for(const [id,row] of memory)rows.set(id,row);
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
   const q=exam.layout.points[exam.cursor],round=n=>Math.round(n*10)/10;
   return {at:round(clock),section:exam.section.title,score,x:round(bus.x),y:round(bus.y),routeM:round(q.s),
     speed:round(Math.abs(bus.v)*3.6),gear,wheel:Math.round(bus.turn*wheelLock)};
 }
 function event(message,status){
   const row=exam.attempt,state=snapshot();
   if(status)row.status=status;
   row.events.push({...state,message});row.last=state;write(row);
 }
 function sample(force=false){
   if(!exam?.attempt||!exam.section||done)return;
   const row=exam.attempt,at=row.samples.at(-1)?.at;
   if(!force&&at!==undefined&&clock-at<2)return;
   row.last=snapshot();row.samples.push(row.last);
   if(row.samples.length>10)row.samples.shift();
   write(row);
 }
 function describe(s){
   return timeText(s.at)+' · '+s.section+' · '+s.score+'점 · '+s.speed+' km/h · 기어 '+s.gear+' · 핸들 '+(s.wheel<0?'좌 ':s.wheel>0?'우 ':'')+Math.abs(s.wheel)+'° · 경로 '+s.routeM+'m · 좌표 ('+s.x+', '+s.y+')';
 }
 function appendLog(parent,items,format){
   const list=document.createElement('ol');
   for(const item of items){const li=document.createElement('li');li.textContent=format(item);list.append(li)}
   parent.append(list);
 }
 function view(back,selected){
   show('모의 응시 기록','<p id="history-note"></p><div id="attempt-list"></div>',[['돌아가기',back]]);
   id('history-note').textContent=saved?'이 브라우저의 최근 20회 기록입니다.':'브라우저 저장을 사용할 수 없어 이번 화면에서만 기록을 볼 수 있습니다.';
   const rows=records().slice(0,limit),list=id('attempt-list');
   if(!rows.length){list.textContent='아직 응시 기록이 없습니다.';return}
   for(const r of rows){
     const details=document.createElement('details'),heading=document.createElement('summary');
     details.open=r.id===selected;
     const status=exam?.attempt?.id===r.id&&!done?'응시 중':r.status;
     heading.textContent=new Date(r.started).toLocaleString('ko-KR')+' · '+(r.startLabel?r.startLabel+' · ':'')+(r.box?r.box+' · ':'')+status+(r.last?' · '+r.last.score+'점':'');details.append(heading);
     appendLog(details,r.events,s=>s.message+' — '+describe(s));
     if(r.samples.length){
       const sub=document.createElement('details'),label=document.createElement('summary');label.textContent='최근 주행 위치';sub.append(label);
       appendLog(sub,r.samples,describe);details.append(sub);
     }
     list.append(details);
   }
 }
 addEventListener('pagehide',()=>sample(true));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)sample(true)});
 return {begin,event,sample,view};
})();
