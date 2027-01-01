import { backstage } from "../../backstage";
import { gameModels, gameImages } from "../../game-assets";
// Source: games/.wt-ic-lab-all/src/lab/light-skill-kit.ts sha256 6006221c2d39 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Shared by the light-sword skills made after Hoi Kiem v17 (23/12/2026): one tone for every part, the cracks, the molten swords, the frame's jolt. */
import * as THREE from "three";
import { fitSword } from "./cloudpiercer-v5b-kit";
import { StarInst } from "./star-ult-cards";
import type { BlastWave, Geysers } from "./sword-array-v5-burst";
import { Bolts, Flares, Inflow, mapTones, moltenMaterial, bladeSteps, prepareBlade, RefractPass, type Sparks } from "./sword-guard-v17-kit";
import type { RadialRocks } from "./sword-guard-v17-rocks";

export const TICK = 1 / 60, TAU = Math.PI * 2, UP = THREE.Object3D.DEFAULT_UP;
export const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const fade = (t: number, start: number, span: number) => 1 - ease((t - start) / span);
/** A beat round `at`, `w` seconds wide. */
export const beat = (t: number, at: number, w: number) => Math.exp(-(((t - at) / w) ** 2));
export type Rgb = readonly [number, number, number];
export type Sword = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export interface Tone { ramp: THREE.Vector3[]; steel: THREE.Vector3[]; floor: THREE.Color; time: { value: number }; grain: { value: THREE.Texture } }
export const tone = (ramp: readonly Rgb[], steel: readonly Rgb[], floor: Rgb, grain: { value: THREE.Texture }): Tone =>
  ({ ramp: ramp.map(c => new THREE.Vector3(...c)), steel: steel.map(c => new THREE.Vector3(...c)), floor: new THREE.Color(...floor), time: { value: 0 }, grain });

/** Every shader part under `trees` burns in this skill's own colours and on its own clock. */
export function bindTone(t: Tone, trees: readonly THREE.Object3D[]) {
  for (const tree of trees) tree.traverse(o => {
    if (!(o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial)) return;
    const u = o.material.uniforms;
    if (u.uRamp) u.uRamp = { value: t.ramp };
    if (u.uMetal) u.uMetal = { value: t.steel };
    if (u.uTime) u.uTime = t.time;
    if (u.uNoise) u.uNoise = t.grain;
  });
}

/** The array's eruption parts are written in its own blue: give them the tone, soft feet and a front torn into tongues. */
export function retone(t: Tone, geysers: Geysers | null, waves: readonly BlastWave[]) {
  const all = [...(geysers ? [geysers.mesh.material] : []), ...waves.map(w => w.mesh.material)];
  for (const m of all) {
    m.fragmentShader = m.fragmentShader.replace(/vec3 qi\(float h\) \{[^}]*\}/, `uniform vec3 uRamp[5];
      vec3 qi(float h) {
        h = clamp(h, 0., 1.) * 4.;
        vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.));
        c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.));
        return mix(c, uRamp[4], clamp(h - 3., 0., 1.)) * .8;
      }`);
    m.uniforms.uRamp = { value: t.ramp };
  }
  if (geysers) geysers.mesh.material.fragmentShader = geysers.mesh.material.fragmentShader.replace("smoothstep(-.02, .05, vV - .05 * s * s)", "smoothstep(.0, .17, vV - .10 * vS * vS - .06 * f2) * smoothstep(1., .62, abs(vS))");
  for (const w of waves) {
    const m = w.mesh.material;
    m.vertexShader = m.vertexShader.replace("(.35 + 1.3 * m)", "(.62 + .76 * m)").replace("(m - .5) * .6 * uT", "(m - .5) * .22 * uT");
    m.fragmentShader = m.fragmentShader.replace("foot * (.35 + fil)", "foot * .10 * fil").replace("* smoothstep(0., .14, vV)", "* smoothstep(0., .14, vV) * smoothstep(1., .70, vV + .22 * (h - .5)) * (.30 + 1.2 * smoothstep(.34, .72, texture2D(uNoise, vec2(vA * 3. + uSeed, .3)).r))");
  }
}

