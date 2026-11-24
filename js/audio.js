/* Audio engine reused from the previous 손맛을 잇다 prototype: everything (BGM, SFX) is synthesised with Web Audio; the spoken lines are sfx/*.mp3 with speechSynthesis fallback. */
'use strict';
/* ================= audio engine ================= */
let ac=null,master=null,noiseBuf=null,hitBus=null,boomBus=null,bgmBus=null,sfxComp=null;
function initAudio(){
  if(ac){if(ac.state==='suspended')ac.resume();return;}
  try{ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=.85;
    const comp=ac.createDynamicsCompressor();comp.threshold.value=-12;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.15;master.connect(comp);comp.connect(ac.destination);sfxComp=comp;bgmBus=ac.createGain();bgmBus.gain.value=1.0;bgmBus.connect(comp);master.gain.value=1;
    hitBus=ac.createGain();hitBus.gain.value=4;hitBus.connect(comp);   // loud bus for menu hits (still limited by the compressor)
    const sh=ac.createWaveShaper(),cv=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/512-1;cv[i]=Math.tanh(x*3.2)*.9;}sh.curve=cv;sh.oversample='2x';boomBus=ac.createGain();boomBus.gain.value=1;boomBus.connect(sh);sh.connect(hitBus);   // saturated bus: makes the sub drop audible on small speakers
    ac.onstatechange=()=>{if(ac&&ac.state!=='running'&&ac.state!=='closed')ac.resume().catch(()=>{});};['visibilitychange','focus','pointerdown','keydown'].forEach(ev=>addEventListener(ev,()=>{if(ac&&ac.state!=='running'&&ac.state!=='closed')ac.resume().catch(()=>{});},true));setInterval(()=>{if(ac&&ac.state==='suspended')ac.resume().catch(()=>{});},1000);   // never stay silent
    noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){ac=null;}
  loadVO();
}
const realNow=()=>performance.now()/1000;
// game clock: stops while the pause screen is up (CLK.at = when it stopped, CLK.off = total paused time)
const now=()=>realNow();
const an=()=>ac?ac.currentTime:0;
function env(g,t,vol,a,d){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);}
function osc(t,type,f,dur,vol,out,opts={}){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(opts.to)o.frequency.exponentialRampToValueAtTime(opts.to,t+(opts.slide||dur));if(opts.detune)o.detune.value=opts.detune;
  let node=o;if(opts.lp){const fl=ac.createBiquadFilter();fl.type='lowpass';fl.frequency.setValueAtTime(opts.lp,t);if(opts.lpTo)fl.frequency.exponentialRampToValueAtTime(opts.lpTo,t+dur);fl.Q.value=opts.q||1;o.connect(fl);node=fl;}
  node.connect(g);g.connect(out);env(g,t,vol,opts.a||.004,dur);o.start(t);o.stop(t+dur+.05);}
