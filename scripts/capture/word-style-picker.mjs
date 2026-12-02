// Run outside the Codex sandbox, with Vite already serving port 3008.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = '/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation';
const repo = resolve(game, "../..");
const review = resolve(repo, "../typing-game-review");
const topic = "word-style-picker";
const ticket = "xa55";
const out = join(review, "owner-review/2026-12-02/tu-tien", topic);
const captures = join(review, "captures/tu-tien", topic);
const url = process.env.URL ?? "http://127.0.0.1:3019/?mode=survival&debug=1&seed=55";
const sleep = ms => new Promise(done => setTimeout(done, ms));
const about = `purpose: Clip vòng đời chữ phiếu ${ticket}: tấn công, phòng thủ và gõ sai; preflight, chưa phải chấm mù\nmade-by: Codex, làn A\ndoc: docs/codex-queue/${ticket}-report.md\ndelete-when: Owner đã duyệt và lưu số đo cần thiết\n`;

if (spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status !== 0) throw new Error("ffmpeg is required");
await fetch(url); // Fail before launching Chrome if the host is unavailable.
for (const dir of [out, captures]) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "ABOUT.md"), about); }
const profile = mkdtempSync(join(tmpdir(), "xa55-chrome-"));
const browser = spawn(process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--remote-debugging-port=0", "--user-data-dir=" + profile,
  "--no-first-run", "--no-default-browser-check", "--autoplay-policy=no-user-gesture-required", "about:blank",
], { stdio: "ignore" });
let socket, next = 0, recording = null, launchError;
browser.on("error", error => { launchError = error; });
const pending = new Map();
const acceptanceFailures = [];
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
let lastKeyAt = 0;
const type = async text => { for (const key of text) { await press(key); lastKeyAt = Date.now() / 1000; await sleep(Number(process.env.KEY_INTERVAL_MS ?? 120)); } };
const wait = async (expression, label) => {
  for (let i = 0; i < 200; i += 1) { if (await evaluate(expression)) return; await sleep(100); }
  throw new Error("Timed out: " + label);
};


