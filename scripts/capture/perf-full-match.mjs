/** xa29: built-host survival workload, native uncapped rAF, CDP trace and separate video pass. */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip, gzipSync } from "node:zlib";
import { pipelineMeter } from "./pipeline-meter.mjs";
import { takeSkill } from "./lib/capture-core.mjs";

const out = process.env.OUT ?? "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-11-30/tu-tien/perf-full-match";
let quality = process.env.Q ?? "medium", label = process.env.LABEL ?? "before", scenario = process.env.CASE ?? "match";
const seconds = Number(process.env.SECONDS ?? 900), video = process.env.VIDEO === "1";
const diagnostic = process.env.DIAG === "1";
const native = process.env.NATIVE === "1";
const traceSeconds = Number(process.env.TRACE_SECONDS ?? 45);
const traceDelay = Number(process.env.TRACE_DELAY ?? 0);
const sleep = ms => new Promise(r => setTimeout(r, ms));
await mkdir(out, { recursive: true });
const profile = await mkdtemp("/tmp/prof-xa77-");
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--use-mock-keychain", "--password-store=basic", "--disable-features=DialMediaRouteProvider", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-gpu-blocklist", "--use-angle=metal",
  ...(!native ? ["--disable-gpu-vsync", "--disable-frame-rate-limit"] : []), "--autoplay-policy=no-user-gesture-required",
  "--window-size=1920,1080", `--user-data-dir=${profile}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
let serial = 0, session, buffer = "", errors = "";
const pending = new Map(), listeners = new Map(), exceptions = [], networkErrors = [], warnings = [];
chrome.stderr.on("data", d => { errors = (errors + d).slice(-3000); });
chrome.on("exit", (code, signal) => { for (const done of pending.values()) done({error:{message:`Chrome exited: ${code ?? signal} ${errors}`}}); pending.clear(); });
const send = (method, params = {}, browser = false) => new Promise((resolve, reject) => {
  if (chrome.exitCode !== null || chrome.signalCode !== null) return reject(Error(`Chrome exited: ${chrome.exitCode ?? chrome.signalCode} ${errors}`));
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
if (process.env.CONTROL === "1") globalThis.__perfControl = { send, evaluate, setSession: value => { session = value; } };
const wait = async expression => {
  for (let i = 0; i < 120; i++) { const r = await evaluate(expression); if (r) return r; await sleep(500); }
  throw Error(`Wait failed: ${expression}`);
};

// Meter GL submissions and allocated texture storage, including render targets. No GPU readback or clock replacement.
function meter() {
  performance.setResourceTimingBufferSize(10000);
  const m = window.__matchMeter = { frameData: new Float64Array(500000 * 10), frameCount: 0, uploadCounts: {}, uploads: [], shaders: [], textures: new Map(), bytes: 0, calls: 0, triangles: 0, started: 0, previous: 0, enabled: false };
  const proto = WebGL2RenderingContext.prototype;
  m.longTasks = []; new PerformanceObserver(list => { if (m.enabled) for (const e of list.getEntries()) m.longTasks.push({at:e.startTime-m.started,ms:e.duration,name:e.name}); }).observe({type:"longtask",buffered:true});
  let bound = null;
  const wrap = (name, before, after) => { const old = proto[name]; proto[name] = function() { const a=arguments; before?.call(this, a); const r = old.apply(this, a); after?.call(this, a, r); return r; }; };
  wrap("bindTexture", a => { bound = a[1]; });
  const take = (bytes, level = 0) => {
    if (!bound) return;
    let levels = m.textures.get(bound); if (!levels) { levels = new Map(); m.textures.set(bound, levels); }
    const old = levels.get(level) ?? 0; levels.set(level, bytes); m.bytes += bytes - old;
  };
  const bpp = f => ({ 33321: 1, 33323: 2, 32849: 3, 32856: 4, 34842: 8, 34836: 16, 33327: 4, 33325: 2, 36012: 4, 35056: 4 })[f] ?? 4;
  for (const name of ["texImage2D", "texStorage2D", "compressedTexImage2D", "texSubImage2D", "compressedTexSubImage2D"]) {
    let at = 0;
    wrap(name, () => { at = performance.now(); }, a => {
      const ms = performance.now() - at;
      if (name === "texStorage2D") { let w = a[3], h = a[4]; for (let l = 0; l < a[1]; l++) { take(w * h * bpp(a[2]), l); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } }
      if (name === "texImage2D") { const image = a.length < 9 ? a[5] : null; take((image?.width ?? a[3]) * (image?.height ?? a[4]) * bpp(a[2]), a[1]); }
      if (name === "compressedTexImage2D") take(a[6]?.byteLength ?? a[6] ?? 0, a[1]);
      if (m.enabled) {
        m.uploadCounts[name] = (m.uploadCounts[name] ?? 0) + 1;
        if (name.includes("SubImage") && ms < 1) return;
        const source = name === "texSubImage2D" && a.length === 7 ? a[6] : name === "texImage2D" && a.length === 6 ? a[5] : null;
        const url = source?.currentSrc ?? source?.src;
        m.uploads.push({ at: at - m.started, name, ms, width: source?.width ?? a[name === "texSubImage2D" ? 4 : 3], height: source?.height ?? a[name === "texSubImage2D" ? 5 : 4], ...(url?.startsWith("http") ? { url } : {}) });
      }
    });
  }
  wrap("deleteTexture", a => { const levels = m.textures.get(a[0]); if (levels) for (const bytes of levels.values()) m.bytes -= bytes; m.textures.delete(a[0]); });
  for (const name of ["compileShader", "linkProgram"]) { let at = 0; wrap(name, () => { at = performance.now(); }, () => { if (m.enabled) m.shaders.push({ name, at: at - m.started, ms: performance.now() - at }); }); }
  for (const name of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) wrap(name, function(a) {
    if (!m.calls) m.width = this.canvas.width;
    m.calls++; const count = name.includes("Elements") ? a[1] : a[2], instances = name.endsWith("Instanced") ? a[name.includes("Elements") ? 4 : 3] : 1;
    if (a[0] === 4) m.triangles += count / 3 * instances;
    else if (a[0] === 5 || a[0] === 6) m.triangles += Math.max(0, count - 2) * instances;
  });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = callback => raf(time => {
    const start = performance.now(); m.calls = m.triangles = 0;
    callback(time);
    if (m.enabled && m.calls) {
      const w = window.__ic?.world();
      const at = m.frameCount++ * 10, data = m.frameData;
      if (at + 10 > data.length) throw Error("Frame capture capacity exceeded");
      data[at] = start - m.started; data[at+1] = m.previous ? start - m.previous : 0;
      data[at+2] = performance.now() - start; data[at+3] = m.calls; data[at+4] = m.triangles;
      data[at+5] = m.bytes; data[at+6] = w?.tick; data[at+7] = w?.beasts.live;
      data[at+8] = m.width; data[at+9] = m.rafPrevious ? time - m.rafPrevious : 0;
      m.previous = start;
      m.rafPrevious = time;
    }
  });
}

function stallMeter() {
  const m = window.__matchMeter; m.glStalls = [];
  const proto = WebGL2RenderingContext.prototype;
  const uniforms = new WeakMap();
  const location = proto.getUniformLocation;
  proto.getUniformLocation = function(...args) { const value = location.apply(this, args); if (value) uniforms.set(value, args[1]); return value; };
  const methods = new Set();
  for (let p = proto; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const name of Object.getOwnPropertyNames(p)) if (name !== "constructor" && typeof Object.getOwnPropertyDescriptor(p, name)?.value === "function") methods.add(name);
  }
  for (const name of methods) {
    const old = proto[name];
    proto[name] = function() { const args=arguments;
      const at = performance.now(), result = old.apply(this, args), ms = performance.now() - at;
      if (m.enabled && ms > 8) m.glStalls.push({ name, at: at - m.started, ms,
        ...(name.startsWith("uniform") ? { uniform: uniforms.get(args[0]), length: args[1]?.length } : {}),
        ...(name === "bufferSubData" ? { bytes: args[2]?.byteLength, target: args[0], ...(m.attributeOrigins ? { attribute: m.attributeOrigins.get(args[2]), offset: args[3], count: args[4] } : {}) } : {}),
        ...(ms > 30 ? { stack: new Error().stack } : {}),
        ...(name.startsWith("draw") && ms > 30 ? { shaders: this.getAttachedShaders(this.getParameter(this.CURRENT_PROGRAM)).map(s => this.getShaderSource(s).slice(0, 7000)) } : {}),
        ...(name === "getProgramInfoLog" && ms > 30 ? { shaders: this.getAttachedShaders(args[0]).map(s => this.getShaderSource(s).slice(0, 5500)) } : {}) });
      return result;
    };
  }
}

function neckParity(cfg) {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { antialias:false });
  if (!gl) throw Error("No WebGL2 for vertex parity");
  const shader = (type, source) => { const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s; };
  const vs=shader(gl.VERTEX_SHADER,`#version 300 es\nprecision highp float;in vec3 aPos,aNormal;${cfg.shader}\nout vec3 gotPosition,gotNormal;void main(){gotPosition=xlPosition(aPos);gotNormal=xlNormal(aNormal,aPos.y);gl_Position=vec4(0,0,0,1);}`);
  const fs=shader(gl.FRAGMENT_SHADER,"#version 300 es\nprecision highp float;out vec4 c;void main(){c=vec4(0);}");
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.transformFeedbackVaryings(program,["gotPosition","gotNormal"],gl.INTERLEAVED_ATTRIBS);gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program); const vao=gl.createVertexArray();gl.bindVertexArray(vao);
  const buffers=[];
  for(const [name,values] of [["aPos",cfg.positions],["aNormal",cfg.normals]]){const b=gl.createBuffer();buffers.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);const at=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,3,gl.FLOAT,false,0,0);}
  const tf=gl.createTransformFeedback(), output=gl.createBuffer(), n=cfg.positions.length/3;buffers.push(output);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,output);gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,n*24,gl.DYNAMIC_READ);gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,output);
  const data=new Float32Array(n*6), rows=[];
  for(const frame of cfg.frames){
    for(const [name,value] of Object.entries(frame.uniforms)){
      const at=gl.getUniformLocation(program,name+(Array.isArray(value)?"[0]":""));
      if(Array.isArray(value)){const packed=new Float32Array(value);if(["xlP","xlD","xlZ","xlT"].includes(name))gl.uniform3fv(at,packed);else gl.uniform1fv(at,packed);}else gl.uniform1f(at,value);
    }
    gl.enable(gl.RASTERIZER_DISCARD);gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,n);gl.endTransformFeedback();gl.disable(gl.RASTERIZER_DISCARD);gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,output);gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,data);
    let maxPosition=0,maxNormal=0,badPositions=0,badNormals=0,worst=null;
    for(let i=0;i<n;i++){
      const x=cfg.positions[i*3],y=cfg.positions[i*3+1],z=cfg.positions[i*3+2],f=Math.max(0,Math.min(1,(y-frame.slide)/frame.length))*48,k=Math.min(47,Math.floor(f)),t=f-k,excess=Math.max(0,y-frame.slide-frame.length);
      for(let c=0;c<3;c++){
        const p=Math.fround(frame.t[48*3+c]*excess+frame.p[k*3+c]+(frame.p[(k+1)*3+c]-frame.p[k*3+c])*t+(frame.d[k*3+c]+(frame.d[(k+1)*3+c]-frame.d[k*3+c])*t)*x+(frame.z[k*3+c]+(frame.z[(k+1)*3+c]-frame.z[k*3+c])*t)*z);
        const normal=Math.fround(frame.d[k*3+c]*cfg.normals[i*3]+frame.t[k*3+c]*cfg.normals[i*3+1]+frame.z[k*3+c]*cfg.normals[i*3+2]);
        const dp=Math.abs(p-data[i*6+c]),dn=Math.abs(normal-data[i*6+3+c]);
        maxPosition=Math.max(maxPosition,dp);if(dp>1e-4)badPositions++;
        if(dn>maxNormal){maxNormal=dn;worst={vertex:i,y,cpuBand:k,expected:normal,actual:data[i*6+3+c]};}if(dn>1e-4)badNormals++;
      }
    }
    rows.push({length:frame.length,slide:frame.slide,vertices:n,maxPosition,maxNormal,badPositions,badNormals,worst});
  }
  const ext=gl.getExtension("WEBGL_debug_renderer_info"),gpu=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),error=gl.getError();
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);for(const b of buffers)gl.deleteBuffer(b);gl.deleteTransformFeedback(tf);gl.deleteVertexArray(vao);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return {gpu,error,rows,pass:error===0&&rows.every(r=>r.badPositions===0&&r.badNormals===0)};
}

