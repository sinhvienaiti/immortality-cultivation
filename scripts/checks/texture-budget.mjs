// node scripts/checks/texture-budget.mjs high.json medium.json low.json
// One 1080p WebGL allocation trace per tier. Include every live texture,
// including hidden scenes, mip levels, render targets and sampler duplicates.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const limitsMiB = { high: 1024, medium: 496, low: 192 };
const loadout = ["nhu-lai", "phan-than", "hoi-kiem-ho-than", "nguyet-nhan-man-nguyet"];
export function checkTextures(traces) {
  const seen = new Set();
  const report = {};
  for (const { state, skills, textures, mem, three } of traces) {
    const tier = state.quality;
    assert.ok(Object.hasOwn(limitsMiB, tier) && !seen.has(tier), "unexpected or duplicate tier: " + tier);
    seen.add(tier);
    assert.deepEqual(skills, loadout);
    assert.equal(state.seed, 1);
    assert.equal(state.phase, "wave");
    assert.equal(state.wave, 1);
    assert.ok(state.ready && state.tick >= 810 && state.tick <= 940, "measure nine seconds into wave one");
    assert.equal(textures.length, mem.texN);
    assert.ok(three.textures > 0 && textures.length >= three.textures, "incomplete GL trace");
    const bytes = textures.reduce((n, t) => {
      assert.ok(Number.isSafeInteger(t.b) && t.b >= 0, "invalid texture byte count");
      return n + t.b;
    }, 0);
    const limit = limitsMiB[tier] * 1048576;
    assert.equal(Math.floor(bytes / 1048576), mem.texMB);
    assert.ok(bytes <= limit, tier + " " + bytes + " > " + limit);
    report[tier] = { bytes, limit };
  }
  assert.equal(seen.size, 3, "need High, Medium and Low");
  assert.ok(report.low.bytes < report.medium.bytes && report.medium.bytes < report.high.bytes);
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(checkTextures(process.argv.slice(2).map(path => JSON.parse(readFileSync(path, "utf8")))), null, 2));
}

// Standalone probe for an existing capture-core page. No extra browser, no
// renderer traversal. Account for allocation/deletion, not traffic per draw.
function traceStorage() {
  const allocations = new Map();
  const proto = WebGL2RenderingContext.prototype;
  const ids = new WeakMap();
  let serial = 0;
  const wrap = (name, after) => {
    const before = proto[name];
    proto[name] = function (...args) {
      const result = before.apply(this, args);
      after.call(this, args, result);
      return result;
    };
  };
  const bytesPerPixel = f => ({ 0x8814: 16, 0x881a: 8, 0x8d62: 2, 0x8229: 1, 0x822b: 2, 0x822d: 2, 0x8230: 8 }[f] ?? 4);
  // Query only on allocation. Do not retain textures via the probe.
  function current(gl, target) {
    if (target >= 0x8515 && target <= 0x851a) target = gl.TEXTURE_CUBE_MAP;
    const binding = { 0x0de1: gl.TEXTURE_BINDING_2D, 0x8513: gl.TEXTURE_BINDING_CUBE_MAP,
      0x806f: gl.TEXTURE_BINDING_3D, 0x8c1a: gl.TEXTURE_BINDING_2D_ARRAY }[target];
    return binding && ids.get(gl.getParameter(binding));
  }
  wrap("createTexture", (_, handle) => { if (handle) ids.set(handle, ++serial); });
  wrap("deleteTexture", ([t]) => allocations.delete(ids.get(t)));
  wrap("texStorage2D", function ([target, levels, format, w, h]) {
    const id = current(this, target);
    if (!id) return;
    const blocks = format >= 0x93b0 || [0x8e8c, 0x8e8d, 0x9278, 0x9279, 0x83f3, 0x83f1].includes(format);
    let b = 0;
    for (let i = 0; i < levels; i++) {
      b += blocks ? Math.ceil(w / 4) * Math.ceil(h / 4) * 16 : w * h * bytesPerPixel(format);
      w = Math.max(1, w >> 1);
      h = Math.max(1, h >> 1);
    }
    allocations.set(id, { b: target === this.TEXTURE_CUBE_MAP ? b * 6 : b });
  });
  wrap("texStorage3D", function ([target, , format, w, h, depth]) {
    const id = current(this, target);
    if (id) allocations.set(id, { b: w * h * depth * bytesPerPixel(format) });
  });
  wrap("texImage2D", function (a) {
    const id = current(this, a[0]);
    if (id && a[1] === 0 && !allocations.has(id)) {
      const w = a.length > 6 ? a[3] : a[5]?.width;
      const h = a.length > 6 ? a[4] : a[5]?.height;
      allocations.set(id, { b: (w || 0) * (h || 0) * bytesPerPixel(a[2]) });
    }
  });
  window.readBudget = () => {
    const textures = [...allocations.values()];
    const mem = { texN: textures.length, texMB: Math.floor(textures.reduce((n, t) => n + t.b, 0) / 1048576) };
    return { state: __ic.state(), skills: __ic.world().seats[0].loadout.skills, three: __ic.memory(), mem, textures };
  };
}

export async function runTextureBudget({ send, evaluate, waitFor }, origin) {
  const { identifier } = await send("Page.addScriptToEvaluateOnNewDocument", { source: "(" + traceStorage + ")()" });
  const samples = [];
  try {
    for (const q of Object.keys(limitsMiB)) {
      await send("Page.navigate", { url: "about:blank" });
      await waitFor("location.href === 'about:blank'");
      await send("Page.navigate", { url: origin + "/?mode=survival&arena=open&debug=1&q=" + q + "&seed=1&wpm=35&review=0&speech=0" });
      await waitFor("!!window.__ic?.ready", { timeoutMs: 45000 });
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r", windowsVirtualKeyCode: 13 });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      await waitFor("__ic.state().phase === 'wave'");
      await new Promise(done => setTimeout(done, 9000));
      samples.push(await evaluate("readBudget()"));
    }
    return checkTextures(samples);
  } finally { await send("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
}