/** Everything these modules load (scripts/copy-forge-assets.mjs). */
export const FORGE = "/assets/immortality-cultivation/fx/forge/";
const recolor = "flying-sword-v3/recolor/";
const CARDS = {
  fault: [recolor + "crack-a.v1-white.png", 40, 3],
  branch: [recolor + "crack-f.v1-white.png", 8, 3],
  scar: ["../tex/scorch_02.png", 40, 1],
  smoke: ["../tex/smoke_01.png", 260, 4],
} as const;
export type CardKey = keyof typeof CARDS;
/** Painted cracks, scorch and smoke. iTint of a crack: how far it has run, how hot it still is. `warm`, `hot`: colours of its seam. */
export async function groundCards(group: THREE.Group, base: string, name: string, warm: Rgb, hot: Rgb, upload?: (t: THREE.Texture) => void) {
  const loader = gameImages, out = {} as Record<CardKey, StarInst>, f = (c: Rgb) => c.map(v => v.toFixed(3)).join(", ");
  await Promise.all((Object.keys(CARDS) as CardKey[]).map(async key => {
    const [path, count, order] = CARDS[key], pool = new StarInst(group, name + "-" + key, count, "normal", [.9, .9, .9], order, .9), mat = pool.mesh.material;
    mat.forceSinglePass = true;
    if (key === "smoke") mat.fragmentShader = mat.fragmentShader.replace("c.rgb * vTint", "mix(c.rgb, sqrt(c.rgb), smoothstep(.2,.49,vTint.r)) * vTint");
    if (key === "fault" || key === "branch") mat.fragmentShader = `
      uniform sampler2D uMap; varying vec2 vUv; varying float vAlpha; varying vec3 vTint;
      void main() {
        float far = distance(vUv, vec2(.5)), front = 1. - smoothstep(vTint.x, vTint.x + .09, far);
        float line = texture2D(uMap, vUv).r, lip = texture2D(uMap, vUv + vec2(.0026, -.0035)).r;
        float cut = smoothstep(.015, .29, line), rim = smoothstep(.03, .33, lip) * (1. - cut), hot = vTint.y * (1. - .7 * smoothstep(.05, .45, far));
        vec3 rgb = vec3(.012) + vec3(.17) * rim + (vec3(${f(warm)}) * smoothstep(.30, .85, line) + vec3(${f(hot)}) * smoothstep(.70, 1., line)) * hot + vec3(${f(warm)}) * .33 * rim * hot;
        gl_FragColor = vec4(rgb, max(cut, rim) * vAlpha * front);
      }`;
    out[key] = pool;
    const map = await loader.loadAsync(base + path);
    map.colorSpace = THREE.SRGBColorSpace; upload?.(map);
    pool.attach(map, pool.meta);
  }));
  return out;
}

/** `n` molten swords from the platinum model: tip on −Y, unit length. */
export async function moltenSwords(base: string, n: number): Promise<{ swords: Sword[]; plain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> }> {
  const file = await gameModels.loadAsync(base + "metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb");
  const source = file.scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  const plain = new THREE.Mesh(source.geometry.clone(), source.material.clone());
  const first = fitSword(source) as Sword;
  const swords = Array.from({ length: n }, (_, i) => {
    if (!i) return first;
    const mesh: Sword = new THREE.Mesh(first.geometry, first.material.clone());
    for (const [k, u] of Object.entries(first.material.uniforms)) if (u.value instanceof THREE.Texture) mesh.material.uniforms[k]!.value = u.value;
    mesh.renderOrder = first.renderOrder; mesh.frustumCulled = false;
    return mesh;
  });
  return { swords, plain };
}

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
/** Middle at `p`, tip along `d`, the broad side turned to the camera. */
export function layBlade(mesh: Sword, p: THREE.Vector3, d: THREE.Vector3, length: number, eye: THREE.Vector3) {
  Y.copy(d).negate(); X.copy(eye).sub(p); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y).normalize(); X.crossVectors(Y, Z).normalize();
  mesh.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); mesh.position.copy(p); mesh.scale.setScalar(length);
}

