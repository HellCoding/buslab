'use strict';
// Bus engine recorded from inside a Seoul bus and procedural effects. Nothing starts until the speaker is pressed.
const busAudio=(()=>{
  let ac,master,motor,roadNoise,noise,voices,loading;
  let enabled=false,paused=false,lastGear,lastBrake,lastEngine,lastLight;
  let nextTick=0,nextReverse=0,cutUntil=0,duckUntil=0,priority=0,utterance;
  const button=id('sound'),effects=new Set();
  const speech=window.speechSynthesis;
  // Spoken cues made beforehand (voice.js), for a device whose own voice comes
  // late: always on an Xbox, elsewhere once an utterance took over slowAfter ms
  // to start. The first one is not counted, since it also wakes the engine.
  const voiceFile=document.currentScript.src.replace('audio.js','voice.js'),slowAfter=700;
  let slow=typeof onXbox!=='undefined'&&onXbox||!speech||!window.SpeechSynthesisUtterance,spoken=0,clips=null,clipsWanted=false,waiting=null,lines=[];
  function gain(out,level=0){
    const n=ac.createGain();n.gain.value=level;n.connect(out);return n;
  }
  function band(out,type,freq,q=.7){
    const n=ac.createBiquadFilter();n.type=type;n.frequency.value=freq;n.Q.value=q;n.connect(out);return n;
  }
  function buffer(seconds,fill){
    const b=ac.createBuffer(1,Math.round(ac.sampleRate*seconds),ac.sampleRate);
    const a=b.getChannelData(0);
    for(let i=0;i<a.length;i++)a[i]=fill(i/a.length);
    return b;
  }
  function loop(b,out){
    const src=ac.createBufferSource(),level=gain(out);
    src.buffer=b;src.loop=true;src.connect(level);src.start();
    return {rate:src.playbackRate,volume:level.gain};
  }
  async function decodeLoop({data,loop}){
    const bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
    const sample=await ac.decodeAudioData(bytes.buffer);
    // The clip is one loop repeated past its end, so any window of one loop
    // length repeats cleanly. Skip the lead-in, whose length varies by
    // decoder, and blend the first 30 ms with its repeat to hide coding noise.
    const from=Math.round(ac.sampleRate*.15),length=Math.round(ac.sampleRate*loop),fade=Math.round(ac.sampleRate*.03);
    const pcm=sample.getChannelData(0).subarray(from,from+length+fade);
    const clip=ac.createBuffer(1,length,ac.sampleRate),out=clip.getChannelData(0);
    out.set(pcm.subarray(0,length));
    for(let i=0;i<fade;i++)out[i]=(pcm[length+i]*(fade-i)+pcm[i]*i)/fade;
    return clip;
  }
  function loadEngine(){
    if(voices||loading)return;
    loading=Promise.all(busEngineClips.map(decodeLoop)).then(buffers=>{
      voices=buffers.map((b,i)=>({...loop(b,motor),rpm:busEngineClips[i].rpm}));
    }).catch(error=>{
      console.error(error);
      if(enabled)tell('엔진음 재생 실패 · 소리를 껐다 다시 켜세요.',true);
    }).finally(()=>{loading=null});
  }
  function setup(){
    const Context=window.AudioContext||window.webkitAudioContext;
    ac=new Context();
    const limiter=ac.createDynamicsCompressor();
    limiter.threshold.value=-10;limiter.ratio.value=6;limiter.connect(ac.destination);
    master=gain(limiter);motor=gain(master);
    noise=buffer(2,()=>Math.random()*2-1);
    roadNoise=loop(noise,band(motor,'lowpass',410));
  }
  function engineSpeed(rpm){
    const low=busEngineClips[0].rpm,high=busEngineClips.at(-1).rpm;
    // Below the idle the pitch sinks with the engine: a clutch let in too far.
    return rpm<750?low*Math.max(.55,rpm/750):low+clamp((rpm-750)/2100,0,1.1)*(high+100-low);
  }
  function shot(freq,level,duration,delay=0,end=freq,hiss=false){
    if(!enabled||document.hidden)return;
    const t=ac.currentTime+delay,amp=gain(master);
    const src=hiss?ac.createBufferSource():ac.createOscillator();
    if(hiss){
      src.buffer=noise;src.connect(band(amp,'bandpass',freq,1.05));
    }else{
      src.frequency.setValueAtTime(freq,t);
      src.frequency.exponentialRampToValueAtTime(end,t+duration);src.connect(amp);
    }
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(level,t+Math.min(.008,duration/6));
    amp.gain.setValueAtTime(level,t+duration*(hiss?.12:.55));
    amp.gain.exponentialRampToValueAtTime(.0001,t+duration);
    effects.add(src);src.onended=()=>{effects.delete(src);amp.disconnect();src.disconnect()};
    src.start(t);src.stop(t+duration+.002);
  }
  function cancelVoice(){
    if(utterance&&speech){utterance=null;try{speech.cancel()}catch{}}
    for(const src of lines){src.onended=null;try{src.stop()}catch{}src.disconnect()}
    lines=[];waiting=null;priority=0;duckUntil=0;
  }
  function clear(){
    if(!ac)return;
    cancelVoice();
    for(const src of effects){try{src.stop()}catch{}}
    effects.clear();lastGear=lastEngine=lastLight=undefined;lastBrake=false;
    nextTick=nextReverse=cutUntil=0;
  }
  function loadClips(){
    if(clipsWanted)return;
    clipsWanted=true;
    const s=document.createElement('script');s.src=voiceFile;
    s.onload=()=>Promise.all(Object.entries(voiceClips).map(async([text,data])=>[text,await ac.decodeAudioData(Uint8Array.from(atob(data),ch=>ch.charCodeAt(0)).buffer)]))
      .then(list=>{
        clips=new Map(list);
        // Said while the file was on its way: still worth hearing if just now.
        const w=waiting;waiting=null;
        if(w&&enabled&&!paused&&performance.now()-w.at<1500)say(w.text,w.rank);
      }).catch(fail);
    // Without the file the device's own voice is better late than never.
    const fail=()=>{clipsWanted=false;waiting=null;slow=false;s.remove()};
    s.onerror=fail;
    document.head.append(s);
  }
  // The parts of a cue that have a clip. A score or a measured speed has none
  // and is left to the screen.
  function clipLine(text){
    return text.replace(/\d+점으로 /,'').replace(/ \(.*?\)/g,'').split(/\s*·\s*|\.\s*/).map(part=>clips.get(part)).filter(Boolean);
  }
  function play(list,rank,wait){
    cancelVoice();
    let t=ac.currentTime+wait;
    for(const b of list){
      const src=ac.createBufferSource();src.buffer=b;src.connect(gain(master,1));
      src.onended=()=>{src.disconnect();lines=lines.filter(x=>x!==src)};
      src.start(t);t+=b.duration+.05;lines.push(src);
    }
    priority=rank;duckUntil=t;
  }
  function say(text,rank,wait=0){
    if(slow){
      loadClips();
      if(!clips){waiting={text,rank,at:performance.now()};return}
      const list=clipLine(text);
      if(list.length){play(list,rank,wait);return}
    }
    if(!speech||!window.SpeechSynthesisUtterance||!text)return;
    try{
      cancelVoice();
      const u=new SpeechSynthesisUtterance(text);
      u.lang='ko-KR';u.rate=1.07;u.pitch=1.04;u.volume=.92;
      const ko=speech.getVoices().find(v=>v.localService&&/^ko/i.test(v.lang));
      if(ko)u.voice=ko;
      const first=!spoken++;
      const late=setTimeout(()=>{if(!first&&utterance===u)slow=true,loadClips()},slowAfter);
      u.onstart=()=>clearTimeout(late);
      u.onend=u.onerror=()=>{if(utterance===u){utterance=null;priority=0;duckUntil=0}};
      priority=rank;utterance=u;duckUntil=ac.currentTime+Math.min(8,1.2+text.length*.24);
      speech.speak(u);
    }catch{utterance=null;priority=0;duckUntil=0}
  }
  function cue(type,text=''){
    if(!enabled||document.hidden)return;
    const rank=({result:5,alarm:4,penalty:3,start:2,confirm:2,pass:1})[type]||0;
    if(rank&&rank<priority&&ac.currentTime<duckUntil){
      if(type==='pass')return;
      text='';
    }
    switch(type){
      case 'wheelCenter':shot(470,.075,.035,0,240);return;
      case 'wheelLock':shot(270,.11,.06,0,110);shot(740,.15,.04,0,740,true);return;
      case 'alarm':
        for(let i=0;i<4;i++)shot(i%2?900:1440,.16,.135,i*.145);
        break;
      case 'penalty':shot(730,.12,.16);shot(490,.13,.32,.16);break;
      case 'result':
        (text.includes('축하')?[660,880,1108]:[660,494,330]).forEach((f,i)=>shot(f,.115,.26,i*.16));break;
      case 'start':shot(910,.1,.12);shot(1210,.1,.21,.13);break;
      case 'confirm':shot(1175,.1,.14);shot(1568,.08,.23,.12);break;
      case 'pass':shot(1046,.09,.23);break;
      case 'warn':shot(280,.08,.18);return;
      default:shot(740,.06,.1);return;
    }
    // A clip starts at once, so it waits for the chime that goes with it.
    if(text)say(text,rank,{penalty:.22,result:.45,alarm:.1,start:.25,confirm:.2,pass:.15}[type]||0);
  }
  function shift(){
    cutUntil=ac.currentTime+.16;
    shot(610,.21,.105,0,610,true);shot(168,.115,.09,0,76);
    shot(1150,.22,.095,.102,1150,true);shot(208,.12,.12,.105,87);
    nextReverse=cutUntil+.08;
  }
  function update(){
    if(!enabled)return;
    const t=ac.currentTime;
    const blocked=document.hidden||document.body.classList.contains('open')||document.body.classList.contains('pad-menu')||modal.open&&!done;
    if(blocked&&!paused)clear();
    paused=blocked;
    master.gain.setTargetAtTime(blocked?0:.82,t,.014);
    motor.gain.setTargetAtTime(blocked||done?0:t<duckUntil?.26:1,t,.045);
    if(blocked||done)return;
    const drill=clutchLive(),on=drill?clutch.on:!exam||exam.engine,v=Math.abs(bus.v),brake=!!held.brake;
    const gas=!brake&&(held.gas||auto&&v>.05);
    if(lastEngine!==undefined&&lastEngine!==on){
      if(on)shot(630,.12,.28,0,630,true);
    }
    if(lastGear!==undefined&&gear!==lastGear)shift();
    if(brake!==lastBrake){
      if(brake)shot(1000,.16,.2,0,1000,true);
      else{shot(2150,.26,.46,0,2150,true);shot(570,.13,.26,0,570,true)}
    }
    if(light&&(!lastLight||lastLight!==light||t>=nextTick)){
      const tick=Math.floor(performance.now()/425)%2;
      shot(tick?1250:890,.075,.042,0,tick?820:540);shot(2200,.11,.045,0,2200,true);
      nextTick=t+.425;
    }
    if(gear==='R'&&on&&t>=nextReverse){shot(1030,.084,.36);nextReverse=t+.91}
    lastGear=gear;lastEngine=on;lastLight=light;lastBrake=brake;
    const rpm=exam?exam.rpm:drill?clutch.rpm:gear==='N'&&gas?ratedRpm:roadRpm(gear,v);
    const load=gas&&t>=cutUntil?1:0;
    if(voices){
      const rev=clamp((rpm-750)/2100,0,1);
      const shift=t<cutUntil;
      const level=on?(shift?.46:.78+.36*load+.09*rev):0;
      // The recorded engine idles near 630 rpm and was caught up to about
      // 2200. Spread the simulated range over that, play the two clips either
      // side of the speed at its pitch and cross-fade them at equal power.
      const heard=engineSpeed(rpm);
      let k=0;while(k<voices.length-2&&heard>=voices[k+1].rpm)k++;
      const mix=clamp((heard-voices[k].rpm)/(voices[k+1].rpm-voices[k].rpm),0,1)*Math.PI/2;
      voices.forEach((voice,i)=>{
        voice.rate.setTargetAtTime(clamp(heard/voice.rpm,.6,1.7),t,.16);
        voice.volume.setTargetAtTime(i===k?level*Math.cos(mix):i===k+1?level*Math.sin(mix):0,t,.075);
      });
    }
    roadNoise.volume.setTargetAtTime(.013*v,t,.16);
  }
  function showState(){
    button.innerHTML=icon(enabled?'sound':'mute');
    button.title=enabled?'소리 끄기':'소리 켜기';
    button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(enabled));
    button.style.background=enabled?'#dfF5ed':'';
  }
  function mute(){
    enabled=false;clear();showState();
    if(ac&&master){master.gain.cancelScheduledValues(ac.currentTime);master.gain.value=0;ac.suspend().catch(()=>{})}
  }
  button.onclick=()=>{
    if(enabled){mute();return}
    const fail=()=>{mute();tell('소리를 재생할 수 없습니다. 기기 오디오 설정을 확인하세요.',true)};
    try{
      if(!ac||!master)setup();
      enabled=true;showState();
      ac.resume().catch(fail);
      loadEngine();if(slow)loadClips();
      update();cue('start','소리 안내를 시작합니다.');
      if(!pending){pending=true;requestAnimationFrame(run)}
    }catch(error){console.error(error);fail()}
  };
  let pending=false;
  function run(){
    if(!enabled){pending=false;return}
    update();requestAnimationFrame(run);
  }
  document.addEventListener('visibilitychange',()=>{
    if(!enabled)return;
    if(document.hidden){clear();master.gain.value=0;ac.suspend().catch(()=>{})}
    else ac.resume().catch(()=>{});
  });
  document.addEventListener('pointerdown',()=>{
    if(enabled&&ac.state!=='running'&&!document.hidden)ac.resume().catch(()=>{});
  },true);
  showState();
  return {cue,clear};
})();
