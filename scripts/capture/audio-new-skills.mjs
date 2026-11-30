#!/usr/bin/env node
// xa23: CDP frames plus the actual recorded-file mixer rendered on OfflineAudioContext.
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createCapture, clockSource, closeProcess, key, run, sleep } from "./lib/capture-core.mjs";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../.."), repo = resolve(root, "../..");
const reviewRoot = resolve(repo, "../typing-game-review"), out = join(reviewRoot, "owner-review/2026-11-30/tu-tien/audio-new-skills");
const work = join(reviewRoot, "captures/tu-tien/audio-new-skills");
const errors = [], networkErrors = [], segments = [], evidence = [];
let capture;
const send = (...args) => capture.send(...args), evaluate = (...args) => capture.evaluate(...args);
let vite, base, frameDir, filming = false, frame = 0, pageFrame = 0, start = 0, current = "";
const offlineSource = `(() => {
  const Native = OfflineAudioContext;
  window.__offline = []; window.__takes = []; window.__events = []; window.__viewCues = [];
  window.AudioContext = function() {
    const ctx = new Native(2, 240 * 48000, 48000); window.__offline.push(ctx);
    Object.defineProperty(ctx, 'state', {get: () => 'running'});
    Object.defineProperty(ctx, 'currentTime', {get: () => performance.now()/1000});
    ctx.resume = () => Promise.resolve(); ctx.close = () => Promise.resolve();
    // Keep the scheduled graph connected until the offline render, including expired mixer voices.
    for (const name of ['createGain','createWaveShaper','createDelay','createBiquadFilter','createConvolver','createBufferSource']) {
      const make = ctx[name].bind(ctx); ctx[name] = (...args) => {
        const node = make(...args); node.disconnect = () => {};
        if(name === 'createBufferSource') { const stop = node.stop.bind(node); node.stop = when => stop(when ?? performance.now()/1000); }
        return node;
      };
    }
    return ctx;
  };
})();`;
async function tick(n = 1) {
  for (let i = 0; i < n; i++) {
    await evaluate(`(()=>{const l=window.__ic?.local?.();if(l)l.hp=l.hpMax;const w=window.__ic?.world?.();if(w&&w.formation)w.formation.heart=w.formation.heartMax;
      const q=w?.events;if(q&&!q.__xa23){q.__xa23=true;const push=q.push.bind(q);q.push=e=>{__events.push({...e,at:performance.now()/1000});return push(e);};}})()`);
    await capture.step(19000); pageFrame++;
    if (filming && pageFrame % 2 === 0) await capture.shot(join(frameDir, `${String(frame++).padStart(6, "0")}.jpg`), { quality: 76, timeoutMs: 19000 });
  }
}
async function until(expression, max = 2400) {
  for (let i = 0; i < max; i++) { const value = await evaluate(expression); if (value) return value; await tick(); }
  await writeFile(join(work,"timeout-state.json"),JSON.stringify(await evaluate("({state:__ic.state(),seats:__ic.world().seats,words:__ic.words(),events:__events,takes:__takes,view:__viewCues})"),null,2));
  throw Error("Timeout: " + expression + "; " + JSON.stringify(await evaluate("__ic.state()")));
}
async function click(expression) {
  const p = await evaluate(`(()=>{const n=${expression};if(!n)throw Error('Missing UI');const r=n.getBoundingClientRect();if(!r.width||!r.height)throw Error('UI has not rendered');return{x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", ...p, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", ...p, button: "left", clickCount: 1 });
}
async function type(text, interval = 3) { for (const letter of text) { await key(send, letter); await tick(interval); } }
async function boot(talisman = false) {
  await send("Page.navigate", { url: `${base}/?debug=1&mode=survival&wpm=35&seed=1${talisman ? "&skills=talisman" : ""}` });
  for (let i = 0; i < 300; i++) { if (await evaluate("!!window.__ic?.ready")) break; await sleep(100); }
  await evaluate(`(async()=>{
    const {RecordedCardAudio}=await import('/src/audio/hooks.ts');const old=RecordedCardAudio.prototype.play;
    RecordedCardAudio.prototype.play=function(card,options){this.onTake=t=>__takes.push({...t,id:card.id,page:performance.now()/1000});return old.call(this,card,options);};
    const {subscribeViewSound}=await import('/src/audio/skill-cues.ts');subscribeViewSound(c=>__viewCues.push({...c,at:performance.now()/1000}));
  })()`);
  await send("Page.bringToFront");
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: 960, y: 540, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 960, y: 540, button: "left", clickCount: 1 });
  await until("__ic.state().phase==='prep'&&!__ic.state().paused");
  await tick(3);
  if (!talisman) { await click("[...document.querySelectorAll('.ic-slot4-choice button')].find(b=>b.textContent.includes('Frost Lance'))"); await until("__ic.world().seats[0].loadout.slot4==='frost-lance'",120); }
  await sleep(5000); await tick(3); await key(send, "Enter");
  await until("__ic.state().phase==='wave'&&!__ic.state().countdown&&!__ic.state().paused");
  await sleep(1500); console.log("boot", talisman, await evaluate("__ic.state().gpu"));
}
async function begin(name) {
  current = name; frame = pageFrame = 0; frameDir = await capture.createFrames(work, `.frames-${name}-`);
  start = await evaluate("performance.now()/1000"); filming = true;
}
async function finish() {
  filming = false; const end = await evaluate("performance.now()/1000");
  const trace = await evaluate("({takes:__takes,events:__events,view:__viewCues,state:__ic.state()})");
  evidence.push({ name: current, start, end, frameCount: frame, ...trace });
  await writeFile(join(work, current + "-events.json"), JSON.stringify(evidence.at(-1), null, 2));
  await evaluate(`(async()=>{if(__offline.length!==1)throw Error('Expected one file mixer');const b=await __offline[0].startRendering();
    const n=Math.min(b.length,Math.ceil(${end}*48000)),a=new Float32Array(n*2),l=b.getChannelData(0),r=b.getChannelData(1);
    for(let i=0;i<n;i++){a[i*2]=l[i];a[i*2+1]=r[i];}window.__pcm=new Uint8Array(a.buffer);return __pcm.length;})()`, 120000);
  const size = await evaluate("__pcm.length"), chunks = [];
  for (let i = 0; i < size; i += 512000) chunks.push(Buffer.from(await evaluate(`(()=>{const b=__pcm.subarray(${i},${Math.min(i+512000,size)});let s='';for(let n=0;n<b.length;n+=8192)s+=String.fromCharCode(...b.subarray(n,n+8192));return btoa(s);})()`), "base64"));
  const raw = join(work, current + ".f32"), movie = join(work, current + ".mp4");
  await writeFile(raw, Buffer.concat(chunks));
  await run("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", join(frameDir, "%06d.jpg"), "-f", "f32le", "-ar", "48000", "-ac", "2", "-ss", String(start), "-i", raw,
    "-t", String(frame / 30), "-vf", "scale=1280:720", "-c:v", "libx264", "-preset", "fast", "-crf", "27", "-maxrate", "1700k", "-bufsize", "3400k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-threads", "4", movie]);
  await rm(raw); segments.push(movie);
  await capture.cleanup();
  // Each segment uses its own Chrome and profile, so every page's offline graph is released now.
  console.log("segment", current, frame / 30, trace.takes.length);
}
async function startVite() {
  for (const port of [3022, 3023]) {
    let log = "", exited = false;
    vite = spawn(process.execPath, [join(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1", "--port", String(port), "--strictPort"], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    vite.stdout.on("data", b => { log += b; }); vite.stderr.on("data", b => { log += b; }); vite.once("exit", () => { exited = true; });
    for (let i = 0; i < 150 && !exited; i++) { if (log.includes(`http://127.0.0.1:${port}`)) { base = `http://127.0.0.1:${port}`; return; } await sleep(100); }
    await closeProcess(vite); if (!log.includes("already in use")) throw Error(log);
  }
  throw Error("Ports 3022–3023 busy");
}
async function open() {
  capture = createCapture({ root, reviewRoot, chrome: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, autoplay: true, exceptions: errors, networkErrors });
  await capture.start(); await send("Page.addScriptToEvaluateOnNewDocument", { source: clockSource + offlineSource });
}
async function resume(name) {
  try {
    const record = JSON.parse(await readFile(join(work,name+'-events.json'),'utf8'));
    if (!(await readFile(join(work,name+'.mp4'))).length) return false;
    const valid = name === 'frost' ? record.events.filter(e=>e.stage==='frost-charge').length>=2 && record.events.filter(e=>e.stage==='frost-impact').length>=10
      : name === 'talismans' ? new Set(record.events.filter(e=>e.type==='talisman-drop').map(e=>e.tier)).size===3 && record.events.filter(e=>e.type==='talisman-magnet').length>=3 && record.events.some(e=>e.type==='talisman-consumed')
      : new Set(record.view.filter(e=>e.kind==='boss'&&e.phase==='impact'&&e.final).map(e=>e.element)).size===4 && record.view.some(e=>e.phase==='bite-impact');
    if (!valid) return false;
    evidence.push(record); segments.push(join(work,name+'.mp4')); console.log('resumed',name); return true;
  } catch { return false; }
}
try {
  await mkdir(out, { recursive: true });
  await mkdir(work, { recursive: true });
  await writeFile(join(work, "ABOUT.md"), "purpose: Ảnh thô đang quay và số đo phiếu xa23\nmade-by: Codex, xa23\ndoc: docs/codex-queue/xa23-tt-audio-new-skills.md\ndelete-when: Clip nghe đã dựng xong\n");
  await writeFile(join(out, "ABOUT.md"), "purpose: Clip nghe mưa băng, phù ba bậc và Tương Liễu bốn hệ cùng đòn cắn; NOT LISTENED\nmade-by: Codex, phiếu xa23\ndoc: docs/codex-queue/xa23-tt-audio-new-skills.md\ndelete-when: Chủ dự án nghe và duyệt xong\n");
  await startVite();
  if (!await resume('frost')) {
  await open(); await boot(false);
  await until("(()=>{const w=__ic.world(),h=w.heroes[0];return w.beasts.list.filter(b=>b.alive&&!b.boss&&(b.x-h.x)**2+(b.z-h.z)**2<=(600000)**2).length>=4;})()");
  await begin("frost");
  for (let n = 0; n < 2; n++) {
    await until("(()=>{const w=__ic.world(),h=w.heroes[0];return w.beasts.list.filter(b=>b.alive&&!b.boss&&(b.x-h.x)**2+(b.z-h.z)**2<=(600000)**2).length>=4;})()");
    const word = await until("__ic.words()?.slots.find(s=>s.key==='slot-4'&&s.state==='ready'&&!s.preview)?.text");
    const old = await evaluate("__events.filter(e=>e.type==='skill-fx'&&e.stage==='frost-charge').length");
    console.log('frost-input',n,word,await evaluate("({loadout:__ic.world().seats[0].loadout,words:__ic.words()})"));
    await type(word); await until(`__events.filter(e=>e.type==='skill-fx'&&e.stage==='frost-charge').length>${old}`);
    await tick(430);
  }
  await finish();
  }
  if (!await resume('talismans')) {
  await open(); await boot(true); await begin("talismans");
  for (const id of ["cloudpiercer", "swordfall-formation", "celestial-sword-rain"]) {
    await evaluate(`(async()=>{const{dropTalisman}=await import('/src/sim/talismans.ts');const{mToU}=await import('/src/sim/fixed.ts');const w=__ic.world(),h=w.heroes[0];dropTalisman(w,${JSON.stringify(id)},h.x+mToU(4),h.z,'boss');})()`);
    await tick(45);
    await evaluate("__ic.local().x+=60000"); await tick(65);
  }
  await tick(150);
  const trigger = await evaluate("(()=>{const w=__ic.world(),p=w.talismans.pouch[0][0];return p?w.words.live[p.wordIndex]?.text:null;})()");
  if (!trigger) throw Error("No ground talisman reached the pouch");
  await type(trigger); await until("__ic.trialState().open"); await tick(40);
  const sheet = await evaluate("__ic.trialState().sheet");
  const answers = sheet.kind === "scripture" ? [sheet.items.map(i => i.answer).join(" ")] : sheet.items.map(i => i.answer);
  for (const answer of answers) await type(answer, 2);
  await until("__events.some(e=>e.type==='talisman-consumed')",900); await tick(160); await finish();
  }
  if (!await resume('xiangliu')) {
  await open(); await boot(true); await evaluate("__ic.summonBoss(24,'tuong-lieu')");
  await sleep(7000); await tick(100); await begin("xiangliu");
  await until("__viewCues.filter(c=>c.kind==='boss'&&c.phase==='impact'&&c.final).length>=4", 6000);
  await tick(140);
  await evaluate("(()=>{const w=__ic.world(),b=w.beasts.list.find(b=>b.alive&&b.boss),l=__ic.local();l.x=b.x;l.z=b.z+80000;if(w.boss)w.boss.strikes=0;b.attackAt=w.tick;})()");
  await until("__viewCues.some(c=>c.kind==='boss'&&c.phase==='bite-impact')", 1800); await tick(160);
  await finish();
  }
  await writeFile(join(work, "concat.txt"), segments.map(p => `file '${p}'`).join("\n") + "\n");
  const untrimmed = join(work,"concat-untrimmed.mp4");
  await run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(work, "concat.txt"), "-c", "copy", untrimmed]);
  // AAC reconstruction can exceed PCM peaks; leave one additional dB in the owner's encoded review.
  await run("ffmpeg", ["-y", "-loglevel", "error", "-i", untrimmed, "-c:v", "copy", "-af", "volume=-1dB", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(out,"audio-new-skills.mp4")]);
  await rm(untrimmed);
  await writeFile(join(work, "capture.json"), JSON.stringify({ segments: evidence.map(({name,start,end,frameCount})=>({name,start,end,frameCount})), errors, networkErrors }, null, 2));
  console.log("DONE", out);
} catch (error) {
  await writeFile(join(work, "capture-error.json"), JSON.stringify({ error: error.stack, errors, networkErrors }, null, 2)); throw error;
} finally { try { await capture?.cleanup(); } finally { await closeProcess(vite); await run(process.execPath, [join(repo, "scripts/review-index.mjs")], { cwd: repo }); } }
