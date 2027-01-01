// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17-kit.ts sha256 96496269a171 @22/12/2026 (owner-approved; GLSL and geometry unchanged; ramp, noise and clock belong to a kit).
/**
 * The light-sword techniques as reusable GPU parts (Returning Sword Aegis v17,
 * Myriad Swords v13). Every shape is a mesh and a shader; the noise only gives
 * grain. A kit is one cast's colours and clock: `createLightKit(tone, noise)`,
 * then every layer takes it as its first argument. `kit.time.value` is the
 * cast's own time (captures step it). `kit.dispose()` frees all it made.
 */
import { disposePrivate } from "../../match-resources";
import * as THREE from "three";
import { uploadRing } from "../../buffer-upload";
import type { SharedNoise } from "./noise";
import { createTone, HEAT, type Tone, type ToneSet } from "./tone";

/** A type alias, not an interface: it is spread into uniform tables. */
export type SharedUniforms = { uRamp: THREE.IUniform; uNoise: THREE.IUniform; uTime: THREE.IUniform };
export interface LightKit {
  readonly tone: ToneSet;
  readonly time: { value: number };
  shared(): SharedUniforms;
  /** One geometry per key for this kit's layers. */
  geometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry;
  /** Hands a material, geometry or texture to the kit's `dispose`. */
  own<T extends { dispose(): void }>(thing: T): T;
  /** Adds a mesh to the scene; `dispose` takes it out and frees its geometry and material. */
  place(parent: THREE.Object3D, mesh: THREE.Mesh): void;
  dispose(): void;
}

export function createLightKit(tone: Tone, noise: SharedNoise): LightKit {
  noise.ensure();
  const set = createTone(tone), time = { value: 0 };
  const meshes = new Set<THREE.Mesh>(), owned = new Set<{ dispose(): void }>(), shapes = new Map<string, THREE.BufferGeometry>();
  return {
    tone: set, time,
    shared: () => ({ uRamp: set.ramp, uNoise: noise.uniform, uTime: time }),
    geometry(key, make) {
      let shape = shapes.get(key);
      if (!shape) { shape = make(); shapes.set(key, shape); owned.add(shape); }
      return shape;
    },
    own(thing) { owned.add(thing); return thing; },
    place(parent, mesh) {
      parent.add(mesh); meshes.add(mesh); owned.add(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) owned.add(material);
      if (mesh instanceof THREE.InstancedMesh) owned.add(mesh);
    },
    dispose() {
      for (const mesh of meshes) mesh.removeFromParent();
      for (const thing of owned) disposePrivate(thing);
      meshes.clear(); owned.clear(); shapes.clear();
    },
  };
}