// A fast typist with actual local movement and normal commands. The sim's numbers and clock remain unchanged.
function bot(crowd = false) {
  const ic = window.__ic, w = ic.world();
  const state = window.__matchBot = { maxLive: 0, marks: [], stopped: false, lastWord: "", nextKey: 0, lastMove: 0 };
  const move = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, key: code, bubbles: true }));
  let previousMask = 0;
  const setMask = mask => { ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].forEach((k, i) => { if ((mask & (1 << i)) !== (previousMask & (1 << i))) move(k, !!(mask & (1 << i))); }); previousMask = mask; };
  const mark = (name, data = {}) => state.marks.push({ name, at: performance.now() - window.__matchMeter.started, tick: w.tick, ...data });
  let lastWave = -1, lastPhase = "", crowdDone = !crowd;
  const frostCasts = new Set();
  state.timer = setInterval(() => {
    if (state.stopped) return;
    const now = performance.now(), l = ic.local();
    state.maxLive = Math.max(state.maxLive, w.beasts.live);
    for (const cast of w.skills.frostLances ?? []) if (!frostCasts.has(cast.id)) { frostCasts.add(cast.id); mark("frost-rain", { id: cast.id }); }
    if (w.waves.index !== lastWave) { lastWave = w.waves.index; mark("wave", { wave: lastWave }); }
    if (w.phase !== lastPhase) { lastPhase = w.phase; mark("phase", { phase: lastPhase }); }
    if (ic.state().finished) { state.stopped = true; setMask(0); mark("finished"); return; }
    if (w.cardOffer) { const offer = w.cardOffer; ic.send({ type: "card", seat: 0, pick: offer.pick, choice: "pass" }); }
    if (w.phase === "prep") { ic.send({ type: "start" }); return; }
    if (w.talismans?.realm) {
      const r = w.talismans.realm;
      ic.send({ type: "trial-result", uid: r.uid, seat: 0, accBps: 10000, speedBps: 10000, questionErrors: 0, slips: 0, timedOut: false, quit: false, keysDigest: "00000000" }); return;
    }
    if (now - state.lastMove > 250) {
      state.lastMove = now;
      const drops = w.talismans?.ground?.filter(d => !d.picked) ?? [];
      const distance = b => (b.x-l.x)**2+(b.z-l.z)**2;
      const target = drops.sort((a,b)=>distance(a)-distance(b))[0] ?? (w.phase === "boss" ? w.beasts.list.filter(b=>b.alive).sort((a,b)=>distance(a)-distance(b))[0] : null);
      let mask = 0;
      if (target) { const dx = target.x - l.x, dz = target.z - l.z, margin = target.boss ? 120000 : 18000; mask = (Math.abs(dx) > margin ? dx > 0 ? 8 : 4 : 0) | (Math.abs(dz) > margin ? dz > 0 ? 2 : 1 : 0); }
      setMask(mask);
    }
    if (!crowdDone && w.waves.index >= 3 && w.phase === "wave") {
      if (w.beasts.live >= 25 || ic.state().heart < 250) {
        crowdDone = true; mark("crowd-pressure", { live: w.beasts.live });
      } else state.nextKey = now + 100;
    }
    if (now < state.nextKey || l.down) return;
    const nearest = w.beasts.list.filter(b=>b.alive).sort((a,b)=>(a.x-l.x)**2+(a.z-l.z)**2-(b.x-l.x)**2-(b.z-l.z)**2)[0];
    const aim = nearest ? {x:nearest.x,z:nearest.z} : null;
    if(w.words.live.some(t=>t.seat===0&&t.slot===5&&t.state==='held')) ic.send({type:'ultimate',seat:0,origin:{x:l.x,z:l.z},aim});
    const words = w.words.live.filter(t => t.seat === 0 && t.kitSlot >= 0 && !t.jammed && (t.state === "ready" || t.state === "typing"));
    const locked = words.find(t => t.state === "typing");
    const word = locked ?? words.sort((a,b) => (a.kind === "talisman" ? -20 : a.slot === 4 ? -10 : a.slot === 2 ? -5 : a.slot === 3 ? -2 : a.slot ?? 20) - (b.kind === "talisman" ? -20 : b.slot === 4 ? -10 : b.slot === 2 ? -5 : b.slot === 3 ? -2 : b.slot ?? 20))[0];
    if (!word) return;
    if (word.state === "held") { ic.send({ type: "ultimate", seat: 0, origin: { x: l.x, z: l.z }, aim: null }); return; }
    const ch = word.text[word.typed]?.toLowerCase(), letter = ch?.charCodeAt(0) - 97;
    if (letter >= 0 && letter < 26) {
      ic.send({ type: "key", seat: 0, letter, ms: Math.round(now), origin: { x: l.x, z: l.z }, aim });
      state.nextKey = now + 100;
    } else ic.send({ type: "release", seat: 0 });
  }, 30);
}

