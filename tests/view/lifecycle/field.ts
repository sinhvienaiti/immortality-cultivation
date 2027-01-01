import { handles } from "./handles";
import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { FullScreenQuad, type Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { vi } from "vitest";
import { createSoundHooks } from "../../../src/audio/hooks";
import * as hooks from "../../../src/view/scene-hooks";
import * as cues from "../../../src/audio/skill-cues";
import type { Renderer3D } from "../../../src/view/renderer";
import { createSkillStage } from "../../../src/view/skill-stage";
import type { SkillViewHost } from "../../../src/view/skills/skill-views";
import { labCamera } from "../fixtures/ice-meteor-v13-harness";

const noop = () => {};
const local = (url: string) => readFileSync("public" + new URL(url, "http://localhost").pathname);
function pixel(url: string) {
  const t = new T.DataTexture(new Uint8Array(4).fill(255), 1, 1);
  t.name = url; t.userData.bladeTones = [.03, .5]; return t;
}

// Replace only file decoding and DOM surfaces. The Moon reads authored mesh names and metadata.
export function installFiles() {
  const paint = new Proxy({} as Record<string, unknown>, { get: (own, key: string) => own[key] ??
    ((...a: number[]) => key === "getImageData" ? { data: new Uint8ClampedArray(4 * a[2]! * a[3]!) } :
      { addColorStop: noop, width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }) });
  vi.stubGlobal("document", { createElement: () => ({ width: 1, height: 1, getContext: () => paint }) });
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("name", ""); // window.name, used to label cloudpiercer rocks
  vi.stubGlobal("Image", class extends EventTarget {
    width = 1; height = 1; onload?: () => void;
    set src(_: string) { queueMicrotask(() => { this.onload?.(); this.dispatchEvent(new Event("load")); }); }
    async decode() {}
  });
  vi.stubGlobal("fetch", async (url: string) => new Response(new Uint8Array(local(url))));
  // Matrix runs hash texture names. Keep the first source for each alias alive
  // across casts so GC cannot switch the URL returned by the weak image cache.
  // Lifetime checks still use the game's normal weak ownership.
  const matrixSources = process.env.SKILL_MEASURE === "matrix" ? new Set<T.Source>() : null;
  const texture = T.TextureLoader.prototype.load, model = GLTFLoader.prototype.loadAsync;
  T.TextureLoader.prototype.load = function (url, done) {
    const t = pixel(url); matrixSources?.add(t.source); queueMicrotask(() => done?.(t as never)); return t as never;
  };
  GLTFLoader.prototype.loadAsync = async function (url) {
    if (url.includes("blood-moon/")) return this.parseAsync(new Uint8Array(local(url)).buffer, "");
    const scene = new T.Group(), map = pixel(url);
    scene.add(new T.Mesh(new T.BoxGeometry(.08, 1, .03, 4, 40, 2), new T.MeshStandardMaterial({
      map, normalMap: pixel(url), roughnessMap: pixel(url), metalnessMap: pixel(url),
    })));
    return { scene, animations: [] } as never;
  };
  return () => {
    matrixSources?.clear();
    T.TextureLoader.prototype.load = texture; GLTFLoader.prototype.loadAsync = model;
    vi.unstubAllGlobals();
  };
}

type Resource = T.BufferGeometry | T.Material | T.Texture | T.WebGLRenderTarget;
export class Ledger {
  readonly properties = new WeakMap<T.Material, { uniforms: Record<string, T.IUniform> }>();
  renderer!: T.WebGLRenderer;
  readonly live = new Map<Resource, string>();
  record?: Map<Resource, string>;
  existing?: WeakSet<T.Object3D>;
  reloads = 0;
  // Fake program cache: a material holds a reference until its dispose event.
  // No GL driver here, so count shader variants rather than actual GL links.
  private readonly programs = new Map<string, number>();
  get programCount() { return this.programs.size; }
  private readonly seen = new WeakSet<Resource>();
  // The module-level triangle is shared by all of Three's FullScreenQuads.
  static readonly triangle = (new FullScreenQuad() as unknown as { _mesh: T.Mesh })._mesh.geometry;
  readonly borrowed = new Set<Resource>();
  private readonly samplers = new WeakMap<T.Material, string[]>();
  track = (r: Resource, at = "") => {
    if (this.borrowed.has(r) || r instanceof T.Texture && r.isRenderTargetTexture) return;
    this.record?.set(r, at);
    if (this.live.has(r)) return;
    // setSize frees and reallocates a target during initial setup, independently of skill drops.
    if (this.seen.has(r) && !(r instanceof T.WebGLRenderTarget)) this.reloads++;
    this.seen.add(r);
    this.live.set(r, at);
    const key = r instanceof T.Material ? [r.type, r.customProgramCacheKey(),
      ...(r instanceof T.ShaderMaterial ? [r.vertexShader, r.fragmentShader, JSON.stringify(r.defines)] : [])].join("\0") : null;
    if (key !== null) this.programs.set(key, (this.programs.get(key) ?? 0) + 1);
    const free = () => {
      this.live.delete(r);
      if (r instanceof T.Material) this.properties.delete(r);
      if (key !== null) {
        const count = this.programs.get(key)!;
        if (count === 1) this.programs.delete(key);
        else this.programs.set(key, count - 1);
      }
      r.removeEventListener("dispose", free);
    };
    r.addEventListener("dispose", free);
  };
  material(m: T.Material, name: string, refresh: boolean) {
    this.track(m, name);
    // Samplers can be rebound after warmup. Cache keys only, never their values.
    const fields = m as unknown as Record<string, unknown>;
    let keys = this.samplers.get(m);
    if (refresh || !keys) {
      keys = Object.keys(m).filter(k => fields[k] instanceof T.Texture || fields[k] === null || /map$/i.test(k));
      this.samplers.set(m, keys);
    }
    for (const k of keys) {
      const v = fields[k];
      if (v instanceof T.Texture) this.track(v, name);
    }
    let shader = this.properties.get(m);
    if (!shader) {
      // Preserve uniform objects by identity: the presenter can rebind their values after linking.
      const source = m instanceof T.ShaderMaterial ? m : T.ShaderLib.standard;
      const params = {
        uniforms: m instanceof T.ShaderMaterial ? m.uniforms : {},
        vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, defines: {},
      };
      m.onBeforeCompile(params as Parameters<T.Material["onBeforeCompile"]>[0], this.renderer);
      this.properties.set(m, shader = params);
    }
    this.scanUniforms(shader.uniforms, name);
    if (m instanceof T.ShaderMaterial && m.uniforms !== shader.uniforms) this.scanUniforms(m.uniforms, name);
  }
  private scanUniforms(uniforms: Record<string, T.IUniform>, name: string) {
    for (const k in uniforms) {
      const u = uniforms[k];
      if (u?.value instanceof T.Texture) this.track(u.value, name);
      if (Array.isArray(u?.value)) for (const v of u.value) if (v instanceof T.Texture) this.track(v, name);
    }
  }
  visit(o: T.Object3D, warm = false) {
    // A background capture may draw the whole arena. Keep tracking its
    // resources, but only the new view's meshes count towards its loans.
    if (!this.record || !this.existing?.has(o)) return this.mesh(o, warm);
    const record = this.record;
    this.record = undefined;
    try { return this.mesh(o, warm); } finally { this.record = record; }
  }
  private mesh(o: T.Object3D, warm: boolean) {
    const mesh = o as T.Mesh;
    if (!mesh.geometry || !mesh.material) return false;
    const m = mesh.material;
    if (!warm && (mesh.geometry.drawRange.count === 0 || !mesh.geometry.attributes.position?.count ||
      mesh instanceof T.InstancedMesh && !mesh.count || mesh.geometry instanceof T.InstancedBufferGeometry && !mesh.geometry.instanceCount ||
      !(Array.isArray(m) ? m.some(visible) : visible(m)))) return false;
    this.track(mesh.geometry, o.name);
    if (!warm && o instanceof T.SkinnedMesh && !this.borrowed.has(o.material as T.Material)) {
      if (!o.skeleton.boneTexture) o.skeleton.computeBoneTexture();
      this.track(o.skeleton.boneTexture!, o.name);
    }
    if (Array.isArray(m)) for (const mat of m) this.material(mat, o.name, warm);
    else this.material(m, o.name, warm);
    return true;
  }
  counts(skip?: (r: Resource) => boolean) {
    let geometry = 0, material = 0, texture = 0, target = 0;
    for (const r of this.live.keys()) {
      if (skip?.(r)) continue;
      if (r instanceof T.Material) material++;
      else if (r instanceof T.Texture) texture++;
      else if (r instanceof T.BufferGeometry) geometry++;
      else target++;
    }
    return { geometry, material, texture, target };
  }
  details() { return [...this.live].map(([r, at]) => r.constructor.name + " " + at + " " + ("name" in r ? r.name : "")).slice(0, 18); }
}
const visible = (m: T.Material) => m.visible && m.opacity > 0;

export function field() {
  const pending = handles();
  const gpu = new Ledger(), scene = new T.Scene(), camera = labCamera(), layer = new T.Group(), actors = new T.Group();
  const read = new T.WebGLRenderTarget(1280, 720), write = read.clone();
  gpu.borrowed.add(read); gpu.borrowed.add(write);
  // Also register targets held privately by a pass before the first resize.
  Object.defineProperty(T.WebGLRenderTarget.prototype, "isWebGLRenderTarget", {
    configurable: true,
    set(this: T.WebGLRenderTarget, value: boolean) {
      Object.defineProperty(this, "isWebGLRenderTarget", { configurable: true, enumerable: true, writable: true, value });
      gpu.track(this);
    },
  });
  const player = new T.SkinnedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  player.name = "player"; const bone = new T.Bone(); player.add(bone); player.bind(new T.Skeleton([bone]));
  actors.add(player); scene.add(layer, actors); layer.name = "fx";
  gpu.borrowed.add(player.geometry); gpu.borrowed.add(player.material);
  const initial = new Set<T.Object3D>(); scene.traverse(o => initial.add(o));
  const overlays = new Set<{ draw(gl: T.WebGLRenderer, width: number, height: number): void }>();
  const bloom = { enabled: true, strength: .55, radius: .4 } as unknown as Pass;
  const passes = [bloom], composer = { readBuffer: read, writeBuffer: write, passes, insertPass(p: Pass, i: number) { passes.splice(i, 0, p); },
    addPass(p: Pass) { passes.push(p); }, removePass(p: Pass) { const i = passes.indexOf(p); if (i >= 0) passes.splice(i, 1); } };
  let target: T.WebGLRenderTarget | null = null;
  const warm = async (o: T.Object3D, textures: readonly T.Texture[] = [], pass?: Pass) => {
    o.traverse(q => gpu.visit(q, true)); for (const t of textures) gpu.track(t);
    if (pass) scanPass(pass);
  };
  function scanPass(p: Pass) {
    for (const v of Object.values(p)) {
      if (v instanceof T.WebGLRenderTarget) gpu.track(v, p.constructor.name);
      if (v instanceof FullScreenQuad) { gpu.track(Ledger.triangle, "FullScreenQuad"); gpu.material(v.material, p.constructor.name, true); }
      if (v instanceof T.Material) gpu.material(v, p.constructor.name, true);
      if (v instanceof T.Scene && v !== scene) v.traverse(o => gpu.visit(o, true));
    }
  }
  const submitted = new Set<T.Object3D>();
  const offscreen = new Set<T.Object3D>();
  const hash = process.env.SKILL_MEASURE === "matrix";
  const gl = {
    domElement: new EventTarget(),
    toneMappingExposure: 1, shadowMap: { autoUpdate: true }, autoClear: true,
    properties: { has: (m: T.Material) => gpu.properties.has(m), get: (m: T.Material) => gpu.properties.get(m) ?? {} }, capabilities: { maxTextureSize: 16384 },
    initTexture: gpu.track, initRenderTarget: gpu.track, getRenderTarget: () => target,
    setRenderTarget(t: T.WebGLRenderTarget | null) { if (t) gpu.track(t); target = t; },
    getDrawingBufferSize: (v: T.Vector2) => v.set(1280, 720), getSize: (v: T.Vector2) => v.set(1280, 720),
    getPixelRatio: () => 1, getClearAlpha: () => 1, getClearColor: (c: T.Color) => c, setClearColor: noop,
    coordinateSystem: T.WebGLCoordinateSystem, xr: { enabled: false },
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    clear: noop, clearDepth: noop, copyFramebufferToTexture: gpu.track,
    compile(o: T.Object3D) { o.traverse(q => gpu.visit(q, true)); },
    compileAsync: (o: T.Object3D) => warm(o),
    render(o: T.Object3D) {
      o.traverseVisible(q => {
        if (!gpu.visit(q)) return;
        if (o === scene) submitted.add(q);
        else if (hash) offscreen.add(q);
      });
    },
  } as unknown as T.WebGLRenderer;
  gpu.renderer = gl;
  const renderer = { quality: "high", scene, camera, layers: { actors, fx: layer, ground: new T.Group() },
    stage: { scene, renderer: gl, composer, bloom, size: { width: 1280, height: 720 }, flash: noop },
    addOverlay(o: { draw(gl: T.WebGLRenderer, width: number, height: number): void }) { overlays.add(o); return () => overlays.delete(o); },
  } as unknown as Renderer3D;
  const stage = createSkillStage(renderer);
  const host: SkillViewHost = {
    seat: 0, scene, layer, camera, stage, renderer: gl, warm, reduced: () => false,
    hero: () => player, feet: (_, v) => v.set(0, 0, 0), hand: (_, v) => v.set(.4, 1.6, -.3),
    locate: (b, v) => { v.set(b.slot % 3 - 1, 1, -6 - b.slot); return true; },
    light: noop, slam: noop, shake: noop, jolt: noop, rumble: noop, punch: noop, stop: noop, darken: noop, holdDark: noop,
  };
  const { onBeforeRender, onAfterRender } = scene;
  function draw() {
    submitted.clear(); offscreen.clear();
    scene.onBeforeRender(gl, scene, camera, null as never, null as never, null as never);
    gl.render(scene, camera);
    scene.onAfterRender(gl, scene, camera, null as never, null as never, null as never);
    for (const pass of passes) if (pass !== bloom && pass.enabled) pass.render(gl, write, read, 1 / 60, false);
    for (const o of overlays) o.draw(gl, 1280, 720);
    gl.setRenderTarget(null);
  }
  function drew(group: T.Object3D) {
    let hit = false;
    group.traverseVisible(o => { if (submitted.has(o)) hit = true; });
    return hit;
  }
  let subscriptions = 0;
  const hook = hooks.hookScene;
  const sceneSpy = vi.spyOn(hooks, "hookScene").mockImplementation((...args) => {
    const off = hook(...args); subscriptions++;
    let active = true;
    return () => { off(); if (active) subscriptions--; active = false; };
  });
  const subscribe = cues.subscribeViewSound;
  const spy = vi.spyOn(cues, "subscribeViewSound").mockImplementation(fn => {
    const off = subscribe(fn); subscriptions++; return () => { off(); subscriptions--; };
  });
  const voices = new Map<() => void, number>();
  let now = 0, plays = 0;
  const audio = () => createSoundHooks({ audio: { preload: noop, dispose: noop, play(card, opt) {
    plays++;
    const end = now + (opt?.delaySeconds ?? 0) * 1000 + (opt?.duration ?? card.lengthMs / 1000) * 1000;
    const stop = () => { voices.delete(stop); }; voices.set(stop, end);
    return Object.assign(stop, { isActive: () => voices.has(stop) && now < end });
  } } });
  function counts() {
    let objects = 0, lights = 0;
    scene.traverse(o => { if (!initial.has(o)) { objects++; if (o instanceof T.Light) lights++; } });
    return { ...gpu.counts(), programs: gpu.programCount, objects, lights, voices: voices.size, timers: pending.timers.size, listeners: subscriptions + overlays.size + pending.listeners.length, passes: passes.length - 1 };
  }
  return { draw, drew, offscreen, host, renderer, gpu, stage, audio, counts, layer, gl, passes, scanPass, initialPasses: [...passes],
    clock(ms: number) {
      now = ms;
      for (const [stop, end] of voices) if (now >= end) stop();
    }, get plays() { return plays; },
    dispose() { Reflect.deleteProperty(T.WebGLRenderTarget.prototype, "isWebGLRenderTarget"); stage.dispose();
      read.dispose(); write.dispose();
      pending.restore(); spy.mockRestore(); sceneSpy.mockRestore();
      if (scene.onBeforeRender !== onBeforeRender || scene.onAfterRender !== onAfterRender) throw Error("Scene render hook left mounted");
      player.skeleton.dispose(); player.geometry.dispose(); player.material.dispose(); },
  };
}