export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const;
/** Offsets add up: dx, dy in screen heights, z a dark-edge cue. */
export const WARP = { transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

// ── Molten blade ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** The blade is hot metal: gold flows along the steel towards the tip, the carving stays dark, the edges burn orange.
 * Geometry: tip at local −Y, unit length, thin axis X, width Z (prepareBlade). */
export function moltenMaterial(kit: LightKit, map: THREE.Texture, half: number, lum: readonly [number, number], guard: number): THREE.ShaderMaterial {
  return kit.own(new THREE.ShaderMaterial({
    uniforms: { ...kit.shared(), uMap: { value: map }, uHalf: { value: half }, uLum: { value: new THREE.Vector2(...lum) }, uGuard: { value: guard },
      uErode: { value: 0 }, uHot: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: 0 }, uCool: { value: 0 }, uBody: { value: 1 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vN, vV, vP; varying vec2 vUv; varying float vY;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        vP = position; vUv = uv; vY = w.y;
        vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uMap, uNoise; uniform float uTime, uHalf, uErode, uHot, uGlow, uSeed, uCool, uGuard, uBody; uniform vec2 uLum;
      varying vec3 vN, vV, vP; varying vec2 vUv; varying float vY;
      void main() {
        if (vY < .012) discard;
        float L = vP.y + .5;
        float t = uTime + uSeed * 7.;
        float x = vP.z * uBody;
        float w = texture2D(uNoise, vec2(x * 2.1 + uSeed, L * uBody * .8 + t * .21)).r - .5;
        float f1 = texture2D(uNoise, vec2(x * 1.5 + w * .5 + uSeed, L * uBody * .62 + w * .3 + t * .34)).g;
        float f2 = texture2D(uNoise, vec2(x * 4.1 - w * .6, L * uBody * 1.5 + t * .62 + uSeed)).g;
        float flow = f1 * .62 + f2 * .38;
        vec3 n = normalize(vN), v = normalize(vV);
        if (dot(n, v) < 0.) n = -n;
        float ndv = dot(n, v);
        float lum = dot(texture2D(uMap, vUv).rgb, vec3(.3333));
        float carve = smoothstep(uLum.x, uLum.y, lum);
        float blade = 1. - smoothstep(uGuard - .05, uGuard, L);
        float centre = mix(.72, 1. - clamp(abs(vP.z) / uHalf, 0., 1.), blade);
        vec3 r = reflect(-v, n);
        // Two soft lamps make the metal turn; the ground's own bounce warms the underside.
        float spec = pow(max(dot(r, normalize(vec3(-.45, .8, .35))), 0.), 9.) + .6 * pow(max(dot(r, normalize(vec3(.7, .35, -.5))), 0.), 14.);
        float fres = pow(1. - ndv, 2.5);
        float heat = .4 + .62 * (flow - .42) + .3 * (carve - .55) + .34 * spec + blade * (.26 * centre - .1) + .03 * (1. - blade);
        heat -= .25 * (1. - carve) * (1. - carve) + .24 * smoothstep(.08, 0., L);
        heat += .2 * fres * (1. - blade) - .06 * fres;
        heat += uHot * (.35 + .65 * centre) - uCool * (.75 - .5 * flow);
        // Tears run with the steel: long shreds down the blade, across it on the guard's wings.
        vec2 lay = mix(vec2(x * 1.3, L * uBody * 3.4), vec2(x * 4.6, L * uBody * 1.05), smoothstep(uGuard, uGuard - .06, L));
        float grain = texture2D(uNoise, lay + vec2(uSeed, w * .16)).r * .66 + texture2D(uNoise, lay * 2.7 + uSeed).b * .34;
        float cut = grain - .22 - .56 * uErode;
        if (uErode > .001 && cut < 0.) discard;
        float lip = uErode > .001 ? 1. - smoothstep(0., .055, cut) : 0.;
        vec3 c = ramp(max(heat, lip * (.78 - .4 * uCool)));
        gl_FragColor = vec4(c * uGlow * (1. + lip * .5), 1.);
      }`,
  }));
}

export interface BladeGeometry { geometry: THREE.BufferGeometry; half: number; guard: number; width: number }
/** Unit-length geometry: long axis Y with the tip at −Y, thin axis X, width Z. The guard is the widest slice; the tip is the end farther from it. */
export function prepareBlade(source: THREE.Mesh): BladeGeometry {
  source.updateWorldMatrix(true, false);
  const src = source.geometry, from = src.getAttribute("position"), uv = src.getAttribute("uv");
  const geometry = new THREE.BufferGeometry(), v = new THREE.Vector3();
  const p = new Float32Array(from.count * 3);
  for (let i = 0; i < from.count; i++) v.fromBufferAttribute(from, i).applyMatrix4(source.matrixWorld).toArray(p, i * 3);
  const box = new THREE.Box3().setFromArray(p), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const order = [0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b)); // thin, width, long
  const [thin, wide, long] = order as [number, number, number], scale = 1 / size.getComponent(long);
  const slices = new Float32Array(40);
  for (let i = 0; i < from.count; i++) {
    const y = (p[i * 3 + long]! - mid.getComponent(long)) * scale, z = Math.abs(p[i * 3 + wide]! - mid.getComponent(wide)) * scale;
    const s = Math.min(39, Math.floor((y + .5) * 40));
    slices[s] = Math.max(slices[s]!, z);
  }
  let guard = 0;
  for (let s = 1; s < 40; s++) if (slices[s]! > slices[guard]!) guard = s;
  const flip = guard < 20 ? -1 : 1;
  const L = flip < 0 ? 39 - guard : guard;
  const at = (s: number) => slices[flip < 0 ? 39 - s : s]!;
  // Even permutation keeps the winding: (thin, long, wide) → (x, y, z), mirrored on x when the permutation or the flip is odd.
  const odd = (thin === 0 && long === 1) || (thin === 1 && long === 2) || (thin === 2 && long === 0) ? 1 : -1;
  const out = new Float32Array(p.length);
  for (let i = 0; i < from.count; i++) {
    out[i * 3] = (p[i * 3 + thin]! - mid.getComponent(thin)) * scale * odd * flip;
    out[i * 3 + 1] = (p[i * 3 + long]! - mid.getComponent(long)) * scale * flip;
    out[i * 3 + 2] = (p[i * 3 + wide]! - mid.getComponent(wide)) * scale;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(out, 3));
  const st = new Float32Array(from.count * 2);
  if (uv) for (let i = 0; i < uv.count; i++) { st[i * 2] = uv.getX(i); st[i * 2 + 1] = uv.getY(i); }
  geometry.setAttribute("uv", new THREE.BufferAttribute(st, 2));
  if (src.index) geometry.setIndex(src.index.clone());
  geometry.computeVertexNormals();
  let half = 0;
  for (let s = 8; s < L - 4; s++) half = Math.max(half, at(s));
  return { geometry, half: half || .05, guard: (L - 1.4) / 40, width: slices[guard]! * 2 };
}

/** Darkest and lightest tone of the model's own map: the carving contrast is read from it. */
export function mapTones(map: THREE.Texture): [number, number] {
  // KTX2 has no CanvasImageSource. Use percentiles measured on the original pixels.
  if (map.userData.bladeTones) return map.userData.bladeTones;
  const img = map.image as CanvasImageSource & { width: number; height: number };
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data, l: number[] = [];
  for (let i = 0; i < d.length; i += 4) { const s = (d[i]! + d[i + 1]! + d[i + 2]!) / 765; l.push(s ** 2.2); }
  l.sort((a, b) => a - b);
  return [l[Math.floor(l.length * .15)]!, l[Math.floor(l.length * .85)]! + .02];
}

// ── Strips between two points ────────────────────────────────────────────────────────────────────────────────────────
function strip(segments: number, layers = 1): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), a: number[] = [], index: number[] = [];
  for (let l = 0; l < layers; l++) for (let j = 0; j <= segments; j++) {
    a.push(j / segments, -1, l, j / segments, 1, l);
    if (j) { const v = (l * (segments + 1) + j) * 2; index.push(v - 2, v - 1, v, v, v - 1, v + 1); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
  g.setIndex(index);
  return g;
}
const BILLBOARD = /* glsl */ `
vec3 sideOf(vec3 p, vec3 dir) { return normalize(cross(dir, cameraPosition - p) + vec3(1e-5, 0., 0.)); }`;

const STREAK_VERT = BILLBOARD + /* glsl */ `
  uniform vec3 uHead, uTail; uniform float uWidth, uCurl, uSeed, uTime, uSpread; uniform sampler2D uNoise;
  varying float vU, vU0, vS, vX;
  void main() {
    float u = position.x; vU0 = u; vec3 axis = uTail - uHead; float len = length(axis); vec3 dir = axis / max(len, .001);
    vec3 p = uHead + axis * u;
    vec3 side = sideOf(p, dir);
    // The wake keeps its place, then the air under it moves: slow bends that grow with age, strongest away from the ends.
    float a = texture2D(uNoise, vec2(len * u * .045 + uSeed, uSeed * .37)).r - .5;
    float b = texture2D(uNoise, vec2(len * u * .12 + uSeed * 1.7, .3 + uSeed)).r - .5;
    p += (side * (a * 2.2 + b * .8) + vec3(0., .55 * abs(a) + .12, 0.)) * uCurl * smoothstep(0., .1, u);
    vU = u; vS = position.y; vX = len * u;
    p += side * position.y * uWidth;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;
type U = Record<string, THREE.IUniform>;
const streakUniforms = (kit: LightKit): U => ({ ...kit.shared(), uHead: { value: new THREE.Vector3() }, uTail: { value: new THREE.Vector3() }, uWidth: { value: 1 },
  uCurl: { value: 0 }, uSeed: { value: 0 }, uSpread: { value: 0 }, uGain: { value: 1 }, uErode: { value: 0 }, uHeat: { value: 1 } });

/** The lengthened light sheath: a glass-sharp spear point, a white-gold spine, fuzzy orange edges, a tail that thins to a hair. */
const SHEATH_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uHeat; varying float vU0, vS, vX;
  void main() {
    float s = abs(vS), vU = clamp(vU0, 0., 1.);
    // Spear outline: opens over the first eighth, then a long taper.
    float open = mix(smoothstep(0., .13, vU) * .62, pow(1. - vU, 1.55) * .72 + .035, smoothstep(.1, .3, vU));
    float n = texture2D(uNoise, vec2(vX * .16 - uTime * 3.1 + uSeed, vS * .32 + uSeed)).g;
    float m = texture2D(uNoise, vec2(vX * .42 - uTime * 5.2, vS * .9 + uSeed)).r;
    float edge = open * (.78 + .34 * n);
    float body = 1. - smoothstep(edge * .35, edge, s);
    float spine = exp(-pow(s / (.05 + .13 * open), 2.));
    float shell = smoothstep(edge * .5, edge * .85, s) * (1. - smoothstep(edge * .85, edge, s)) * smoothstep(.5, .02, vU);
    float cut = smoothstep(uErode - .12, uErode + .06, m * .75 + n * .25 + spine * .35);
    float heat = .34 + .3 * body * n + .52 * spine * (1. - .45 * vU) - .12 * vU;
    float a = (body * (.1 + .55 * n * n) * (1. - .6 * vU) + spine * (1. - .5 * vU) + shell * .55) * cut * smoothstep(1., .8, vU);
    gl_FragColor = vec4(ramp(heat * uHeat) * a * uGain, 1.);
  }`;
/** What stays on the path: a hairline that beads and breaks, and faint shreds of the sheath at its sides. */
const WAKE_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uHeat; varying float vU, vS, vX;
  void main() {
    float n = texture2D(uNoise, vec2(vX * .11 + uSeed, vS * .12 + uTime * .06)).r;
    float m = texture2D(uNoise, vec2(vX * .5 + uSeed, .2)).b;
    float g = texture2D(uNoise, vec2(vX * .2 - uTime * .5, vS * .35 + uSeed)).g;
    float line = exp(-pow(vS / .07, 2.)) * (.4 + 1.1 * smoothstep(.42, .7, m));
    float soft = exp(-pow(vS / .42, 2.)) * g * g * .32;
    float e = uErode * 1.25 + .28 * vU;
    float cut = smoothstep(e - .1, e + .1, n * .8 + .25);
    float heat = mix(.86, .4, uErode) - .16 * abs(vS);
    float a = (line + soft) * cut * smoothstep(0., .02, vU) * smoothstep(1., .9, vU);
    gl_FragColor = vec4(ramp(heat * uHeat) * a * uGain, 1.);
  }`;
/** Refraction: hard-edged torn plates, so the paving steps sideways inside the wake and no light is needed to see the force. */
const WAKE_WARP = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uSpread; varying float vU, vS, vX;
  void main() {
    float n = texture2D(uNoise, vec2(vX * .09 + uSeed, vS * .16)).r, f = texture2D(uNoise, vec2(vX * .3 + uSeed, vS * .45 + uTime * .1)).r;
    float rim = 1. - abs(vS);
    float in1 = smoothstep(0., .035, rim * .62 - (n - .3) * .8 - uErode * .75);
    float sway = ((f - .5) * 1.4 + .55 * sign(vS)) * smoothstep(.42, .62, abs(vS));   // the steel and its hairline stay straight
    gl_FragColor = vec4(vec2(sway, (n - .5) * 1.2 * smoothstep(.42, .62, abs(vS))) * .021 * in1 * uGain * smoothstep(uSpread, uSpread + .06, vU) * smoothstep(1., .8, vU), 0., 1.);
  }`;

export class Streak {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null;
  readonly u: U;
  constructor(kit: LightKit, parent: THREE.Object3D, warpScene: THREE.Object3D | null, kind: "sheath" | "wake", order: number) {
    this.u = streakUniforms(kit);
    const geometry = kit.geometry("streak", () => strip(56));
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...ADD, depthTest: kind === "wake", uniforms: this.u, vertexShader: STREAK_VERT, fragmentShader: kind === "sheath" ? SHEATH_FRAG : WAKE_FRAG }));
    this.mesh.name = "aegis17-" + kind;
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
    this.warp = null;
    if (warpScene) {
      this.warp = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ ...WARP, uniforms: { ...this.u, uWidth: { value: 1 } }, vertexShader: STREAK_VERT, fragmentShader: WAKE_WARP }));
      this.warp.frustumCulled = false;
      kit.place(warpScene, this.warp);
    }
    this.hide();
  }
  hide() { this.mesh.visible = false; if (this.warp) this.warp.visible = false; }
  set(head: THREE.Vector3, tail: THREE.Vector3, width: number, gain: number, erode: number, curl: number, seed: number, warpWidth = 0, clear = 0) {
    const u = this.u;
    (u.uHead!.value as THREE.Vector3).copy(head); (u.uTail!.value as THREE.Vector3).copy(tail);
    u.uWidth!.value = width; u.uGain!.value = gain; u.uErode!.value = erode; u.uCurl!.value = curl; u.uSeed!.value = seed; u.uSpread!.value = clear;
    this.mesh.visible = gain > .004;
    if (this.warp) { this.warp.visible = warpWidth > 0 && erode < .95; this.warp.material.uniforms.uWidth!.value = warpWidth; }
  }
}

// ── Light body ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** The third sword's body of light: three billboarded sheets of filaments that stream along the thrust, plus twelve strands wound
 * round the axis in depth. `erode` 0 → 1 tears them into threads; `cool` slides gold to orange to violet-red. */
export class LightBody {
  readonly u: U;
  readonly sheet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly strands: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(kit: LightKit, parent: THREE.Object3D) {
    this.u = { ...kit.shared(), uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uGrow: { value: 0 }, uWidth: { value: 1 }, uGain: { value: 1 },
      uErode: { value: 0 }, uCool: { value: 0 }, uSeed: { value: 0 }, uWhite: { value: 0 } };
    this.sheet = new THREE.Mesh(strip(64, 3), new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u,
      vertexShader: BILLBOARD + /* glsl */ `
        uniform vec3 uA, uB; uniform float uGrow, uWidth, uTime, uErode, uSeed; uniform sampler2D uNoise;
        varying float vU, vS, vX, vL;
        void main() {
          float l = position.z, u = position.x * uGrow; vec3 axis = uB - uA, dir = normalize(axis); float len = length(axis);
          vec3 p = uA + axis * u, side = sideOf(p, dir);
          float bend = texture2D(uNoise, vec2(u * .5 + l * .31 + uSeed, uTime * .12 + l * .2)).r - .5;
          p += side * bend * uWidth * (.35 + 1.1 * uErode) + side * (l - 1.) * uWidth * .16;
          p += normalize(cameraPosition - p) * (l - 1.) * .35;
          p.y += uErode * uErode * (.5 + .4 * l);
          vU = u; vS = position.y; vX = u * len; vL = l;
          float w = uWidth * (l < .5 ? 1.5 : l < 1.5 ? 1. : .62) * (1. + .5 * uErode);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * w, 1.);
        }`,
      fragmentShader: HEAT + /* glsl */ `
        uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uCool, uSeed, uWhite, uGrow; varying float vU, vS, vX, vL;
        void main() {
          float k = vL + uSeed;
          float w = texture2D(uNoise, vec2(vX * .06 - uTime * .5 + k * .3, vS * .16 + k * .41)).r - .5;
          float y = vS + w * .75;
          float f1 = texture2D(uNoise, vec2(vX * .055 - uTime * (.75 + .2 * vL) + k * .17, y * .4 + k * .23)).g;
          float f2 = texture2D(uNoise, vec2(vX * .15 - uTime * 1.5 + k, y * .95 + w + k * .6)).g;
          float f3 = texture2D(uNoise, vec2(vX * .36 - uTime * 2.3, y * 2.1 + k)).g;
          float fil = f1 * .46 + f2 * .34 + f3 * .2;
          // Broad at the guard, waisted, swelling again before the point: a blade of light, never a tube.
          float outline = (.62 + .3 * sin(vU * 5.2 + .7)) * smoothstep(0., .05, vU) * (1. - .72 * smoothstep(.72, 1., vU / max(uGrow, .01)));
          float s = abs(vS) / max(outline * (.75 + .6 * f1), .02);
          float body = exp(-s * s * 1.6);
          float core = exp(-s * s * 9.);
          float e = uErode * 1.05;
          float have = fil * .85 + body * .24;
          float cut = smoothstep(e - .05, e + .13, have);
          float lip = (1. - smoothstep(e + .04, e + .2, have)) * step(.02, uErode);
          float heat = .26 + .95 * pow(fil, 2.4) * (.4 + .6 * body) + .2 * core * (1. - uErode) + uWhite * .5 - uCool * .48 + lip * .12;
          float a = body * (.035 + 1.7 * pow(fil, 3.2) + .3 * core * fil + uWhite * .8) * cut * (vL < .5 ? .4 : vL < 1.5 ? .75 : .85);
          gl_FragColor = vec4(ramp(heat) * a * uGain * (1. + uWhite), 1.);
        }` }));
    const base = strip(56), g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", base.getAttribute("position")); g.setIndex(base.index);
    const n = 12, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([i * 2.399, .55 + .75 * frac(i * .618), (i % 2 ? 1 : -1) * (1.6 + 2.4 * frac(i * .37)), frac(i * .754)], i * 4);
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    this.strands = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u,
      vertexShader: BILLBOARD + /* glsl */ `
        attribute vec4 iA; uniform vec3 uA, uB; uniform float uGrow, uWidth, uTime, uErode, uSeed; uniform sampler2D uNoise;
        varying float vU, vS, vX, vK, vD;
        vec3 at(float u) {
          vec3 axis = uB - uA, d = normalize(axis), x = normalize(cross(d, vec3(0., 1., 0.))), y = cross(x, d);
          float n = texture2D(uNoise, vec2(u * .7 + iA.w * 3. + uSeed, uTime * .22 + iA.w)).r - .5, m = texture2D(uNoise, vec2(u * 2.3 + iA.w, uTime * .5 + iA.w * 5.)).r - .5;
          float r = uWidth * iA.y * (.35 + .65 * sin(3.14 * min(1., u * 1.05 + .06))) * (1. + .75 * uErode) + uWidth * (n * .9 + m * .5) * (1. + uErode);
          float ph = iA.x + iA.z * u - uTime * 1.6 * sign(iA.z);
          return uA + axis * u + (x * cos(ph) + y * sin(ph)) * r + (x * (texture2D(uNoise, vec2(u * 6. + iA.w * 7., floor(uTime * 24.) * .37)).b - .5) + y * (texture2D(uNoise, vec2(u * 5. + iA.w * 3., floor(uTime * 24.) * .61)).b - .5)) * uWidth * .42 + vec3(0., uErode * uErode * .9 * iA.y, 0.);
        }
        void main() {
          float a0 = iA.w * .5, u = mix(a0, a0 + .5 + .3 * iA.w, position.x) * uGrow;
          vec3 p = at(u), q = at(u + .012), dir = normalize(q - p), side = sideOf(p, dir);
          vU = position.x; vS = position.y; vX = u; vK = iA.w; vD = iA.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * uWidth * .11, 1.);
        }`,
      fragmentShader: HEAT + /* glsl */ `
        uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uCool, uWhite; varying float vU, vS, vX, vK, vD;
        void main() {
          float n = texture2D(uNoise, vec2(vX * 1.6 + vK * 9., .1 + vK)).r, m = texture2D(uNoise, vec2(vX * 5. - uTime * .8, vK * 3.)).b;
          float w = .3 + .5 * n;
          float line = exp(-pow(vS / (w * .55), 2.)), soft = exp(-pow(vS / .6, 2.)) * .18;
          float ends = smoothstep(0., .22, vU) * smoothstep(1., .62, vU);
          float e = uErode * 1.1;
          float cut = smoothstep(e - .1, e + .08, n * .75 + .32 * (1. - abs(vU - .5)));
          float heat = .5 + .34 * line * m * 1.4 - uCool * .42 + uWhite * .3;
          gl_FragColor = vec4(ramp(heat) * (line * (.35 + .8 * m) + soft) * ends * cut * uGain, 1.);
        }` }));
    for (const [m, o] of [[this.sheet, 12], [this.strands, 13]] as const) { m.frustumCulled = false; m.renderOrder = o; kit.place(parent, m); m.visible = false; }
    this.sheet.name = "aegis17-body"; this.strands.name = "aegis17-strands";
  }
  hide() { this.sheet.visible = this.strands.visible = false; }
  set(a: THREE.Vector3, b: THREE.Vector3, grow: number, width: number, gain: number, erode: number, cool: number, white: number, strandGain = 1) {
    const u = this.u;
    (u.uA!.value as THREE.Vector3).copy(a); (u.uB!.value as THREE.Vector3).copy(b);
    u.uGrow!.value = grow; u.uWidth!.value = width; u.uGain!.value = gain; u.uErode!.value = erode; u.uCool!.value = cool; u.uWhite!.value = white;
    this.sheet.visible = gain > .004 && erode < 1;
    this.strands.visible = this.sheet.visible && strandGain > 0;
  }
}
export const frac = (x: number) => x - Math.floor(x);

// ── Trails drawn into the guard ──────────────────────────────────────────────────────────────────────────────────────
const INFLOW_VERT = BILLBOARD + /* glsl */ `
  attribute vec4 iA, iB; // angle, radius, sweep, tilt · start, span, width, lift
  uniform vec3 uHub, uX, uY, uZ; uniform float uClock, uScale, uWide;
  varying float vU, vS, vK, vA;
  vec3 at(float s) {
    float r = iA.y * uScale * (pow(1. - s, 1.15) * .97 + .03), a = iA.x + iA.z * (s * .75 + .55 * s * s);
    float lift = sin(a - iA.x * 1.7) * iA.w * r + iB.w * uScale * (1. - s);
    return uHub + (uX * cos(a) + uY * sin(a)) * r + uZ * lift;
  }
  void main() {
    float t = clamp((uClock - iB.x) / iB.y, 0., 1.25), head = min(1., t * t * (1.9 - .9 * min(t, 1.)));
    float tail = max(0., head - .74 * (1. - .5 * head)) ; tail = mix(tail, 1., clamp((t - 1.) * 4., 0., 1.));
    float s = mix(tail, head, position.x);
    vec3 p = at(s), q = at(min(1.02, s + .012)), dir = normalize(q - p + vec3(0., 1e-5, 0.)), side = sideOf(p, dir);
    vU = position.x; vS = position.y; vK = iA.x; vA = smoothstep(0., .08, t) * (1. - smoothstep(1.05, 1.25, t));
    if (uClock < iB.x || t >= 1.25) { gl_Position = vec4(2., 2., 2., 1.); return; }
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * iB.z * uWide * (.35 + .65 * smoothstep(0., .8, position.x)) * (1. - .8 * smoothstep(.78, 1., position.x)), 1.);
  }`;
export class Inflow {
  readonly u: U;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(12 * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(12 * 4), 4);
  constructor(kit: LightKit, parent: THREE.Object3D, warpScene: THREE.Object3D) {
    const base = strip(64);
    this.geometry.setAttribute("position", base.getAttribute("position")); this.geometry.setIndex(base.index);
    this.geometry.setAttribute("iA", this.a); this.geometry.setAttribute("iB", this.b);
    this.geometry.instanceCount = 0;
    this.u = { ...kit.shared(), uHub: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uZ: { value: new THREE.Vector3(0, 0, 1) },
      uClock: { value: 0 }, uScale: { value: 1 }, uWide: { value: 1 }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: INFLOW_VERT, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying float vU, vS, vK, vA;
      void main() {
        float n = texture2D(uNoise, vec2(vU * 1.3 + vK, vS * .16 + vK * .3)).g, m = texture2D(uNoise, vec2(vU * 3.4 + vK * 2., vK)).b;
        float y = vS + (n - .5) * .35 * (1. - vU);
        float line = exp(-pow(y / .1, 2.)), twin = exp(-pow((y - .34 * (1. - vU)) / .1, 2.)) * .5, veil = exp(-pow(vS / .5, 2.)) * n * n * .5;
        float live = smoothstep(0., .55, vU) * smoothstep(1., .94, vU) * mix(smoothstep(.4, .56, m), 1., smoothstep(.35, .85, vU));
        vec3 pale = mix(ramp(.62), uRamp[4], .3 + .45 * vU) * (.35 + .5 * vU * vU);
        gl_FragColor = vec4(pale * (line + twin + veil * .6) * live * vA * uGain, 1.);
      }` }));
    this.warp = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({ ...WARP, uniforms: { ...this.u, uWide: { value: 2.6 } }, vertexShader: INFLOW_VERT, fragmentShader: /* glsl */ `
      uniform float uGain; varying float vU, vS, vA;
      void main() { float k = (1. - vS * vS) * smoothstep(0., .6, vU) * vA * min(1., uGain); gl_FragColor = vec4(vS * .006 * k, vS * .004 * k, 0., 1.); }` }));
    this.mesh.name = "aegis17-inflow"; this.mesh.renderOrder = 10;
    this.mesh.frustumCulled = this.warp.frustumCulled = false;
    this.mesh.visible = this.warp.visible = false;
    kit.place(parent, this.mesh); kit.place(warpScene, this.warp);
  }
  /** n trails between `from` and `to` seconds of the charge; every one starts at its own bearing and tilt. */
  plan(n: number, from: number, to: number, radius: number, seed: number) {
    for (let i = 0; i < n; i++) {
      const h = frac(Math.sin(seed * 17.3 + i * 51.7) * 4375.5), g = frac(Math.sin(seed * 7.1 + i * 23.9) * 9371.3), dur = .78 + .3 * g;
      this.a.setXYZW(i, seed + i * 2.399, radius * (.72 + .42 * h), (i % 3 === 1 ? -1 : 1) * (4 + 1.8 * g), (g - .5) * 1.5);
      this.b.setXYZW(i, from + (to - from - dur) * (n > 1 ? i / (n - 1) : 0), dur, .11 + .05 * h, (h - .5) * .8);
    }
    this.geometry.instanceCount = n;
    this.a.needsUpdate = this.b.needsUpdate = true;
  }
  show(hub: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, clock: number, gain: number) {
    const u = this.u;
    (u.uHub!.value as THREE.Vector3).copy(hub); (u.uX!.value as THREE.Vector3).copy(x); (u.uY!.value as THREE.Vector3).copy(y); (u.uZ!.value as THREE.Vector3).copy(z);
    u.uClock!.value = clock; u.uGain!.value = gain;
    this.mesh.visible = this.warp.visible = gain > 0;
  }
  hide() { this.mesh.visible = this.warp.visible = false; }
}

