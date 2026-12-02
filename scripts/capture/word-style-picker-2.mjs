// xa56: real battle captures; start the dedicated Vite host on port 3019 first.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const game = '/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation';
const repo = resolve(game, "../..");
const review = resolve(repo, "../typing-game-review");
const topic = "word-style-picker-2";
const ticket = "xa56";
const out = join(review, "owner-review/2026-12-02/tu-tien", topic);
const captures = join(review, "captures/tu-tien", topic);
const url = process.env.URL ?? "http://127.0.0.1:3019/?mode=survival&debug=1&seed=55";
const sleep = ms => new Promise(done => setTimeout(done, ms));
const about = `purpose: Clip vòng đời chữ phiếu ${ticket}: tấn công, phòng thủ và gõ sai; preflight, chưa phải chấm mù\nmade-by: Codex, làn A\ndoc: docs/codex-queue/${ticket}-report.md\ndelete-when: Owner đã duyệt và lưu số đo cần thiết\n`;

if (spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status !== 0) throw new Error("ffmpeg is required");
await fetch(url); // Fail before launching Chrome if the host is unavailable.
for (const dir of [out, captures]) { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, "ABOUT.md"), about); }
const profile = mkdtempSync(join(tmpdir(), "xa56-chrome-"));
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
let lastKeyAt = 0;
const type = async text => { for (const key of text) { await press(key); lastKeyAt = Date.now() / 1000; await sleep(Number(process.env.KEY_INTERVAL_MS ?? 120)); } };
const wait = async (expression, label) => {
  for (let i = 0; i < 200; i += 1) { if (await evaluate(expression)) return; await sleep(100); }
  throw new Error("Timed out: " + label);
};


