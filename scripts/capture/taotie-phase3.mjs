/** xa34: real-clock game capture, local Chrome profile, recorded canvas + actual Web Audio mix. */
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createCapture, run, sleep, key } from "./lib/capture-core.mjs";
const root = new URL("../..", import.meta.url).pathname;
const review = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = join(review, "owner-review/2026-12-01/tu-tien/taotie-phase3");
const working = join(review, "captures/tu-tien/taotie-phase3");
const exceptions = [], networkErrors = [];
const cap = createCapture({ root, reviewRoot: review, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions, networkErrors });
const { evaluate, send } = cap;
const audioCapture = `(() => {
  window.__xaAudio = []; const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    const result = connect.apply(this,args);
    if (args[0] instanceof AudioDestinationNode) { const d=this.context.createMediaStreamDestination(); connect.call(this,d); window.__xaAudio.push(d.stream); }
    return result;
  };
})()`;
try {
  await mkdir(out, { recursive: true }); await mkdir(working, { recursive: true });
  await cap.start();
  await send("Page.addScriptToEvaluateOnNewDocument", { source: audioCapture });
  await send("Page.navigate", { url: "http://127.0.0.1:3019/?mode=survival&arena=open&debug=1&q=high&seed=1&wpm=35&review=0&speech=0" });
  await cap.waitFor("window.__ic?.ready === true", { timeoutMs: 20000 });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
  await key(send, "Enter");
  await cap.waitFor("window.__ic.state().phase === 'wave' && !window.__ic.state().paused", { timeoutMs: 20000 });
  const summoned = await evaluate("import('/src/content/data/boss-position.ts').then(({XIANGLIU_POSITION:p})=>window.__ic.summonBoss(p.aheadMm/1000, 'taotie'))");
  if (!summoned) throw new Error("Taotie summon refused");
  await sleep(150);
  // Three real escort mechanisms; debug HP drop enters the normal phase-three state machine.
  const fixture = await evaluate(`(async () => {
    const {spawnBeast} = await import('/src/sim/spawn.ts'); const w=window.__ic.world(), l=window.__ic.local();
    const b=w.beasts.list.find(b=>b.alive && b.species==='taotie'); if(!b)throw Error('No Taotie');
    l.autoNext=1000000; l.hp=l.hpMax=10000; w.phase="boss"; w.phaseEndsAt=-1; w.waves.bossStarted=true;
    const dx=l.x-b.x,dz=l.z-b.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len;
    l.x=Math.round(b.x+ux*11*60000);l.z=Math.round(b.z+uz*11*60000);
    l.prevX=l.x;l.prevZ=l.z;
    const kinds=['kiem-thung','loi-phu-tru','phong-an-vong'];
    for(let i=0;i<3;i++)Object.assign(w.mechanisms.slots[i],{mech:kinds[i],level:3,paid:100,paidInBreak:100,nextFire:w.tick});
    b.hp=Math.floor(b.hpMax*32/100);
    for(const foe of w.beasts.list)if(foe.alive&&!foe.boss)foe.hardUntil=w.tick+3000;
    for(const [side,forward] of [[-5,5],[5,6],[-7,-4],[7,-3]]){const f=spawnBeast(w,'phong-lang','A',{wave:0,x:Math.round(l.x+(uz*side+ux*forward)*60000),z:Math.round(l.z+(-ux*side+uz*forward)*60000)});f.hardUntil=w.tick+3000;}
    return {boss:{x:b.x,z:b.z,hp:b.hp,hpMax:b.hpMax},hero:{x:l.x,z:l.z},mechanisms:kinds};
  })()`);
  await send("Input.dispatchMouseEvent", {type:"mouseMoved",x:2,y:420});
  await sleep(2200);
  await send("Input.dispatchMouseEvent", {type:"mouseMoved",x:960,y:420});
  await cap.waitFor("window.__ic.world().boss.phase === 3", {timeoutMs:20000});
  // Isolate the new action: ordinary Taotie moves are already covered by xa32.
  await evaluate("window.__xaHoldOrdinary=setInterval(()=>{const w=window.__ic.world();const b=w.beasts.list.find(b=>b.alive&&b.species==='taotie');if(b)b.attackAt=1000000;},4)");
  await cap.waitFor("window.__ic.world().boss.taotie.nextDevour - window.__ic.world().tick < 100", {timeoutMs:20000});
  await cap.shot(join(working, "initial.jpg"));
  await evaluate(`(() => {
    window.__xaEvidence=[];window.__xaWorld=window.__ic.world();
    const w=window.__xaWorld,emit=w.events.push.bind(w.events);
    w.events.push=(event)=>{if(event.type==='telegraph'&&event.def.startsWith('taotie-'))window.__xaEvidence.push({...event});return emit(event);};
    const stream=document.querySelector('canvas').captureStream(30);
    for(const s of window.__xaAudio)for(const t of s.getAudioTracks())stream.addTrack(t);
    const chunks=[]; const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')?'video/webm;codecs=vp9,opus':'video/webm';
    const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});
    window.__xaRecord={rec,chunks,done:null};rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.start(250);
    return {mime,audio:stream.getAudioTracks().length};
  })()`);
  await sleep(18500);
  const payload = await evaluate(`new Promise(resolve=>{const s=window.__xaRecord;s.rec.onstop=async()=>{const blob=new Blob(s.chunks,{type:s.rec.mimeType});const b=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<b.length;i+=32768)text+=String.fromCharCode(...b.subarray(i,i+32768));resolve(btoa(text));};s.rec.stop();})`, 30000);
  await writeFile(join(working, "taotie-phase3.webm"), Buffer.from(payload, "base64"));
  const state = await evaluate("({state:window.__ic.state(),events:window.__xaEvidence,taotie:window.__ic.world().boss.taotie,mechanisms:window.__ic.world().mechanisms,frame:window.__ic.frame(),sizes:window.__ic.foeSizes(),foes:window.__ic.world().beasts.list.filter(b=>b.alive).map(b=>({serial:b.serial,species:b.species,x:b.x,z:b.z}))})");
  await writeFile(join(working, "capture.json"), JSON.stringify({ fixture, ...state }, null, 2));
  await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-i", join(working, "taotie-phase3.webm"), "-c:v", "libx264", "-crf", "24", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", join(out, "taotie-phase3.mp4")]);
  await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-i", join(out, "taotie-phase3.mp4"), "-vf", "fps=1,scale=640:-1,tile=4x5", "-frames:v", "1", join(out, "sheet.jpg")]);
  console.log(JSON.stringify({out,state:state.state,exceptions,networkErrors}));
} catch(error) { await cap.shot(join(working, "error.jpg")).catch(()=>{}); console.error(JSON.stringify({exceptions,networkErrors,dom:await evaluate("document.body.innerText.slice(0,1500)").catch(()=>null)})); throw error; } finally { const profile=cap.profile; try { await cap.cleanup(); } catch(error) { if(error.code!=="ENOTEMPTY")throw error; await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:300}); } }