// ── Shock front ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** A bell of pressed air: a real 3D surface, bright where it turns edge-on, wavy shell lines across it, torn by noise.
 * Local +Y is the direction the sword left in; the bell opens towards −Y. On the ground (axis up, flat) it is the blast wave. */
const CONE_VERT = /* glsl */ `
  uniform float uR, uL, uBow, uTime, uSeed; uniform sampler2D uNoise; varying float vA, vU, vF; varying vec2 vN;
  vec3 at(float a, float u) {
    float n = texture2D(uNoise, vec2(a * .95493 + uSeed, u * .22 + uTime * .3)).r - .5;
    float r = uR * pow(u, uBow) * (1. + .3 * n * u), y = -uL * u * (1. + .35 * n);
    return vec3(cos(a) * r, y, sin(a) * r);
  }
  void main() {
    float a = position.x * 6.2831853, u = max(position.y, .015);
    vec3 p = at(a, u), t = at(a + .03, u) - p, b = at(a, u + .03) - p;
    vec3 n = normalize(mat3(modelMatrix) * cross(b, t));
    vec4 w = modelMatrix * vec4(p, 1.);
    vF = abs(dot(n, normalize(cameraPosition - w.xyz)));
    vN = (viewMatrix * vec4(n, 0.)).xy;
    vA = position.x; vU = u;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const CONE_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uSeed, uTear, uGain, uHeat, uShell, uWild, uFreq; varying float vA, vU, vF;
  void main() {
    float n = texture2D(uNoise, vec2(vA * 2. * uFreq + uSeed, vU * .5 - uTime * .5)).r;
    float g = texture2D(uNoise, vec2(vA * 5. * uFreq + uSeed * 1.3, vU * .35 - uTime * .9)).g;
    float h = texture2D(uNoise, vec2(vA * 3. * uFreq + uSeed, vU * 1.1 + uSeed)).r;
    // Shell lines: crests across the flow, bent by the noise so they never close into rings.
    float ph = vU * uShell + (n - .5) * uWild + (g - .5) * .3 * uWild;
    float crest = pow(.5 + .5 * sin(ph * 6.2831853), 18.) * smoothstep(.12, .4, vU) * (.35 + .9 * n);
    float rays = pow(g, 4.) * (1. - vU * .5);
    float edge = pow(clamp(1. - vF, 0., 1.), 2.2);
    float lead = smoothstep(.62, .93, vU + (h - .5) * .35) * smoothstep(1., .955, vU);
    float have = h * .72 + n * .36 + .12 * lead;
    float cut = smoothstep(uTear - .02, uTear + .075, have);
    float lip = (1. - smoothstep(uTear + .02, uTear + .15, have)) * step(.05, uTear);
    float a = (.05 + 1.1 * edge) * (.035 + 1.2 * crest + .55 * rays) + lead * (.12 + .8 * edge) * (.05 + 1.7 * crest + .7 * rays) + lip * .22 * edge;
    a *= cut * smoothstep(0., .1, vU) * smoothstep(1., .97, vU);
    float heat = uHeat * (.5 + .42 * crest * edge + .22 * lead + .2 * (1. - vU));
    gl_FragColor = vec4(ramp(heat) * a * uGain, 1.);
  }`;