/** The refraction pass with the skill's floor light and a jolt of the whole frame. */
export function framePass(camera: THREE.PerspectiveCamera, t: Tone) {
  const pass = new RefractPass(camera), shake = { value: new THREE.Vector2() }, m = pass.material;
  m.uniforms.uTint = { value: t.floor }; m.uniforms.uLemon = { value: 0 }; m.uniforms.uShake = shake;
  m.vertexShader = "uniform vec2 uShake;\n" + m.vertexShader.replace("vUv = uv;", "vUv = uv + uShake;");
  pass.enabled = false;
  const jolt = (age: number, amp: number) => { const k = amp, f = Math.floor(age * 60 + .01); shake.value.set((hash(f * 1.7) - .5) * 2 * k / 1920, (hash(f * 2.9 + 4) - .5) * 2 * k / 1080); };
  const lamp = (i: number, a: THREE.Vector3, b: THREE.Vector3, width: number, power: number) => { pass.lampA[i]!.set(a.x, a.y, a.z, width); pass.lampB[i]!.set(b.x, b.y, b.z, power); };
  const still = () => { m.uniforms.uBlur!.value = 0; shake.value.set(0, 0); for (const l of pass.lampB) l.w = 0; };
  const at = new THREE.Vector3();
  const blur = (p: THREE.Vector3, k: number) => { at.copy(p).project(camera); m.uniforms.uAt!.value.set(.5 + at.x * .5, .5 + at.y * .5); m.uniforms.uBlur!.value = k; };
  return { pass, jolt, lamp, still, blur };
}

/** Draws every part once behind a lit scene, so nothing compiles in the middle of a cast. */
export function warmUp(group: THREE.Group, pass: RefractPass, renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, scratch: THREE.WebGLRenderTarget) {
  const target = renderer.getRenderTarget(), all = [group, ...group.children, ...pass.scene.children];
  const saved = all.map(o => ({ visible: o.visible, count: o instanceof THREE.InstancedMesh ? o.count : 0 }));
  try {
    for (const o of all) { o.visible = true; if (o instanceof THREE.InstancedMesh) o.count = 1; }
    renderer.render(scene, camera); renderer.render(scene, camera);
    if (target) pass.render(renderer, scratch, target);
  } finally {
    renderer.setRenderTarget(target);
    all.forEach((o, i) => { o.visible = saved[i]!.visible; if (o instanceof THREE.InstancedMesh) o.count = saved[i]!.count; });
  }
}

/** Soft molten wakes behind many small blades, all in one draw: a hot root that frays into gaps, never a wire. */
export class Wakes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly pos: THREE.BufferAttribute;
  private readonly k: THREE.BufferAttribute;
  private readonly dir = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  constructor(parent: THREE.Object3D, t: Tone, private readonly n: number, private readonly steps: number) {
    const g = new THREE.BufferGeometry(), verts = n * steps * 2, index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.k = new THREE.BufferAttribute(new Float32Array(verts * 4), 4).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < n; i++) for (let j = 1; j < steps; j++) { const v = (i * steps + j) * 2; index.push(v - 2, v - 1, v, v, v - 1, v + 1); }
    g.setAttribute("position", this.pos); g.setAttribute("aK", this.k); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { uRamp: { value: t.ramp }, uTime: t.time, uNoise: t.grain, uGain: { value: 1 } },
      vertexShader: "attribute vec4 aK; varying vec4 vK; void main() { vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
      uniform vec3 uRamp[5]; uniform float uTime, uGain; uniform sampler2D uNoise; varying vec4 vK; // along, across, gain, seed
      vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
      void main() {
        float w = texture2D(uNoise, vec2(vK.x * .8 - uTime * .9 + vK.w, vK.y * .2 + vK.w * 3.)).r - .5, y = vK.y + w * (.3 + 1.1 * vK.x);
        float f = texture2D(uNoise, vec2(vK.x * 1.1 - uTime * 1.7 + vK.w * 5., y * .5 + vK.w)).g * .6 + texture2D(uNoise, vec2(vK.x * 2.6 - uTime * 2.6, y * 1.1 + vK.w * 7.)).g * .4;
        float s = abs(y), body = exp(-s * s * 3.2) * smoothstep(1., .75, abs(vK.y)), core = exp(-s * s * 34.) * (1. - smoothstep(0., .45, vK.x));
        float cut = smoothstep(vK.x * .8 - .08, vK.x * .8 + .16, f * .85 + body * .25);
        gl_FragColor = vec4(heat(.30 + .55 * f * body + .35 * core - .25 * vK.x) * (body * (.10 + 1.5 * pow(f, 2.4)) + core * .8) * cut * vK.z * uGain, 1.);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; this.mesh.visible = false; this.mesh.name = "light-wakes";
    parent.add(this.mesh);
  }
  set(i: number, at: (j: number) => THREE.Vector3, eye: THREE.Vector3, width: number, gain: number, seed: number) {
    const { steps, dir, side, pos, k } = this;
    for (let j = 0; j < steps; j++) {
      const p = at(j), q = at(Math.min(steps - 1, j + 1)), o = at(Math.max(0, j - 1)), u = j / (steps - 1), v = (i * steps + j) * 2;
      dir.subVectors(o, q); if (dir.lengthSq() < 1e-8) dir.set(0, 1, 0);
      side.subVectors(eye, p).cross(dir).normalize().multiplyScalar(width * (.45 + .75 * Math.sin(Math.PI * Math.min(1, u * 1.3 + .12))));
      pos.setXYZ(v, p.x + side.x, p.y + side.y, p.z + side.z); pos.setXYZ(v + 1, p.x - side.x, p.y - side.y, p.z - side.z);
      k.setXYZW(v, u, 1, gain * (1 - u) ** .7, seed); k.setXYZW(v + 1, u, -1, gain * (1 - u) ** .7, seed);
    }
  }
  show(on: boolean, gain: number) { this.mesh.visible = on; this.mesh.material.uniforms.uGain!.value = gain; if (on) this.pos.needsUpdate = this.k.needsUpdate = true; }
}

