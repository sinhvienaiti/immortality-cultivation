// Offline production entry probe. Run from the game root with Node 24.
// node scripts/checks/startup-budget.cjs [mode [--via-menu]]
// Use the same DOM dependency as tests/ui/paper-ink.test.ts. Never open a socket.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { setImmediate: turn } = require("node:timers/promises");
const { JSDOM, VirtualConsole } = createRequire(path.resolve("../monkeytype/frontend/package.json"))("jsdom");
const T = require("three");
const ts = require("typescript");
const root = process.cwd();
// Cap unique file bytes (decimal MB) before interaction, including idle work.
// Traces use original textures: an optional transcoder must not mask a regression.
const caps = {
  menu: [0.55, 38], "word-garden": [0.76, 11],
  survival: [237, 990], heart: [228, 990], "twin-tide": [237, 990],
  "king-hunt": [153, 1000], "daily-trial": [153, 1000], "hidden-paths": [238, 995],
};
const mode = process.argv[2];
if (!mode) {
  // Separate processes give each route a fresh page, module graph and asset caches.
  const { execFileSync } = require("node:child_process");
  for (const id of Object.keys(caps)) execFileSync(process.execPath, [__filename, id], { stdio: "inherit" });
  process.exit(0);
}
assert(Object.hasOwn(caps, mode), "unknown entry");
const dir = path.resolve(process.env.IC_STARTUP_ROOT || root);
const battle = !["menu", "word-garden"].includes(mode);
const viaMenu = mode !== "menu" && process.argv.includes("--via-menu");
const query = mode === "menu" ? "" : "?wpm=35&q=high&seed=42" + (viaMenu ? "" : "&mode=" + mode);
Date.now = () => Date.UTC(2026, 11, 28, 5);
const env = { DEV: false, PROD: true, BASE_URL: "/", MODE: "production" };
require.extensions[".ts"] = (mod, file) => {
  const source = fs.readFileSync(file, "utf8").replaceAll(".css?inline", ".css").replaceAll("import.meta.env", JSON.stringify(env))
    .replaceAll("import.meta.hot", "undefined").replaceAll("import.meta.url", JSON.stringify(pathToFileURL(file).href));
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  }}).outputText;
  // The dev lab branches use top-level await. Wait for the entry in this CommonJS harness too.
  mod._compile(file === path.join(dir, "src/main.ts") ? "module.exports = (async () => {\n" + js + "\n})();" : js, file);
};
require.extensions[".css"] = (mod, file) => { mod.exports = fs.readFileSync(file, "utf8"); };
const game = file => require(path.join(dir, file));
function override(name, methods) {
  const file = require.resolve(path.join(dir, "src", name));
  require.cache[file] = { loaded: true, exports: { ...require(file), ...methods } };
}
// Only URLs issued by the app, preload tags, and visible inline image styles.
// No guesses about bundled code, fonts, CSS selector matching or HTTP compression.
const files = new Map();
const assets = "/assets/immortality-cultivation/";
const originals = new Map(Object.entries(game("src/view/shared-files").releaseCopies)
  .map(([from, to]) => [assets + to, assets + from]));
const missing = new Set();
function record(url) {
  if (!url || /^(data|blob):/.test(url)) return;
  const key = new URL(url, "https://game.invalid").pathname;
  const original = originals.get(key) ?? key;
  const file = process.env.IC_STARTUP_DIST ? path.resolve(process.env.IC_STARTUP_DIST) + key :
    key.startsWith("/assets/") ? dir + "/public" + original : root + "/../../shared" + key;
  if (!fs.existsSync(file)) { missing.add(key); return; }
  files.set(key, fs.statSync(file).size);
  return file;
}
const html = fs.readFileSync(dir + "/index.html", "utf8");
const errors = [];
const dom = new JSDOM(html, { url: "https://game.invalid/" + query, pretendToBeVisual: true,
  virtualConsole: new VirtualConsole().on("jsdomError", error => { if (error.type !== "css-parsing") errors.push(error.message); }) });