function nz(t,dur,vol,out,type,f,q){const s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;fl.type=type||'highpass';fl.frequency.value=f||6000;if(q)fl.Q.value=q;s.connect(fl);fl.connect(g);g.connect(out);env(g,t,vol,.002,dur);s.start(t,Math.random()*.5);s.stop(t+dur+.05);}
const DR={
  kick(t,o){osc(t,'sine',170,.32,1,o,{to:42,slide:.13});nz(t,.015,.25,o,'highpass',3000);},
  snare(t,o){nz(t,.18,.42,o,'bandpass',1900,.8);osc(t,'triangle',210,.09,.3,o,{to:150});},
  clap(t,o){[0,.011,.022].forEach((d,i)=>nz(t+d,i===2?.16:.03,.36,o,'bandpass',1300,1.2));},
  hat(t,o,v){nz(t,.035,v||.1,o,'highpass',8500);},
  ohat(t,o){nz(t,.22,.1,o,'highpass',7500);},
  crash(t,o){nz(t,1.4,.16,o,'highpass',4500);},
  bass(t,o,f,d){osc(t,'sawtooth',f,d,.32,o,{lp:1400,lpTo:220,q:6});osc(t,'sine',f/2,d,.28,o);},
  stab(t,o,fs,v){fs.forEach(f=>{osc(t,'sawtooth',f,.2,v||.07,o,{lp:3200,lpTo:900,detune:-9});osc(t,'sawtooth',f,.2,v||.07,o,{lp:3200,lpTo:900,detune:9});});},
  pad(t,o,fs,d){fs.forEach(f=>osc(t,'triangle',f,d,.05,o,{a:.08}));},
  pluck(t,o,f,v){osc(t,'square',f,.14,v||.05,o,{lp:4200,lpTo:1200});},
  wood(t,o){osc(t,'sine',1550,.05,.13,o);osc(t,'sine',2300,.03,.06,o);},
  riser(t,o,d){const s=ac.createBufferSource(),fl=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;s.loop=true;fl.type='bandpass';fl.Q.value=4;fl.frequency.setValueAtTime(400,t);fl.frequency.exponentialRampToValueAtTime(6000,t+d);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.25,t+d);g.gain.exponentialRampToValueAtTime(.0001,t+d+.05);s.connect(fl);fl.connect(g);g.connect(o);s.start(t);s.stop(t+d+.1);}
};
const mf=m=>440*Math.pow(2,(m-69)/12);
const ch=(r,c)=>({r:mf(r),c:c.map(mf)});
// menu loop: bright I–V–vi–IV in C
const MENU_SONG={prog:[ch(36,[60,64,67]),ch(31,[59,62,67]),ch(33,[57,60,64]),ch(29,[57,60,65])]};
// one song per dish
const SONGS={
  jy:{name:'불맛 펑크',prog:[ch(45,[57,60,64]),ch(41,[57,60,65]),ch(43,[59,62,67]),ch(40,[55,59,64])],
      scale:[69,72,74,76,79,81],riff:[0,-1,2,1,3,-1,2,4,5,4,3,-1,2,1,0,-1]},
  dj:{name:'보글보글 하우스',prog:[ch(41,[65,69,72,76]),ch(40,[64,67,71,74]),ch(38,[62,65,69,72]),ch(36,[60,64,67,71])],
      scale:[72,74,76,79,81,84],riff:[0,2,4,2,5,4,2,1,0,2,3,4,5,3,2,1]},
  gd:{name:'지글지글 뎀보',prog:[ch(38,[62,66,69]),ch(35,[59,62,66]),ch(43,[59,62,67]),ch(45,[61,64,69])],
      scale:[74,76,78,81,83,86],riff:[0,-1,2,-1,4,3,-1,2,1,-1,3,-1,5,4,2,-1]}
};
const M={timer:null,out:null,style:'menu',bpm:110,t0:0,step:0,cues:[],ci:0,fever:false,song:null,id:null};
function musicPlay(style,bpm,t0,cues,id){
  if(!ac)return;
  if(M.timer&&M.out&&M.style===style&&M.bpm===bpm&&(M.id||null)===(id||null)&&style==='menu')return;       // same menu track already playing: never restart it
  musicStop(false);
  const out=ac.createGain();out.gain.value=style==='menu'?.55:.8;out.connect(bgmBus||master);
  Object.assign(M,{style,bpm,t0,out,cues:(cues||[]).slice().sort((a,b)=>a-b),ci:0,fever:false,gogo:false,id:id||null,song:(id&&SONGS[id])||MENU_SONG});
  const sp=60/bpm/4;M.step=Math.max(-16,Math.ceil((now()+.03-t0)/sp));
  M.timer=startTicker(musicTick,25);M.stopTick=()=>stopTicker(M.timer);musicTick();
}
function musicStop(quick){if(M.timer){M.stopTick&&M.stopTick();M.timer=null;}if(M.out&&ac){const o=M.out;try{o.gain.setTargetAtTime(.0001,an(),quick?.02:.12)}catch(e){}setTimeout(()=>{try{o.disconnect()}catch(e){}},1200);M.out=null;}}
/* duck the background music for a moment so UI hits cut through (perceived loudness) */
function bgmDuck(depth,ms){if(!ac||!M.out)return;const g=M.out.gain,t=an(),base=M.style==='menu'?.55:.8;try{g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(base*(depth||.3),t+.015);g.linearRampToValueAtTime(base,t+(ms||500)/1000);}catch(e){}}
/* A Web Worker keeps ticking at full speed even when the tab is in the background or busy (setInterval gets throttled to 1 s there, which cut the music). Look-ahead is 0.9 s to ride out hiccups. */
let _wk=null;const _tk=new Map();let _tid=0;
function startTicker(fn,ms){const id=++_tid;try{if(!_wk){_wk=new Worker(URL.createObjectURL(new Blob(["const t=new Map();onmessage=e=>{const d=e.data;if(d.s){t.set(d.id,setInterval(()=>postMessage(d.id),d.ms));}else{clearInterval(t.get(d.id));t.delete(d.id);}}"],{type:'text/javascript'})));_wk.onmessage=e=>{const f=_tk.get(e.data);f&&f();};}
  _tk.set(id,fn);_wk.postMessage({s:1,id,ms});}catch(e){_tk.set(id,null);_tk.set('iv'+id,setInterval(fn,ms));}return id;}