/** The swords the owner picked (22/12), as they are: carved guard, wrapped grip, gems. `uReal` keeps their own colours under the heat, so a
 * sword that swells to ten metres still shows its steel. Middle at the origin, tip on −Y, unit length; userData.guard: guard, 0 tip … 1 pommel. */
export async function pickedSwords(names: readonly string[], upload?: (t: THREE.Texture) => void, immediate = false): Promise<{ swords: Sword[]; plain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] }> {
  const loader = gameModels, files = new Map<string, Promise<{ first: Sword; plain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> }>>();
  const open = (name: string) => {
    let f = files.get(name);
    if (!f) files.set(name, f = loader.loadAsync(FORGE + "swords/" + name + ".glb").then(async ({ scene }) => {
      scene.updateMatrixWorld(true);
      const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
      // Two kits insert a single sword and rocks concurrently. Preserve their original draw order.
      const shape = immediate ? prepareBlade(src, 1.22) : await backstage.steps(bladeSteps(src, 1.22));
      const map = src.material.map!, normal = src.material.normalMap;
      upload?.(map); if (normal) upload?.(normal);
      const mat = moltenMaterial(map, normal, shape, mapTones(map));
      mat.uniforms.uReal = { value: .9 }; mat.uniforms.uGripCool = { value: 0 };
      const old = "vec3 c = metal(h) * (1. - .7 * smoothstep(.5, 1., uMelt));";
      if (!mat.fragmentShader.includes(old)) throw new Error("molten shader changed");
      // The painted steel lit by the same reflections; it gives way to light only as the blade melts.
      mat.fragmentShader = "uniform float uReal;\n" + mat.fragmentShader.replace(old, `
        vec3 paint = texture2D(uMap, vUv, -.5).rgb; float grey = dot(paint, vec3(.3, .55, .15)); paint = max(mix(vec3(grey), paint, 1.45), 0.) * (.45 + 1.1 * grey);
        vec3 own = paint * (.55 + 1.7 * h) + metal(h) * .34 * smoothstep(.55, .95, h);
        vec3 c = mix(metal(h), own, uReal) * (1. - .7 * smoothstep(.5, 1., uMelt));`)
        .replace("c += ramp(heat) * smoothstep(.12, .55, heat)", "c += ramp(heat) * smoothstep(.12, mix(.55, .78, uReal), heat) * mix(1., .55, uReal * (1. - uMelt))");
      const first: Sword = new THREE.Mesh(shape.geometry, mat); first.userData.guard = shape.guard; first.frustumCulled = false; first.renderOrder = 21;
      const bare = new THREE.Mesh(shape.geometry, src.material);
      return { first, plain: bare };
    }));
    return f;
  };
  const used = new Set<string>(), swords: Sword[] = [], plain: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = [];
  for (const name of names) {
    const { first, plain: bare } = await open(name);
    if (!used.has(name)) { used.add(name); swords.push(first); plain.push(bare); continue; }
    const mesh: Sword = new THREE.Mesh(first.geometry, first.material.clone()); mesh.userData.guard = first.userData.guard; mesh.frustumCulled = false; mesh.renderOrder = 21;
    for (const [k, u] of Object.entries(first.material.uniforms)) if (u.value instanceof THREE.Texture) mesh.material.uniforms[k]!.value = u.value;
    swords.push(mesh);
  }
  return { swords, plain };
}