const win = dom.window, doc = win.document, noop = () => {};
win.performance.mark = performance.mark.bind(performance);
const idle = [];
Object.assign(win, {
  focus: noop, matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop, removeEventListener: noop }),
  requestIdleCallback: fn => idle.push(fn), cancelIdleCallback: noop,
  requestAnimationFrame: fn => setImmediate(() => fn(performance.now())), cancelAnimationFrame: clearImmediate,
  fetch: async url => {
    const file = record(url);
    if (!file) return new Response(null, { status: 404 });
    return new Response(/\.(json|bin)$/.test(file) ? fs.readFileSync(file) : new Uint8Array(8));
  },
  createImageBitmap: async () => ({ width: 1, height: 1, close: noop }),
  ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
  AudioContext: class {
    state = "running"; currentTime = 0; destination = {};
    async decodeAudioData() { return { duration: 1, numberOfChannels: 1, length: 1, getChannelData: () => [0] }; }
    async close() {}
    createGain() { return { connect: noop, disconnect: noop, gain: { cancelScheduledValues: noop, setTargetAtTime: noop } }; }
    createBufferSource() { return { playbackRate: {}, connect: noop, disconnect: noop, start: noop, stop: noop }; }
  },
});
Object.assign(globalThis, { window: win, document: doc, self: win, name: "", location: win.location, history: win.history });
for (const key of ["Image", "Audio", "HTMLElement", "HTMLCanvasElement", "Element", "Node", "Event", "CustomEvent", "KeyboardEvent",
  "getComputedStyle", "ResizeObserver", "fetch", "createImageBitmap", "AudioContext", "requestAnimationFrame",
  "cancelAnimationFrame", "AbortController", "AbortSignal"]) globalThis[key] = win[key];
