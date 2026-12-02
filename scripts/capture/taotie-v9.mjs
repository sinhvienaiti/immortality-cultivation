/** v9 (Claude, 01/12): Taotie round 9, bronze mass, molten aftermath, thick beam; real-clock capture of all three skills and phase 3. */
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createCapture, run, sleep, key } from "./lib/capture-core.mjs";
const root = new URL("../..", import.meta.url).pathname;
const review = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = process.env.OUT ?? join(review, "owner-review/2026-12-01/tu-tien/taotie-ingame/v9");
const working = join(review, "captures/tu-tien/taotie-v9");
const quality = process.env.Q ?? "high", video = process.env.VIDEO !== "0";
const exceptions = [], networkErrors = [];
const cap = createCapture({ root, reviewRoot: review, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors });
const { evaluate, send } = cap;
const meter = `(() => {
  performance.setResourceTimingBufferSize(4000);
  window.__xaAudio=[];window.__xaFrames=[];window.__xaLong=[];window.__xaUploads=[];window.__xaShaders=[];window.__xaMeasure=false;
  const connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(...args){const r=connect.apply(this,args);if(args[0] instanceof AudioDestinationNode){const d=this.context.createMediaStreamDestination();connect.call(this,d);window.__xaAudio.push(d.stream);}return r;};
  new PerformanceObserver(list=>{if(window.__xaMeasure)for(const e of list.getEntries())window.__xaLong.push({at:e.startTime,ms:e.duration});}).observe({type:'longtask',buffered:false});
  const raf=requestAnimationFrame.bind(window);let prev=0;
  window.requestAnimationFrame=fn=>raf(t=>{const at=performance.now();fn(t);if(window.__xaMeasure)window.__xaFrames.push({at,cpu:performance.now()-at,gap:prev?t-prev:0});prev=t;});
  const p=WebGL2RenderingContext.prototype;
  for(const name of ['texImage2D','texSubImage2D','compileShader','linkProgram']){const fn=p[name];p[name]=function(...args){const at=performance.now(),r=fn.apply(this,args);if(window.__xaMeasure)(name.includes('Image')?window.__xaUploads:window.__xaShaders).push({name,at,ms:performance.now()-at});return r;};}
})()`;
try {
  await mkdir(out,{recursive:true});await mkdir(working,{recursive:true});
  await writeFile(join(working,"ABOUT.md"),"purpose: Taotie v9 — ảnh làm việc vòng 9 (sửa lỗi giám khảo trên v8).\nmade-by: Claude, 01/12/2026\ndoc: owner-review/2026-12-01/tu-tien/taotie-ingame/v9/ABOUT.md\ndelete-when: Sau khi chủ dự án duyệt v9.\n");
  await cap.start();
  await send("Page.addScriptToEvaluateOnNewDocument",{source:meter});
  await send("Page.navigate",{url:`http://127.0.0.1:3019/?mode=survival&arena=open&debug=1&q=${quality}&seed=1&wpm=35&review=0&speech=0`});
  for(let i=0;i<180;i++){if(await evaluate("window.__ic?.ready === true"))break;if(i===179)throw Error('Battle preload timed out');await sleep(500);}
  console.log('Battle preload ready',quality);
  await send("Input.dispatchMouseEvent",{type:"mousePressed",x:960,y:540,button:"left",clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:960,y:540,button:"left",clickCount:1});await key(send,"Enter");
  await cap.waitFor("window.__ic.state().phase === 'wave' && !window.__ic.state().paused",{timeoutMs:20000});
  await evaluate(`(async()=>{
    const {BossAnimator}=await import('/src/view/boss-model.ts');window.__xaPoses=[];window.__xaReleases=[];window.__xaHits=[];
    const update=BossAnimator.prototype.update;let last=0;
    BossAnimator.prototype.update=function(dt){update.call(this,dt);if(performance.now()-last>90){last=performance.now();window.__xaPoses.push({at:last,clip:this.clipName,time:this.clipTime,hold:this.waitingForStrike});}};
    const release=BossAnimator.prototype.release;
    BossAnimator.prototype.release=function(def){release.call(this,def);window.__xaReleases.push({tick:window.__ic.world().tick,def,clip:this.clipName,time:this.clipTime});};
    const hit=BossAnimator.prototype.hit;BossAnimator.prototype.hit=function(){window.__xaHits.push({tick:window.__ic.world().tick});hit.call(this);};
  })()`);
  await sleep(1200);
  const summoned=await evaluate(`(async()=>{const {XIANGLIU_POSITION:p}=await import('/src/content/data/boss-position.ts');window.__xaMeasure=true;window.__xaSummonAt=performance.now();const at=performance.now();const ok=window.__ic.summonBoss(p.aheadMm/1000,'taotie');return {ok,commandMs:performance.now()-at,stageBoss:window.__ic.world().stage.boss};})()`);
  if(!summoned.ok)throw Error('Taotie summon refused');await sleep(1200);
  const perf=await evaluate(`(()=>{window.__xaMeasure=false;const fs=window.__xaFrames,at=window.__xaSummonAt;return {summonAt:at,frames:fs,longTasks:window.__xaLong,uploads:window.__xaUploads,shaders:window.__xaShaders,maxCpuMs:Math.max(0,...fs.map(f=>f.cpu)),maxGapMs:Math.max(0,...fs.map(f=>f.gap)),resources:performance.getEntriesByType('resource').filter(e=>e.name.includes('taotie-a')).map(e=>({url:e.name,start:e.startTime,duration:e.duration,bytes:e.transferSize}))};})()`);
  await writeFile(join(out,`perf-v9-${quality}.json`),JSON.stringify({quality,summoned,...perf},null,2));
  if(perf.maxCpuMs>100 || perf.maxGapMs>100)throw Error('Summon frame exceeded 100 ms');
  console.log('Summon measurement',quality,JSON.stringify({cpu:perf.maxCpuMs,gap:perf.maxGapMs,long:perf.longTasks}));
  if(video){
    const fixture=await evaluate(`(async()=>{
      const {spawnBeast}=await import('/src/sim/spawn.ts');const w=window.__ic.world(),l=window.__ic.local(),b=w.beasts.list.find(b=>b.alive&&b.species==='taotie');
      l.autoNext=1000000;l.hp=l.hpMax=10000;w.phase='boss';w.phaseEndsAt=-1;w.waves.bossStarted=true;
      for(const foe of w.beasts.list)if(foe.alive&&!foe.boss)foe.hardUntil=w.tick+10000;
      for(const [x,z] of [[-6,0],[6,0],[-4,-3.5],[4,-3.5],[-2,1],[0,-1],[1,3],[8.5,0]]){const f=spawnBeast(w,'phong-lang','A',{wave:0,x:l.x+Math.round(x*60000),z:l.z+Math.round(z*60000)});f.hardUntil=w.tick+10000;f.hp=f.hpMax=1000;}
      window.__xaIdleAt=w.tick;
      window.__xaHold=setInterval(()=>{
        const attacking=w.telegraphs.active.some(t=>t.def.startsWith('taotie-'));
        if(attacking)window.__xaIdleAt=w.tick;
        else if(!window.__xaStopMoves && w.tick-window.__xaIdleAt>45)b.attackAt=Math.min(b.attackAt,w.tick+1);
        for(const f of w.beasts.list)if(f.alive&&(!f.boss||window.__xaStopMoves)){if(!f.boss)f.hardUntil=w.tick+10000;f.attackAt=1000000;}},20);
      b.attackAt=w.tick+100;
      window.__xaEvidence=[];const push=w.events.push.bind(w.events);w.events.push=(...es)=>{for(const e of es)if(e.type==='telegraph'&&e.def.startsWith('taotie-')&&(e.stage!=='strike'||e.tick%6===0))window.__xaEvidence.push({...e});return push(...es);};
      return {boss:{x:b.x,z:b.z},hero:{x:l.x,z:l.z}};
    })()`);
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:2,y:420});await sleep(1250);
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:960,y:420});await sleep(200);
    await cap.shot(join(working,"initial.jpg"));
    await evaluate(`(()=>{const stream=document.querySelector('canvas').captureStream(30);for(const s of window.__xaAudio)for(const t of s.getAudioTracks())stream.addTrack(t);const chunks=[],rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9,opus',videoBitsPerSecond:6500000});window.__xaRecord={rec,chunks};rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.start(250);})()`);
    await sleep(3500);await evaluate("window.__ic.damageBoss(10)");
    await sleep(18500);
    await evaluate(`(()=>{const w=window.__ic.world(),l=window.__ic.local(),b=w.beasts.list.find(b=>b.alive&&b.species==='taotie');const dx=l.x-b.x,dz=l.z-b.z,len=Math.hypot(dx,dz);l.x=Math.round(b.x+dx/len*11*60000);l.z=Math.round(b.z+dz/len*11*60000);l.prevX=l.x;l.prevZ=l.z;for(let i=0;i<3;i++)Object.assign(w.mechanisms.slots[i],{mech:['kiem-thung','loi-phu-tru','phong-an-vong'][i],level:3,paid:100,paidInBreak:100,nextFire:w.tick});window.__xaStopMoves=true;window.__ic.damageBoss(Math.ceil(b.hp-b.hpMax*.32));b.attackAt=w.tick+10000;})()`);
    await sleep(4200);
    await evaluate("window.__ic.world().boss.taotie.nextDevour=window.__ic.world().tick+15");
    await sleep(4300);
    const payload=await evaluate(`new Promise(resolve=>{const s=window.__xaRecord;s.rec.onstop=async()=>{const b=new Uint8Array(await new Blob(s.chunks,{type:s.rec.mimeType}).arrayBuffer());let text='';for(let i=0;i<b.length;i+=32768)text+=String.fromCharCode(...b.subarray(i,i+32768));resolve(btoa(text));};s.rec.stop();})`,30000);
    await writeFile(join(working,"taotie-v9.webm"),Buffer.from(payload,"base64"));
    const state=await evaluate("({events:window.__xaEvidence,poses:window.__xaPoses,releases:window.__xaReleases,hits:window.__xaHits,taotie:window.__ic.world().boss.taotie,state:window.__ic.state()})");
    for(const clip of ['Attack_Pull','Attack_Lob','Attack_Beam','Roar'])if(!state.poses.some(p=>p.clip===clip))throw Error('Missing capture clip '+clip);
    for(const def of ['taotie-van-phe','taotie-dong-dien-tran','taotie-phe-hon'])if(state.releases.filter(r=>r.def===def).length<2)throw Error('Capture needs two complete cycles: '+def);
    if(!state.hits.length||!state.taotie?.meals)throw Error('Capture must include a hit overlay and a swallowed mechanism');
    await writeFile(join(out,`capture-v9-${quality}.json`),JSON.stringify({fixture,...state,exceptions,networkErrors},null,2));
    await run("/opt/homebrew/bin/ffmpeg",["-v","error","-y","-i",join(working,"taotie-v9.webm"),"-r","60","-c:v","libx264","-crf","25","-preset","medium","-threads","4","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-movflags","+faststart",join(out,"taotie-v9.mp4")]);
    await run(process.execPath,[join(root,"scripts/capture/taotie-white.mjs"),join(out,"taotie-v9.mp4"),join(out,"white-v9.json")]);
    await run("/opt/homebrew/bin/ffmpeg",["-v","error","-y","-i",join(out,"taotie-v9.mp4"),"-vf","fps=1.2,scale=480:-1,tile=6x6","-frames:v","1",join(out,"sheet-all.jpg")]);
    await evaluate("clearInterval(window.__xaHold)");console.log('Capture saved',out);
  }
  if(exceptions.length || networkErrors.length)throw Error('Capture has runtime/network errors');
  console.log(JSON.stringify({exceptions,networkErrors}));
}catch(error){await cap.shot(join(working,"error.jpg")).catch(()=>{});console.error(JSON.stringify({exceptions,networkErrors,dom:await evaluate("document.body.innerText.slice(0,1500)").catch(()=>null)}));throw error;}
finally{const profile=cap.profile;try{await cap.cleanup();}catch(error){if(error.code!=="ENOTEMPTY")throw error;await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:300});}}