function stopTicker(id){_tk.delete(id);if(_wk)_wk.postMessage({s:0,id});const iv=_tk.get('iv'+id);if(iv){clearInterval(iv);_tk.delete('iv'+id);}}
function musicTick(){
  if(!M.out)return;const sp=60/M.bpm/4,off=an()-now(),lim=now()+.9;
  for(;;){const gt=M.t0+M.step*sp;if(gt>lim)break;if(gt>=now()-.03)playStep(M.step,gt+off,sp);M.step++;}
  while(M.ci<M.cues.length&&M.cues[M.ci]<=lim){const c=M.cues[M.ci];if(c>=now()-.03)DR.wood(c+off,M.out);M.ci++;}
}
// extra voices
DR.brass=(t,o,fs,v)=>fs.forEach(f=>{osc(t,'sawtooth',f,.16,v,o,{lp:600,lpTo:4000,q:3,a:.01});osc(t,'square',f*1.003,.16,v*.5,o,{lp:2500});});
DR.ep=(t,o,fs,d,v)=>fs.forEach(f=>{osc(t,'sine',f,d,v,o,{a:.005});osc(t,'triangle',f*2,d*.4,v*.35,o);});
DR.bubble=(t,o)=>osc(t,'sine',700+Math.random()*500,.09,.09,o,{to:220,slide:.08});
DR.marimba=(t,o,f,v)=>{osc(t,'sine',f,.22,v,o,{a:.002});osc(t,'sine',f*4,.05,v*.4,o,{a:.001});};
DR.shaker=(t,o,v)=>nz(t,.05,v,o,'bandpass',6500,1.5);
DR.sizzle=(t,o)=>nz(t,.12,.035,o,'highpass',9000);
DR.slap=(t,o,f,d)=>{osc(t,'sawtooth',f,d,.34,o,{lp:2600,lpTo:300,q:8});osc(t,'sine',f/2,d,.26,o);};
DR.sub=(t,o,f,d)=>{osc(t,'sine',f,d,.45,o,{a:.01});osc(t,'triangle',f*2,d*.5,.08,o);};
function playStep(s,t,sp){
  const o=M.out;
  if(s<0){if(s%4===0){osc(t,'square',s===-4?1568:1046.5,.07,.12,o,{lp:5000});if(s===-4)DR.riser(t-sp*12,o,sp*12);}return;}
  const i=s%16,bar=Math.floor(s/16),S=M.song,c=S.prog[bar%4],phrase=bar%4,vic=M.style==='victory';
  if(M.style==='menu'){
    if(i===0||i===10)DR.kick(t,o);
    if(i===4||i===12)DR.clap(t,o);
    if(i%2===0)DR.hat(t,o,i%4===2?.08:.04);
    if(i===0)DR.pad(t,o,c.c,sp*15);
    if(i%4===0)DR.bass(t,o,c.r*2,sp*2.5);
    if(i%2===1&&bar%2===1)DR.pluck(t,o,c.c[[0,1,2,1,2,0,1,2][(i>>1)%8]]*2,.035);
    return;
  }
  const leadOn=M.fever||M.gogo||(!vic&&bar%2===1);
  if(M.gogo&&i===0)DR.crash(t,o);if(M.gogo&&i%2===1)DR.hat(t,o,.07);
  const riffNote=S.riff[i]>=0?mf(S.scale[S.riff[i]]):0;
  if(M.id==='jy'){            // 제육볶음 — syncopated funk, brass hits, slap bass
    if([0,3,6,10].includes(i)||(i===8&&bar%2))DR.kick(t,o);
    if(i===4||i===12){DR.snare(t,o);DR.clap(t,o);}
    if(i===7||i===15)nz(t,.06,.12,o,'bandpass',2000,1);
    if(phrase===3&&i>=12)DR.snare(t,o);
    if(i===14)DR.ohat(t,o);else DR.hat(t,o,i%4===2?.11:.05);
    if(i===0&&phrase===0)DR.crash(t,o);
    if([0,3,6,8,10,11,14].includes(i))DR.slap(t,o,[0,8,11].includes(i)?c.r:c.r*2,sp*1.2);
    if(i===2||i===10||(i===13&&bar%2))DR.brass(t,o,c.c,vic?.05:.045);
    if(leadOn&&riffNote)osc(t,'square',riffNote,.12,M.fever?.055:.035,o,{lp:3800,lpTo:1500});
  } else if(M.id==='gd'){     // 고등어구이 — dembow, marimba, grill sizzle
    if(i%4===0)DR.kick(t,o);
    if([3,6,11,14].includes(i)){DR.snare(t,o);}
    if(i%2===0)DR.shaker(t,o,i%4===2?.12:.06);
    if(i%2===1)DR.sizzle(t,o);
    if(i===0&&phrase===0)DR.crash(t,o);
    if(i===0||i===8)DR.sub(t,o,c.r*2,sp*7);
    if(i===3||i===6||i===11||i===14)DR.ep(t,o,c.c,sp*1.2,.04);
    if(riffNote&&(leadOn||i%4===0))DR.marimba(t,o,riffNote,leadOn?(M.fever?.13:.09):.05);
  } else {                    // 된장찌개 — warm house, e-piano, bubbles
    if(i%4===0)DR.kick(t,o);
    if(i===4||i===12)DR.clap(t,o);
    if(phrase===3&&i>=12)DR.snare(t,o);
    if(i%4===2)DR.ohat(t,o);else DR.hat(t,o,i%2?.05:.09);
    if(i===0&&phrase===0)DR.crash(t,o);
    if(i%4===2)DR.bass(t,o,c.r*2,sp*1.6);else if(i%8===0)DR.bass(t,o,c.r,sp*1.2);
    if(i%4===2||i===7)DR.ep(t,o,c.c,sp*1.5,vic?.05:.04);
    if(Math.random()<.22)DR.bubble(t,o);
    if(leadOn&&riffNote&&i%2===0)DR.pluck(t,o,riffNote,M.fever?.06:.035);
  }
}
let KO_VOICE=null;
function pickVoice(){try{const v=speechSynthesis.getVoices();KO_VOICE=v.find(x=>/^en/i.test(x.lang)&&/google us english|samantha|aria|jenny|zira|female/i.test(x.name))||v.find(x=>/^en-US/i.test(x.lang))||v.find(x=>/^en/i.test(x.lang))||null;}catch(e){}}
try{pickVoice();speechSynthesis.onvoiceschanged=pickVoice;}catch(e){}
const VO={};
function loadVO(){if(!ac||VO._l)return;VO._l=1;['three','two','one','go','combo','nicecombo','keepgoing','c10','c20','c30','fever','complete','rankS','rankA','rankB','rankC','win1','win2','draw'].forEach(k=>fetch('sfx/'+k+'.mp3').then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b)).then(buf=>VO[k]=buf).catch(()=>{}));}
let lastVO=null;function playVO(k){if(!ac||!VO[k])return false;try{lastVO&&lastVO.stop()}catch(e){}const s=ac.createBufferSource(),g=ac.createGain();g.gain.value=1.4;s.buffer=VO[k];s.connect(g);g.connect(master);s.start();lastVO=s;return true;}
function voice(text,pitch){
  try{if(!('speechSynthesis' in window))return;speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);u.lang='en-US';if(KO_VOICE)u.voice=KO_VOICE;u.rate=1.1;u.pitch=pitch||1.35;u.volume=1;speechSynthesis.speak(u);}catch(e){}
}
const sfx={
  tok(soft){if(!ac)return;const t=an();osc(t,'triangle',1900,.07,soft?.08:.22,master,{to:1300});nz(t,.04,soft?.06:.18,master,'bandpass',4200,3);osc(t,'sine',950,.05,soft?.04:.12,master);},
  pop(){if(!ac)return;const t=an();nz(t,.25,.5,master,'lowpass',2500);osc(t,'sine',900,.3,.3,master,{to:120});[1047,1319,1568,2093].forEach((f,i)=>osc(t+.08+i*.05,'square',f,.12,.06,master,{lp:5000}));},
  rollhit(){if(!ac)return;const t=an();nz(t,.04,.3,master,'highpass',3000);osc(t,'triangle',1400,.04,.12,master,{to:900});},
  combo(n,big){if(!ac)return;const t=an(),base=big?784:659,up=Math.min(6,Math.floor(n/10))*2;
    const notes=big?[0,4,7,12,16]:[0,7,12];notes.forEach((d,i)=>osc(t+i*.045,'square',base*Math.pow(2,(d+up)/12),.13,.075,master,{lp:5200}));
    osc(t,'sawtooth',220,.35,.06,master,{to:1760,slide:.25,lp:3000});nz(t+.02,big?.6:.3,.1,master,'highpass',6000);
    if(big)[1568,2093].forEach((f,i)=>osc(t+.25+i*.06,'sine',f*Math.pow(2,up/12),.3,.1,master));},
  knife(){if(!ac)return;const t=an();nz(t,.06,.5,master,'highpass',2500);osc(t,'triangle',1200,.06,.18,master,{to:500});},
  swing(){if(!ac)return;nz(an(),.06,.12,master,'bandpass',3000,2);},
  perfect(){if(!ac)return;const t=an();[1568,2093,2637].forEach((f,i)=>osc(t+i*.04,'sine',f,.18,.12,master));},
  plop(){if(!ac)return;const t=an();osc(t,'sine',600,.2,.4,master,{to:150});nz(t+.04,.3,.15,master,'bandpass',1500,1);},
  grab(){if(!ac)return;osc(an(),'triangle',700,.08,.14,master,{to:1000});},
  miss(){if(!ac)return;osc(an(),'sawtooth',180,.22,.08,master,{to:90,lp:900});},
  move(){if(!ac)return;const t=an();osc(t,'square',1568,.04,.07,master,{lp:5000});osc(t+.025,'triangle',2349,.06,.06,master);nz(t,.02,.1,master,'highpass',6500);},
  go(){if(!ac)return;const t=an();[523,659,784,1047].forEach((f,i)=>osc(t+i*.07,'square',f,.16,.08,master,{lp:4000}));},
  fanfare(){if(!ac)return;const t=an();[[523,659,784],[587,740,880],[659,831,988],[784,988,1175,1568]].forEach((c,i)=>c.forEach(f=>osc(t+i*.14,'sawtooth',f,i===3?.9:.14,.045,master,{lp:3500})));DR.crash(t+.42,master);},
  milestone(){if(!ac)return;const t=an();[784,988,1175,1568].forEach((f,i)=>osc(t+i*.05,'square',f,.12,.07,master,{lp:5000}));}
};