const CONE_WARP = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uSeed, uTear, uBend, uFreq; varying float vA, vU, vF; varying vec2 vN;
  void main() {
    float n = texture2D(uNoise, vec2(vA * 2. * uFreq + uSeed, vU * .5 - uTime * .5)).r, h = texture2D(uNoise, vec2(vA * 3. * uFreq + uSeed, vU * 1.1 + uSeed)).r;
    float cut = smoothstep(uTear - .02, uTear + .02, h * .72 + n * .36);
    float k = cut * smoothstep(.02, .2, vU) * smoothstep(1., .94, vU) * uBend;
    gl_FragColor = vec4((vN * (.5 + .9 * (n - .5)) + vec2(n - .5, h - .5) * .9) * k, 0., 1.);
  }`;
export class ShockFront {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  private static readonly grid = (): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 112, B = 28;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      v.push(a / A, b / B, 0);
      if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    return g;
  };
  constructor(kit: LightKit, parent: THREE.Object3D, warpScene: THREE.Object3D) {
    const g = kit.geometry("front", ShockFront.grid);
    this.u = { ...kit.shared(), uR: { value: 1 }, uL: { value: 1 }, uBow: { value: .7 }, uSeed: { value: 0 }, uTear: { value: 0 }, uGain: { value: 1 }, uHeat: { value: 1 }, uShell: { value: 3 }, uWild: { value: 5.5 }, uFreq: { value: 1 }, uBend: { value: .02 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: CONE_VERT, fragmentShader: CONE_FRAG }));
    this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...WARP, uniforms: this.u, vertexShader: CONE_VERT, fragmentShader: CONE_WARP }));
    this.mesh.name = "aegis17-front"; this.mesh.renderOrder = 11;
    for (const m of [this.mesh, this.warp]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; }
    kit.place(parent, this.mesh); kit.place(warpScene, this.warp);
  }
  private static readonly q = new THREE.Quaternion();
  private static readonly one = new THREE.Vector3(1, 1, 1);
  set(at: THREE.Vector3, axis: THREE.Vector3, o: { r: number; l: number; bow: number; tear: number; gain: number; heat: number; shell: number; bend: number; seed: number; wild?: number; freq?: number }) {
    const u = this.u;
    this.mesh.matrix.compose(at, ShockFront.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis), ShockFront.one);
    this.warp.matrix.copy(this.mesh.matrix);
    this.mesh.matrixWorldNeedsUpdate = this.warp.matrixWorldNeedsUpdate = true;
    u.uR!.value = o.r; u.uL!.value = o.l; u.uBow!.value = o.bow; u.uTear!.value = o.tear; u.uGain!.value = o.gain; u.uHeat!.value = o.heat; u.uShell!.value = o.shell; u.uWild!.value = o.wild ?? 5.5; u.uFreq!.value = o.freq ?? 1; u.uBend!.value = o.bend; u.uSeed!.value = o.seed;
    this.mesh.visible = o.gain > .004 && o.tear < 1;
    this.warp.visible = o.bend > .0004 && o.tear < 1;
  }
  hide() { this.mesh.visible = this.warp.visible = false; }
}

// ── Lens light: glow, hot ball, thin horizontal lines, flash rays ────────────────────────────────────────────────────
const FLARE_CAP = 72;
export class Flares {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(FLARE_CAP * 4), 4);
  private readonly k = new THREE.InstancedBufferAttribute(new Float32Array(FLARE_CAP * 4), 4);
  private n = 0;
  constructor(kit: LightKit, parent: THREE.Object3D) {
    const base = new THREE.PlaneGeometry(2, 2);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index);
    this.g.setAttribute("iAt", this.at); this.g.setAttribute("iK", this.k);
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: kit.shared(), vertexShader: /* glsl */ `
      attribute vec4 iAt, iK; varying vec2 vP; varying vec4 vK;
      void main() { vP = position.xy; vK = iK; vec4 v = viewMatrix * vec4(iAt.xyz, 1.); v.xy += position.xy * vec2(iAt.w, iAt.w * iK.y); gl_Position = projectionMatrix * v; }`,
      fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime; varying vec2 vP; varying vec4 vK; // kind, aspect, gain, seed
      void main() {
        float r = length(vP); vec3 c;
        if (vK.x < .5) { float a = pow(max(0., 1. - r), 2.4); c = min(mix(uRamp[2], uRamp[3], .3) * .5, vec3(.9)) * a; }
        else if (vK.x < 1.5) {
          float ang = atan(vP.y, vP.x) * .159155;
          float n = texture2D(uNoise, vec2(ang * 2. + vK.w, r * .35 - uTime * .8)).r, m = texture2D(uNoise, vec2(ang * 5. + vK.w, r * .12 - uTime * .3)).g;
          float d = r / (.24 + .7 * n * n + .7 * smoothstep(.45, .9, m));
          float a = exp(-d * d * 3.4);
          c = ramp(.3 + .78 * a) * a * (.55 + .8 * m) * smoothstep(1., .72, r);
        }
        else if (vK.x < 2.5) {
          float x = abs(vP.x), fall = pow(max(0., 1. - x), 2.2);
          float y = abs(vP.y), line = exp(-y * 16.) * fall + exp(-y * 5.) * .1 * fall * fall;
          float ghost = exp(-pow((vP.y - .42) * 22., 2.)) * .3 * pow(max(0., 1. - abs(vP.x + .3) * 1.7), 2.);
          c = mix(uRamp[3], uRamp[4], .6) * (line + ghost);
        }
        else {
          float ang = atan(vP.y, vP.x) * .159155;
          float n = texture2D(uNoise, vec2(ang * 3. + vK.w, vK.w)).b, m = texture2D(uNoise, vec2(ang * 9. + vK.w, .3)).b;
          float ray = smoothstep(.45, .8, n * .6 + m * .45);
          c = ramp(.55 + .3 * (1. - r)) * ray * pow(max(0., 1. - r / (.45 + .6 * n)), 1.4) * .7;
        }
        gl_FragColor = vec4(c * vK.z, 1.);
      }` }));
    this.mesh.name = "aegis17-flares"; this.mesh.renderOrder = 20; this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
  }
  begin() { this.n = 0; }
  /** kind: 0 glow (≤ .9), 1 hot ball, 2 horizontal lens line, 3 flash rays. */
  add(kind: number, p: THREE.Vector3, size: number, gain: number, aspect = 1, seed = 0) {
    if (this.n >= FLARE_CAP || gain <= .003 || size <= .001) return;
    this.at.setXYZW(this.n, p.x, p.y, p.z, size); this.k.setXYZW(this.n++, kind, aspect, gain, seed);
  }
  end() { this.g.instanceCount = this.n; this.at.needsUpdate = this.k.needsUpdate = true; this.mesh.visible = this.n > 0; }
}

