/** Browser-side diagnostic: compare actual draw state against the preparation draws. */
export function pipelineMeter(from = 12000, to = 18000) {
  const m = window.__matchMeter, p = WebGL2RenderingContext.prototype;
  const ids = new WeakMap(); let serial = 0;
  const id = o => !o ? 0 : ids.get(o) ?? (ids.set(o, ++serial), serial);
  const wrap = (name, fn) => { const old = p[name]; p[name] = function(...args) { const result = old.apply(this, args); fn.call(this, args, result); return result; }; };
  let program, framebuffer, renderbuffer, texture, vao;
  const layouts=new Map(),units=new Map(),locations=new WeakMap(),samplers=new Map();let unit=0;
  const layout=()=>{let value=layouts.get(vao);if(!value){value={};layouts.set(vao,value);}return value;};
  wrap("bindVertexArray",a=>{vao=a[0];});
  wrap("enableVertexAttribArray",a=>{(layout()[a[0]]??={}).enabled=true;});
  wrap("disableVertexAttribArray",a=>{(layout()[a[0]]??={}).enabled=false;});
  wrap("vertexAttribPointer",a=>{(layout()[a[0]]??={}).pointer=a.slice(1);});
  wrap("vertexAttribIPointer",a=>{(layout()[a[0]]??={}).integer=a.slice(1);});
  wrap("vertexAttribDivisor",a=>{(layout()[a[0]]??={}).divisor=a[1];});
  wrap("activeTexture",a=>{unit=a[0]-33984;});
  wrap("getUniformLocation",(a,result)=>{if(result)locations.set(result,[a[0],a[1]]);});
  wrap("uniform1i",a=>{const loc=locations.get(a[0]);if(loc){const map=samplers.get(loc[0])??{};map[loc[1]]=a[1];samplers.set(loc[0],map);}});
  const fb = new Map(), rb = new Map(), tex = new Map(), shaders = new Map(), sources = new Map();
  const state = { caps: {}, blend: [], equation: [], mask: [true,true,true,true], depth: [], cull: [], front: [] };
  const warm = new Set(), live = new Set(); m.pipelineFirstUses = []; m.pipelineWarm = [];
  wrap("useProgram", a => { program = a[0]; });
  wrap("shaderSource", a => { sources.set(a[0], a[1]); });
  wrap("attachShader", a => { const list = shaders.get(a[0]) ?? []; list.push(a[1]); shaders.set(a[0], list); });
  wrap("bindFramebuffer", function(a) { if (a[0] !== this.READ_FRAMEBUFFER) framebuffer = a[1]; });
  wrap("bindRenderbuffer", a => { renderbuffer = a[1]; });
  wrap("renderbufferStorage", a => { rb.set(renderbuffer, [a[1],0]); });
  wrap("renderbufferStorageMultisample", a => { rb.set(renderbuffer, [a[2],a[1]]); });
  wrap("bindTexture", function(a) { if (a[0] === this.TEXTURE_2D) {texture = a[1];units.set(unit,texture);} });
  wrap("texStorage2D", a => { tex.set(texture, [a[2],0]); });
  wrap("texImage2D", a => { tex.set(texture, [a[2],0]); });
  const attach = (attachment, object, kind) => { const list = fb.get(framebuffer) ?? {}; list[attachment] = { object, kind }; fb.set(framebuffer,list); };
  wrap("framebufferTexture2D", a => attach(a[1],a[3],"t"));
  wrap("framebufferRenderbuffer", a => attach(a[1],a[3],"r"));
  for (const name of ["enable","disable"]) wrap(name, a => { state.caps[a[0]] = name === "enable"; });
  wrap("blendFuncSeparate", a => { state.blend = a; }); wrap("blendEquationSeparate", a => { state.equation = a; });
  wrap("blendFunc", a => { state.blend = [a[0],a[1],a[0],a[1]]; }); wrap("blendEquation", a => { state.equation = [a[0],a[0]]; });
  wrap("colorMask", a => { state.mask = a; }); wrap("depthMask", a => { state.depth[0] = a[0]; });
  wrap("depthFunc", a => { state.depth[1] = a[0]; }); wrap("cullFace", a => { state.cull = a; }); wrap("frontFace", a => { state.front = a; });
  for (const name of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"]) wrap(name, function(a) {
    const at = performance.now() - m.started;
    if (m.enabled && (at < from || at > to)) return;
    const attachments = framebuffer ? Object.entries(fb.get(framebuffer) ?? {}).map(([slot,v]) => [slot,(v.kind === "t" ? tex : rb).get(v.object)]) : "screen";
    const normalized = structuredClone(state);
    normalized.caps = Object.fromEntries([2884,2929,2960,3042,3089,32823,32926].map(c => [c,!!state.caps[c]]));
    if (!normalized.caps[3042]) { normalized.blend=[];normalized.equation=[]; }
    if (!normalized.caps[2884]) { normalized.cull=[];normalized.front=[]; }
    const snapshot = { program: id(program), mode:a[0], index: name.includes("Elements") ? a[2] : 0, attachments, state:normalized, attributes: Object.entries(layout()).filter(([,v])=>v.enabled).map(([key,v])=>[key,v.pointer??v.integer,v.divisor??0]), samplers: Object.entries(samplers.get(program)??{}).map(([key,value])=>[key,tex.get(units.get(value))??null]) };
    const key = JSON.stringify(snapshot);
    if (!m.enabled) { if(!warm.has(key)) m.pipelineWarm.push(JSON.parse(key)); warm.add(key); return; }
    if (live.has(key)) return;
    live.add(key);
    m.pipelineFirstUses.push({ at, warmed: warm.has(key), snapshot: JSON.parse(key),
      shaders: (shaders.get(program) ?? []).map(s => sources.get(s)) });
  });
}