/* ================= new sounds for the Joy-Con / DIOS flow (same synthesis approach) ================= */
function _loop(build){ // returns {stop()} ; build(out) creates sources routed into `out`
  if(!ac)return {stop(){}};
  const out=ac.createGain();out.gain.value=.0001;out.connect(master);out.gain.setTargetAtTime(1,an(),.08);
  const stops=build(out)||[];
  return {stop(){try{out.gain.setTargetAtTime(.0001,an(),.12)}catch(e){}setTimeout(()=>{stops.forEach(f=>{try{f()}catch(e){}});try{out.disconnect()}catch(e){}},500);}};
}
Object.assign(sfx,{
  /* per-option cursor sound: heavy tom + bass thump, pitch climbs with the option index (pentatonic) */
  /* "ddo-ro-rong~": quick rising run of bell/marimba notes (major pentatonic), several voices stacked, ringing tail.  Option index shifts the key. */
  sel(i){if(!ac)return;const t=an(),f=Math.pow(2,[0,2,4,7,9,12][((i|0)%6+6)%6]/12);bgmDuck(.4,420);
    [0,4,7,12,16].forEach((s,k)=>{const fr=659*f*Math.pow(2,s/12),tt=t+k*.045;
      osc(tt,'triangle',fr,.34,.34,hitBus,{a:.004});osc(tt,'sine',fr*2,.28,.2,hitBus,{a:.003});osc(tt,'sine',fr*3.01,.14,.08,hitBus);});
    osc(t,'sine',110*f,.22,.4,hitBus,{to:70*f});},
  /* single punchy "ta" for moving the cursor over characters (no arpeggio) */
  selHit(i){if(!ac)return;const t=an(),f=Math.pow(2,[0,2,4,7,9,12][((i|0)%6+6)%6]/12);bgmDuck(.45,260);
    osc(t,'sawtooth',330*f,.13,.4,master,{lp:3800});osc(t,'square',331*f,.1,.25,master,{lp:2600});osc(t,'triangle',660*f,.16,.3,master);nz(t,.05,.35,master,'bandpass',3200,1.3);DR.kick(t,master);},
  /* browsing characters: that character's own short 3-note motif (same notes as its confirm sound, played quick and light) */
  charSel(i){if(!ac)return;const t=an(),k=((i|0)%5+5)%5;bgmDuck(.35,320);
    const M=[[7,12,16],[4,9,14],[7,10,15],[-5,0,7],[12,9,14]][k];
    M.forEach((s,n)=>{const fr=523.25*Math.pow(2,s/12),tt=t+n*.075,last=n===2,len=last?.45:.16,v=last?.42:.34;
      osc(tt,'triangle',fr,len,v,master,{a:.004});osc(tt,'sine',fr*2,len*.7,v*.3,master,{a:.003});});
    DR.kick(t,master);},
  /* character confirm: a short, singable 3-note motif per character (not a scale run), the last note rings out with a soft chord */
  charPick(i){if(!ac)return;const t=an(),k=((i|0)%5+5)%5;bgmDuck(.22,900);
    const M=[[7,12,16],[4,9,14],[7,10,15],[-5,0,7],[12,9,14]][k], T=[[0,.11,.24],[0,.09,.2],[0,.14,.3],[0,.15,.32],[0,.08,.19]][k];
    M.forEach((s,n)=>{const fr=523.25*Math.pow(2,s/12),tt=t+T[n],last=n===2,len=last?1.0:.3,v=last?.5:.4;
      osc(tt,'triangle',fr,len,v,master,{a:.006});osc(tt,'sine',fr*2,len*.8,v*.35,master,{a:.004});osc(tt,'square',fr,len*.4,v*.1,master,{lp:3200});});
    const tl=t+T[2];[0,7].forEach(x=>{const fr=523.25*Math.pow(2,(M[2]-12+x)/12);osc(tl,'sine',fr,1.1,.16,master,{a:.01});});
    DR.kick(t,master);nz(tl,.05,.25,master,'bandpass',3600,1.2);},
  pickBig(i){if(!ac)return;const t=an(),f=Math.pow(2,[0,2,4,7,9,12][((i|0)%6+6)%6]/12);bgmDuck(.22,1100);
    const run=[0,4,7,12,16,19,24,28];                       // long sparkling run up two octaves
    run.forEach((s,k)=>{const fr=523*f*Math.pow(2,s/12),tt=t+k*.052,v=.3+k*.018;
      osc(tt,'triangle',fr,.5,v,hitBus,{a:.004});osc(tt,'sine',fr*2,.42,v*.55,hitBus,{a:.003});osc(tt,'sine',fr*3.01,.2,v*.22,hitBus);osc(tt,'square',fr,.12,v*.18,hitBus,{lp:4800});});
    const tc=t+run.length*.052;                              // landing chord with a long shimmering tail
    [0,4,7,12].forEach(s=>{const fr=1047*f*Math.pow(2,s/12);osc(tc,'triangle',fr,1.1,.26,hitBus,{a:.004});osc(tc,'sine',fr*2,.9,.12,hitBus);});
    nz(tc,.5,.1,hitBus,'highpass',8000);osc(t,'sine',100*f,.35,.8,boomBus,{to:44*f});DR.kick(t,hitBus);},   // soft kick under the run so it still feels like a hit
  /* confirm = rhythm-game "hit": kick + snare-ish clap + bright rising chord with a sparkle tail */
  ok(){if(!ac)return;const t=an();DR.kick(t,master);nz(t,.07,.28,master,'bandpass',2600,1.2);
    [784,988,1319].forEach((f,i)=>osc(t+.03+i*.035,'square',f,.16,.085,master,{lp:5200}));osc(t+.03,'sawtooth',392,.2,.07,master,{to:784,lp:2600});
    osc(t+.13,'triangle',2637,.28,.1,master);nz(t+.12,.18,.09,master,'highpass',7000);},
  back(){if(!ac)return;const t=an();nz(t,.05,.16,master,'bandpass',1800,1);osc(t,'square',740,.07,.08,master,{to:370,lp:3500});osc(t+.06,'square',370,.1,.07,master,{lp:3000});},
  connect(){if(!ac)return;const t=an();[659,880,1319].forEach((f,i)=>osc(t+i*.07,'triangle',f,.22,.14,master));nz(t,.05,.08,master,'highpass',7000);},
  ding(){if(!ac)return;const t=an();osc(t,'sine',1568,.5,.16,master);osc(t,'sine',2349,.4,.08,master);},
  knock(){if(!ac)return;const t=an();osc(t,'sine',230,.13,.6,master,{to:80});nz(t,.06,.3,master,'lowpass',1100);osc(t,'triangle',900,.03,.12,master);},
  nockOn(){if(!ac)return;const t=an();[784,988,1175,1568].forEach((f,i)=>osc(t+i*.06,'sine',f,.3,.12,master));nz(t,.4,.04,master,'highpass',6500);},
  gasket(){if(!ac)return;const t=an();nz(t,.4,.22,master,'bandpass',420,1.1);osc(t,'sine',95,.25,.35,master,{to:60});nz(t+.12,.25,.12,master,'highpass',3500);},
  fridgeClose(){if(!ac)return;const t=an();osc(t,'sine',120,.25,.8,master,{to:48});nz(t,.12,.4,master,'lowpass',700);nz(t+.14,.04,.2,master,'bandpass',2600,3);},
  pick(){if(!ac)return;const t=an();osc(t,'sine',480,.09,.28,master,{to:1100});},
  check(){if(!ac)return;const t=an();osc(t,'sine',1568,.18,.14,master);osc(t+.05,'sine',2093,.22,.1,master);},
  nope(){if(!ac)return;const t=an();osc(t,'sawtooth',220,.18,.07,master,{to:150,lp:900});},
  dial(){if(!ac)return;const t=an();osc(t,'square',2300,.018,.09,master,{lp:6000});nz(t,.012,.12,master,'highpass',5000);},
  beep2(){if(!ac)return;const t=an();[0,.13].forEach(d=>osc(t+d,'sine',2093,.09,.22,master));},   // induction "띠띠"
  sarak(v){if(!ac)return;const t=an();nz(t,.09,.1*(v||1),master,'highpass',5500);nz(t+.03,.08,.06*(v||1),master,'bandpass',3500,1);},
  scanSweep(d){if(!ac)return;const t=an();osc(t,'sine',300,d,.12,master,{to:1900,slide:d});osc(t,'triangle',600,d,.05,master,{to:3800,slide:d});},
  blip(f){if(!ac)return;const t=an();osc(t,'square',f||1400,.05,.06,master,{lp:5000});},
  drumroll(d){if(!ac)return;const t=an();let x=0,gap=.11;while(x<d){DR.snare(t+x,master);x+=gap;gap=Math.max(.035,gap*.93);}},
  tang(){if(!ac)return;const t=an();[1568,2349,3136].forEach((f,i)=>osc(t,'triangle',f,.9-i*.2,.12/(i+1),master));nz(t,.25,.2,master,'highpass',5000);},
  pa(){if(!ac)return;const t=an();nz(t,.5,.3,master,'bandpass',2200,.7);[1047,1319,1568,2093,2637].forEach((f,i)=>osc(t+i*.03,'square',f,.18,.05,master,{lp:5000}));},
  bang3(){if(!ac)return;const t=an();[0,.16,.32].forEach(d=>{DR.kick(t+d,master);DR.crash(t+d,master);});},
  slash(){if(!ac)return;const t=an();nz(t,.26,.2,master,'bandpass',900,.8);osc(t,'sawtooth',180,.2,.12,master,{to:1500,slide:.2,lp:3500});nz(t+.12,.14,.16,master,'highpass',4500);DR.kick(t+.16,master);},   // diagonal band swoosh + thud
  popText(){if(!ac)return;const t=an();osc(t,'square',523,.09,.08,master,{lp:4500});osc(t+.07,'square',784,.09,.08,master,{lp:4500});osc(t+.14,'square',1047,.2,.1,master,{lp:5000});osc(t+.14,'triangle',2093,.3,.06,master);nz(t+.14,.18,.1,master,'highpass',6000);},   // game-style "ta-ta-TA!" stinger
  ufo(d){if(!ac)return;const t=an();d=d||1.7;const o=ac.createOscillator(),l=ac.createOscillator(),lg=ac.createGain(),g=ac.createGain();o.type='triangle';o.frequency.setValueAtTime(180,t);o.frequency.exponentialRampToValueAtTime(760,t+d*.8);o.frequency.exponentialRampToValueAtTime(420,t+d);
    l.frequency.value=17;lg.gain.value=60;l.connect(lg);lg.connect(o.frequency);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.16,t+d*.35);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(master);o.start(t);l.start(t);o.stop(t+d+.05);l.stop(t+d+.05);
    nz(t,d*.9,.1,master,'bandpass',1600,.7);},   // hoo-ro-ro-ro: wobbling swoop of a flying saucer
  land(){if(!ac)return;const t=an();DR.kick(t,master);osc(t,'square',1320,.5,.07,master,{to:880,lp:6000});osc(t+.02,'triangle',2640,.4,.05,master);nz(t,.12,.25,master,'bandpass',2400,2);osc(t+.16,'sine',160,.18,.3,master,{to:70});},   // thud + metal clang + small bounce
  grab(){if(!ac)return;const t=an();osc(t,'square',900,.05,.06,master,{to:1500,lp:5000});osc(t+.06,'square',1500,.05,.06,master,{to:1000,lp:5000});},
  lift(){if(!ac)return;const t=an();osc(t,'sine',350,.22,.3,master,{to:1300});nz(t,.22,.08,master,'highpass',3000);},   // "ppyong!"
  ovenOn(){return _loop(o=>{const a=ac.createOscillator(),b=ac.createOscillator(),f=ac.createBiquadFilter(),g=ac.createGain();a.type='sawtooth';b.type='sawtooth';a.frequency.value=58;b.frequency.value=58.7;f.type='lowpass';f.frequency.value=260;g.gain.value=.18;
    a.connect(f);b.connect(f);f.connect(g);g.connect(o);a.start();b.start();return [()=>a.stop(),()=>b.stop()];});},
  boil(){let id=setInterval(()=>{if(!ac)return;const t=an();DR.bubble(t,master);if(Math.random()<.4)DR.bubble(t+.05,master);nz(t,.09,.04,master,'bandpass',900,.8);},120);return {stop(){clearInterval(id);}};},
  sizzle(){return _loop(o=>{const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=noiseBuf;s.loop=true;f.type='highpass';f.frequency.value=6500;g.gain.value=.05;s.connect(f);f.connect(g);g.connect(o);s.start();return [()=>s.stop()];});},
});
// short helpers so scenes can fire sounds before the audio context exists
/* Loudness equalisation: every one-shot effect was measured offline (RMS of its first 0.6 s) and is trimmed to the same level (target RMS 0.16).
   Done per call by routing the sound through a temporary gain node, so sfx[...] themselves stay untouched. */
