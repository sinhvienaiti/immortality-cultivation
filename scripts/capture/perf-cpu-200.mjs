/** xa80: one isolated browser, deterministic 200-beast pressure, exclusive CPU spans. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { createServer } from "vite";
import ts from "typescript";
const out = process.env.OUT;
if (!out || !process.env.QUEUE) throw Error("OUT and QUEUE are required");
await mkdir(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const native = true;
// Instrument served code only: no edits to sim, actor, VFX or production output.
const server = await createServer({ server: { port: 3023, strictPort: true, hmr: false }, plugins: [{
  name: "xa80-cpu-spans", enforce: "pre", transform(code, id) {
    if (!id.includes("/src/") || !id.endsWith(".ts")) return;
    const file = id.split("/src/")[1];
    const names = file === "sim/world.ts" ? { step: "sim" }
      : file === "sim/beasts.ts" ? { stepBeasts: "ai" }
      : file === "sim/survival-seek.ts" ? { separateSurvivalBeasts: "collision" }
      : file === "view/actors.ts" ? { frame: "actors" }
      : file.startsWith("ui/") ? { frame: "ui" }
      : file === "app/app.ts" ? { send: "typing" } : null;
    if (!names) return;
    const ast = ts.createSourceFile(id, code, ts.ScriptTarget.Latest, true);
    const edits = [];
    const visit = node => {
      if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) && node.body && node.body.statements.length && node.name && names[node.name.getText(ast)]) {
        const name = names[node.name.getText(ast)];
        edits.push([node.body.getStart(ast) + 1, `globalThis.__cpu200?.enter("${name}");try{`]);
        edits.push([node.body.end - 1, `}finally{globalThis.__cpu200?.leave("${name}");}`]);
      }
      ts.forEachChild(node, visit);
    };
    visit(ast);
    if (!edits.length) return;
    for (const [at, text] of edits.sort((a,b)=>b[0]-a[0])) code=code.slice(0,at)+text+code.slice(at);
    return { code, map: null };
  }
}] });
await server.listen();
const profile = await mkdtemp("/tmp/prof-xa80-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-gpu-blocklist", "--use-angle=metal",
  ...(!native ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []), "--autoplay-policy=no-user-gesture-required",
  "--window-size=1920,1080", `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let serial = 0, session, buffer = "", errors = "";
const pending = new Map(), listeners = new Map(), exceptions = [], networkErrors = [], warnings = [];
chrome.stderr.on("data", d => { errors = (errors + d).slice(-3000); });
const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
  const id = ++serial, timeout = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method} ${errors}`)); }, 60000);
  pending.set(id, m => { clearTimeout(timeout); m.error ? reject(Error(`${method}: ${m.error.message}`)) : resolve(m.result); });
  chrome.stdio[3].write(JSON.stringify({ id, method, params, ...(!browser && session ? { sessionId: session } : {}) }) + "\0");
});
chrome.stdio[4].on("data", d => {
  buffer += d.toString(); let at;
  while ((at = buffer.indexOf("\0")) >= 0) {
    const raw = buffer.slice(0, at); buffer = buffer.slice(at + 1); if (!raw) continue;
    const m = JSON.parse(raw);
    if (m.id) { const done = pending.get(m.id); pending.delete(m.id); done?.(m); }
    else {
      listeners.get(m.method)?.(m.params);
      if (m.method === "Runtime.exceptionThrown") exceptions.push(m.params.exceptionDetails);
      if (m.method === "Runtime.consoleAPICalled" && ["warning","error"].includes(m.params.type) && warnings.length < 40) warnings.push(m.params.args.map(a=>a.value??a.description??"").join(" ").slice(0,1000));
      if (m.method === "Network.responseReceived" && m.params.response.status >= 400) networkErrors.push(`${m.params.response.status} ${m.params.response.url}`);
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


function meter() {
  const names = ["sim", "ai", "collision", "actors", "ui", "typing"];
  const sums = Object.fromEntries(names.map(n=>[n,0]));
  const stackNames=[], stackTimes=[];
  let depth=0, previous=0;
  const rows=[];
  const m=window.__cpu200={enabled:false,rows,
    enter(name) { const now=performance.now();if(depth) sums[stackNames[depth-1]]+=now-stackTimes[depth-1];stackNames[depth]=name;stackTimes[depth++]=now; },
    leave(name) {const now=performance.now();sums[name]+=now-stackTimes[--depth];if(depth)stackTimes[depth-1]=now;}
  };
  const raf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>raf(t=>{
    for(const n of names)sums[n]=0;
    const start=performance.now();cb(t);const end=performance.now();
    if(m.enabled)rows.push({at:start,cpu:end-start,raf:previous?t-previous:0,...sums,live:window.__ic.world().beasts.live,heap:performance.memory?.usedJSHeapSize??null});
    previous=t;
  });
}
const quant=(a,p)=>{a=[...a].sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(a.length*p))]??0;};
const stats=a=>({p50:quant(a,.5),p95:quant(a,.95),over33:a.filter(x=>x>33).length,over50:a.filter(x=>x>50).length});
try {
 for (;;) {
  const queue=JSON.parse(await readFile(process.env.QUEUE,"utf8"));
  if(!queue.length){await sleep(1000);continue;}
  const job=queue.shift();await writeFile(process.env.QUEUE,JSON.stringify(queue));
  if(job.stop)break;
  const target=await send("Target.createTarget",{url:"about:blank"},true);
  session=(await send("Target.attachToTarget",{targetId:target.targetId,flatten:true},true)).sessionId;
  exceptions.length=networkErrors.length=warnings.length=0;
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride",{width:1920,height:1080,deviceScaleFactor:1,mobile:false});
  await send("Emulation.setFocusEmulationEnabled",{enabled:true});
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`(${meter.toString()})()`});
  await send("Page.navigate",{url:`http://127.0.0.1:3023/?mode=survival&skills=talisman&arena=open&debug=1&q=${job.quality}&seed=80&wpm=70&review=0&speech=0`});
  await wait("window.__ic?.ready");
  await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter"});
  await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter"});
  await wait("!window.__ic.state().countdown && !window.__ic.state().paused");
  await evaluate(`(async()=>{
    const {spawnBeast}=await import('/src/sim/spawn.ts');
    const w=window.__ic.world(),l=window.__ic.local();
    w.phase='wave';w.phaseEndsAt=1000000;w.spawn.pending.length=0;w.waves.groupsSpawned=0;
    w.survival.portals.length=0;w.survival.portalCount=0;
    for(let i=w.beasts.live;i<200;i++){
      const b=spawnBeast(w,['thach-thu','phong-lang','thiet-giap-tru'][i%3],'A',{wave:0,x:l.x+(i%20-10)*180000,z:l.z-600000-Math.floor(i/20)*180000});
      b.hp=b.hpMax=100000000;
    }
    l.hp=l.hpMax=100000000;
    window.__cpuFixture=setInterval(()=>{l.hp=100000000;},100);
  })()`);
  await sleep(12000);
  await send("Profiler.enable");await send("Profiler.start");
  await send("HeapProfiler.enable");await send("HeapProfiler.startSampling",{samplingInterval:32768,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
  let traceResolve;const traceComplete=new Promise(r=>traceResolve=r);
  listeners.set("Tracing.tracingComplete",traceResolve);
  await send("Tracing.start",{transferMode:"ReturnAsStream",traceConfig:{includedCategories:["v8","devtools.timeline"],excludedCategories:["*"]}},true);
  await evaluate("window.__cpu200.rows.length=0;window.__cpu200.enabled=true");
  // Partial words exercise actual key routing without clearing the 200-beast fixture.
  for(let i=0;i<30;i++){
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"a",code:"KeyA",text:"a"});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"a",code:"KeyA"});
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Backspace",code:"Backspace"});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Backspace",code:"Backspace"});
    await sleep(1000);
  }
  const data=await evaluate("(()=>{window.__cpu200.enabled=false;clearInterval(window.__cpuFixture);return {rows:window.__cpu200.rows,state:window.__ic.state(),gpu:window.__ic.perf()};})()");
  const {profile:cpu}=await send("Profiler.stop");
  const {profile:heap}=await send("HeapProfiler.stopSampling");
  await send("Tracing.end",{},true);const {stream}=await traceComplete;
  const parts=[];for(;;){const r=await send("IO.read",{handle:stream,size:1048576},true);parts.push(Buffer.from(r.data,r.base64Encoded?'base64':'utf8'));if(r.eof)break;}
  await send("IO.close",{handle:stream},true);
  const trace=JSON.parse(Buffer.concat(parts).toString());
  const start=data.rows[0].at*1000,end=data.rows.at(-1).at*1000;
  const gc=trace.traceEvents.filter(e=>e.ph==='X'&&/^(MinorGC|MajorGC)$/.test(e.name));
  // Timeline timestamps use a different origin; total capture span is the same interval plus stop overhead.
  const allocationBytes=heap.samples.reduce((sum,s)=>sum+s.size,0);
  const result={job,browser:await send("Browser.getVersion",{},true),viewport:[1920,1080],dpr:1,seed:80,seconds:(end-start)/1e6,
    frames:data.rows.length,live:[Math.min(...data.rows.map(r=>r.live)),Math.max(...data.rows.map(r=>r.live))],
    metrics:Object.fromEntries(['cpu','raf','sim','ai','collision','actors','ui','typing'].map(n=>[n,stats(data.rows.map(r=>r[n]))])),
    allocation:{sampledBytes:allocationBytes,estimatedBytesPerFrame:allocationBytes/data.rows.length},gc:{count:gc.length,totalMs:gc.reduce((s,e)=>s+e.dur/1000,0),events:gc},exceptions,networkErrors,warnings,...data};
  const stem=`${job.label}-${job.quality}`;
  await writeFile(join(out,stem+'.json'),JSON.stringify(result));
  await writeFile(join(out,stem+'-cpu.json.gz'),gzipSync(JSON.stringify(cpu)));
  await writeFile(join(out,stem+'-heap.json.gz'),gzipSync(JSON.stringify(heap)));
  await writeFile(join(out,stem+'-trace.json.gz'),gzipSync(JSON.stringify(trace)));
  console.log(JSON.stringify({done:stem,frames:result.frames,live:result.live,metrics:result.metrics,allocation:result.allocation,gc:result.gc.count,errors:exceptions}));
  await send("Target.closeTarget",{targetId:target.targetId},true);
 }
} finally {
 try{await send("Browser.close",{},true);}catch{}
 if(chrome.exitCode===null){chrome.kill("SIGTERM");await Promise.race([once(chrome,"exit"),sleep(2000)]);}
 if(chrome.exitCode===null)chrome.kill("SIGKILL");
 await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:300});
 await server.close();
}