const styles=["classic","carved-jade","imperial-gold","molten-gold","lightning-runes","purple-qi"];
const effects=["fly-up","fade","ember-burn","star-burst"];
const magick="/opt/homebrew/bin/magick", ffmpeg="/opt/homebrew/bin/ffmpeg";
const errors=[], metrics={styles:[],effects:[],checks:[],performance:[]};
let recordFrames=[];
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
  await evaluate(`(async()=>{const {spawnBeast}=await import('/src/sim/spawn.ts');const {dealSeal}=await import('/src/sim/words.ts');const w=window.__ic.world(),p=window.__ic.local();w.waves.groupsTotal=999;w.seats[0].chanNguyenPm=100000;window.__xa55Heal ??= setInterval(()=>{const local=window.__ic.local();if(local)local.hp=local.hpMax;},200);
    for(let i=0;i<6;i++){const b=spawnBeast(w,'phong-lang','A',{wave:-1,x:p.x+(i%3-1)*30000,z:p.z-180000-i*1000,elite:null,cluster:-1});if(b){b.hp=b.hpMax=100000;if(i<2)dealSeal(w,0,{slot:b.slot,serial:b.serial});}}
  })()`);
}
async function start(width,height){
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url});await wait("Boolean(window.__ic)","app");
  await wait(`(document.querySelector('.ic-pace__row[data-wpm="35"]')?.click(),window.__ic.state().ready)`,"match");
  await press("Shift");await wait("!window.__ic.state().paused","focus");await press("Enter");await wait("window.__ic.state().phase==='wave'","wave");
  await fixture();await sleep(900);await evaluate("document.fonts.ready");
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
try{
  const active=join(profile,"DevToolsActivePort");for(let i=0;!existsSync(active)&&i<100;i++)await sleep(100);
  const port=readFileSync(active,"utf8").split("\n")[0],targets=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  socket=new WebSocket(targets.find(t=>t.type==="page").webSocketDebuggerUrl);await new Promise((ok,fail)=>{socket.addEventListener("open",ok,{once:true});socket.addEventListener("error",fail,{once:true});});
  socket.addEventListener("message",({data})=>{const m=JSON.parse(data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}if(m.method==="Runtime.exceptionThrown")errors.push(m.params.exceptionDetails);
    if(m.method==="Page.screencastFrame"){void send("Page.screencastFrameAck",{sessionId:m.params.sessionId}).catch(()=>{});if(recording){const file=join(recording.dir,String(recording.frames.length).padStart(5,"0")+".jpg");writeFileSync(file,Buffer.from(m.params.data,"base64"));recording.frames.push({file,time:m.params.metadata.timestamp});}}
  });
  await send("Page.enable");await send("Runtime.enable");
  if(process.env.MODE==="verify"){
    for(const [width,height]of [[1920,1080],[1280,720]]){
      await start(width,height);await choose("classic","fly-up");
      const text=await evaluate("window.__ic.words().slots[0].text");await press(text[0]);await sleep(80);
      const before=await letters(),typed=await evaluate("window.__ic.world().words.live[window.__ic.world().words.seats[0].slots[1]].typed");
      for(const style of styles){
        await choose(style,"star-burst",false);
        await sleep(80);
        const selected=await evaluate("document.querySelector('[data-word-key=\"slot-1\"] .ic-bq__word').dataset.wordStyle");
        const stillTyped=await evaluate("window.__ic.world().words.live[window.__ic.world().words.seats[0].slots[1]].typed");
        const noBackplate=await evaluate(`![...document.querySelectorAll('.ic-bq__word *')].some(n=>{const s=getComputedStyle(n);return s.backgroundImage!=='none'||!['rgba(0, 0, 0, 0)','transparent'].includes(s.backgroundColor);})`);
        if(selected!==style||stillTyped!==typed||!noBackplate)throw Error("Live settings state/background check failed");
        metrics.checks.push({width,style,typedPreserved:stillTyped===typed,noBackplate});
      }
      await screenshot(`settings-${width}`);await press("Escape");await wait("!window.__ic.state().paused","verify resume");
      const after=await letters();
      if(after[0].visibility!=="hidden")throw Error("Typed glyph reappeared after Settings");
      await press("Backspace");await sleep(80);const restored=await letters();
      if(restored[0].visibility!=="visible")throw Error("Backspace did not restore the glyph");
      metrics.checks.push({width,backspaceRestored:true,before,after,restored});
    }
  }
  if(!["perf","verify"].includes(process.env.MODE)){
    for(const [width,height]of(process.env.MODE==="smoke"?[[1920,1080]]:[[1920,1080],[1280,720]])){
      await start(width,height);
      await choose("carved-jade","fly-up");
      await screenshot(`smoke-${width}`);
      if(process.env.MODE==="smoke"){console.log(JSON.stringify({state:await evaluate("window.__ic.state()"),letters:await letters(),errors}));break;}
      for(const style of process.env.MODE==="effects"?[]:styles){
        await choose(style,"fly-up");
        await press("Escape"); // release any old typing lock, then close the menu if this was already unlocked
        if(await evaluate("window.__ic.state().menu")){await press("Escape");await wait("!window.__ic.state().paused","idle resume");}
        const word=await evaluate("window.__ic.words().slots[0].text"),initial=await letters();
        const idle=await screenshot(`${style}-${width}-idle`);
        for(const char of word.slice(0,2)){await press(char);await sleep(100);}
        const mid=await screenshot(`${style}-${width}-mid`),partial=await letters();
        const layoutFixed=partial.slice(2).every((g,i)=>Math.abs(g.x-initial[i+2].x)<.1);
        const hidden=partial.slice(0,2).every(g=>g.visibility==="hidden");
        const noBackplate=await evaluate(`![...document.querySelectorAll('.ic-bq__word *')].some(n=>{const s=getComputedStyle(n);return s.backgroundImage!=='none'||!['rgba(0, 0, 0, 0)','transparent'].includes(s.backgroundColor);})`);
        metrics.checks.push({width,style,layoutFixed,hidden,noBackplate});
        for(const char of word.slice(2)){await press(char);await sleep(45);}
        const complete=await screenshot(`${style}-${width}-complete`);
        montage([idle,mid,complete],`${style}-${width}-states`,[`${style} / idle`,`${style} / 2 letters departed`,`${style} / complete -> next word`],`${width}x${Math.round(height*.3)}+0+${Math.round(height*.7)}`);
        metrics.styles.push({width,height,style,word,initial,partial,liveWords:await evaluate("document.querySelectorAll('.ic-bq__word[aria-label]:not([aria-label=\"\"])').length")});
        await sleep(700);
      }
      for(const effect of process.env.MODE==="styles"?[]:effects){
        await choose("imperial-gold",effect);
        const word=await evaluate("window.__ic.words().slots[0].text");let first;
        const clip=await record(join(captures,`${effect}-${width}-raw`),async()=>{first=Date.now()/1000;for(const char of word.slice(0,3)){await press(char);await sleep(125);}await sleep(700);});
        const selected=[0,.06,.125,.19,.25,.33,.45,.62].map(t=>clip.frames.reduce((a,b)=>Math.abs(b.time-first-t)<Math.abs(a.time-first-t)?b:a));
        montage(selected.map(f=>f.file),`${effect}-${width}-8-frames`,selected.map(f=>`${effect} / ${Math.round((f.time-first)*1000)} ms`),`${width}x${Math.round(height*.3)}+0+${Math.round(height*.7)}`);
        metrics.effects.push({effect,width,height,frames:clip.frames.length,first});
        await press("Escape");
      }
      await choose("purple-qi","star-burst",false);await screenshot(`settings-${width}`);await press("Escape");await wait("!window.__ic.state().paused","resume");
    }
    if(!["smoke","styles"].includes(process.env.MODE)){
      await start(1920,1080);await choose("classic","fly-up");
      const clip=await record(join(captures,"demo-raw"),async started=>{
        for(let i=0;Date.now()-started<19500;i++){
          if(i>0 && i%4===0)await choose(styles[(i/4)%styles.length|0],effects[(i/4)%effects.length|0]);
          const word=await evaluate("window.__ic.words().slots[0].text");for(const char of word){await press(char);await sleep(95);if(Date.now()-started>19900)break;}
          await sleep(90);
        }
      },20000);
      const list=join(clip.dir,"frames.ffconcat");writeFileSync(list,"ffconcat version 1.0\n"+clip.frames.map((f,i)=>`file '${f.file}'\nduration ${Math.max(1/240,(clip.frames[i+1]?.time??f.time+1/30)-f.time)}\n`).join(""));
      if(spawnSync(ffmpeg,["-y","-loglevel","error","-safe","0","-f","concat","-i",list,"-t","20","-vf","fps=30","-c:v","libx264","-crf","25","-maxrate","8M","-bufsize","8M","-pix_fmt","yuv420p","-movflags","+faststart",join(out,"word-style-picker-20s.mp4")],{stdio:"inherit"}).status)throw Error("encode");
    }
  }
  if(process.env.MODE==="perf"){
    await send("Page.addScriptToEvaluateOnNewDocument",{source:`(()=>{const native=requestAnimationFrame;window.__xa55Bench={active:false,groups:[]};window.requestAnimationFrame=callback=>native.call(window,at=>{const start=performance.now();callback(at);const b=window.__xa55Bench;if(b.active){let group=b.groups.at(-1);if(!group||group.at!==at){group={at,cpu:0};b.groups.push(group);}group.cpu+=performance.now()-start;}});})()`});
    const modes=[{effect:"fly-up",off:true,rate:"8letters"},{effect:"ember-burn",rate:"8letters"},{effect:"star-burst",rate:"8letters"},...effects.map(effect=>({effect,rate:"3words"}))];
    const percentile=values=>{const sorted=[...values].sort((a,b)=>a-b);return sorted[Math.floor((sorted.length-1)*.95)]??0;};
    for(const mode of modes){
      await start(1920,1080);await choose("imperial-gold",mode.effect);
      {await menu();await evaluate(`(()=>{for(let i=0;i<3;i++){const button=[...document.querySelectorAll('.ic-menu__item')].find(b=>b.firstElementChild?.textContent==='Typing effects');if(button.lastElementChild.textContent==='${mode.off?'Off':'Full'}')break;button.click();}})()`);await press("Escape");await wait("!window.__ic.state().paused","intensity resume");}
      await sleep(1000);await evaluate("window.__xa55Bench.groups=[];window.__xa55Bench.active=true");
      const before=await evaluate("({words:window.__ic.world().stats.words,keys:window.__ic.world().stats.keys})");
      const started=performance.now(),duration=Number(process.env.PERF_MS??12000);let n=0;
      while(performance.now()-started<duration){
        const at=started+(mode.rate==='3words'?n*1000/3:n*125);await sleep(Math.max(0,at-performance.now()));
        if(mode.rate==='3words'){
          const word=await evaluate("window.__ic.words().slots[0].text");
          for(let i=0;i<word.length;i++){await sleep(Math.max(0,at+i*(1000/3)/word.length-performance.now()));await press(word[i]);}
        }else{
          const char=await evaluate("(()=>{const s=window.__ic.words().slots[0];return s.text[s.typed]??s.text[0];})()");await press(char);
        }
        n++;
      }
      await evaluate("window.__xa55Bench.active=false");
      const frames=await evaluate("window.__xa55Bench.groups"),after=await evaluate("({words:window.__ic.world().stats.words,keys:window.__ic.world().stats.keys})"),elapsed=(performance.now()-started)/1000;
      const row={...mode,elapsed,words:after.words-before.words,keys:after.keys-before.keys,wordsPerSecond:(after.words-before.words)/elapsed,keysPerSecond:(after.keys-before.keys)/elapsed,frames:frames.length,p95Ms:percentile(frames.slice(1).map((f,i)=>f.at-frames[i].at)),cpuP95Ms:percentile(frames.map(f=>f.cpu)),gpu:await evaluate("window.__ic.perf().gpu")};
      metrics.performance.push(row);writeFileSync(join(captures,`perf-${mode.effect}-${mode.rate}${mode.off?'-off':''}.json`),JSON.stringify({row,frames},null,2));console.log(JSON.stringify(row));
    }
  }
  writeFileSync(join(captures,process.env.MODE==="smoke"?"smoke.json":process.env.MODE==="perf"?"performance-metrics.json":process.env.MODE==="effects"?"effects-metrics.json":process.env.MODE==="verify"?"verification-metrics.json":"capture-metrics.json"),JSON.stringify({...metrics,errors,perf:await evaluate("window.__ic.perf()")},null,2));
  console.log(JSON.stringify({errors:errors.length,checks:metrics.checks,perf:await evaluate("window.__ic.perf()")}));
}finally{
  try{await send("Browser.close");}catch{}socket?.close();browser.kill();await sleep(800);rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