const SFXTRIM={"selHit": 1.1, "charSel": 1.1, "charPick": 1.0, "tok": 9.09, "pop": 3.52, "rollhit": 9.58, "combo": 5.76, "knife": 5.61, "swing": 14, "perfect": 6.56, "plop": 3.78, "grab": 12.5, "miss": 12.31, "move": 12.4, "go": 7.08, "fanfare": 4.04, "milestone": 8.51, "sel": 0.37, "pickBig": 0.13, "ok": 1.27, "back": 10.6, "connect": 6.3, "ding": 5.02, "knock": 3.27, "nockOn": 4.66, "gasket": 3.77, "fridgeClose": 1.84, "pick": 7.11, "check": 7.37, "nope": 12.9, "dial": 13.01, "beep2": 6.43, "sarak": 12.5, "scanSweep": 4.85, "blip": 13.22, "drumroll": 2.91, "tang": 4.72, "pa": 6.32, "bang3": 0.73, "slash": 1.3, "popText": 6.9, "ufo": 4.36, "land": 1.25, "lift": 4.57};
const SFX_HIT={sel:1,pickBig:1};                      // these two write to the loud saturated buses
const SFX_GAIN=1.0;                                   // global SFX level (raise / lower everything at once)
function sfxSafe(n,...a){try{
  if(!ac)initAudio();const f=sfx[n];if(!f)return;
  const tr=SFXTRIM[n];if(tr==null||!master)return f(...a);
  const pm=master,ph=hitBus,pb=boomBus,g=ac.createGain();g.gain.value=tr*SFX_GAIN;g.connect(pm);master=g;
  try{if(SFX_HIT[n]){const h=ac.createGain();h.gain.value=4;h.connect(g);const sh=ac.createWaveShaper(),cv=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/512-1;cv[i]=Math.tanh(x*3.2)*.9;}sh.curve=cv;const bb=ac.createGain();bb.connect(sh);sh.connect(h);hitBus=h;boomBus=bb;}
    return f(...a);}finally{master=pm;hitBus=ph;boomBus=pb;}
}catch(e){}}
