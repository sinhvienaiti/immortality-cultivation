/** xa40: real-clock game capture, local Chrome profile, recorded canvas + actual Web Audio mix. */
import { mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createCapture, run, sleep, key } from "./lib/capture-core.mjs";
const root = new URL("../..", import.meta.url).pathname;
const review = "/Volumes/SS990TPRO/htdocs/typing-game-review";
const out = join(review, "owner-review/2026-11-30/tu-tien/taotie");
const working = join(review, "captures/tu-tien/taotie-xa40");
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
  await writeFile(join(working, "ABOUT.md"), "purpose: Kiểm ba chiêu Taotie tầm xa xa40, VFX và âm thật.\nmade-by: Codex, 01/12/2026\ndoc: docs/codex-queue/xa40-tt-taotie-ranged.md\ndelete-when: Sau khi chủ dự án duyệt.\n");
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
  // Keep real enemies around the remote target area; no movement or automatic hero casts.
  const fixture = await evaluate(`(async () => {
    const {spawnBeast} = await import('/src/sim/spawn.ts'); const w=window.__ic.world(), l=window.__ic.local();
    const b=w.beasts.list.find(b=>b.alive && b.species==='taotie'); if(!b)throw Error('No Taotie');
    l.autoNext=1000000; l.hp=l.hpMax=10000;
    for(const foe of w.beasts.list) if(foe.alive && !foe.boss)foe.hardUntil=w.tick+10000;
    const targets=[[-6,0],[6,0],[-4,-3.5],[4,-3.5],[-2,1],[0,-1],[1,3],[8.5,0]];
    const foes=targets.map(([x,z])=>{const f=spawnBeast(w,'phong-lang','A',{wave:0,x:l.x+Math.round(x*60000),z:l.z+Math.round(z*60000)}); f.hardUntil=w.tick+10000; f.hp=f.hpMax=1000; return {serial:f.serial,x:f.x,z:f.z};});
    window.__xaHoldFoes=setInterval(()=>{for(const f of w.beasts.list)if(f.alive&&!f.boss){f.hardUntil=w.tick+10000;f.attackAt=1000000;}},50);
    b.attackAt=w.tick+180;
    return {boss:{x:b.x,z:b.z},hero:{x:l.x,z:l.z},foes};
  })()`);
  // Use the normal edge-pan control to frame the far boss and hero together.
  await send("Input.dispatchMouseEvent", {type:"mouseMoved",x:2,y:420});
  await sleep(1250);
  await send("Input.dispatchMouseEvent", {type:"mouseMoved",x:960,y:420});
  await sleep(200);
  await cap.shot(join(working, "initial.jpg"));
  await evaluate(`(() => {
    window.__xaEvidence=[]; const w=window.__ic.world(),push=w.events.push.bind(w.events);
    w.events.push=(...events)=>{for(const e of events)if(e.type==='telegraph'&&e.def.startsWith('taotie-')&&(e.stage!=='strike'||e.tick%6===0))window.__xaEvidence.push({...e});return push(...events);};
    const stream=document.querySelector('canvas').captureStream(30);
    for(const s of window.__xaAudio)for(const t of s.getAudioTracks())stream.addTrack(t);
    const chunks=[]; const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')?'video/webm;codecs=vp9,opus':'video/webm';
    const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8000000});
    window.__xaRecord={rec,chunks,done:null};rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.start(250);
    return {mime,audio:stream.getAudioTracks().length};
  })()`);
  await sleep(33000);
  await evaluate("clearInterval(window.__xaHoldFoes)");
  const payload = await evaluate(`new Promise(resolve=>{const s=window.__xaRecord;s.rec.onstop=async()=>{const blob=new Blob(s.chunks,{type:s.rec.mimeType});const b=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<b.length;i+=32768)text+=String.fromCharCode(...b.subarray(i,i+32768));resolve(btoa(text));};s.rec.stop();})`, 30000);
  await writeFile(join(working, "taotie-v4.webm"), Buffer.from(payload, "base64"));
  const state = await evaluate("({state:window.__ic.state(),events:window.__xaEvidence,taotie:window.__ic.world().boss.taotie,mechanisms:window.__ic.world().mechanisms,frame:window.__ic.frame(),sizes:window.__ic.foeSizes(),foes:window.__ic.world().beasts.list.filter(b=>b.alive).map(b=>({serial:b.serial,species:b.species,x:b.x,z:b.z}))})");
  await writeFile(join(working, "capture-v4.json"), JSON.stringify({ fixture, ...state }, null, 2));
  await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-i", join(working, "taotie-v4.webm"), "-c:v", "libx264", "-crf", "25", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", join(out, "taotie-v4.mp4")]);
  await run("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-y", "-i", join(out, "taotie-v4.mp4"), "-vf", "fps=1/1.7,scale=640:-1,tile=4x5", "-frames:v", "1", join(out, "sheet-v4.jpg")]);
  console.log(JSON.stringify({out,state:state.state,exceptions,networkErrors}));
} catch(error) { await cap.shot(join(working, "error.jpg")).catch(()=>{}); console.error(JSON.stringify({exceptions,networkErrors,dom:await evaluate("document.body.innerText.slice(0,1500)").catch(()=>null)})); throw error; } finally { const profile=cap.profile; try { await cap.cleanup(); } catch(error) { if(error.code!=="ENOTEMPTY")throw error; await rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:300}); } }
