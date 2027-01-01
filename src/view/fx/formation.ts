import { sharedPool } from "../match-resources";
import { debugVisibleCounts } from "../skills/fxkit";
/** Painted formation components, recipe §9. View only; time is supplied by the caller in seconds. */
import * as THREE from "three";
import { emitViewSound } from "../../audio/skill-cues";
import { hasSidecar, loadArtHandle } from "../ktx2-assets";
import { loadGrid, loadPixels } from "../asset-cache";
import { warmTextures } from "../warm-textures";
import { reducedParticleCount, reducedVfx } from "../reduced-motion";

export const FORMATION_ELEMENTS = ["blood", "dark", "earth", "fire", "ice", "light", "poison", "star", "thunder", "void", "water", "wind", "wood", "metal", "sword"] as const;
export type FormationElement = typeof FORMATION_ELEMENTS[number];
export const FORMATION_ROOT = "/assets/immortality-cultivation/fx/formation/";
export const FORMATION_TINTS: Record<FormationElement, string> = {
  blood: "#ff3863", dark: "#a07bff", earth: "#f2b96b", fire: "#ff793b", ice: "#8fd4ff",
  light: "#fff0a8", poison: "#b0ed63", star: "#b6b4ff", thunder: "#c886ff", void: "#cd7ef5",
  water: "#50d5ed", wind: "#8bf1df", wood: "#6de6a7", metal: "#ffd982", sword: "#e1edff",
};
/** URL-only table: safe to inspect without creating a scene or loading any image. */
export const FORMATION_LAYERS = Object.fromEntries(FORMATION_ELEMENTS.map(element => {
  const sigil = element === "metal" ? "sigils/metal-" : `sigils/${element}/${element}-`;
  return [element, {
    core: FORMATION_ROOT + sigil + (element === "sword" ? "core.v1-try2.png" : "crack.png"),
    grid: FORMATION_ROOT + sigil + (element === "sword" ? "blades.v1-try2.png" : "hex.png"),
    arcs: FORMATION_ROOT + sigil + (element === "sword" ? "arcs.v1-try2.png" : "arcs.png"),
    ring: FORMATION_ROOT + (element === "sword" ? "metal/metal" : `${element}/${element}`) + "-ring-burst",
  }];
})) as Record<FormationElement, { core: string; grid: string; arcs: string; ring: string }>;

export interface FormationLayer {
  id: string;
  image: string;
  flipbook?: boolean;
  rotation?: number;
  ratio?: number;
  intensity?: number;
  tint?: THREE.ColorRepresentation;
  cap?: number;
  alpha?: number;
  height?: number;
  order?: number;
  unfoldSpin?: number;
  hold?: boolean;
  frameTime?: "age" | "world";
  cell?: readonly [number, number, number, number];
  additive?: boolean;
  mono?: number;
}
export interface FormationOptions {
  reduced?: () => boolean;
  audioEnemy?: boolean;
  element: FormationElement;
  radiusM: number;
  tint?: THREE.ColorRepresentation;
  onGround?: boolean;
  layers?: readonly FormationLayer[];
  preloadElements?: readonly FormationElement[];
}
interface ImageEntry { texture: THREE.Texture; ready: Promise<boolean>; refs: number; loaded: boolean }
// Sidecar handles keep their blocks (or original fallback image). Only
// loadPixels returns samplers whose CPU storage goes away after upload.
const retained = new Map<string, ImageEntry>();
export function formationPixels() { return new Map<string, ImageEntry>(); }
let plane: THREE.PlaneGeometry | undefined, planeUsers = 0;
sharedPool(function* () {
  if (plane) yield plane;
  for (const entry of retained.values()) yield entry.texture;
});
function acquireImage(images: Map<string, ImageEntry>, url: string): ImageEntry {
  const cached = images.get(url);
  if (cached) { cached.refs++; return cached; }
  let finish!: (loaded: boolean) => void;
  const ready = new Promise<boolean>(resolve => { finish = resolve; });
  const entry: ImageEntry = { texture: new THREE.Texture(), ready, refs: 1, loaded: false };
  entry.texture = (hasSidecar(url) ? loadArtHandle : loadPixels)(url, () => { entry.loaded = true; finish(true); }, () => finish(false));
  entry.texture.colorSpace = THREE.SRGBColorSpace;
  entry.texture.anisotropy = 4;
  if (url.endsWith(".atlas.png")) { entry.texture.generateMipmaps = false; entry.texture.minFilter = THREE.LinearFilter; }
  images.set(url, entry);
  return entry;
}
function releaseImage(images: Map<string, ImageEntry>, url: string): void {
  const entry = images.get(url);
  if (entry && --entry.refs === 0) { entry.texture.dispose(); images.delete(url); }
}
/** The sword ground layer uses the same sRGB sigils and anisotropy as the caster. */
export function acquireSwordSigils() {
  const { core, grid, arcs } = FORMATION_LAYERS.sword;
  const entries = [core, grid, arcs].map(url => acquireImage(retained, url));
  let released = false;
  return {
    core: entries[0]!.texture, blades: entries[1]!.texture, arcs: entries[2]!.texture,
    ready: Promise.all(entries.map(entry => entry.ready)),
    dispose(): void {
      if (released) return;
      released = true;
      for (const url of [core, grid, arcs]) releaseImage(retained, url);
    },
  };
}
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const smooth = (t: number): number => { const u = clamp(t); return u * u * (3 - 2 * u); };

