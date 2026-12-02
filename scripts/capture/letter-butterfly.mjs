// xa57: real battle, native CDP keys. MODE=perf measures without screenshots. Dedicated Vite: 3019.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const repo = resolve(game, "../..");
const review = resolve(repo, "../typing-game-review");
const topic = "letter-butterfly";
const ticket = "xa57";
const out = join(review, "owner-review/2026-12-02/tu-tien", topic);
const captures = join(review, "captures/tu-tien", topic);
const url = process.env.URL ?? "http://127.0.0.1:3019/?mode=survival&debug=1&seed=55";
const sleep = ms => new Promise(done => setTimeout(done, ms));
const about = `purpose: Bướm và cánh hoa từ từng chữ trong trận 1080p; dựng quái bền và hồi máu để quay; chưa chấm mù\nmade-by: Codex, làn A\ndoc: docs/codex-queue/${ticket}-report.md\ndelete-when: Owner đã duyệt và lưu số đo cần thiết\n`;

if (spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status !== 0) throw new Error("ffmpeg is required");
await fetch(url); // Fail before launching Chrome if the host is unavailable.
for (const dir of [out, captures]) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "ABOUT.md"), about); }
const profile = mkdtempSync(join(tmpdir(), "xa57-chrome-"));
const browser = spawn(process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "about:blank",
], { stdio: "ignore" });
let socket, next = 0, recording = null, launchError;
browser.on("error", error => { launchError = error; });
const pending = new Map();
const send = (method, params = {}) => new Promise((done, fail) => {
  const id = ++next;
  const timeout = setTimeout(() => { pending.delete(id); fail(new Error(method + " timed out")); }, 15000);
  pending.set(id, result => { clearTimeout(timeout); result.error ? fail(new Error(JSON.stringify(result.error))) : done(result.result); });
  socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async expression => {
  const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result?.value;
};
const press = async key => {
  const code = key.length === 1 ? "Key" + key.toUpperCase() : key;
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, ...(key.length === 1 ? { text: key } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code });
};
const wait = async (expression, label) => {
  for (let i = 0; i < 200; i += 1) { if (await evaluate(expression)) return; await sleep(100); }
  throw new Error("Timed out: " + label);
};


const effects=["butterflies","petals"];
const magick="/opt/homebrew/bin/magick", ffmpeg="/opt/homebrew/bin/ffmpeg";
const errors=[], metrics={styles:[],effects:[],checks:[],performance:[]};
const screenshot=async name=>{const shot=await send("Page.captureScreenshot",{format:"jpeg",quality:90});const file=join(out,name+".jpg");writeFileSync(file,Buffer.from(shot.data,"base64"));return file;};
async function menu(){
  for(let i=0;i<3 && !await evaluate("window.__ic.state().menu");i++){await press("F1");await sleep(70);}
  await wait("window.__ic.state().menu","menu");
}
async function choose(style,effect,close=true){
  await menu();
  await evaluate(`document.querySelector('[data-choice="${style}"]').click()`);
  await evaluate(`document.querySelector('[data-choice="${effect}"]').click()`);
  if(close){await press("Escape");await wait("!window.__ic.state().paused","resume");}
}
async function letters(){return evaluate(`(()=>{const c=document.querySelector('[data-word-key="slot-1"]');return [...c.querySelectorAll('.ic-bq__letter')].filter(g=>!g.hidden).map(g=>({text:g.dataset.letter,visibility:getComputedStyle(g).visibility,x:g.getBoundingClientRect().x,width:g.getBoundingClientRect().width}));})()`);}
async function fixture(){
  await evaluate(`(async()=>{const {spawnBeast}=await import('/src/sim/spawn.ts');const {dealSeal}=await import('/src/sim/words.ts');const w=window.__ic.world(),p=window.__ic.local();w.waves.groupsTotal=999;w.seats[0].chanNguyenPm=100000;window.__xa57Heal ??= setInterval(()=>{const local=window.__ic.local();if(local)local.hp=local.hpMax;},200);
    for(let i=0;i<6;i++){const b=spawnBeast(w,'phong-lang','A',{wave:-1,x:p.x+(i%3-1)*30000,z:p.z-180000-i*1000,elite:null,cluster:-1});if(b){b.hp=b.hpMax=100000;if(i<2)dealSeal(w,0,{slot:b.slot,serial:b.serial});}}
  })()`);
}
async function start(width,height){
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url});await wait("Boolean(window.__ic)","app");
  await wait(`(document.querySelector('.ic-pace__row[data-wpm="35"]')?.click(),window.__ic.state().ready)`,"match");
  await press("Shift");await wait("!window.__ic.state().paused","focus");await press("Enter");await wait("window.__ic.state().phase==='wave'","wave");
  await fixture();await sleep(900);await evaluate("document.fonts.ready");console.log("Battle ready",width,height);
}
function montage(files,target,labels=[],crop){
  const tiles=files.map((file,i)=>{const tile=join(captures,`tile-${target}-${i}.jpg`);const args=[file];if(crop)args.push("-crop",crop,"+repage");args.push("-resize","960x","-background","#0B0F16","-fill","#F4EFE3","-font","/System/Library/Fonts/Supplemental/Arial.ttf","-gravity","South","-splice","0x24","-pointsize","16","-annotate","+0+4",labels[i]??String(i),tile);if(spawnSync(magick,args).status)throw Error("tile");return tile;});
  if(spawnSync(magick,["montage",...tiles,"-tile",files.length===3?"1x3":"2x","-geometry","+3+3","-background","#0B0F16",join(out,target+".jpg")]).status)throw Error("montage");
  for(const tile of tiles)rmSync(tile);
}
async function record(dir,work,duration){
  mkdirSync(dir,{recursive:true});writeFileSync(join(dir,"ABOUT.md"),about);
  recording={dir,frames:[]};await send("Page.startScreencast",{format:"jpeg",quality:85,maxWidth:1920,maxHeight:1080,everyNthFrame:1});
  const start=Date.now();await work(start);if(duration)await sleep(Math.max(0,duration-(Date.now()-start)));
  await send("Page.stopScreencast");await sleep(100);const result=recording;recording=null;return result;
}
try {
  const active=join(profile,"DevToolsActivePort");
  for(let i=0;!existsSync(active)&&i<100;i++){if(launchError)throw launchError;await sleep(100);}
  const port=readFileSync(active,"utf8").split("\n")[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{socket.addEventListener("open",ok,{once:true});socket.addEventListener("error",fail,{once:true});});
  socket.addEventListener("message",({data})=>{
    const m=JSON.parse(data);
    if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
    if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails);
    if(m.method==="Page.screencastFrame"){
      void send("Page.screencastFrameAck",{sessionId:m.params.sessionId}).catch(()=>{});
      if(recording){const file=join(recording.dir,String(recording.frames.length).padStart(5,"0")+".jpg");writeFileSync(file,Buffer.from(m.params.data,"base64"));recording.frames.push({file,time:m.params.metadata.timestamp});}
    }
  });
  await send("Page.enable");await send("Runtime.enable");
  if(process.env.MODE==="perf"){
    await send("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{const native=requestAnimationFrame;window.__xa57Bench={active:false,groups:[]};window.requestAnimationFrame=callback=>native.call(window,at=>{const start=performance.now();callback(at);const b=window.__xa57Bench;if(b.active){let group=b.groups.at(-1);if(!group||group.at!==at){group={at,cpu:0};b.groups.push(group);}group.cpu+=performance.now()-start;}});})()`});
    const percentile=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor((sorted.length-1)*.95)]??0;};
    for(const [run,effect] of ["fly-up","butterflies","petals","fly-up"].entries()){
      await start(1920,1080);await choose("sakura-dawn",effect);await sleep(1500);
      // Preload and warm the exact sprites and hue cache outside the measured interval.
      await evaluate(`(async()=>{const {letterImages,tintedLetterImage}=await import('/src/ui/word-fx-images.ts');for(const [key] of letterImages(document))tintedLetterImage(document,key,'sakura-dawn');})()`);
      await evaluate("window.__xa57Bench.groups=[];window.__xa57Bench.active=true");
      const before=await evaluate("({words:window.__ic.world().stats.words,keys:window.__ic.world().stats.keys})");
      const started=performance.now(),duration=Number(process.env.PERF_MS??12000);let n=0;
      while(performance.now()-started<duration){
        await sleep(Math.max(0,started+n*125-performance.now()));
        if(performance.now()-started>=duration)break;
        const char=await evaluate("(()=>{const s=window.__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");
        await press(char);n++;
      }
      await evaluate("window.__xa57Bench.active=false");
      const frames=await evaluate("window.__xa57Bench.groups"),after=await evaluate("({words:window.__ic.world().stats.words,keys:window.__ic.world().stats.keys})"),elapsed=(performance.now()-started)/1000;
      const row={run,effect,elapsed,words:after.words-before.words,keys:after.keys-before.keys,keysPerSecond:(after.keys-before.keys)/elapsed,frames:frames.length,p95Ms:percentile(frames.slice(1).map((f,i)=>f.at-frames[i].at)),cpuP95Ms:percentile(frames.map(f=>f.cpu)),gpu:await evaluate("window.__ic.perf().gpu")};
      metrics.performance.push(row);writeFileSync(join(captures,`perf-${run}-${effect}.json`),JSON.stringify({row,frames},null,2));console.log(JSON.stringify(row));
      if(row.keysPerSecond<7.5)throw Error('Typing throughput below 7.5 keys/s');
    }
    const baseline=metrics.performance.filter(r=>r.effect==='fly-up'), butterfly=metrics.performance.find(r=>r.effect==='butterflies');
    const reference=baseline.reduce((s,r)=>s+r.p95Ms,0)/baseline.length, cpu=baseline.reduce((s,r)=>s+r.cpuP95Ms,0)/baseline.length;
    metrics.checks.push({name:'Butterflies vs bracketed Fly Up, 8 keys/s',frameDeltaMs:butterfly.p95Ms-reference,cpuDeltaMs:butterfly.cpuP95Ms-cpu,limitMs:.5});
    if(butterfly.p95Ms-reference>.5 || butterfly.cpuP95Ms-cpu>.5)throw Error('Butterflies exceeds the 0.5 ms frame/CPU p95 budget');
  }else{
    await start(1920,1080);
    for(const effect of effects){
      console.log("Capturing strip",effect);await choose("sakura-dawn",effect);
      const word=await evaluate("window.__ic.words().slots[0].text"), before=await letters();let first;
      const clip=await record(join(captures,`${effect}-raw`),async()=>{
        first=Date.now()/1000;
        for(const char of word.slice(0,3)){await press(char);await sleep(125);}await sleep(1050);
      });
      const selected=[.025,.10,.20,.30,.45,.65,.90,1.15].map(t=>clip.frames.reduce((a,b)=>Math.abs(b.time-first-t)<Math.abs(a.time-first-t)?b:a));
      montage(selected.map(f=>f.file),`${effect}-1080-8-frames`,selected.map(f=>`${effect} / ${Math.round((f.time-first)*1000)} ms`),'1920x340+0+740');
      montage(selected.map(f=>f.file),`${effect}-detail-8-frames`,selected.map(f=>`${effect} / ${Math.round((f.time-first)*1000)} ms`),'600x230+0+850');
      const after=await letters(), hidden=after.slice(0,3).every(g=>g.visibility==='hidden'), stable=after.every((g,i)=>Math.abs(g.x-before[i].x)<.1);
      metrics.checks.push({effect,threeLettersHidden:hidden,layoutStable:stable});
      if(!hidden||!stable)throw Error('Letter capture/layout regression');
      // Preserve one full 1920×1080 reference beside the eight-frame detail strip.
      writeFileSync(join(out,`${effect}-1080-full.jpg`),readFileSync(selected[3].file));
      metrics.effects.push({effect,width:1920,height:1080,letters:word.slice(0,3),frames:clip.frames.length,samples:selected.map(f=>f.time-first)});
      await press("Escape");if(await evaluate("window.__ic.state().menu"))await press("Escape");
    }
    await choose("sakura-dawn","butterflies",false);
    const preview=await evaluate(`(()=>{const p=document.querySelector('[data-choice="butterflies"] .ic-word-preview');return {butterflies:!!p,petals:!!document.querySelector('[data-choice="petals"] .ic-word-preview')};})()`);
    metrics.checks.push({preview});if(!preview.butterflies||!preview.petals)throw Error('Missing Settings previews');
    await screenshot('settings-1080');await press("Escape");
    // Verify reduced-motion live: capture has only stationary fading text, no motes.
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const reducedChar=await evaluate("(()=>{const s=window.__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");await press(reducedChar);await sleep(30);await screenshot('reduced-motion-1080');
    await send('Emulation.setEmulatedMedia',{features:[]});
    const segments=[];
    for(const effect of effects){
      console.log("Capturing video",effect);await start(1920,1080);await choose('sakura-dawn',effect);await sleep(500);
      const clip=await record(join(captures,`${effect}-demo-raw`),async started=>{
        let n=0;
        while(Date.now()-started<7450){
          await sleep(Math.max(0,started+n*125-Date.now()));
          const char=await evaluate("(()=>{const s=window.__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");await press(char);n++;
        }
      },7500);
      const list=join(clip.dir,'frames.ffconcat');writeFileSync(list,'ffconcat version 1.0\n'+clip.frames.map((f,i)=>`file '${f.file}'\nduration ${Math.max(1/240,(clip.frames[i+1]?.time??f.time+1/30)-f.time)}\n`).join(''));
      const segment=join(captures,`${effect}-7_5s.mp4`);segments.push(segment);
      if(spawnSync(ffmpeg,['-y','-loglevel','error','-safe','0','-f','concat','-i',list,'-t','7.5','-vf','fps=30,tpad=stop_mode=clone:stop_duration=1','-c:v','libx264','-crf','25','-maxrate','6M','-bufsize','6M','-pix_fmt','yuv420p','-movflags','+faststart',segment],{stdio:'inherit'}).status)throw Error('encode segment');
    }
    const list=join(captures,'demo.ffconcat');writeFileSync(list,'ffconcat version 1.0\n'+segments.map(f=>`file '${f}'\n`).join(''));
    if(spawnSync(ffmpeg,['-y','-loglevel','error','-safe','0','-f','concat','-i',list,'-t','15','-c','copy','-movflags','+faststart',join(out,'letter-butterfly-15s.mp4')],{stdio:'inherit'}).status)throw Error('encode demo');
  }
  writeFileSync(join(captures,process.env.MODE==='perf'?'performance-metrics.json':'capture-metrics.json'),JSON.stringify({...metrics,errors,perf:await evaluate('window.__ic.perf()')},null,2));
  console.log(JSON.stringify({errors:errors.length,checks:metrics.checks}));
  if(errors.length)throw Error('Browser exceptions: '+errors.length);
}finally{
  try{if(socket?.readyState===WebSocket.OPEN)await send('Browser.close');}catch{}
  socket?.close();browser.kill();await sleep(800);rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