const quant = (a, p) => { const s = [...a].sort((x,y) => x-y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0; };
const summary = a => ({ p50: quant(a,.5), p95: quant(a,.95), p99: quant(a,.99), worst: a.reduce((n,x)=>Math.max(n,x),0) });
let tracing = false, traceDone, traceCompletion, nativeSample;
async function stopTrace() {
  if (!tracing) return;
  await send("Tracing.end", {}, true).catch(error => {
    if (!String(error).includes("Tracing is not started")) throw error;
  });
  const { stream } = await traceCompletion;
  const zipped = createGzip();
  const writing = pipeline(zipped, createWriteStream(join(out, `trace-${label}-${quality}-${scenario}.json.gz`)));
  for (;;) {
    const r = await send("IO.read", { handle: stream, size: 1024 * 1024 }, true);
    if (!zipped.write(Buffer.from(r.data, r.base64Encoded ? "base64" : "utf8"))) await once(zipped, "drain");
    if (r.eof) break;
  }
  await send("IO.close", { handle: stream }, true);
  zipped.end();
  await writing;
  tracing = false;
}
try { do {
  if (process.env.QUEUE) {
  const queue = JSON.parse(await readFile(process.env.QUEUE, "utf8"));
  if (!queue.length) { await sleep(1000); continue; }
  const job = queue.shift();
  await writeFile(process.env.QUEUE, JSON.stringify(queue));
  if (job.stop) break;
  ({quality, label, scenario} = job);
  exceptions.length = networkErrors.length = warnings.length = 0;
  }
  await (async () => {
  const target = await send("Target.createTarget", { url: "about:blank" }, true);
  session = (await send("Target.attachToTarget", { targetId: target.targetId, flatten: true }, true)).sessionId;
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width:1920, height:1080, deviceScaleFactor:1, mobile:false });
  await send("Emulation.setFocusEmulationEnabled", { enabled:true });
  if (process.env.PARITY_FILE) {
    const cfg=JSON.parse(await readFile(process.env.PARITY_FILE,"utf8"));
    const result=await evaluate(`(${neckParity.toString()})(${JSON.stringify(cfg)})`);
    await writeFile(join(out,process.env.PARITY_REPORT ?? "neck-gpu-parity.json"),JSON.stringify(result,null,2));console.log(JSON.stringify(result));return;
  }
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${meter.toString()})()` });
  if (diagnostic) await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${stallMeter.toString()})()` });
  if (process.env.PIPELINES === "1") await send("Page.addScriptToEvaluateOnNewDocument", { source: `(${pipelineMeter.toString()})(${Number(process.env.PIPELINE_FROM ?? 12000)},${Number(process.env.PIPELINE_TO ?? 18000)})` });
  await send("Page.navigate", { url: `http://127.0.0.1:3022/?mode=survival&${scenario === "match" ? "skills=talisman" : `boss=${scenario}`}&arena=open&debug=1&q=${quality}&seed=1&wpm=70&review=0&speech=0` });
  await wait("window.__ic?.ready");
  const initialReadyMs = await evaluate("performance.now()");
  if (process.env.BUFFER_ORIGINS === "1") await evaluate(`(async () => {
    const url = performance.getEntriesByType('resource').map(r => r.name).find(u => /\\/three-(?!addons)[^/]+\\.js$/.test(u));
    if (!url) throw Error('Three module missing');
    const lib = await import(url), seen = new Set(), origins = window.__matchMeter.attributeOrigins = new WeakMap();
    for (const value of Object.values(lib)) {
      const p = value?.prototype;
      if (!p || !p.setXYZ || seen.has(p)) continue;
      const d = Object.getOwnPropertyDescriptor(p, 'needsUpdate');
      if (!d?.set) continue;
      seen.add(p);
      Object.defineProperty(p, 'needsUpdate', { ...d, set(v) {
        if (v && !origins.has(this.array)) origins.set(this.array, { name: this.name, itemSize: this.itemSize, count: this.count, usage: this.usage, stack: new Error().stack });
        d.set.call(this, v);
      }});
    }
  })()`);
  if (scenario !== "match") await evaluate(`(() => {
    const ic=window.__ic,w=ic.world();w.header.devTools=true;
    // Fixture identity only: the default stage has one Wolf King; each pressure case selects its actual boss.
    w.stage.boss=${JSON.stringify(scenario === "xiangliu" ? "tuong-lieu" : "taotie")};
    ${takeSkill()};
    window.__bossFixture=setInterval(()=>{
      if(w.tick>=900&&!w.waves.bossStarted){
        window.__matchBot?.marks.push({name:'boss-summon',at:performance.now()-window.__matchMeter.started,tick:w.tick,boss:${JSON.stringify(scenario)}});
        ic.summonBoss(${scenario === "xiangliu" ? 24 : 8},${JSON.stringify(scenario === "xiangliu" ? "tuong-lieu" : "taotie")});
      }
    },30);
  })()`);
  await sleep(200); // the warm-up starts on the next frame; before it the game still says ready
  await wait("window.__ic.ready");
  console.log(JSON.stringify({ ready: await evaluate("window.__ic.state()"), browser: await send("Browser.getVersion", {}, true) }));
  await send("Input.dispatchKeyEvent", { type:"keyDown", key:"Enter", code:"Enter" });
  await send("Input.dispatchKeyEvent", { type:"keyUp", key:"Enter", code:"Enter" });
  await wait("!window.__ic.state().countdown && !window.__ic.state().paused");
  const battleReadyMs = await evaluate("performance.now()");
  // Prep is included: asset/shader work before wave 1 is reported separately from the match gates.
  const captureStartedAt = new Date().toISOString();
  if (diagnostic) { await send("Profiler.enable"); await send("Profiler.start"); }
  if (!video) {
    if (traceDelay > 0) {
      await evaluate(`window.__matchMeter.started = performance.now(); window.__matchMeter.enabled = true; (${bot.toString()})(${process.env.CROWD === "1" && scenario === "match"})`);
      await sleep(traceDelay * 1000);
    }
    traceCompletion = new Promise(resolve => { traceDone = resolve; });
    listeners.set("Tracing.tracingComplete", p => traceDone(p));
    await send("Tracing.start", { transferMode:"ReturnAsStream", traceConfig: {
      recordMode:"recordAsMuchAsPossible", traceBufferSizeInKb:1048576,
      includedCategories:["devtools.timeline", "v8", "blink.user_timing", ...(scenario === "match" || process.env.TRACE_GPU !== "1" ? [] : ["gpu"]), ...(process.env.GPU_DETAIL === "1" ? ["gpu.angle", "gpu.service", "disabled-by-default-gpu.service"] : [])],
      excludedCategories:["*"],
    } }, true); tracing = true;
  } else {
    await evaluate(`(() => { const s=document.querySelector('canvas').captureStream(30),chunks=[]; const rec=new MediaRecorder(s,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:6000000});window.__video={rec,chunks};rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.start(250); })()`);
  }
  // Starting the profiler/tracer can block the page; keep that tool overhead outside the match.
  if (!(traceDelay > 0 && !video)) await evaluate(`performance.mark("xa37-battle-start"); window.__matchMeter.started = performance.now(); window.__matchMeter.enabled = true; (${bot.toString()})(${process.env.CROWD === "1" && scenario === "match"})`);
  if (!video) await evaluate('performance.mark("xa37-trace-sync", {detail:{started:window.__matchMeter.started, now:performance.now()}})');
  if (process.env.SAMPLE_GPU === "1") {
    const { processInfo } = await send("SystemInfo.getProcessInfo", {}, true);
    const gpu = processInfo.find(process => process.type.toLowerCase() === "gpu");
    if (!gpu) throw Error("No GPU process to sample");
    nativeSample = spawn("/usr/bin/sample", [String(gpu.id), "25", "1", "-file", join(out, `native-${label}-${quality}-${scenario}.txt`)], { stdio: "ignore" });
  }
  let elapsed = traceDelay, latest;
  while (elapsed < seconds) {
    await sleep(Math.min(15000, (seconds - elapsed) * 1000)); elapsed += Math.min(15, seconds - elapsed);
    latest = await evaluate("({state:window.__ic.state(), bosses:window.__ic.world().beasts.list.filter(b=>b.alive&&b.boss).map(b=>({id:b.species,hp:b.hp,hpMax:b.hpMax})), perf:window.__ic.perf(), events:window.__ic.events(), maxLive:window.__matchBot.maxLive, talismans: Object.keys(window.__ic.world().talismans ?? {})})");
    console.log(JSON.stringify({elapsed,...latest}));
    if (elapsed >= traceSeconds && tracing) await stopTrace();
    if (latest.state.finished) break;
  }
  await evaluate("window.__matchMeter.enabled=false;window.__matchBot.stopped=true;clearInterval(window.__matchBot.timer)");
  const captureStoppedAt = new Date().toISOString();
  await stopTrace();
  if (diagnostic) {
    const { profile: cpuProfile } = await send("Profiler.stop");
    await writeFile(join(out, `cpu-${label}-${quality}-${scenario}.json.gz`), gzipSync(JSON.stringify(cpuProfile)));
  }
  const data = await evaluate("(() => {const m=window.__matchMeter;m.enabled=false;window.__matchBot.stopped=true;clearInterval(window.__matchBot.timer);return {longTasks:m.longTasks,frames:Array.from({length:m.frameCount},(_,i)=>Array.from(m.frameData.subarray(i*10,i*10+10))),uploadCounts:m.uploadCounts,uploads:m.uploads,shaders:m.shaders,glStalls:m.glStalls??[],pipelines:m.pipelineFirstUses??[],pipelineWarm:m.pipelineWarm??[],marks:window.__matchBot.marks,chunks:performance.getEntriesByType('resource').map(r=>({url:r.name,at:r.startTime-m.started,ms:r.duration})),final:window.__ic.state(),events:window.__ic.events(),maxLive:window.__matchBot.maxLive,header:window.__ic.world().header,xlPreload:window.__xlPreload??null};})()");
  if (video) {
    const base64 = await evaluate(`new Promise(resolve=>{const s=window.__video;s.rec.onstop=async()=>{const b=new Uint8Array(await new Blob(s.chunks).arrayBuffer());let t='';for(let i=0;i<b.length;i+=32768)t+=String.fromCharCode(...b.subarray(i,i+32768));resolve(btoa(t));};s.rec.stop();})`);
    await writeFile(join(out,"match-30s.webm"),Buffer.from(base64,"base64"));
  }
  const frames = data.frames.filter(f => f[1] > 0), steady = frames.filter(f => f[0] > 3000);
  const bossAt=data.marks.find(m=>m.name==='boss-summon'||m.phase==='boss')?.at;
  const finishedAt = data.marks.find(mark => mark.name === "finished")?.at;
  const active = frames.filter(frame => finishedAt === undefined || frame[0] <= finishedAt);
  const activeSteady = active.filter(frame => frame[0] > 3000);
  const activeMatch = { durationMs: active.at(-1)?.[0], finishedAt: finishedAt ?? null,
    frameMs: summary(active.map(frame => frame[1])),
    after3s: { ...summary(activeSteady.map(frame => frame[1])), over50: activeSteady.filter(frame => frame[1] > 50).length },
    bossEntry: bossAt === undefined ? null : summary(active.filter(frame => frame[0] >= bossAt && frame[0] < bossAt + 10000).map(frame => frame[1])),
    postFinishedOver50: frames.filter(frame => finishedAt !== undefined && frame[0] > finishedAt && frame[1] > 50).length };
  const result = {quality,label,scenario,at:new Date().toISOString(),captureStartedAt,captureStoppedAt,machine:"Mac mini M4",viewport:[1920,1080],dpr:1,clock:native?"native rAF display cadence; speed=1":"native rAF uncapped; speed=1",video,initialReadyMs,battleReadyMs,activeMatch, durationMs:frames.at(-1)?.[0],frameMs:summary(frames.map(f=>f[1])),rafFrameMs:summary(frames.map(f=>f[9]).filter(ms=>ms>0)),cpuMs:summary(frames.map(f=>f[2])),drawCalls:summary(frames.map(f=>f[3])),triangles:summary(frames.map(f=>f[4])),textureBytes:summary(frames.map(f=>f[5])),over33:frames.filter(f=>f[1]>33).length,after3s:{...summary(steady.map(f=>f[1])),over50:steady.filter(f=>f[1]>50).length},bossEntry:bossAt===undefined?null:summary(frames.filter(f=>f[0]>=bossAt&&f[0]<bossAt+10000).map(f=>f[1])),...data,exceptions,networkErrors,warnings};
  const file=join(out,`perf-${label}.json`); let report={};try{report=JSON.parse(await readFile(file,"utf8"));}catch{}
  report[scenario === "match" ? quality : `${quality}-${scenario}`]=result; await writeFile(file,JSON.stringify(report));
  const shot=await send("Page.captureScreenshot",{format:"jpeg",quality:85});await writeFile(join(out,`${label}-${quality}-${scenario}.jpg`),Buffer.from(shot.data,"base64"));
  console.log(JSON.stringify({done:{quality,label,scenario,activeMatch,exceptions,networkErrors}}));
await send("Target.closeTarget", {targetId: target.targetId}, true);
})() } while (process.env.QUEUE); } finally {
  if (nativeSample?.exitCode === null) nativeSample.kill("SIGTERM");
  try { await stopTrace(); } catch {}
  try { await send("Browser.close",{},true); } catch {}
  if(chrome.exitCode===null) { chrome.kill("SIGTERM"); await Promise.race([once(chrome,"exit"),sleep(2000)]); }
  if(chrome.exitCode===null)chrome.kill("SIGKILL");
  await rm(profile,{recursive:true,force:true,maxRetries:8,retryDelay:300});
}