export function createFormation(opts: FormationOptions, pixels = formationPixels()) {
  if (!Number.isFinite(opts.radiusM) || opts.radiusM <= 0) throw new RangeError("Formation radius must be positive");
  const group = new THREE.Group(); group.name = `formation-${opts.element}`; group.visible = false;
  if (opts.onGround === false) group.rotation.x = Math.PI / 2;
  const geometry = plane ??= new THREE.PlaneGeometry(1, 1); planeUsers++;
  // One lease per URL and formation. Alternating casts in the same pool
  // share the sampler. Other pools can still join the decode in loadPixels.
  const images = new Map<string, ImageEntry>();
  const cache = (url: string) => hasSidecar(url) ? retained : pixels;
  function take(url: string): ImageEntry {
    const existing = images.get(url);
    if (existing) return existing;
    const entry = acquireImage(cache(url), url);
    images.set(url, entry);
    return entry;
  }
  const textures = () => [...images.values()].filter(image => image.loaded).map(image => image.texture);
  const materials: THREE.ShaderMaterial[] = [], jobs: Promise<unknown>[] = [];
  let radius = opts.radiusM;
  let reduced = false;
  const controller = new AbortController();
  let disposed = false, clock = 0, start = Infinity, end = Infinity, pulseAt = -Infinity;
  let openSeconds = 0.5, closeSeconds = 0.9, closeFrom = 1;
  let audioOpen = false, audioClosed = false, audioPulse = -Infinity;
  let audioElement: FormationElement | "ash" = opts.element;
  const sound = (phase: "open" | "pulse" | "close") => emitViewSound({kind:"formation",phase,element: phase === "open" ? audioElement : element,enemy:opts.audioEnemy ?? false});
  const custom = opts.layers !== undefined;
  const tint = new THREE.Color(opts.tint ?? FORMATION_TINTS[opts.element]);
  if (!custom) tint.convertLinearToSRGB();
  const table = FORMATION_LAYERS[opts.element];
  let element = opts.element;
  function defaultsFor(element: FormationElement): FormationLayer[] {
    const table = FORMATION_LAYERS[element], variation = FORMATION_ELEMENTS.indexOf(element);
    const isSword = element === "sword", coreRatio = isSword ? 0.36 : 0.48 + (variation % 4) * 0.025;
    return [
      { id: "arcs", image: table.arcs, rotation: -0.16, ratio: 1, intensity: isSword ? 0.45 : 0.8, cap: 1.8, alpha: 0.8 },
      { id: "grid", image: table.grid, rotation: -0.25, ratio: isSword ? 0.88 : 0.74 + (variation % 3) * 0.025, intensity: isSword ? 0.9 : 0.38, cap: 1.5, alpha: 0.75 },
      { id: "core", image: table.core, rotation: 0.55, ratio: coreRatio, intensity: 0.7, cap: 2.3, alpha: 0.85 },
      { id: "ring", image: table.ring, flipbook: true, rotation: 0.8, ratio: 1.12, intensity: 0.28, cap: 0.9, mono: 1 },
    ];
  }
  const defaults = defaultsFor(element);
  function material(layer: FormationLayer): THREE.ShaderMaterial {
    const url = layer.image + (layer.flipbook ? ".atlas.png" : "");
    const image = take(url);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: layer.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uTex: { value: image.texture }, uI: { value: 0 }, uAlpha: { value: layer.alpha ?? 0.6 },
        uTint: { value: new THREE.Color(layer.tint ?? tint) }, uCap: { value: layer.cap ?? 1.25 },
        uHole: { value: new THREE.Vector3() }, uGrid: { value: new THREE.Vector3(1, 1, 1) }, uFrame: { value: 0 },
        uCell: { value: new THREE.Vector4(...(layer.cell ?? [0, 0, 1, 1])) },
        uMono: { value: layer.mono ?? (opts.element === "ice" ? 0 : 1) },
      },
      vertexShader: `varying vec2 vUv; varying vec2 vW; void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `
        uniform sampler2D uTex; uniform float uI,uAlpha,uCap,uFrame,uMono;
        uniform vec3 uTint,uHole,uGrid; uniform vec4 uCell; varying vec2 vUv,vW;
        vec4 cell(float frame){float f=mod(frame,uGrid.z);vec2 uv=(vec2(mod(f,uGrid.x),uGrid.y-1.-floor(f/uGrid.x))+clamp(vUv,vec2(.004),vec2(.996)))/uGrid.xy;return texture2D(uTex,uv*uCell.zw+uCell.xy);}
        void main(){if(uI<=.001)discard;float hole=uHole.z>0.?smoothstep(uHole.z*.7,uHole.z,length(vW-uHole.xy)):1.;
          vec4 t=mix(cell(floor(uFrame)),cell(min(floor(uFrame)+1.,uGrid.z-1.)),fract(uFrame));
          float l=max(t.r,max(t.g,t.b));vec3 c=mix(t.rgb${layer.flipbook ? "" : "*uTint"},uTint*l*1.15,uMono);
          ${layer.additive === false
            ? "gl_FragColor=vec4(min(c,vec3(.9)),t.a*clamp(uI,0.,1.)*uAlpha*hole);"
            : custom ? "gl_FragColor=vec4(min(c*uI,vec3(uCap))*hole,uAlpha);"
            : "vec3 body=min(c*uI*1.15,vec3(.9)); vec3 hot=uTint/max(max(uTint.r,uTint.g),max(uTint.b,.001))*smoothstep(.64,.94,l)*max(0.,uCap-.9)*uI; gl_FragColor=vec4(min(body+hot,vec3(uCap))*hole,uAlpha);"}
        }`,
    });
    materials.push(mat); jobs.push(image.ready);
    return mat;
  }
  function quad(mat: THREE.ShaderMaterial, name: string, y: number, order: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
    const mesh = new THREE.Mesh(geometry, mat); mesh.rotation.x = -Math.PI / 2; mesh.position.y = y;
    mesh.name = name; mesh.renderOrder = order; group.add(mesh); return mesh;
  }
  const recipe = opts.layers ?? defaults;
  const layers = recipe.filter(layer => layer.id !== "mist" && layer.id !== "motes").map((spec, i) => {
    const mat = material(spec), mesh = quad(mat, `formation-${spec.id}`, spec.height ?? 0.025 + i * 0.006, spec.order ?? i + 1);
    const state = { spec, mat, mesh, fps: 12, frames: 1, available: false };
    const imageReady = jobs[jobs.length - 1]!;
    const metadata = spec.flipbook ? loadGrid(spec.image + ".json").then(m => {
      if (!m || ![m.cols, m.rows, m.frames, m.fps].every((n: unknown) => typeof n === "number" && n > 0)) return false;
      state.fps = m.fps; state.frames = m.frames; mat.uniforms.uGrid!.value.set(m.cols, m.rows, m.frames); return true;
    }).catch(() => false) : Promise.resolve(true);
    jobs.push(Promise.all([imageReady, metadata]).then(([image, meta]) => { state.available = Boolean(image && meta); }));
    return state;
  });
  const mistSpec: FormationLayer = recipe.find(layer => layer.id === "mist") ?? { id: "mist", image: FORMATION_ROOT + "ice-ult/dust.png", additive: false, tint: tint.clone().multiplyScalar(0.9), alpha: 1 };
  const mistMat = material(mistSpec);
  const mist = Array.from({ length: 16 }, (_, i) => quad(mistMat, `formation-mist-${i}`, 0.05, 0));
  // Painted glints share a single instanced draw around the entire rim.
  const moteSpec: FormationLayer = recipe.find(layer => layer.id === "motes") ?? { id: "motes", image: FORMATION_ROOT + "ice-ult/glint.png", tint, cap: 2, alpha: 1 };
  const moteMat = material(moteSpec);
  const flashMat = custom ? undefined : material({id:"flash",image:FORMATION_ROOT+"ice-ult/glint.png",tint,cap:3.8,alpha:0.9,cell:[0.44,0.24,0.56,0.56]});
  const flashMesh = flashMat ? quad(flashMat,"formation-ignition",0.06,8) : undefined;
  const waveMat = custom ? undefined : material({id:"wave",image:table.arcs,tint,cap:0.9,alpha:0.8});
  const waveMesh = waveMat ? quad(waveMat,"formation-wave",0.055,5) : undefined;
  const lightMat = custom ? undefined : material({id:"light",image:FORMATION_ROOT+"ice-ult/dust.png",tint:tint.clone().multiplyScalar(0.5),cap:0.9,alpha:0.7});
  const lightMesh = lightMat ? quad(lightMat,"formation-floor-light",0.015,0) : undefined;
  const moteGeo = new THREE.InstancedBufferGeometry(); moteGeo.index = geometry.index!.clone();
  for (const name of ["position", "uv"]) moteGeo.setAttribute(name, geometry.getAttribute(name).clone());
  const moteData = new Float32Array(60 * 4); moteGeo.setAttribute("iMote", new THREE.InstancedBufferAttribute(moteData, 4));
  const liftData = new Float32Array(60); moteGeo.setAttribute("iLift", new THREE.InstancedBufferAttribute(liftData, 1));
  moteGeo.instanceCount = 60;
  moteMat.vertexShader = `attribute vec4 iMote; attribute float iLift; varying vec2 vUv,vW; varying float vA; void main(){vUv=uv;vA=iMote.w;vec4 w=modelMatrix*vec4(iMote.x,iLift,iMote.y,1.);vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);w.xyz+=(right*(position.x-.22)+up*(position.y+.02))*iMote.z;vW=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}`;
  moteMat.fragmentShader = "varying float vA;\n" + moteMat.fragmentShader.replace("float l=max(t.r,max(t.g,t.b));", "float l=dot(t.rgb,vec3(.3,.5,.2));").replace("vec3 body=", "c*=smoothstep(.22,.55,l);vec3 body=").replaceAll("c*uI", "c*uI*vA").replace("*uI; gl_FragColor", "*uI*vA; gl_FragColor");
  const motes = new THREE.Mesh(moteGeo, moteMat); motes.frustumCulled = false; motes.position.y = 0.12; group.add(motes);
  // Preload alternate painted looks once; pooled formations switch synchronously at charge start.
  const looks = new Map<FormationElement, () => void>();
  if (!custom && opts.preloadElements?.length) for (const next of new Set([opts.element, ...opts.preloadElements])) {
    const specs = defaultsFor(next);
    const prepared = specs.map(spec => {
      const url = spec.image + (spec.flipbook ? ".atlas.png" : ""), image = take(url);
      const state = { spec, image, fps: 12, frames: 1, cols: 1, rows: 1, available: false };
      const metadata = spec.flipbook ? loadGrid(spec.image + ".json").then(m => {
        if (!m || ![m.cols, m.rows, m.frames, m.fps].every((n: unknown) => typeof n === "number" && n > 0)) return false;
        Object.assign(state, { fps: m.fps, frames: m.frames, cols: m.cols, rows: m.rows }); return true;
      }).catch(() => false) : Promise.resolve(true);
      jobs.push(Promise.all([image.ready, metadata]).then(([image, meta]) => { state.available = Boolean(image && meta); }));
      return state;
    });
    looks.set(next, () => {
      element = next;
      layers.forEach((layer, i) => {
        const p = prepared[i]!; layer.spec = p.spec; layer.fps = p.fps; layer.frames = p.frames; layer.available = p.available;
        layer.mat.uniforms.uTex!.value = p.image.texture;
        layer.mat.uniforms.uGrid!.value.set(p.cols, p.rows, p.frames);
      });
      if (waveMat) waveMat.uniforms.uTex!.value = prepared[0]!.image.texture;
    });
  }
  const ready = Promise.all(jobs);
  /** Absolute sampling keeps replays and before/after captures independent of render frame rate. */
  function sample(time: number, strength = 1, rotationTime = time, soft = opts.reduced?.() ?? reduced): void {
    if (disposed || !Number.isFinite(time)) return;
    reduced = soft;
    const motion = reducedVfx("formation", reduced), particleTime = rotationTime * motion.speed;
    moteGeo.instanceCount = reducedParticleCount(60, reduced);
    clock = time;
    const age = time - start, opened = 1 - Math.pow(1 - clamp(age / openSeconds), 3);
    if (age >= 0 && end >= start) {
      if (!audioOpen) { audioOpen = true; sound("open"); }
      if (pulseAt >= start && pulseAt <= time && pulseAt !== audioPulse) { audioPulse = pulseAt; sound("pulse"); }
      if (time >= end && !audioClosed) { audioClosed = true; sound("close"); }
    }
    const fade = closeFrom * (1 - smooth((time - end) / closeSeconds)), envelope = age >= 0 ? opened * fade : 0;
    const beat = time >= pulseAt ? Math.exp(-(time - pulseAt) * 9) : 0;
    const flash = age >= 0 ? Math.exp(-age * 18) * smooth(age / 0.04) : 0;
    group.visible = envelope > 0.001;
    const closingScale = closeSeconds < 0.9 ? fade : custom ? 1 : 0.78 + 0.22 * fade;
    const diameter = radius * 2 * (0.08 + 0.92 * opened) * closingScale, spin = (1 - opened) * 2.4;
    for (let i = 0; i < layers.length; i++) {
      const { spec, mat, mesh, frames, fps, available } = layers[i]!;
      mesh.visible = available;
      const delay = (spec.id === "core" ? 0 : spec.id === "grid" ? 0.06 : spec.id === "arcs" ? 0.12 : 0.16) * openSeconds / 0.5;
      const unfolding = custom ? 1 : (0.04 + 0.96 * (1 - Math.pow(1 - clamp((age - delay) / (openSeconds - delay)), 3))) / (0.08 + 0.92 * opened);
      mesh.scale.setScalar(diameter * (spec.ratio ?? 1) * unfolding);
      mesh.rotation.z = reduced ? 0 : rotationTime * (spec.rotation ?? 0) + spin * (spec.unfoldSpin ?? (i % 2 ? -1 : 1));
      mat.uniforms.uI!.value = envelope * (spec.id === "back" ? 1 : strength) * (spec.intensity ?? 0.5) * (1 + flash * 0.65 + (spec.id === "core" ? beat * (custom ? 0.9 : 1.1) : beat * (custom ? 0.12 : 0.45)));
      // A ring burst is a one-shot source: hold its energy peak, then crossfade its living middle frames.
      mat.uniforms.uFrame!.value = spec.hold === false ? Math.min(Math.max(0, spec.frameTime === "world" ? rotationTime : age) * fps, frames - 1.001)
        : Math.min(Math.max(0, age) * fps, Math.min(frames - 1.001, 12 + 3 * Math.sin(age * 1.8)));
    }
    const glintReady = images.get(moteSpec.image)?.loaded;
    const flashAge = Math.max(0, age - 0.04), kick = smooth(age / 0.04) * Math.exp(-flashAge * 13);
    if (flashMat && flashMesh) {
      flashMat.uniforms.uI!.value = glintReady ? fade * (kick * 2.8 + beat * 0.22) : 0;
      flashMesh.scale.setScalar(radius * (0.45 + 1.5 * kick + 0.6 * beat));
      flashMesh.rotation.z = rotationTime * 0.3;
    }
    if (waveMat && waveMesh) {
      const waveAge = beat > 0.01 ? time - pulseAt : age;
      waveMesh.scale.setScalar(radius * 2 * (0.05 + 1.25 * (1 - Math.pow(1 - clamp(waveAge / 0.6), 3))));
      waveMat.uniforms.uI!.value = layers[0]?.available ? envelope * Math.exp(-waveAge * 5) * 1.8 : 0;
      waveMesh.rotation.z = -rotationTime * 0.4;
    }
    if (lightMat && lightMesh) {
      lightMat.uniforms.uI!.value = images.get(mistSpec.image)?.loaded ? envelope * (0.04 + kick * 0.18 + beat * 0.05) : 0;
      lightMesh.scale.setScalar(diameter * 1.2);
    }
    const mistReady = images.get(mistSpec.image)?.loaded;
    mistMat.uniforms.uI!.value = mistReady ? Math.min(0.4, envelope * 0.35) : 0;
    for (let i = 0; i < mist.length; i++) {
      const drift = custom ? 0 : Math.sin(particleTime * 0.6 + i * 1.7) * radius * 0.08;
      const a = i * Math.PI / 8 + particleTime * (custom ? 0.035 : 0.06), mesh = mist[i]!;
      mesh.visible = Boolean(mistReady) && (!reduced || i % 2 === 0);
      mesh.position.x = Math.cos(a) * (radius * opened * closingScale + drift); mesh.position.z = Math.sin(a) * (radius * opened * closingScale + drift);
      const width = mistSpec.ratio ?? radius * (0.6 + 0.12 * Math.sin(particleTime * 1.6 + i));
      mesh.scale.set(width, width * 0.5, 1); mesh.rotation.z = a;
    }
    moteMat.uniforms.uI!.value = images.get(moteSpec.image)?.loaded ? envelope * (moteSpec.intensity ?? 1.1) : 0;
    motes.visible = (moteMat.uniforms.uI!.value as number) > 0.001;
    const orbitSpeed = element === "wind" || element === "water" ? 0.26 : 0.06;
    const rise = element === "fire" || element === "thunder" ? 0.32 : element === "earth" || element === "water" ? 0.1 : 0.2;
    for (let i = 0; i < 60; i++) {
      const life = (particleTime * 0.32 + i * 0.618) % 1;
      const a = i * 2.399963 + particleTime * orbitSpeed * (i % 3 === 0 ? -1 : 1), tw = Math.pow(Math.max(0, Math.sin(particleTime * 6 + i * 1.7)), 6);
      const drift = radius * opened * closingScale * (1 + life * 0.12);
      liftData[i] = life * radius * rise;
      const j = i * 4;
      moteData[j] = Math.cos(a) * drift; moteData[j + 1] = Math.sin(a) * drift;
      moteData[j + 2] = radius / 9 * (i % 5 === 0 ? 0.75 + tw * 0.5 : 0.15 + tw * 0.4);
      moteData[j + 3] = Math.sin(life * Math.PI) * (0.25 + tw * 0.75);
    }
    moteGeo.getAttribute("iMote").needsUpdate = true; moteGeo.getAttribute("iLift").needsUpdate = true;
  }
  return {
    debugPoolCounts: () => debugVisibleCounts(group),
    group, ready,
    textures,
    open(t0 = 0, seconds = 0.5): void { if (Number.isFinite(t0) && Number.isFinite(seconds) && seconds > 0) { openSeconds = seconds; closeFrom = 1; start = clock = t0; end = Infinity; pulseAt = -Infinity; audioOpen = audioClosed = false; audioPulse = -Infinity; sample(clock); } },
    pulse(t0 = clock): void { pulseAt = t0; sample(clock); },
    close(t0 = clock, seconds = 0.9): void { if (Number.isFinite(t0) && Number.isFinite(seconds) && seconds > 0) { closeFrom *= 1 - smooth((t0 - end) / closeSeconds); closeSeconds = seconds; end = t0; sample(clock); } },
    update(dt: number): void { if (Number.isFinite(dt)) sample(clock + dt); },
    sample,
    setLook(next: FormationElement, colour: THREE.ColorRepresentation, soundElement: FormationElement | "ash" = next): void {
      const apply = looks.get(next); if (!apply) return; apply(); audioElement = soundElement;
      for (const mat of materials) { mat.uniforms.uTint!.value.set(colour); mat.uniforms.uMono!.value = next === "ice" ? 0 : 1; }
    },
    setRadius(value: number): void { if (Number.isFinite(value) && value > 0) radius = value; },
    setHole(x: number, z: number, radius: number): void { for (const mat of materials) mat.uniforms.uHole!.value.set(x, z, radius); },
    warm(renderer: THREE.WebGLRenderer): Promise<void> {
      if (disposed) return Promise.resolve();
      return warmTextures(renderer, textures(), undefined, controller.signal);
    },
    dispose(): void {
      if (disposed) return; disposed = true; controller.abort(); group.removeFromParent(); group.clear();
      for (const mat of materials) mat.dispose(); moteGeo.dispose();
      for (const url of images.keys()) releaseImage(cache(url), url);
      images.clear();
      if (--planeUsers === 0) { plane?.dispose(); plane = undefined; }
    },
  };
}