Object.defineProperties(win, { innerWidth: {value:1920}, innerHeight: {value:1080} });
const image = win.HTMLImageElement.prototype;
const src = Object.getOwnPropertyDescriptor(image, "src");
Object.defineProperty(image, "src", { ...src, set(url) {
  record(url);
  src.set.call(this, url);
  queueMicrotask(() => this.dispatchEvent(new win.Event("load")));
}});
image.decode = async () => {};
const paint = new Proxy({}, { get: (obj, key) => obj[key] ?? (() => ({
  width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2, addColorStop: noop, data: new Uint8ClampedArray(4),
})) });
win.HTMLCanvasElement.prototype.toDataURL = () => "data:,";
win.HTMLCanvasElement.prototype.getContext = () => paint;
// Decode substitutes preserve the load paths through the actual skill presenters.
// No GL work, simulation ticks, timing or visual assertions in this probe.
const pixel = () => new T.DataTexture(new Uint8Array(4), 1, 1);
T.TextureLoader.prototype.load = function(url, done) {
  record(this.manager.resolveURL(url));
  const texture = pixel();
  queueMicrotask(() => done?.(texture));
  return texture;
};
const shared = game("src/view/shared-files");
T.DefaultLoadingManager.setURLModifier(shared.transferFile ?? shared.sharedFile);
T.PMREMGenerator.prototype.fromScene = () => new T.WebGLRenderTarget(8, 8);
const gltf = async url => {
  record(T.DefaultLoadingManager.resolveURL(url));
  const scene = new T.Group();
  const mesh = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({
    map: pixel(), normalMap: pixel(), metalnessMap: pixel(), roughnessMap: pixel(),
  }));
  mesh.name = "sword_float";
  if (url.includes("/mechanisms/")) { mesh.material.name = "glow"; mesh.material.emissiveMap = pixel(); }
  scene.add(mesh);
  return { scene, animations: [] };
};
require("three/examples/jsm/loaders/GLTFLoader.js").GLTFLoader.prototype.loadAsync = gltf;
override("kit/three/model-loader", { loadModel: gltf, textureTranscoder: async () => null, ktx2Enabled: () => false });
let ready = false;
override("view/prewarm", { beginSceneWarmup: () => async () => { ready = true; } });
override("app/loop", { createLoop: () => ({ start: noop, stop: noop, setPaused: noop }) });
override("view/renderer", { createRenderer: () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  const layers = { ground: new T.Group(), actors: new T.Group(), fx: new T.Group() };
  scene.add(...Object.values(layers));
  const canvas = doc.createElement("canvas");
  const bloom = { enabled: true, strength: .55, radius: .4 }, passes = [bloom];
  const composer = { passes, readBuffer: new T.WebGLRenderTarget(8,8), writeBuffer: new T.WebGLRenderTarget(8,8),
    addPass: pass => passes.push(pass), insertPass: (pass, i) => passes.splice(i, 0, pass), removePass: noop };
  const renderer = { domElement: canvas, getContext: () => ({ getParameter: () => 1024 }), getPixelRatio: () => 1,
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getRenderTarget: () => null, setRenderTarget: noop, getClearColor: v => v, getClearAlpha: () => 1, setClearColor: noop,
    initRenderTarget: noop, compile: noop, compileAsync: async () => {}, clear: noop, clearDepth: noop,
    properties: { get: () => ({}), has: () => false }, render: noop, xr: {}, shadowMap: {},
    getSize: v => v.set(1920,1080), getDrawingBufferSize: v => v.set(1920,1080), initTexture: noop, capabilities: { maxTextureSize: 16384 } };
  return { scene, camera, layers, canvas, addOverlay: () => noop, stage: { scene, camera, renderer, composer, bloom, size: { width: 1920, height: 1080 }, flash: noop }, quality: "high",
    info: () => ({ gpu: "test" }), setViewInsets: noop, setQuality: noop, resetMatchResolution: noop,
    project: noop, updateCamera: noop, render: noop, dispose: noop };
}});
async function settle() {
  for (const fn of idle.splice(0)) fn();
  for (let i = 0; i < 12; i++) await turn();
  for (const link of doc.querySelectorAll('link[rel=preload]')) record(link.href);
  for (const el of doc.querySelectorAll("#ic-app [style]")) {
    if (!el.closest("[hidden]")) for (const m of el.style.cssText.matchAll(/url\(["']?(\/assets\/[^"')]+)/g)) record(m[1]);
  }
  assert.deepEqual(errors, []);
  assert.deepEqual([...missing], []);
}
function checkLimit([mb, count], label) {
  const bytes = [...files.values()].reduce((sum, n) => sum + n, 0);
  console.log(label, bytes, "bytes,", files.size, "URLs");
  assert(bytes <= mb * 1e6 && files.size <= count, label + " exceeds " + mb + " MB or " + count + " URLs");
}
async function main() {
  const plugin = game("vite.config").default.plugins.find(p => p.name === "battle-preload");
  for (const { attrs } of plugin.transformIndexHtml(html, { path: "/index.html", bundle: {} })) {
    if (attrs.rel === "preload") record(attrs.href);
  }
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(" "));
  await game("src/main");
  if (viaMenu) {
    await settle();
    checkLimit(caps.menu, "menu");
    for (const url of files.keys()) assert.doesNotMatch(url, /\/(?:xs13|xs14)\//);
    if (mode === "heart") doc.querySelectorAll(".mode-tabs button")[1].click();
    const choice = doc.querySelector('.mode-name[data-id="' + mode + '"]');
    assert(choice && !choice.hidden);
    choice.click();
    assert.deepEqual(errors, []);
    assert.equal(new URL(win.location.href).searchParams.get("mode"), mode);
  }
  for (let step = 0; step < 1000 && battle && !ready; step++) await new Promise(r => setTimeout(r, 5));
  await settle();
  const label = (viaMenu ? "menu-" : "") + mode;
  if (process.env.IC_STARTUP_OUT) {
    fs.writeFileSync(path.join(process.env.IC_STARTUP_OUT, label + ".json"), JSON.stringify(Object.fromEntries(files), null, 2));
  }
  assert(battle ? ready : doc.querySelector(mode === "menu" ? ".mode-choices" : ".mode-study"), "entry failed");
  assert.deepEqual(warnings, []);
  // The menu adds its painting and marks. Word Garden also retains the menu's idle UI reads.
  const [mb, count] = caps[mode];
  const extra = battle ? [0.28, 9] : caps.menu;
  checkLimit(viaMenu ? [mb + extra[0], count + extra[1]] : caps[mode], label);
  for (const url of files.keys()) {
    // The real menu click plays its confirmation. Never allow it before the click.
    if (viaMenu && /^\/assets\/immortality-cultivation\/audio\/sfx\/xs13\/open-[12]\.ogg$/.test(url)) continue;
    assert.doesNotMatch(url, /\/(?:backdrops|review|xs13|xs14)\//);
    if (!battle) assert.doesNotMatch(url, /\.(glb|ktx2)$|\/(?:ground|fx|vfx|keys|cast|components)\//);
  }
  const links = () => [...doc.querySelectorAll('link[rel="preload"]')].filter(link => link.as === "fetch");
  if (battle) {
    assert(files.has("/assets/immortality-cultivation/hero/hero.glb"));
    assert([...files.keys()].some(url => url.includes("/ground/")));
    assert([...files.keys()].some(url => url.includes("/audio/words/")));
    assert.equal(links().length, 8);
    game("src/view/first-frame").preloadBattle(doc);
    assert.equal(links().length, 8);
    assert.equal(new Set(links().map(link => link.href)).size, 8);
    assert.deepEqual(links().map(link => link.fetchPriority), ["high", "high", "auto", ...Array(5).fill("low")]);
  } else assert.equal(links().length, 0);
  dom.window.close();
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