/** Bands of force that wind round a blade and tighten on it: broad, streaming, torn; five of them, each on its own beat. */
class Coil {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(parent: THREE.Object3D, t: Tone) {
    const N = 72, g = new THREE.InstancedBufferGeometry(), v: number[] = [], index: number[] = [], n = 7, a = new Float32Array(n * 4);
    for (let j = 0; j <= N; j++) { v.push(j / N, -1, 0, j / N, 1, 0); if (j) index.push(2 * j - 2, 2 * j - 1, 2 * j, 2 * j, 2 * j - 1, 2 * j + 1); }
    for (let i = 0; i < n; i++) a.set([i / n * TAU, .72 + .56 * hash(i + 3), i % 3 === 2 ? -1 : 1, hash(i + 9)], i * 4);
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setIndex(index); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { uRamp: { value: t.ramp }, uTime: t.time, uNoise: t.grain, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uR: { value: 1 }, uK: { value: 0 }, uGain: { value: 0 }, uSpin: { value: 0 } },
      vertexShader: /* glsl */ `
      attribute vec4 iA; uniform vec3 uA, uB; uniform float uR, uK, uSpin; uniform sampler2D uNoise; varying float vU, vS, vK, vF, vHead;
      vec3 at(float u) {
        vec3 ax = uB - uA, d = normalize(ax), x = normalize(cross(d, vec3(.02, .3, 1.))), y = cross(x, d);
        // Wide at the foot of the coil, closing on the steel towards the tip; all of it closes as the force builds.
        float lap = fract(iA.w + uK * (1.25 + .5 * iA.w)), s = clamp(lap * 1.35 - .30 + u * .30, 0., 1.);
        float r = uR * iA.y * (1.15 - .75 * s) * (.55 + .45 * sin(3.14159 * min(1., s + .15))), p = iA.x + iA.z * (uSpin + s * 9.5);
        return uA + ax * s + (x * cos(p) + y * sin(p)) * r;
      }
      void main() {
        float u = position.x; vec3 p = at(u), q = at(min(1., u + .015)), o = at(max(0., u - .015)), dir = normalize(q - o + vec3(1e-5)), side = normalize(cross(dir, cameraPosition - p));
        float lap = fract(iA.w + uK * (1.25 + .5 * iA.w)); vHead = smoothstep(0., .12, lap) * smoothstep(1., .80, lap);
        vU = u; vS = position.y; vK = iA.w;
        vec3 ax = normalize(uB - uA); vF = .55 + .45 * smoothstep(-1., 1., dot(normalize(p - uA - ax * dot(p - uA, ax) + 1e-4), normalize(cameraPosition - p)));
        float w = uR * .24 * (.35 + 1.1 * pow(u, .7)) * (1. - .75 * smoothstep(.86, 1., u));
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * w, 1.);
      }`,
      fragmentShader: /* glsl */ `
      uniform vec3 uRamp[5]; uniform float uTime, uGain; uniform sampler2D uNoise; varying float vU, vS, vK, vF, vHead;
      vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
      void main() {
        float w = texture2D(uNoise, vec2(vU * .7 - uTime * .6 + vK * 3., vS * .2 + vK)).r - .5, y = vS + w * .7;
        float f = texture2D(uNoise, vec2(vU * .9 - uTime * 1.3 + vK * 5., y * .45 + vK)).g * .6 + texture2D(uNoise, vec2(vU * 2.3 - uTime * 2.1, y * 1.0 + vK * 7.)).g * .4;
        float s = abs(y), body = exp(-s * s * 3.) * smoothstep(1., .72, abs(vS)), core = exp(-s * s * 30.) * smoothstep(.25, .95, vU);
        float cut = smoothstep((1. - vU) * .75 - .05, (1. - vU) * .75 + .22, f * .9 + body * .25);
        gl_FragColor = vec4(heat(.26 + .5 * f * body + .42 * core) * (body * (.12 + 1.35 * pow(f, 2.2)) + core * .75) * cut * vHead * vF * uGain, 1.);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.visible = false; this.mesh.name = "charge-coil"; parent.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3, r: number, k: number, spin: number, gain: number) {
    const u = this.mesh.material.uniforms; (u.uA!.value as THREE.Vector3).copy(a); (u.uB!.value as THREE.Vector3).copy(b); u.uR!.value = r; u.uK!.value = k; u.uSpin!.value = spin; u.uGain!.value = gain; this.mesh.visible = gain > .004;
  }
}

export interface ChargePose { p: THREE.Vector3; d: THREE.Vector3; length: number }
/** A great sword gathering its force, the way the third sword of Hoi Kiem does it: three swells, each hotter and larger than the last, the
 * whole blade wound in tightening bands, light and stones drawn in, then everything swallowed and one held breath. Seconds of its own. */
export class SwordCharge {
  private readonly coil: Coil;
  private readonly inflow: Inflow;
  private readonly rush: Inflow;
  private readonly bolts: Bolts;
  private readonly hub = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly f = new THREE.Vector3();
  constructor(parent: THREE.Group, warp: THREE.Scene, private readonly tone: Tone, private readonly camera: THREE.PerspectiveCamera, readonly total: number, readonly quiet: number) {
    this.coil = new Coil(parent, tone); this.inflow = new Inflow(parent, warp); this.rush = new Inflow(parent, warp); this.bolts = new Bolts(parent, camera);
  }
  /** Its own colours, where the skill around it burns in others. */
  tint(ramp: readonly THREE.Vector3[]) { for (const m of [this.coil.mesh, this.inflow.mesh, this.rush.mesh, this.bolts.mesh]) (m.material as THREE.ShaderMaterial).uniforms.uRamp = { value: ramp }; }
  /** Start of the held breath. */
  get hush() { return this.total - this.quiet; }
  private at(i: number) { return this.hush * [.30, .58, .84][i]!; }
  /** 0 → 1 in three steps with a little overshoot. */
  swell(t: number) { let k = .16 * ease(t / .22); for (let i = 0; i < 3; i++) { const e = t - this.at(i); if (e > 0) k += .28 * (1 - Math.exp(-e * 11) * Math.cos(e * 20)); } return k; }
  /** Heat that has climbed the blade: 0 guard, 1 tip. */
  fill(t: number) { let k = .08 * ease(t / .3); for (let i = 0; i < 3; i++) k += [.30, .30, .32][i]! * ease((t - this.at(i) + .04) / .20); return k; }
  pulse(t: number) { return beat(t, this.at(0) + .02, .06) + beat(t, this.at(1) + .02, .065) + 1.25 * beat(t, this.at(2) + .02, .07); }
  plan(seed: number, size: number) { this.inflow.plan(12, .02, this.hush - .02, size * .62, seed, 4, .62); this.rush.plan(12, this.hush * .45, this.hush, size * .85, seed + 7, 0, .42); }
  hide() { this.coil.mesh.visible = false; this.inflow.hide(); this.rush.hide(); this.bolts.begin(); this.bolts.end(); }
  /** Motes from all round and stones off the floor. Called once at the cast; `from` is where the sword hangs. */
  scatter(sparks: Pick<Sparks, "emit">, foot: THREE.Vector3, height: number, size: number, seed: number, n: number, shift = 0) {
    for (let j = 0; j < n; j++) {
      const k = seed * 37 + j * 1.3, w = TAU * hash(k), life = .50 - .20 * hash(k + 1), birth = Math.min((this.hush - life) * hash(k + 2) ** .62, this.hush - life), r = size * (.45 + .75 * hash(k + 3)), up = height * (.15 + 1.5 * hash(k + 4)) - height, low = j % 3 === 0;
      const ox = r * Math.cos(w), oz = r * Math.sin(w), oy = low ? .15 - height : up;
      sparks.emit(birth + shift, foot.x + ox, height + oy, foot.z + oz, -ox / life, -oy / life, -oz / life, life, .020 + .030 * hash(k + 5), .01, 0, .66 + .32 * hash(k + 6), .35, .55);
    }
  }
  drive(sword: Sword, pose: ChargePose, t: number, gain: number, flares: Flares, lamp: (i: number, a: THREE.Vector3, b: THREE.Vector3, w: number, p: number) => void, rocks: RadialRocks | null, clock: number, seed: number, reduced: boolean) {
    const { hub, a, b, x, y, f } = this, { p, d, length: L } = pose, u = sword.material.uniforms, held = ease((t - this.hush + .03) / .09), live = 1 - held, k = clamp(t / this.hush), fill = this.fill(t), pulse = this.pulse(t), guard = (sword.userData.guard as number | undefined) ?? .72, s = L / 7;
    hub.copy(p).addScaledVector(d, -(guard - .5) * L);
    u.uFill!.value = Math.max(.001, fill); u.uVein!.value = .2 + .5 * fill + .6 * held; u.uHot!.value = .02 * fill + .10 * pulse * live + .05 * held; u.uMelt!.value = .05 * fill * fill + .05 * held; u.uGlow!.value = .80 + .10 * fill + .22 * pulse; u.uWide!.value = 0; u.uCool!.value = 0; u.uErode!.value = 0; u.uBody!.value = Math.min(L, 6); u.uSeed!.value = 1.7;
    // The bands: from below the pommel to past the point, closing from two sword-widths to the steel.
    a.copy(p).addScaledVector(d, -.58 * L); b.copy(p).addScaledVector(d, .54 * L);
    this.coil.set(a, b, L * (.30 - .13 * k) * (1 - .75 * held), t * (1.0 + .9 * k), -t * (4.2 + 5 * k), (1.1 + 1.0 * k + .7 * pulse) * gain * ease(t / .2) * (1 - held));
    f.copy(this.camera.position).sub(hub).normalize().addScaledVector(d, .55).normalize(); x.crossVectors(f, d).normalize(); y.crossVectors(f, x).normalize();
    this.inflow.show(hub, x, y, f, t, 1.15 * gain * live); this.rush.show(hub, x, y, f, t, t > this.hush * .4 ? 1.15 * gain * live : 0);
    flares.add(0, hub, (1.7 + 1.3 * k + 1.0 * pulse) * s, (.14 + .22 * k + .25 * pulse) * gain * (.4 + .6 * live)); flares.add(1, hub, (.34 + .45 * k + .85 * pulse) * s, (.55 * k + .75 * pulse) * gain, 1, t); flares.add(2, hub, (4 + 7 * pulse) * s, (.22 * k + .75 * pulse) * gain, .022);
    // The front of the heat runs up the blade with a glint on it.
    a.copy(hub).addScaledVector(d, guard * L * Math.min(1, fill * 1.05)); flares.add(2, a, 2.6 * s, (.35 + .6 * pulse) * k * gain * live, .03); flares.add(0, a, 1.3 * s, .28 * k * gain);
    this.bolts.begin();
    if (!reduced) {
      const frame = Math.floor(clock * 60 + .01), n = held > .2 ? 7 : Math.round(2 + 5 * k);
      for (let j = 0; j < n; j++) {
        const id = Math.floor(frame / 4) + j * 13; if (hash(id) > (held > .2 ? .95 : .74)) continue;
        const from = hash(id + 3) * .62, w = hash(id + 7) * TAU;
        a.copy(hub).addScaledVector(d, guard * L * from); b.copy(a).addScaledVector(d, guard * L * (.16 + .24 * hash(id + 5))); f.copy(x).multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w)).normalize();
        this.bolts.arc(a, b, f, (.10 + .16 * hash(id + 1)) * s * 1.6, .22 * s, .055 * s, (.5 + .5 * k) * gain, .93, id, frame, j % 2);
      }
      if (held > .2) for (let j = 0; j < 4; j++) { const id = Math.floor(frame / 3) * 7 + j * 31, w = j * TAU / 4 + hash(id); f.copy(x).multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w)); this.bolts.arc(a.copy(hub).addScaledVector(f, .12 * s), b.copy(hub).addScaledVector(f, (.9 + .6 * hash(id + 2)) * s), d, .25 * s, .25 * s, .06 * s, .9 * held * gain, .95, id, frame, 1); }
    }
    this.bolts.end();
    a.copy(p).addScaledVector(d, -.4 * L).setY(Math.max(.6, p.y * .3)); b.copy(a).addScaledVector(d, .1);
    lamp(0, a, b, 3.0 + 3.4 * k + 1.5 * pulse, (1.6 + 6.5 * k + 5 * pulse) * gain * (1 - .55 * held));
    if (rocks) rocks.hold(clamp((t - this.at(0)) / (this.hush * .55)), ease((t - this.hush + .16) / .18), hub, clock); void seed;
  }
}