const styles=["dragon-pearl","blood-moon","sakura-dawn","frost-crystal"];
const effects=["fly-up","fade","ember-burn","star-burst"];
const magick="/opt/homebrew/bin/magick", ffmpeg="/opt/homebrew/bin/ffmpeg";
const errors=[], metrics={styles:[],effects:[],checks:[],fonts:[],states:[]};
const screenshot=async name=>{if(existsSync(join(out,name+".jpg")))rmSync(join(out,name+".jpg"));const shot=await send("Page.captureScreenshot",{format:"jpeg",quality:90});const file=join(captures,name+".jpg");writeFileSync(file,Buffer.from(shot.data,"base64"));linkSync(file,join(out,name+".jpg"));if(/-(idle|letter|mid|complete)$/.test(name)){const count=await evaluate(`document.querySelectorAll('.ic-bq__word[aria-label]:not([aria-label=""])').length`);metrics.states.push({name,liveWords:count});if(count<5||count>8)throw Error(name+': '+count+' live words');}return file;};
async function menu(){
  for(let i=0;i<3 && !await evaluate("window.__ic.state().menu");i++){await press("F1");await sleep(70);}
  await wait("window.__ic.state().menu","menu");
}
async function choose(style,effect,close=true){
  await menu();
  await evaluate(`document.querySelector('[data-choice="${style}"]').click()`);
  await evaluate(`document.querySelector('[data-choice="${effect}"]').click()`);
  if(close){await press("Escape");if(await evaluate("window.__ic.state().paused && !window.__ic.state().menu"))await press("Shift");await wait("!window.__ic.state().paused","resume");}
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
  const fonts=await evaluate(`(async()=>{const {WORD_STYLE_RECIPES}=await import('/src/ui/word-style.ts');return Object.entries(WORD_STYLE_RECIPES).filter(([,r])=>r.caret).map(([id,r])=>({id,loaded:[...document.fonts].some(face=>face.family===r.family&&face.status==='loaded'),weight:r.weight}));})()`);
  if(fonts.some(f=>!f.loaded))throw Error('Font fallback: '+JSON.stringify(fonts));metrics.fonts=fonts;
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
  for(const [width,height]of [[1920,1080],[1280,720]]){
    for(const style of styles){
      await start(width,height);await choose(style,"fly-up");await sleep(150);
      const text=await evaluate("window.__ic.words().slots[0].text");
      const initial=await letters();
      const idle=await screenshot(`${style}-${width}-idle`);
      await press(text[0]);await sleep(50);
      const letter=await screenshot(`${style}-${width}-letter`);
      await sleep(120);await press(text[1]);await sleep(100);
      const mid=await screenshot(`${style}-${width}-mid`);
      const partial=await letters();
      const check=await evaluate(`(()=>{const c=document.querySelector('[data-word-key="slot-1"]'),word=c.querySelector('.ic-bq__word'),next=word.querySelector('.is-next'),cursor=c.querySelector('.ic-typing-idle--cursor'),r=cursor.getBoundingClientRect(),n=next.getBoundingClientRect();return {style:word.dataset.wordStyle,liveWords:document.querySelectorAll('.ic-bq__word[aria-label]:not([aria-label=""])').length,caretGap:n.left-(r.left+r.width/2),caretAlpha:Number(getComputedStyle(cursor).opacity),caretWidth:r.width,caretHeight:r.height,noBackplate:![...word.querySelectorAll('*')].some(n=>{const s=getComputedStyle(n);return s.backgroundImage!=='none'||!['rgba(0, 0, 0, 0)','transparent'].includes(s.backgroundColor);})};})()`);
      const fixed=partial.slice(2).every((g,i)=>Math.abs(g.x-initial[i+2].x)<.1),hidden=partial.slice(0,2).every(g=>g.visibility==='hidden');
      if(check.liveWords<5||check.liveWords>8||!check.noBackplate||!hidden||!fixed||Math.abs(check.caretGap-3)>1||check.caretAlpha<.85)throw Error(JSON.stringify({width,style,fixed,hidden,...check}));
      metrics.checks.push({width,style,fixed,hidden,...check});
      for(const char of text.slice(2)){await press(char);await sleep(30);}
      const complete=await screenshot(`${style}-${width}-complete`);
      montage([idle,letter,mid,complete],`${style}-${width}-states`,[`${style} / idle`,`${style} / one letter departing`,`${style} / typing`,`${style} / completed`],`${width}x${Math.round(height*.35)}+0+${Math.round(height*.65)}`);
      metrics.styles.push({style,width,height,text,...check});
      console.log(JSON.stringify(metrics.checks.at(-1)));
    }
    await choose("dragon-pearl","fly-up",false);await screenshot(`settings-${width}`);
    const previews=await evaluate(`Array.from(document.querySelectorAll('.ic-word-picker [data-choice]')).filter(n=>['dragon-pearl','blood-moon','sakura-dawn','frost-crystal'].includes(n.dataset.choice)).map(n=>({id:n.dataset.choice,text:n.querySelector('.ic-word-preview').textContent,name:n.lastElementChild.textContent}))`);
    if(previews.length!==4||previews.some(p=>p.text!=='blade'))throw Error('Missing blade preview');
    const reachable=await evaluate(`(()=>{const b=[...document.querySelectorAll('.ic-menu__item')].find(n=>n.firstElementChild?.textContent==='Retreat'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()`);
    if(!reachable)throw Error('Settings is covered by HUD');
    metrics.checks.push({width,previews,settingsReachable:reachable});
    await press("Escape");
  }
  // Test every new style with every departure using actual browser key events.
  await start(1280,720);
  for(const style of styles)for(const effect of effects){
    await choose(style,effect);const text=await evaluate('window.__ic.words().slots[0].text');
    await press(text[0]);await sleep(80);
    const glyphs=await letters();if(glyphs[0].visibility!=='hidden'||glyphs[1].visibility!=='visible')throw Error(style+' / '+effect);
    await screenshot(`${style}-${effect}-720`);metrics.effects.push({style,effect,hidden:true});
    await press('Backspace');await sleep(80);if((await letters())[0].visibility!=='visible')throw Error('Backspace failed');
  }
  // Short continuous owner demo, one style per four-second segment.
  await start(1920,1080);
  const clip=await record(join(captures,'demo-raw'),async()=>{
    for(let i=0;i<styles.length;i++){
      await choose(styles[i],effects[i]);const until=Date.now()+3000;
      while(Date.now()<until){const text=await evaluate('window.__ic.words().slots[0].text');for(const char of text){await press(char);await sleep(110);}await sleep(100);}
    }
  });
  const list=join(clip.dir,'frames.ffconcat');writeFileSync(list,'ffconcat version 1.0\n'+clip.frames.map((f,i)=>`file '${f.file}'\nduration ${Math.max(1/240,(clip.frames[i+1]?.time??f.time+1/30)-f.time)}\n`).join(''));
  if(spawnSync(ffmpeg,['-y','-loglevel','error','-safe','0','-f','concat','-i',list,'-vf','fps=30','-c:v','libx264','-crf','25','-maxrate','8M','-bufsize','8M','-pix_fmt','yuv420p','-movflags','+faststart',join(out,'word-style-picker-2.mp4')],{stdio:'inherit'}).status)throw Error('encode');
  writeFileSync(join(captures,'capture-metrics.json'),JSON.stringify({...metrics,errors},null,2));
  if(errors.length)throw Error('Browser exceptions: '+JSON.stringify(errors));
}finally{
  try{await send("Browser.close");}catch{}socket?.close();browser.kill();await sleep(800);rmSync(profile,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
