// xa65: real battle, native CDP keys. MODE=perf measures without screenshots. Dedicated Vite: 3019.
import { createInterface } from "node:readline";
import { spawn, spawnSync } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const repo = resolve(game, "../..");
const review = resolve(repo, "../typing-game-review");
const topic = "letter-tattoo-game";
const ticket = "xa65";
const out = join(review, "owner-review/2026-12-03/tu-tien", topic);
const captures = join(review, "captures/tu-tien", topic);
const url = process.env.URL ?? "http://127.0.0.1:3019/?mode=survival&debug=1&seed=55";
const sleep = ms => new Promise(done => setTimeout(done, ms));
const about = `purpose: Xăm hoa văn vào từng glyph trong trận; ảnh 1080p/720p, gõ 9 chữ/giây và số đo\nmade-by: Codex, làn A\ndoc: docs/codex-queue/${ticket}-report.md\ndelete-when: Owner đã duyệt và lưu số đo cần thiết\n`;

if (spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status !== 0) throw new Error("ffmpeg is required");
await fetch(url); // Fail before launching Chrome if the host is unavailable.
for (const dir of [out, captures]) { mkdirSync(dir, { recursive: true }); if (!existsSync(join(dir, "ABOUT.md"))) writeFileSync(join(dir, "ABOUT.md"), about); }
// Reconnect to our own headless instance when the interactive controller is interrupted.
const profile = process.env.XA65_ATTACH_PROFILE ?? mkdtempSync("/tmp/xa65-chrome-");
const browser = process.env.XA65_ATTACH_PROFILE ? null : spawn(process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "about:blank",
], { stdio: "ignore" });
let socket, next = 0, recording = null, launchError;
browser?.on("error", error => { launchError = error; });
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
async function choose(style,tattoo,close=true){
  await menu();
  await evaluate(`document.querySelector('[data-choice="${style}"]').click()`);
  await evaluate(`document.querySelector('[data-choice="${tattoo}"]').click()`);
  if(close){await press("Escape");await wait("!window.__ic.state().paused","resume");}
}
async function letters(){return evaluate(`(()=>{const c=document.querySelector('[data-word-key="slot-1"]');return [...c.querySelectorAll('.ic-bq__letter')].filter(g=>!g.hidden).map(g=>({text:g.dataset.letter,visibility:getComputedStyle(g).visibility,x:g.getBoundingClientRect().x,width:g.getBoundingClientRect().width}));})()`);}
async function fixture(){
  await evaluate(`(async()=>{const {spawnBeast}=await import('/src/sim/spawn.ts');const {dealSeal}=await import('/src/sim/words.ts');const w=window.__ic.world(),p=window.__ic.local();w.waves.groupsTotal=999;w.seats[0].chanNguyenPm=100000;window.__xa65Heal ??= setInterval(()=>{const local=window.__ic.local();if(local)local.hp=local.hpMax;},200);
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
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{if(window.__xa65Bench)return;const native=requestAnimationFrame;window.__xa65Bench={active:false,groups:[]};window.requestAnimationFrame=callback=>native.call(window,at=>{const start=performance.now();callback(at);const b=window.__xa65Bench;if(b.active){let group=b.groups.at(-1);if(!group||group.at!==at){group={at,cpu:0};b.groups.push(group);}group.cpu+=performance.now()-start;}});})()`});
  const tattoos=["peach-blossom","lotus","cloud","flame","frost","butterfly"], styles=["classic","imperial-gold","sakura-dawn"];
  const percentile=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor((sorted.length-1)*.95)]??0;};
  const typing=async duration=>{const started=performance.now();let n=0;while(performance.now()-started<duration){await sleep(Math.max(0,started+n*1000/9-performance.now()));if(performance.now()-started>=duration)break;const char=await evaluate("(()=>{const s=window.__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");await press(char);n++;}return n;};
  async function captureRound(round){
    const files=[];
    for(const [width,height]of [[1920,1080],[1280,720]]){
      await start(width,height);
      for(const style of styles)for(const tattoo of tattoos){
        await choose(style,tattoo);await sleep(400);
        const file=await screenshot(`r${round}-${height}-${style}-${tattoo}`);files.push(file);
        console.log("Shot",height,style,tattoo);
      }
      await menu();await screenshot(`r${round}-settings-${height}`);await press("Escape");
    }
    await start(1920,1080);await choose("sakura-dawn","peach-blossom");await sleep(500);
    const clip=await record(join(capturesDir,`r${round}-typing-raw`),async()=>typing(15000));
    const list=join(capturesDir,`r${round}-typing.ffconcat`);writeFileSync(list,'ffconcat version 1.0\n'+clip.frames.map((f,i)=>`file '${f.file}'\nduration ${Math.max(1/240,(clip.frames[i+1]?.time??f.time+1/30)-f.time)}\n`).join(''));
    const target=join(out,`r${round}-typing-15s.mp4`);
    if(spawnSync(ffmpeg,['-nostdin','-y','-loglevel','error','-safe','0','-f','concat','-i',list,'-t','15','-vf','fps=30,tpad=stop_mode=clone:stop_duration=1','-c:v','libx264','-threads','4','-crf','24','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:'inherit'}).status)throw Error('encode typing');
    writeFileSync(join(capturesDir,`r${round}-files.json`),JSON.stringify({files,clip:target,errors},null,2));
  }
  async function perf(){
    for(const [run,tattoo] of ["none",...tattoos,"none"].entries()){
      await start(1920,1080);await choose("sakura-dawn",tattoo);await typing(6000);await sleep(500);
      await evaluate("window.__xa65Bench.groups=[];window.__xa65Bench.active=true");
      const before=await evaluate("window.__ic.world().stats.keys"),started=performance.now();await typing(12000);
      await evaluate("window.__xa65Bench.active=false");const frames=await evaluate("window.__xa65Bench.groups"),after=await evaluate("window.__ic.world().stats.keys"),elapsed=(performance.now()-started)/1000;
      const row={run,tattoo,elapsed,keys:after-before,keysPerSecond:(after-before)/elapsed,frames:frames.length,p95Ms:percentile(frames.slice(1).map((f,i)=>f.at-frames[i].at)),cpuP95Ms:percentile(frames.map(f=>f.cpu))};
      metrics.performance.push(row);writeFileSync(join(capturesDir,`perf-${run}-${tattoo}.json`),JSON.stringify({row,frames},null,2));console.log(JSON.stringify(row));
    }
    const baseline=metrics.performance.filter(r=>r.tattoo==='none'),ref=baseline.reduce((s,r)=>s+r.p95Ms,0)/baseline.length,cpu=baseline.reduce((s,r)=>s+r.cpuP95Ms,0)/baseline.length;
    metrics.checks=metrics.performance.filter(r=>r.tattoo!=='none').map(r=>({tattoo:r.tattoo,frameDeltaMs:r.p95Ms-ref,cpuDeltaMs:r.cpuP95Ms-cpu,pass:r.p95Ms-ref<=.3&&r.cpuP95Ms-cpu<=.3&&r.keysPerSecond>=8}));
    writeFileSync(join(capturesDir,'performance-metrics.json'),JSON.stringify(metrics,null,2));console.log(JSON.stringify(metrics.checks));
  }
  const capturesDir=captures;
  await start(1920,1080);await choose("sakura-dawn","peach-blossom");await screenshot("initial-1080");console.log("READY");
  const lines=createInterface({input:process.env.XA65_ACTIONS ? createReadStream(process.env.XA65_ACTIONS) : process.stdin,crlfDelay:Infinity});
  for await(const line of lines){if(!line.trim())continue;try{const request=JSON.parse(line);if(request.action==="close")break;
    if(request.action==="navigate"){await send("Page.navigate",{url:request.url});await wait("Boolean(window.__ic)","app");}
    if(request.action==="wait")await wait(request.expression,request.label??request.expression);
    if(request.action==="press")await press(request.key);
    if(request.action==="menu")await menu();
    if(request.action==="eval"){
      const result=await evaluate(request.expression);
      if(request.save){
        if(!/^[a-z0-9-]+$/.test(request.save))throw Error("Invalid measurement name");
        writeFileSync(join(captures,request.save+".json"),JSON.stringify(result,null,2));console.log("Saved",request.save);
      }else console.log(JSON.stringify(result));
    }
    if(request.action==="shot")console.log(await screenshot(request.name));
    if(request.action==="choose"){await choose(request.style,request.tattoo);await sleep(300);}
    if(request.action==="capture")await captureRound(Number(request.round??1));
    if(request.action==="perf")await perf();
    console.log("DONE",request.action);
  }catch(error){console.error(error.stack);}}
}finally{
  try{if(socket?.readyState===WebSocket.OPEN)await send('Browser.close');}catch{}
  socket?.close();browser?.kill();await sleep(800);rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