// ── Lightning ────────────────────────────────────────────────────────────────────────────────────────────────────────
const BOLT_VERTS = 3600;
/** Branching arcs as mesh strips: thick at the root, a point at the end. The big bends drift; the small ones re-seed every two frames. */
export class Bolts {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly p = new THREE.BufferAttribute(new Float32Array(BOLT_VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly d = new THREE.BufferAttribute(new Float32Array(BOLT_VERTS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private n = 0;
  private readonly pts = Array.from({ length: 48 }, () => new THREE.Vector3());
  private readonly kid = Array.from({ length: 20 }, () => new THREE.Vector3());
  private readonly t = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly e = new THREE.Vector3();
  constructor(kit: LightKit, parent: THREE.Object3D, private readonly camera: THREE.Camera) {
    const g = new THREE.BufferGeometry(), index = new Uint16Array((BOLT_VERTS / 2) * 6);
    for (let i = 0; i < BOLT_VERTS / 2 - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    g.setAttribute("position", this.p); g.setAttribute("aD", this.d); g.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: kit.shared(),
      vertexShader: `attribute vec3 aD; varying vec3 vD; void main() { vD = aD; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: HEAT + /* glsl */ `varying vec3 vD; // across, gain, heat
        void main() {
          float s = abs(vD.x), core = 1. - smoothstep(.16, .3, s), halo = pow(max(0., 1. - s), 3.);
          gl_FragColor = vec4((ramp(vD.z) * core + min(ramp(vD.z * .62), vec3(.9)) * halo * .55) * vD.y, 1.);
        }` }));
    this.mesh.name = "aegis17-bolts"; this.mesh.renderOrder = 14; this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
  }
  begin() { this.n = 0; }
  private static h(i: number) { const n = Math.sin(i * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); }
  private static jag(seed: number, u: number, f: number) { const x = u * f, i = Math.floor(x), k = x - i; return (Bolts.h(seed + i) * (1 - k) + Bolts.h(seed + i + 1) * k) * 2 - 1; }
  private deadPair(p: THREE.Vector3, heat: number) {
    for (let k = -1; k <= 1; k += 2) {
      this.p.setXYZ(this.n, p.x, p.y, p.z);
      this.d.setXYZ(this.n++, k, 0, heat);
    }
  }
  private ribbon(pts: readonly THREE.Vector3[], count: number, width: number, gain: number, heat: number, tip: number) {
    if (this.n + count * 2 + 4 > BOLT_VERTS) return;
    const { t, s, e } = this;
    // A dead pair at each end keeps neighbouring strips apart.
    this.deadPair(pts[0]!, heat);
    for (let j = 0; j < count; j++) {
      const p = pts[j]!, u = j / (count - 1);
      t.subVectors(pts[Math.min(count - 1, j + 1)]!, pts[Math.max(0, j - 1)]!);
      s.crossVectors(t, e.subVectors(this.camera.position, p)).normalize();
      const w = width * (tip * (1 - u) + (1 - tip) * Math.sin(Math.PI * Math.min(1, u + .08)) + .12), g = gain * Math.min(1, (1 - u) * 8) * Math.min(1, u * 14 + .25);
      for (let k = -1; k <= 1; k += 2) { this.p.setXYZ(this.n, p.x + s.x * w * k, p.y + s.y * w * k, p.z + s.z * w * k); this.d.setXYZ(this.n++, k, g, heat); }
    }
    this.deadPair(pts[count - 1]!, heat);
  }
  /** One arc from a to b that bows out by `bow` along `out`, with `forks` branches. frame: whole frames (re-seeds in twos). */
  arc(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, bow: number, rough: number, width: number, gain: number, heat: number, seed: number, frame: number, forks: number) {
    if (gain <= .01) return;
    const N = 34, len = a.distanceTo(b), axis = this.axis.subVectors(b, a).normalize(), y = this.cross.crossVectors(axis, out).normalize(), tick = Math.floor(frame / 2) * 37.7;
    for (let j = 0; j < N; j++) {
      const u = j / (N - 1), env = Math.sin(Math.PI * u) ** .55, drift = Math.floor(frame / 8) * 5.3;
      const k1 = Bolts.jag(seed, u, 5) * .6 + Bolts.jag(seed + 91 + drift, u, 9) * .3 + Bolts.jag(seed + 200 + tick, u, 19) * .2;
      const k2 = Bolts.jag(seed + 50, u, 5) * .5 + Bolts.jag(seed + 151 + tick, u, 14) * .3;
      this.pts[j]!.copy(a).addScaledVector(axis, u * len).addScaledVector(out, env * (bow + k1 * rough)).addScaledVector(y, env * k2 * rough);
      if (this.pts[j]!.y < .08) this.pts[j]!.y = .08;
    }
    this.ribbon(this.pts, N, width, gain, heat, .45);
    for (let f = 0; f < forks; f++) {
      const at = 5 + Math.floor(Bolts.h(seed + f * 7.7 + Math.floor(frame / 6)) * 22), o = this.pts[at]!, M = 16, L = rough * (1.3 + 1.6 * Bolts.h(seed + f * 3.1));
      const turn = Bolts.h(seed + f * 11.3) * 2 - 1;
      for (let j = 0; j < M; j++) {
        const u = j / (M - 1);
        this.kid[j]!.copy(o).addScaledVector(axis, u * L * (.75 + .3 * turn)).addScaledVector(out, u * L * .75 + Bolts.jag(seed + f * 31 + tick, u, 8) * rough * .22 * Math.min(1, u * 4)).addScaledVector(y, u * L * turn + Bolts.jag(seed + f * 41 + tick, u, 7) * rough * .2 * Math.min(1, u * 4));
        if (this.kid[j]!.y < .08) this.kid[j]!.y = .08;
      }
      this.ribbon(this.kid, M, width * .6, gain * .85, heat, .9);
    }
  }
  private readonly axis = new THREE.Vector3();
  private readonly cross = new THREE.Vector3();
  end() {
    this.mesh.visible = this.n > 0;
    this.mesh.geometry.setDrawRange(0, Math.max(0, (this.n / 2 - 1) * 6));
    this.p.needsUpdate = this.d.needsUpdate = true;
  }
}

// ── Sparks ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const SPARK_CAP = 2400;
/** Ballistic streaks solved in the vertex shader (drag, gravity, a curl from the noise): one draw, no per-frame CPU. */
export class Sparks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly attr = ["iPos", "iVel", "iLife", "iKind"].map((_, i) => new THREE.InstancedBufferAttribute(new Float32Array(SPARK_CAP * (i < 2 ? 3 : 4)), i < 2 ? 3 : 4));
  private at = 0;
  private written = 0;
  constructor(kit: LightKit, parent: THREE.Object3D) {
    const base = new THREE.PlaneGeometry(2, 2);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index);
    ["iPos", "iVel", "iLife", "iKind"].forEach((n, i) => this.g.setAttribute(n, this.attr[i]!));
    // Three r170 clears ranges on bufferSubData but not on the first bufferData.
    for (const a of this.attr) a.onUpload(a.clearUpdateRanges);
    this.g.instanceCount = SPARK_CAP;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, uniforms: kit.shared(), vertexShader: /* glsl */ `
      attribute vec3 iPos, iVel; attribute vec4 iLife, iKind; // birth, life, size, drag · gravity, heat, curl, stretch
      uniform float uTime; uniform sampler2D uNoise; varying vec2 vP; varying float vH, vA;
      void main() {
        float age = uTime - iLife.x, k = age / max(iLife.y, .001);
        if (age < 0. || k >= 1. || iLife.y <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float d = max(iLife.w, .01), e = exp(-d * age);
        vec3 v = iVel * e, p = iPos + iVel * (1. - e) / d;
        p.y -= .5 * iKind.x * age * age; v.y -= iKind.x * age;
        vec2 n = texture2D(uNoise, vec2(iPos.x * .13 + iLife.x + age * .16, iPos.z * .17 + iLife.y)).rb - .5;
        vec3 c = vec3(n.x, abs(n.y) * .7, n.y) * iKind.z * age;
        p += c; v += c * .5;
        if (p.y < .05) { p.y = .05; v *= .15; }
        vec4 a = viewMatrix * vec4(p, 1.), b = viewMatrix * vec4(v, 0.);
        float speed = length(b.xy), size = iLife.z * (1. - k * k * .7);
        vec2 dir = speed > .001 ? b.xy / speed : vec2(1., 0.);
        float len = size * (1. + min(speed * iKind.w, 22.));
        a.xy += dir * position.x * len + vec2(-dir.y, dir.x) * position.y * size;
        vP = position.xy; vH = iKind.y * (1. - .72 * k); vA = smoothstep(0., .04, k) * (1. - smoothstep(.65, 1., k));
        gl_Position = projectionMatrix * a;
      }`, fragmentShader: HEAT + /* glsl */ `varying vec2 vP; varying float vH, vA;
        void main() { float r = length(vP); float a = 1. - smoothstep(.25, 1., r); gl_FragColor = vec4(ramp(vH + .12 * (1. - r)) * a * a * vA, 1.); }` }));
    this.mesh.name = "aegis17-sparks"; this.mesh.renderOrder = 15; this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
  }
  clear() { (this.attr[2]!.array as Float32Array).fill(0); this.written = SPARK_CAP; this.at = 0; }
  emit(birth: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, drag: number, gravity: number, heat: number, curl: number, stretch: number) {
    const i = this.at; this.at = (i + 1) % SPARK_CAP;
    this.attr[0]!.setXYZ(i, x, y, z); this.attr[1]!.setXYZ(i, vx, vy, vz); this.attr[2]!.setXYZW(i, birth, life, size, drag); this.attr[3]!.setXYZW(i, gravity, heat, curl, stretch);
    this.written++;
  }
  flush() { uploadRing(this.attr, this.at, this.written); this.written = 0; }
}

// ── Orbit veil ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** The light each orbiting blade leaves in the air: a curved sheet on the ring's cylinder, brightest at the blade, combed into streaks. */
export class OrbitVeil {
  readonly u: U;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(kit: LightKit, parent: THREE.Object3D) {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 128, B = 6;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { ...kit.shared(), uO: { value: new THREE.Vector3() }, uR: { value: 2 }, uH: { value: new THREE.Vector2(.3, 2.4) }, uAng: { value: new THREE.Vector3() }, uOn: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: /* glsl */ `
      uniform vec3 uO; uniform float uR; uniform vec2 uH; varying float vA, vY;
      void main() { float a = position.x * 6.2831853, r = uR * (1. + .1 * (position.y - .5)); vA = a; vY = position.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(uO + vec3(cos(a) * r, mix(uH.x, uH.y, position.y), sin(a) * r), 1.); }`,
      fragmentShader: HEAT + /* glsl */ `uniform sampler2D uNoise; uniform vec3 uAng, uOn; uniform float uTime, uGain; varying float vA, vY;
      void main() {
        float a = 0., heat = 0.;
        for (int i = 0; i < 3; i++) {
          float back = mod(uAng[i] - vA, 6.2831853);
          float k = exp(-back * 2.1) * smoothstep(1.75, .9, back) * uOn[i];
          a += k; heat = max(heat, k);
        }
        float comb = texture2D(uNoise, vec2(vA * .13 - uTime * .1, vY * .42 + uTime * .03)).r, fine = texture2D(uNoise, vec2(vA * .22 - uTime * .25, vY * 1.1)).g;
        float band = smoothstep(0., .22, vY) * smoothstep(1., .7, vY);
        float s = .16 + comb * .55 + fine * fine * .2;
        gl_FragColor = vec4(mix(uRamp[2], uRamp[3], .55 + .4 * heat) * a * a * s * band * band * .3 * uGain, 1.);
      }` }));
    this.mesh.name = "aegis17-veil"; this.mesh.renderOrder = 9; this.mesh.frustumCulled = false;
    kit.place(parent, this.mesh);
  }
}
