/** xn30: CDP pipe from perf-full-match, xa77 queue, perf-stalls timing and xn27b driver.
 * Empty-range polling used to count repeated retries of one prepared word as rejections. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
const out = "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/full-run-xn30";
const runs = process.argv.flatMap((v,i) => v === "--run" ? [process.argv[i+1]] : []);
if (!runs.length || runs.some(r => !["A","B"].includes(r))) throw Error("--run A|B [--run B] [--pair]");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const profile = await mkdtemp("/tmp/prof-xn30-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-gpu-blocklist", "--use-angle=metal",
  "--mute-audio",
  "--window-size=1920,1080", `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let serial = 0, session, buffer = "", errors = "";
const pending = new Map(), listeners = new Map();
chrome.stderr.on("data", d => { errors = (errors + d).slice(-3000); });
chrome.on("exit", (code, signal) => { for (const done of pending.values()) done({error:{message:`Chrome exited: ${code ?? signal} ${errors}`}}); pending.clear(); });
const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
  if (chrome.exitCode !== null || chrome.signalCode !== null) return reject(Error(`Chrome exited: ${chrome.exitCode ?? chrome.signalCode} ${errors}`));
  const id = ++serial, timeout = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method} ${errors}`)); }, 60000);
  pending.set(id, m => { clearTimeout(timeout); m.error ? reject(Error(`${method}: ${m.error.message}`)) : resolve(m.result); });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(!browser && session ? { sessionId: session } : {}) }) + "\0");
});
chrome.stdio[4].setEncoding("utf8").on("data", d => {
  buffer += d.toString(); let at;
  while ((at = buffer.indexOf("\0")) >= 0) {
    const raw = buffer.slice(0, at); buffer = buffer.slice(at + 1); if (!raw) continue;
    const m = JSON.parse(raw);
    if (m.id) { const done = pending.get(m.id); pending.delete(m.id); done?.(m); }
    else {
      listeners.get(m.method)?.(m.params);
    }
  }
});
const evaluate = async expression => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result?.value;
};
const wait = async expression => {
  for (let i = 0; i < 120; i++) { const r = await evaluate(expression); if (r) return r; await sleep(500); }
  throw Error(`Wait failed: ${expression}`);
};

function install() {
  const m = window.xn = { events: [], frames: [], tasks: [], issues: [], keys: 0, count: 0 };
  const mark = (type, value) => m.events.push({ at: performance.now(), type, value });
  addEventListener("unhandledrejection", e => m.issues.push({at:performance.now(), type:e.type, message:String(e.reason), stack:e.reason?.stack}));
  addEventListener("error", e => {
    if (e.target !== window) m.issues.push({at:performance.now(), type:"resource", message:e.target.currentSrc || e.target.src || e.target.href, stack:e.error?.stack ?? null});
  }, true);
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) m.tasks.push({at:e.startTime, ms:e.duration});
  }).observe({type:"longtask", buffered:true});
  let previous, programs, phase, boss, last = {}, paused;
  function frame(t) {
    requestAnimationFrame(frame);
    const ic = window.__ic;
    if (!ic?.ready) return;
    const w = ic.world(), {tally, telegraphs} = ic.events();
    if (!w || !tally) return;
    m.start ??= t;
    if (t - previous > 50.001) m.frames.push({at:previous, ms:+(t-previous).toFixed(2)});
    previous = t;
    m.count++;
    if (phase !== w.phase) mark("ui-phase", phase = w.phase);
    if (w.waves.bossStarted && !m.boss) {
      m.boss = w.beasts.list.find(b => b.alive && b.tier === "boss")?.species;
      if (m.boss) mark("boss-entry", m.boss);
    }
    if (w.boss.phase !== boss) mark("boss-phase", boss = w.boss.phase);
    const n = ic.memory().programs;
    if (n > programs) mark("programs", n-programs);
    programs = n;
    for (const [key,row] of Object.entries(telegraphs)) tally["attack:"+key] = row.n;
    for (const key in tally) if (last[key] !== tally[key]) mark(key, key === "wave-start" ? w.waves.index : tally[key]-(last[key]||0));
    last = tally;
  }
  requestAnimationFrame(frame);
  let next = 0, pouch = "", trial = "", lastCommand = 0;
  window.step = () => {
    const ic = window.__ic, w = ic.world(), now = performance.now();
    const phase = w.phase, wave = w.waves.index;
    const state = {phase, wave, keys:m.keys, boss:m.boss, spikes:m.frames.length};
    if (["victory","defeat"].includes(phase)) return state;
    const pause = ic.state().paused;
    if (pause !== paused) mark("paused", paused = pause);
    if (pause) return state;
    if (w.cardOffer || phase === "break") {
      if (now-lastCommand > 200) {
        const c = w.cardOffer ? {type:"card",seat:0,pick:w.cardOffer.pick,choice:"pass"} : {type:"continue"};
        mark("ui-command", c);
        ic.send(c);
        lastCommand = now;
      }
      return state;
    }
    if (now < next) return state;
    const tr = ic.trialState();
    if (tr.open) {
      if (!trial) {
        const answers = tr.sheet.items.map(i=>i.answer);
        trial = answers.join(tr.sheet.kind === "scripture" ? " " : "");
        mark("ui-trial",tr.kind);
      }
      if (document.querySelector('[data-role="realm"]')?.dataset.submitted === "false") {
        state.key = trial[0];
        trial = trial.slice(1);
      }
    } else {
      trial = "";
      const bar = ic.words();
      if (!bar?.live) return state;
      const held = bar.slots[4];
      if (held?.state === "ultimate-ready" && w.casts.prepared[0]) {
        const {x,z} = ic.local();
        const range = 14 * 60_000; // A: school-kiem slot 5, metres to sim units.
        if (w.beasts.list.some(b => b.alive && (b.x-x)**2 + (b.z-z)**2 <= range*range)) {
          mark("ultimate",ic.send({type:"ultimate",seat:0,origin:{x,z},aim:null}));
        }
      }
      const typing = bar.slots.find(s=>s.state==="typing");
      if (!typing && !pouch) {
        const cell = [...document.querySelectorAll("[data-pouch-uid]")].find(c=>c.style.getPropertyValue("--pouch-opacity")==="1" && c.ariaLabel?.includes("; type "));
        if (cell) {
          pouch = cell.ariaLabel.split("; type ")[1];
          mark("skill",cell.ariaLabel);
        }
      }
      if (pouch) {
        state.key = pouch[0];
        pouch = pouch.slice(1);
      } else {
        const s = typing ?? [4,3,1,2,0].map(i=>bar.slots[i]).find(s=>s?.state==="ready" && s.text && !s.preview);
        if (s) {
          if (!s.typed) mark("skill",s.label);
          state.key = s.text[s.typed];
        }
      }
    }
    if (state.key) {
      m.keys++;
      next = Math.max(next+60000/225,now+235);
    }
    return state;
  };
}
async function press(key) {
  if (key.length===1) key=key.toLowerCase();
  const code = /^[0-9]$/.test(key) ? "Digit"+key : key===" " ? "Space" : key.length===1 ? "Key"+key.toUpperCase() : key;
  for (const type of ["keyDown","keyUp"]) await send("Input.dispatchKeyEvent",{type,key,code,...(type==="keyDown" && key.length===1 ? {text:key} : {})});
}

async function match(run) {
  const url = "http://127.0.0.1:3026/?" + (run==="B" ? "mode=survival&arena=open&spawn=front&skills=talisman&" : "mode=heart&")+"debug=1&seed=1&preset=relax&review=0&speech=0";
  const {browserContextId} = await send("Target.createBrowserContext",{},true);
  try {
    const {targetId} = await send("Target.createTarget",{url:"about:blank",browserContextId},true);
    session = (await send("Target.attachToTarget",{targetId,flatten:true},true)).sessionId;
    const issues=[], network=[], requests=new Map();
    const issue=(type,timestamp,message,stack)=>issues.push({type,at:timestamp,message,stack:stack??null});
    listeners.set("Runtime.exceptionThrown",({timestamp,exceptionDetails:e})=>issue("exception",timestamp,e.exception?.description??e.text,e.stackTrace));
    listeners.set("Runtime.consoleAPICalled",e=>{
      if (["warning","error"].includes(e.type)) issue(e.type,e.timestamp,e.args.map(a=>a.value??a.description??a.type).join(" "),e.stackTrace);
    });
    listeners.set("Log.entryAdded",({entry:e})=>{
      if (["warning","error"].includes(e.level)) issue(e.source+"-"+e.level,e.timestamp,e.text+" "+(e.url??""),e.stackTrace);
    });
    listeners.set("Network.requestWillBeSent",e=>{
      const item={url:e.request.url.slice(0,500),at:e.wallTime*1000};
      requests.set(e.requestId,{item,offset:item.at-e.timestamp*1000,stack:e.initiator.stack});
      network.push(item);
    });
    listeners.set("Network.responseReceived",e=>{
      const r=requests.get(e.requestId);
      if (r) {
        r.item.status=e.response.status;
        if (r.item.status>=400) issue("HTTP "+r.item.status,r.offset+e.timestamp*1000,r.item.url,r.stack);
      }
    });
    for (const kind of ["loadingFinished","loadingFailed"]) listeners.set("Network."+kind,e=>{
      const r=requests.get(e.requestId);
      if (!r) return;
      r.item.end=r.offset+e.timestamp*1000;
      if (e.errorText) issue("network",r.item.end,[r.item.url,e.errorText,e.corsErrorStatus?.corsError].join(" "),r.stack);
    });
    for (const domain of ["Page","Runtime","Network","Log"]) await send(domain+".enable");
    await send("Emulation.setDeviceMetricsOverride",{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
    await send("Emulation.setFocusEmulationEnabled",{enabled:true});
    await send("Page.addScriptToEvaluateOnNewDocument",{source:"("+install+")()"});
    await send("Page.navigate",{url});
    const digit=await wait("Array.from(document.querySelectorAll('.ic-pace__row')).findIndex(n=>n.textContent.includes('45 WPM'))+1");
    await press(String(digit));
    await wait("window.__ic?.ready && window.xn?.start");
    const meta=await evaluate("({origin:performance.timeOrigin,width:innerWidth,height:innerHeight,quality:__ic.state().quality,preset:__ic.state().preset,seed:__ic.state().seed})");
    console.log(run,meta,issues.slice(0,2));
    await press("Enter");
    const started=Date.now();
    let last="", log=0, state;
    while (Date.now()-started<1100000) {
      state=await evaluate("step()");
      if (state.phase!==last || Date.now()>log) {
        console.log(run,Math.round((Date.now()-started)/1000),state,await evaluate("__ic.events().casts"),issues.length);
        last=state.phase;
        log=Date.now()+30000;
      }
      if (["victory","defeat"].includes(state.phase)) break;
      if (state.key) await press(state.key);
      if (Date.now()-started>30000 && state.phase==="prep") throw Error(JSON.stringify(await evaluate("__ic.state()")));
      await sleep(state.key?225:25);
    }
    await sleep(550);
    const data=await evaluate("({...xn, end:performance.now(), summary:__ic.events()})");
    for (const issue of issues) issue.at-=meta.origin;
    for (const r of network) {
      r.at-=meta.origin;
      if (r.end) r.end-=meta.origin;
    }
    data.issues.push(...issues);
    const waves=data.events.filter(e=>e.type==="wave-start").map(e=>e.value);
    const pass=waves.join()==="1,2,3,4,5,6" && data.boss===(run==="A"?"thiet-boi-lang-vuong":"tuong-lieu") && state.phase==="victory";
    for (const f of data.frames) {
      const near=t=>t>=f.at-300 && t<=f.at+f.ms+300;
      const ids=(a,fn)=>a.flatMap((e,i)=>fn(e)?[i]:[]);
      f.events=ids(data.events,e=>near(e.at));
      f.network=ids(network,r=>near(r.at)||near(r.end));
      f.tasks=ids(data.tasks,t=>t.at<=f.at+f.ms && t.at+t.ms>=f.at);
    }
    return {run,url,meta,state,waves,pass,network,...data};
  } catch (e) {
    console.error(issues.slice(0,3),await evaluate("document.body.innerText.slice(0,400)"));
    throw e;
  } finally {
    await send("Target.disposeBrowserContext",{browserContextId},true);
    listeners.clear();
  }
}
try {
  for (const label of process.argv.includes("--pair") ? ["before","after"] : ["before"]) {
    if (label==="after") {
      console.log("Enter to replay");
      const input=createInterface({input:process.stdin});
      const timeout=setTimeout(()=>input.close(),900000);
      const [line]=await Promise.race([once(input,"line"),once(input,"close")]);
      clearTimeout(timeout);
      input.close();
      if (line===undefined) break;
    }
    for (const run of runs) {
      const attempts=[];
      do {
        const result=await match(run);
        attempts.push(result);
        console.log(label,run,result.pass,result.waves,result.boss,result.state);
        await writeFile(join(out,"run-"+run+"-"+label+".json"),JSON.stringify({attempts}));
      } while (attempts.at(-1).state.phase==="defeat" && attempts.length<2);
    }
  }
} finally {
  if (chrome.exitCode===null && !chrome.signalCode) {
    const closed=once(chrome,"exit");
    await send("Browser.close",{},true).catch(e=>console.error(e.message));
    const kill=setTimeout(()=>chrome.kill("SIGKILL"),5000);
    await closed;
    clearTimeout(kill);
  }
  await rm(profile,{recursive:true,force:true,maxRetries:4});
}
