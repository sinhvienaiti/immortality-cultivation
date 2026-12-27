import { forMatch, releaseQuad } from "../../match-resources";
// Source: games/.wt-ic-lab-all/src/lab/sword-guard-v17-kit.ts sha256 65f815b88440 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Returning Sword Aegis v17 kit (Claude Opus 5.6, 22/12/2026): the light-sword techniques as reusable GPU parts.
 * Every shape is a mesh and a shader; the noise texture only gives grain. One heat ramp (RAMP) colours all of them, so
 * `setTone` turns the whole skill from molten gold to platinum blue. Clock: TIME is the skill's own time (captures step it).
 * Parts table: docs/games/tu-tien/skills/sword-guard-v17-COMPONENTS.md. */
import * as THREE from "three";
import { uploadRing } from "../../buffer-upload";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";

export type Tone = "gold" | "platinum";
/** ember, deep orange, orange, gold, white-gold (linear HDR). */
const TONES: Record<Tone, readonly (readonly [number, number, number])[]> = {
  gold: [[.05, .008, .006], [.5, .075, .022], [1.5, .55, .05], [2.8, 1.42, .3], [4.6, 3.5, 1.75]],
  platinum: [[.006, .01, .04], [.05, .16, .62], [.28, .82, 1.9], [1.25, 2.15, 3.1], [3.9, 4.4, 5]],
};
/** Polished metal: black amber, amber, gold, pale gold, glint. Over a third of a blade stays in the first two. */
const METALS: Record<Tone, readonly (readonly [number, number, number])[]> = {
  gold: [[.04, .009, .002], [.27, .078, .012], [.92, .38, .055], [1.7, .97, .27], [3.3, 2.5, 1.25]],
  platinum: [[.004, .01, .03], [.03, .085, .24], [.17, .4, .82], [.62, .98, 1.4], [2.2, 2.7, 3.1]],
};
export const METAL = { value: METALS.gold.map(c => new THREE.Vector3(c[0], c[1], c[2])) };
export const RAMP = { value: TONES.gold.map(c => new THREE.Vector3(c[0], c[1], c[2])) };
export const TIME = { value: 0 };
export const NOISE: { value: THREE.Texture | null } = { value: null };
export const LIGHT = new THREE.Color();
const LEMON = { value: 1 };
/** The floor's light is paler than the metal, as light on stone is. */
const FLOOR = { value: new THREE.Color() };
export function setTone(tone: Tone) {
  TONES[tone].forEach((c, i) => RAMP.value[i]!.set(c[0], c[1], c[2]));
  METALS[tone].forEach((c, i) => METAL.value[i]!.set(c[0], c[1], c[2]));
  LEMON.value = tone === "gold" ? 1 : 0;
  if (tone === "gold") LIGHT.setRGB(1, .61, .22); else LIGHT.setRGB(.5, .76, 1);
  if (tone === "gold") FLOOR.value.setRGB(1, .62, .225); else FLOOR.value.setRGB(.66, .84, 1);
}
setTone("gold");

const HEAT = /* glsl */ `
uniform vec3 uRamp[5];
vec3 ramp(float h) {
  h = clamp(h, 0., 1.) * 4.;
  vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.));
  c = mix(c, uRamp[2], clamp(h - 1., 0., 1.));
  c = mix(c, uRamp[3], clamp(h - 2., 0., 1.));
  return mix(c, uRamp[4], clamp(h - 3., 0., 1.));
}`;

/** Tileable grain: R fbm, G ridged fbm (filaments), B fine fbm, A cells. Built once at load. */
export function buildNoise(size = 256): THREE.DataTexture {
  if (NOISE.value instanceof THREE.DataTexture && NOISE.value.image.width === size) return forMatch(NOISE.value);
  const perm = new Uint8Array(512);
  { let s = 4711; const a = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; }
    for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!; }
  const g = (h: number, x: number, y: number) => { const a = h / 256 * Math.PI * 2; return Math.cos(a) * x + Math.sin(a) * y; };
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x: number, y: number, n: number, seed: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const at = (i: number, j: number) => perm[perm[(((i % n) + n) % n + seed) & 255]! + ((j % n) + n) % n]!;
    const a = g(at(xi, yi), u, v), b = g(at(xi + 1, yi), u - 1, v), c = g(at(xi, yi + 1), u, v - 1), d = g(at(xi + 1, yi + 1), u - 1, v - 1);
    const s = f(u), t = f(v), l = a + (b - a) * s, m = c + (d - c) * s;
    return (l + (m - l) * t) * 1.45;
  };
  const px = new Uint8Array(size * size * 4), pts = Array.from({ length: 64 }, (_, i) => [perm[i]! / 256, perm[i + 100]! / 256]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size;
    let fbm = 0, ridge = 0, fine = 0, a = .5;
    for (let o = 0, n = 4; o < 5; o++, n *= 2, a *= .52) {
      fbm += a * perlin(u * n, v * n, n, o * 31);
      ridge += a * (1 - Math.abs(perlin(u * n, v * n, n, 90 + o * 17)) * 2.1);
      if (o > 1) fine += a * 3 * perlin(u * n * 2, v * n * 2, n * 2, 160 + o * 13);
    }
    let cell = 1;
    for (const [cx, cy] of pts) { let dx = Math.abs(u - cx!), dy = Math.abs(v - cy!); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); cell = Math.min(cell, Math.hypot(dx, dy) * 7); }
    const i = 4 * (y * size + x), put = (k: number, w: number) => { px[i + k] = Math.max(0, Math.min(255, Math.round(w * 255))); };
    put(0, .5 + fbm * .82); put(1, Math.max(0, ridge / .95) ** 1.7); put(2, .5 + fine * .7); put(3, 1 - cell);
  }
  const t = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  NOISE.value = forMatch(t);
  return t;
}

const shared = () => ({ uRamp: RAMP, uNoise: NOISE, uTime: TIME });
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const;
/** Offsets add up: dx, dy in screen heights, z a dark-edge cue. */
const WARP = { transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

// ── Molten blade ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Hot gold: a blade with one clean diamond section (its normal is built from the measured outline, so nothing glitters at game size),
 * a bright ridge, dark amber flanks, a crisp lit edge and one slow band of light; the guard and hilt keep the model's own carving.
 * `uFill` 0 → 1 runs heat from the guard to the point; `uMelt` 1 → 0 is the giant sword's plasma: white ridge, gold body, orange rim,
 * then ember brown. `uErode` 0 → 1 burns it from the point and from the pommel at once: a wide glowing front, a white-hot lip, lace, flakes.
 * Geometry: tip at local −Y, unit length, thin axis X, width Z (prepareBlade). */
export function moltenMaterial(map: THREE.Texture, normal: THREE.Texture | null, shape: BladeGeometry, lum: readonly [number, number]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: normal ? { NORMAL_MAP: 1 } : {},
    // Drawn with the transparent objects so the third sword can be laid over its own flash (renderOrder); it is solid.
    transparent: true, depthWrite: true,
    uniforms: { ...shared(), uMetal: METAL, uMap: { value: map }, uNor: { value: normal }, uProfile: { value: shape.profile }, uLum: { value: new THREE.Vector2(...lum) }, uGuard: { value: shape.guard },
      uErode: { value: 0 }, uHot: { value: 0 }, uGlow: { value: 1 }, uSeed: { value: 0 }, uCool: { value: 0 }, uBody: { value: 1 }, uVein: { value: 0 }, uFill: { value: 0 }, uMelt: { value: 0 }, uLen: { value: 1 }, uWide: { value: 0 }, uDrift: { value: new THREE.Vector3() } },
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      attribute vec4 aCell; attribute vec2 aSeam; uniform float uErode, uLen, uWide, uGuard; uniform vec3 uDrift;
      varying vec3 vN, vV, vP, vW, vAX, vAY, vAZ; varying vec2 vUv; varying float vY, vK, vS, vPre;
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      void main() {
        // Two fronts: one from the point, one from the pommel; they meet at the guard's side of the blade.
        float at = aCell.y + .5, front = min(at / .66, (1. - at) / .34);
        float start = .03 + .58 * clamp(front, 0., 1.) + .1 * aCell.w, k = clamp((uErode - start) / .28, 0., 1.);
        vec3 axis = normalize(vec3(fract(aCell.w * 7.3) - .5, fract(aCell.w * 13.7) - .5, fract(aCell.w * 29.1) - .5) + .001);
        float spin = k * k * (.8 + 2.6 * fract(aCell.w * 5.1));
        vec3 local = aCell.xyz + turn(position - aCell.xyz, axis, spin) * (1. - .45 * k), n = turn(normal, axis, spin);
        // The giant sword carries a broader cross and a stouter grip, so its outline reads at once from the play camera.
        float L = position.y + .5, cross1 = smoothstep(uGuard - .07, uGuard - .01, L) * smoothstep(uGuard + .15, uGuard + .07, L);
        local.z *= 1. + uWide * (.16 + .46 * cross1 + .5 * smoothstep(uGuard + .1, uGuard + .16, L));
        vec4 w = modelMatrix * vec4(local, 1.);
        vec3 fling = normalize(mat3(modelMatrix) * vec3(aCell.w - .5, 0., aCell.z * 9. + fract(aCell.w * 3.7) - .5) + 1e-4);
        w.xyz += (uDrift * (.35 + .9 * fract(aCell.w * 17.)) + fling * .7 * fract(aCell.w * 11.) + vec3(0., .7 + 1.1 * fract(aCell.w * 23.), 0.)) * (k * (.25 + .75 * k)) * uLen;
        vP = position; vUv = uv; vY = w.y; vK = k; vS = aSeam.x; vW = w.xyz;
        vPre = smoothstep(start - .1, start + .03, uErode) * step(.001, uErode);
        vN = normalize(mat3(modelMatrix) * n); vV = cameraPosition - w.xyz;
        vAX = normalize(mat3(modelMatrix) * vec3(1., 0., 0.)); vAY = normalize(mat3(modelMatrix) * vec3(0., 1., 0.)); vAZ = normalize(mat3(modelMatrix) * vec3(0., 0., 1.));
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uMap, uNoise, uProfile; uniform float uTime, uErode, uHot, uGlow, uSeed, uCool, uGuard, uBody, uVein, uFill, uMelt; uniform vec2 uLum; uniform vec3 uMetal[5];
      #ifdef NORMAL_MAP
      uniform sampler2D uNor;
      #endif
      varying vec3 vN, vV, vP, vW, vAX, vAY, vAZ; varying vec2 vUv; varying float vY, vK, vS, vPre;
      vec3 metal(float h) {
        h = clamp(h, 0., 1.) * 4.;
        vec3 c = mix(uMetal[0], uMetal[1], clamp(h, 0., 1.));
        c = mix(c, uMetal[2], clamp(h - 1., 0., 1.)); c = mix(c, uMetal[3], clamp(h - 2., 0., 1.));
        return mix(c, uMetal[4], clamp(h - 3., 0., 1.));
      }
      float box(vec3 r, vec3 d, float at, float w) { return 1. - smoothstep(w * .2, w, abs(dot(r, d) - at)); }
      void main() {
        if (vY < .012) discard;
        float L = vP.y + .5, t = uTime + uSeed * 7.;
        float px = length(vec2(length(vec2(dFdx(vP.y), dFdy(vP.y))), length(vec2(dFdx(vP.z), dFdy(vP.z)))));  // model lengths per pixel
        float fine = 1. - smoothstep(.0014, .0046, px);                                   // how much carving this size can carry
        float half1 = max(texture2D(uProfile, vec2(L, .5)).r, .004), e = clamp(abs(vP.z) / half1, 0., 1.);
        float blade = 1. - smoothstep(uGuard - .035, uGuard - .005, L), along = clamp((uGuard - L) / uGuard, 0., 1.);
        float lip = 0., burn = 0.;
        if (uErode > .001) {
          vec2 lay = vec2(vP.z * uBody * 2.9 + uSeed, L * uBody * 1.5);
          float g = texture2D(uNoise, lay).r * .5 + texture2D(uNoise, lay * 1.7 + .4).g * .38 + texture2D(uNoise, lay * 4.1 + .7).r * .14, cut = g + min(vS * 5., .1) - .16 - .74 * vK;
          if (cut < 0.) discard;
          float on = smoothstep(0., .1, vK);
          lip = (1. - smoothstep(0., .035 + px * 6., cut)) * on;
          burn = max((1. - smoothstep(0., .2, cut)) * on, vPre * (1. - .8 * smoothstep(0., .35, vK)) * smoothstep(.62, .2, abs(cut - .2)));
          lip = max(lip, (1. - smoothstep(.0008, .003 + px, vS)) * vPre * smoothstep(.6, .1, vK) * .7);
        }
        vec3 v = normalize(vV), n = normalize(vN);
        float face = dot(n, vAX) < 0. ? -1. : 1.;
        if (dot(n, v) < 0.) { n = -n; }
        #ifdef NORMAL_MAP
        vec3 q0 = dFdx(vW), q1 = dFdy(vW); vec2 s0 = dFdx(vUv), s1 = dFdy(vUv);
        vec3 c1 = cross(q1, n), c0 = cross(n, q0), T = c1 * s0.x + c0 * s1.x, B = c1 * s0.y + c0 * s1.y;
        float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-14)), bump = .3 * fine;
        vec3 m = texture2D(uNor, vUv, 1.8).xyz * 2. - 1.;
        n = normalize(T * inv * m.x * bump + B * inv * m.y * bump + n * max(m.z, .3));
        #endif
        // The blade's own clean section: a ridge, two flanks, a bevel that turns away at the edge.
        float ridge = clamp(vP.z / (px * 1.3), -1., 1.);
        vec3 ideal = vAX * face; if (dot(ideal, v) < 0.) ideal = -ideal;
        ideal = normalize(ideal + vAZ * ridge * (.3 + .22 * e + .9 * smoothstep(.78, .9, e)));
        n = normalize(mix(n, ideal, blade * mix(.86, .3, vK)));
        // Slow swells bend the reflections a little; low frequency only.
        vec2 p = vec2(vP.z * uBody * 1.3 + uSeed, L * uBody * .42 + t * .1);
        float s = texture2D(uNoise, p, 1.5).r, sx = texture2D(uNoise, p + vec2(.05, 0.), 1.5).r - s, sy = texture2D(uNoise, p + vec2(0., .05), 1.5).r - s;
        n = normalize(n + vAZ * sx * .9 + vAY * sy * 1.3);
        float ndv = max(dot(n, v), 0.), soft = mix(1.9, 1.15, fine);
        vec3 r = reflect(-v, n);
        float carve = mix(.6, smoothstep(uLum.x, uLum.y, dot(texture2D(uMap, vUv, 1.4 + 1.5 * (1. - fine)).rgb, vec3(.3333))), .35 + .65 * fine);
        float env = .12 + .2 * smoothstep(-.3, .9, r.y) + .4 * box(r, vec3(-.4767, .7628, .4369), .82, .3 * soft) + .34 * box(r, vec3(.6934, .5547, .4596), .6, .22 * soft) + .2 * box(r, vec3(0., .9701, -.2425), .35, .2 * soft);
        float w1 = max(.045, px / half1), edge = smoothstep(1. - 2.6 * w1, 1. - w1, e) * blade;
        float spine = exp(-pow(e / max(.11, 1.2 * px / half1), 2.)) * blade, fres = pow(1. - ndv, 3.);
        // One broad gradient from the guard (deep) to the point (pale), the carving only as shade.
        float h = env * (.62 + .3 * carve) - .1 * (1. - carve) * (1. - blade) + .14 * fres + blade * (.02 + .2 * along - .12 * smoothstep(.2, .7, e)) + .3 * edge + .02;
        float f1 = texture2D(uNoise, vec2(vP.z * uBody * .9 + s * .3 + uSeed, L * uBody * .34 + t * .32), 1.).r;
        float f2 = texture2D(uNoise, vec2(vP.z * uBody * 2.6 - s * .5, L * uBody * .5 + t * .7 + uSeed), .6).g;
        // One soft band of light slides from guard to point.
        float at = fract(t * .3 + uSeed) * 1.9 - .15, gl = exp(-pow((along - at + vP.z * .8) / .075, 2.)) * blade;
        h += gl * (.24 + .3 * edge);
        h -= uCool * .42;
        // Heat: the ridge glows first, then the flanks; the fill runs guard → point behind a bright front.
        float run = uFill * 1.2, filled = (1. - smoothstep(run - .2, run, along)) * step(.002, uFill), front = exp(-pow((along - run + .07) / .07, 2.)) * step(.002, uFill) * (1. - smoothstep(1.02, 1.18, run)) * blade;
        float near = exp(-pow((L - uGuard) / .07, 2.)) * (1. - blade);
        float T1 = spine * (.5 + .16 * uVein + .2 * f2) + uHot * (.35 + .5 * f2 * (1. - .5 * e)) + filled * blade * (.2 + .3 * spine + .22 * f2 * (1. - e)) + front * .5 + near * uFill * (.35 + .3 * f2);
        T1 *= 1. - .75 * uCool;
        // Plasma: white ridge, gold body, orange rim, flowing; it dies through orange to ember in broad patches.
        float bulk = blade > .5 ? 1. - e * e : mix(.42, .2, smoothstep(1., .72, uMelt)) + 1.25 * env * (.6 + .5 * carve) + .3 * fres;
        float flow = f1 * .9 + f2 * .5;
        float deep = smoothstep(1., .72, uMelt);   // past its peak the steel shows dark between white seams
        float T2 = uMelt * (.4 - .12 * deep + .42 * bulk + .5 * spine) + smoothstep(0., .5, uMelt) * ((flow - .62) * (1. + 1.5 * deep) + deep * (.55 * pow(f2, 3.) - .1));
        float heat = max(T1, T2) + burn * (.34 + .3 * f2 - .12 * uCool);
        vec3 c = metal(h) * (1. - .7 * smoothstep(.5, 1., uMelt));
        c += ramp(heat) * smoothstep(.12, .55, heat) * mix(.8, 1.15, smoothstep(.4, 1., uMelt));
        c = mix(c, metal(h) * .4 + ramp(.16 + .5 * f2 * f2) * .7, uCool * .7 * (1. - clamp(heat * 1.6, 0., 1.)));
        c = mix(c, ramp(.95 - .25 * uCool) * 1.1, lip);
        gl_FragColor = vec4(c * uGlow, 1.);
      }`,
  });
}

export interface BladeGeometry { geometry: THREE.BufferGeometry; half: number; guard: number; width: number; profile: THREE.DataTexture }
const ROWS = 160, SHARDS = 72;
/** Unit-length geometry: long axis Y with the tip at −Y, thin axis X, width Z. The guard is the widest slice; the tip is the end
 * farther from it. Also measures the half-width of every slice (so a shader knows where the edge is) and cuts the mesh into shards. */
export function prepareBlade(source: THREE.Mesh, widen = 1): BladeGeometry {
  source.updateWorldMatrix(true, false);
  const src = source.geometry.index ? source.geometry.toNonIndexed() : source.geometry, from = src.getAttribute("position"), uv = src.getAttribute("uv"), nor = src.getAttribute("normal"), N = from.count;
  const geometry = new THREE.BufferGeometry(), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
  const p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) v.fromBufferAttribute(from, i).applyMatrix4(source.matrixWorld).toArray(p, i * 3);
  const box = new THREE.Box3().setFromArray(p), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const order = [0, 1, 2].sort((a, b) => size.getComponent(a) - size.getComponent(b)); // thin, width, long
  const [thin, wide, long] = order as [number, number, number], scale = 1 / size.getComponent(long);
  const slices = new Float32Array(40);
  for (let i = 0; i < N; i++) {
    const y = (p[i * 3 + long]! - mid.getComponent(long)) * scale, z = Math.abs(p[i * 3 + wide]! - mid.getComponent(wide)) * scale;
    const s = Math.min(39, Math.floor((y + .5) * 40));
    slices[s] = Math.max(slices[s]!, z);
  }
  let guard = 0;
  for (let s = 1; s < 40; s++) if (slices[s]! > slices[guard]!) guard = s;
  const flip = guard < 20 ? -1 : 1, L = flip < 0 ? 39 - guard : guard;
  const at = (s: number) => slices[flip < 0 ? 39 - s : s]!;
  // Even permutation keeps the winding: (thin, long, wide) → (x, y, z), mirrored on x when the permutation or the flip is odd.
  const odd = (thin === 0 && long === 1) || (thin === 1 && long === 2) || (thin === 2 && long === 0) ? 1 : -1;
  const out = new Float32Array(N * 3), normal = new Float32Array(N * 3), st = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    out[i * 3] = (p[i * 3 + thin]! - mid.getComponent(thin)) * scale * odd * flip;
    out[i * 3 + 1] = (p[i * 3 + long]! - mid.getComponent(long)) * scale * flip;
    out[i * 3 + 2] = (p[i * 3 + wide]! - mid.getComponent(wide)) * scale * widen;
    if (nor) {
      v.fromBufferAttribute(nor, i).applyMatrix3(nm);
      const x = v.getComponent(thin) * odd * flip, y = v.getComponent(long) * flip, z = v.getComponent(wide) / widen, l = Math.hypot(x, y, z) || 1;
      normal[i * 3] = x / l; normal[i * 3 + 1] = y / l; normal[i * 3 + 2] = z / l;
    }
    if (uv) { st[i * 2] = uv.getX(i); st[i * 2 + 1] = uv.getY(i); }
  }
  // Half-width of every slice, walked along the triangle edges so long blade triangles count too.
  const rows = new Float32Array(ROWS);
  for (let i = 0; i < N; i++) {
    const j = i % 3 === 2 ? i - 2 : i + 1, y0 = (out[i * 3 + 1]! + .5) * ROWS, y1 = (out[j * 3 + 1]! + .5) * ROWS, z0 = Math.abs(out[i * 3 + 2]!), z1 = Math.abs(out[j * 3 + 2]!);
    const lo = Math.max(0, Math.floor(Math.min(y0, y1))), hi = Math.min(ROWS - 1, Math.floor(Math.max(y0, y1)));
    for (let r = lo; r <= hi; r++) {
      const k = Math.abs(y1 - y0) < 1e-6 ? 0 : Math.max(0, Math.min(1, (r + .5 - y0) / (y1 - y0)));
      rows[r] = Math.max(rows[r]!, z0 + (z1 - z0) * k);
    }
  }
  const texels = new Uint16Array(ROWS);
  for (let r = 0; r < ROWS; r++) texels[r] = THREE.DataUtils.toHalfFloat(rows[r]!);
  const profile = new THREE.DataTexture(texels, ROWS, 1, THREE.RedFormat, THREE.HalfFloatType);
  profile.magFilter = profile.minFilter = THREE.LinearFilter;
  profile.needsUpdate = true;
  // Shards: slanted Voronoi cells over the outline; every triangle belongs to one.
  const rnd = (i: number) => { const n = Math.sin(i * 91.7 + 13.1) * 43758.5453; return n - Math.floor(n); };
  const sites = Array.from({ length: SHARDS }, (_, i) => {
    const y = (i + .15 + .7 * rnd(i)) / SHARDS, w = rows[Math.min(ROWS - 1, Math.floor(y * ROWS))]!;
    return [y - .5, (rnd(i + 99) * 1.5 - .75) * w, rnd(i + 7)] as const;
  });
  const cell = new Float32Array(N * 4), seam = new Float32Array(N * 2);
  for (let i = 0; i < N; i += 3) {
    const cy = (out[i * 3 + 1]! + out[i * 3 + 4]! + out[i * 3 + 7]!) / 3, cz = (out[i * 3 + 2]! + out[i * 3 + 5]! + out[i * 3 + 8]!) / 3;
    const d = (y: number, z: number, s: readonly [number, number, number]) => Math.hypot((y - s[0]) + (z - s[1]) * .35, (z - s[1]) * 1.25);
    let best = 0, near = 9;
    sites.forEach((s, k) => { const q = d(cy, cz, s); if (q < near) { near = q; best = k; } });
    const s = sites[best]!;
    for (let j = i; j < i + 3; j++) {
      cell.set([0, s[0], s[1], s[2]], j * 4);
      const y = out[j * 3 + 1]!, z = out[j * 3 + 2]!, own = d(y, z, s);
      let other = 9;
      for (let k = Math.max(0, best - 5); k < Math.min(SHARDS, best + 6); k++) if (k !== best) other = Math.min(other, d(y, z, sites[k]!));
      seam[j * 2] = Math.max(0, other - own);
    }
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(out, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(st, 2));
  geometry.setAttribute("aCell", new THREE.BufferAttribute(cell, 4));
  geometry.setAttribute("aSeam", new THREE.BufferAttribute(seam, 2));
  if (nor) geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); else geometry.computeVertexNormals();
  let half = 0;
  for (let s = 8; s < L - 4; s++) half = Math.max(half, at(s));
  return { geometry, half: (half || .05) * widen, guard: (L - .9) / 40, width: slices[guard]! * 2 * widen, profile };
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
const streakUniforms = (): U => ({ ...shared(), uHead: { value: new THREE.Vector3() }, uTail: { value: new THREE.Vector3() }, uWidth: { value: 1 },
  uCurl: { value: 0 }, uSeed: { value: 0 }, uSpread: { value: 0 }, uGain: { value: 1 }, uErode: { value: 0 }, uHeat: { value: 1 } });

/** The lengthened light sheath: a wedge. Glass point ahead of the steel, widest at the guard (uSpread), torn to a hair behind it.
 * Over the blade it is only two lit edges and a thin veil, so the gold sword stays visible inside. */
const SHEATH_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uHeat, uSpread; varying float vU0, vS, vX;
  void main() {
    float s = abs(vS), u = clamp(vU0, 0., 1.), k = u / uSpread, back = clamp((u - uSpread) / (1. - uSpread), 0., 1.);
    float n = texture2D(uNoise, vec2(vX * .13 - uTime * 2.6 + uSeed, vS * .3 + uSeed)).g;
    float m = texture2D(uNoise, vec2(vX * .31 - uTime * 4.4, vS * .7 + uSeed)).r;
    float open = u < uSpread ? .82 * pow(k, 1.15) + .012 : .82 * pow(1. - back, 2.3) + .03;
    float edge = open * (1. - (.12 + .5 * back) * (1. - n)), q = s / max(edge, .001);
    float in1 = 1. - smoothstep(.86, 1., q);
    float rim = smoothstep(.62, .95, q) * in1, veil = in1 * n * n * n * .26;
    float spine = exp(-pow(vS / (.035 + .05 * (1. - back)), 2.)) * mix(.12, .9, smoothstep(.85, 1.15, k)) + exp(-pow(s / (.012 + .16 * k), 2.)) * smoothstep(.34, .06, k) * .8;
    float cut = smoothstep(-.06, .1, m * .7 + n * .45 + spine * .2 - uErode - back * .62);
    float a = (rim * (.62 - .35 * back) * (.25 + 1.2 * n * n) + veil * (1. - .5 * back) + spine * (1. - .5 * back)) * cut * smoothstep(1., .86, u) * smoothstep(0., .02, u);
    gl_FragColor = vec4(ramp((.5 + .3 * n * in1 + .32 * spine + .2 * rim - .2 * back) * uHeat) * a * uGain, 1.);
  }`;
/** What stays on the path: mostly bent air; one broken glint line and a few specks. It dies from the launch end. */
const WAKE_FRAG = HEAT + /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uHeat, uSpread; varying float vU, vS, vX;
  void main() {
    float m = texture2D(uNoise, vec2(vX * .16 + uSeed, .2)).r, b = texture2D(uNoise, vec2(vX * .05 + uSeed * 1.3, .7)).r;
    float g = texture2D(uNoise, vec2(vX * .12 - uTime * .4, vS * .3 + uSeed)).g;
    float w = .012 + .035 * m * m * 4.;
    float line = exp(-pow((vS + (b - .5) * .3) / w, 2.)) * smoothstep(.4, .62, m);
    float thread = exp(-pow((vS - (m - .5) * 1.1) / .02, 2.)) * smoothstep(.45, .7, b) * .5;
    float soft = exp(-pow(vS / .5, 2.)) * g * g * g * .22;
    float e = uErode * 1.7 - 1. + vU, cut = smoothstep(e - .02, e + .16, .35 * m + .3 * g);
    float a = (line + thread + soft) * cut * smoothstep(uSpread * .8, uSpread + .1, vU) * smoothstep(1., .9, vU);
    gl_FragColor = vec4(ramp(mix(.84, .45, uErode) * uHeat) * a * uGain, 1.);
  }`;
/** Refraction: hard-edged torn plates, so the paving steps sideways inside the wake and no light is needed to see the force. */
const WAKE_WARP = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uGain, uErode, uSeed, uSpread; varying float vU, vS, vX;
  void main() {
    float n = texture2D(uNoise, vec2(vX * .09 + uSeed, vS * .16)).r, f = texture2D(uNoise, vec2(vX * .3 + uSeed, vS * .45 + uTime * .1)).r;
    float rim = 1. - abs(vS);
    float in1 = smoothstep(0., .035, rim * .62 - (n - .3) * .8 - smoothstep(0., .7, uErode * 1.7 - 1. + vU));
    float sway = ((f - .5) * 1.4 + .55 * sign(vS)) * smoothstep(.42, .62, abs(vS));   // the steel and its hairline stay straight
    gl_FragColor = vec4(vec2(sway, (n - .5) * 1.2 * smoothstep(.42, .62, abs(vS))) * .026 * in1 * uGain * smoothstep(uSpread, uSpread + .06, vU) * smoothstep(1., .8, vU), 0., 1.);
  }`;

export class Streak {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null;
  readonly u: U;
  private static readonly geometry = strip(56);
  constructor(parent: THREE.Object3D, warpScene: THREE.Object3D | null, kind: "sheath" | "wake", order: number) {
    this.u = streakUniforms();
    this.mesh = new THREE.Mesh(forMatch(Streak.geometry), new THREE.ShaderMaterial({ ...ADD, depthTest: kind === "wake", uniforms: this.u, vertexShader: STREAK_VERT, fragmentShader: kind === "sheath" ? SHEATH_FRAG : WAKE_FRAG }));
    this.mesh.name = "aegis17-" + kind;
    this.mesh.renderOrder = order;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    this.warp = null;
    if (warpScene) {
      this.warp = new THREE.Mesh(forMatch(Streak.geometry), new THREE.ShaderMaterial({ ...WARP, uniforms: { ...this.u, uWidth: { value: 1 } }, vertexShader: STREAK_VERT, fragmentShader: WAKE_WARP }));
      this.warp.frustumCulled = false;
      warpScene.add(this.warp);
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
  constructor(parent: THREE.Object3D) {
    this.u = { ...shared(), uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uGrow: { value: 0 }, uWidth: { value: 1 }, uGain: { value: 1 },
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
          float hot = exp(-s * s * 7.) * smoothstep(.4, .68, f1) * (1. - uErode) * (1. - uErode);   // white-hot knots down the middle
          float heat = .24 + .6 * hot + .85 * pow(fil, 2.4) * (.4 + .6 * body) + .2 * core * (1. - uErode) + uWhite * .5 - uCool * .48 + lip * .12 - (vL < .5 ? .16 : .06) * (1. - core);
          float a = body * (.012 + 2.3 * pow(max(0., fil - .12), 3.6) + .2 * core * fil * fil + .8 * hot + uWhite * .8) * cut * (vL < .5 ? .3 : vL < 1.5 ? .5 : .55) * (1. - .72 * exp(-pow((vU - .2) / .085, 2.)) * (1. - uWhite));
          gl_FragColor = vec4(ramp(heat) * a * uGain * (1. + uWhite), 1.);
        }` }));
    const base = strip(56), g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", base.getAttribute("position")); g.setIndex(base.index);
    const n = 6, a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a.set([i * 2.399, .7 + .6 * frac(i * .618), (i % 2 ? 1 : -1) * (1.6 + 2 * frac(i * .37)), frac(i * .754)], i * 4);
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
          gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * uWidth * .17 * (.35 + 1.3 * texture2D(uNoise, vec2(u * 1.7 + iA.w * 5., .6)).r), 1.);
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
          gl_FragColor = vec4(ramp(heat) * (line * (.35 + .8 * m) + soft) * ends * cut * uGain * mix(1., .55, smoothstep(.2, .45, uErode)), 1.);
        }` }));
    for (const [m, o] of [[this.sheet, 12], [this.strands, 13]] as const) { m.frustumCulled = false; m.renderOrder = o; parent.add(m); m.visible = false; }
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
    float r = iA.y * uScale * (pow(1. - s, 1.35) * .97 + .03), a = iA.x + iA.z * (s * .55 + .75 * s * s);
    float lift = sin(a - iA.x * 1.7) * iA.w * r + iB.w * uScale * (1. - s);
    return uHub + (uX * cos(a) + uY * sin(a)) * r + uZ * lift;
  }
  void main() {
    float t = clamp((uClock - iB.x) / iB.y, 0., 1.25), head = min(1., t * t * t * .55 + t * .45);
    float tail = max(0., head - .8 * (1. - .3 * head)) ; tail = mix(tail, 1., clamp((t - 1.) * 4., 0., 1.));
    float s = mix(tail, head, position.x);
    // A comet: hair at the tail, broad behind the head, a point where it bites; lean and swell along the way.
    float wide = pow(position.x, 1.1) * pow(1. - position.x, .55) * 1.9 * (.6 + .6 * (.5 + .5 * sin(position.x * 8. + iA.x * 3.))) + .03;
    vec3 p = at(s), q = at(min(1.02, s + .012)), dir = normalize(q - p + vec3(0., 1e-5, 0.)), side = sideOf(p, dir);
    vU = position.x; vS = position.y; vK = iA.x; vA = smoothstep(.16, .42, head) * (1. - smoothstep(1.05, 1.25, t));
    if (uClock < iB.x || t >= 1.25) { gl_Position = vec4(2., 2., 2., 1.); return; }
    gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * iB.z * uWide * wide, 1.);
  }`;
export class Inflow {
  readonly u: U;
  /** When each trail reaches the guard. */
  readonly arrive: number[] = [];
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(12 * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(12 * 4), 4);
  constructor(parent: THREE.Object3D, warpScene: THREE.Object3D) {
    const base = strip(140);
    this.geometry.setAttribute("position", base.getAttribute("position")); this.geometry.setIndex(base.index);
    this.geometry.setAttribute("iA", this.a); this.geometry.setAttribute("iB", this.b);
    this.geometry.instanceCount = 0;
    this.u = { ...shared(), uHub: { value: new THREE.Vector3() }, uX: { value: new THREE.Vector3(1, 0, 0) }, uY: { value: new THREE.Vector3(0, 1, 0) }, uZ: { value: new THREE.Vector3(0, 0, 1) },
      uClock: { value: 0 }, uScale: { value: 1 }, uWide: { value: 1 }, uGain: { value: 1 } };
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: INFLOW_VERT, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying float vU, vS, vK, vA;
      void main() {
        // Threads stream towards the head inside a soft band; one lip of the band burns brighter, the head is a hot drop.
        float n = texture2D(uNoise, vec2(vU * .9 + vK - uTime * .7, vS * .3 + vK * .3)).g, m = texture2D(uNoise, vec2(vU * 2.2 + vK * 2. - uTime * 1.3, vS * .55 + vK)).g;
        float w = texture2D(uNoise, vec2(vU * 1.1 + vK, .4 + vK)).r - .5, y = vS + w * .8 * (1. - vU);
        float band = pow(max(0., 1. - vS * vS), 1.6), threads = n * n * .9 + m * m * m * .8, lipy = exp(-pow((y - .42) / .16, 2.)) * (.3 + n);
        float line = exp(-pow(y / .2, 2.));
        float head = smoothstep(.8, .97, vU) * exp(-pow(vS / .5, 2.));
        float tear = mix(smoothstep(.3, .62, n + .5 * vU), 1., smoothstep(.55, .85, vU));
        float a = (band * threads * .34 + lipy * band * .3 + line * .34 * (.4 + n)) * smoothstep(0., .4, vU) * tear + head * .8;
        gl_FragColor = vec4(ramp(.38 + .34 * vU + .16 * n + .25 * head) * a * vA * uGain, 1.);
      }` }));
    this.warp = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({ ...WARP, uniforms: { ...this.u, uWide: { value: 2.6 } }, vertexShader: INFLOW_VERT, fragmentShader: /* glsl */ `
      uniform float uGain; varying float vU, vS, vA;
      void main() { float k = (1. - vS * vS) * smoothstep(0., .6, vU) * vA * min(1., uGain); gl_FragColor = vec4(vS * .0012 * k, vS * .0008 * k, 0., 1.); }` }));
    this.mesh.name = "aegis17-inflow"; this.mesh.renderOrder = 10;
    this.mesh.frustumCulled = this.warp.frustumCulled = false;
    this.mesh.visible = this.warp.visible = false;
    parent.add(this.mesh); warpScene.add(this.warp);
  }
  /** n ribbons between `from` and `to` seconds of the charge, each later one from nearer; `far` of them come first, from twice as far. */
  plan(n: number, from: number, to: number, radius: number, seed: number, far = 0, quick = 1) {
    for (let i = 0; i < n; i++) {
      const h = frac(Math.sin(seed * 17.3 + i * 51.7) * 4375.5), g = frac(Math.sin(seed * 7.1 + i * 23.9) * 9371.3), u = n > 1 ? i / (n - 1) : 0, out = i < far;
      const dur = ((out ? 1.05 : 1 - .3 * u) + .1 * g) * quick;
      this.a.setXYZW(i, seed + i * 2.399, radius * (out ? 1.75 : 1.05 - .3 * u) * (.85 + .3 * h), 3.1 + 1.5 * g, (g - .5) * .5);
      const at = from + (to - from - dur) * u ** .9;
      this.b.setXYZW(i, at, dur, (i % 3 === 0 ? .34 : i % 3 === 1 ? .14 : .22) * (radius / 4) * (.85 + .3 * h), (h - .5) * .7);
      this.arrive[i] = at + dur;
    }
    this.geometry.instanceCount = this.arrive.length = n;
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
  uniform float uR, uL, uBow, uTime, uSeed, uLobe; uniform vec3 uLean; uniform sampler2D uNoise; varying float vA, vU, vF; varying vec2 vN;
  vec3 at(float a, float u) {
    float n = texture2D(uNoise, vec2(a * .95493 + uSeed, u * .22 + uTime * .3)).r - .5;
    float lobe = texture2D(uNoise, vec2(a * .159155 + uSeed * .7, uSeed * .31)).r - .5;
    // uLean: the blast runs further along the shot (xz) than behind it.
    float ahead = cos(a) * uLean.x + sin(a) * uLean.y, r = uR * pow(u, uBow) * (1. + .3 * n * u) * (1. + uLobe * lobe * 2.2 * u) * (1. + uLean.z * ahead * u), y = -uL * u * (1. + .35 * n + 1.1 * uLobe * lobe);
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
  uniform sampler2D uNoise; uniform float uTime, uSeed, uTear, uGain, uHeat, uShell, uWild, uFreq, uRay, uFore; varying float vA, vU, vF;
  void main() {
    float gate = mix(1., smoothstep(-.2, .75, cos(vA * 6.2831853) + (texture2D(uNoise, vec2(vA * 2. + uSeed, .13)).r - .5) * .9), uFore);
    if (uRay > .5) {
      // The blast wave: a torn bow of light that runs ahead of the shot. Separate arcs, each at its own distance, combed into streaks behind; never a closed line.
      float far = texture2D(uNoise, vec2(vA * 5. + uSeed, uSeed)).r - .5, jag = texture2D(uNoise, vec2(vA * 19. + uSeed, .4)).r - .5;
      float g = texture2D(uNoise, vec2(vA * 6. + uSeed + far * .4, vU * .16 - uTime * .7)).g * (.45 + 1.1 * texture2D(uNoise, vec2(vA * 23. + uSeed, vU * .12 - uTime * .9)).r), seg = smoothstep(.4, .62, texture2D(uNoise, vec2(vA * 4. + uSeed * 2.3, .71 + uSeed)).r);
      float h = texture2D(uNoise, vec2(vA * 7. + uSeed * 1.7, vU * .6 - uTime * .4)).r, u1 = vU + far * .3 + jag * .12;
      float lead = smoothstep(.7, .87, u1) * smoothstep(.95, .88, u1), body = smoothstep(.25, .86, u1) * smoothstep(.93, .87, u1);
      float cut = smoothstep(uTear - .06, uTear + .1, h * .8 + .12 * seg);
      float a = (lead * lead * (.12 + 1.5 * g * g) * (.06 + .94 * seg) + body * body * g * g * g * 1.1) * cut * gate * gate * smoothstep(1., .95, vU);
      gl_FragColor = vec4(ramp(uHeat * (.5 + .26 * lead + .3 * g * g)) * a * uGain, 1.);
      return;
    }
    // Silk, not contour lines: the light sits on the slopes of slow folds that stream out of the hub.
    vec2 q = vec2(vA * uFreq + uSeed, vU * .3 * uShell * .3 - uTime * .55);
    float n = texture2D(uNoise, q).r, d = texture2D(uNoise, q + vec2(.022, .012)).r - n;
    float g = texture2D(uNoise, vec2(vA * 3. * uFreq + uSeed * 1.3, vU * .28 - uTime * .9)).g;
    float h = texture2D(uNoise, vec2(vA * 2. * uFreq + uSeed, vU * .8 + uSeed)).r;
    float slope = max(0., .24 + d * 5.), fold = 1.25 * slope * slope / (.35 + slope * slope), rays = g * g * g;
    float edge = pow(clamp(1. - vF, 0., 1.), 1.8);
    float lead = smoothstep(.55, .9, vU + (h - .5) * .4) * smoothstep(1., .93, vU);
    float have = h * .72 + n * .36 + .1 * lead;
    float cut = smoothstep(uTear - .03, uTear + .14, have);
    float lip = smoothstep(uTear - .03, uTear + .05, have) * (1. - smoothstep(uTear + .05, uTear + .16, have)) * step(.05, uTear);
    float a = .008 + .42 * fold * fold * (.3 + .7 * edge) + .1 * fold + .16 * rays * (1. - .6 * vU) + .2 * lead * fold + lip * .16 * (.3 + edge);
    a *= cut * smoothstep(.04, .42, vU) * smoothstep(1., .93, vU) * (1. - .45 * vU);
    a *= (.35 + 1.3 * g) * gate;
    gl_FragColor = vec4(ramp(uHeat * (.66 + .28 * fold + .14 * (1. - vU))) * a * uGain, 1.);
  }`;
const CONE_WARP = /* glsl */ `
  uniform sampler2D uNoise; uniform float uTime, uSeed, uTear, uBend, uFreq, uLens; varying float vA, vU, vF; varying vec2 vN;
  void main() {
    if (uLens > .5) {
      // A clean lens of pressed air just behind the leading edge: the floor steps once, nothing swirls.
      float rag = texture2D(uNoise, vec2(vA * 4. + uSeed, uSeed)).r - .5, u1 = vU + rag * .12;
      float k = smoothstep(.52, .84, u1) * smoothstep(.97, .86, u1) * smoothstep(uTear - .1, uTear + .1, u1);
      gl_FragColor = vec4(vN * k * uBend, 0., 1.); return;
    }
    float n = texture2D(uNoise, vec2(vA * 2. * uFreq + uSeed, vU * .5 - uTime * .5)).r, h = texture2D(uNoise, vec2(vA * 3. * uFreq + uSeed, vU * 1.1 + uSeed)).r;
    float cut = smoothstep(uTear - .02, uTear + .02, h * .72 + n * .36);
    float k = cut * smoothstep(.02, .2, vU) * smoothstep(1., .94, vU) * uBend;
    gl_FragColor = vec4((vN * (.5 + .9 * (n - .5)) + vec2(n - .5, h - .5) * .9) * k, 0., 1.);
  }`;
export class ShockFront {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  private static geometry: THREE.BufferGeometry | null = null;
  private static grid() {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 112, B = 28;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) {
      v.push(a / A, b / B, 0);
      if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    return g;
  }
  constructor(parent: THREE.Object3D, warpScene: THREE.Object3D) {
    const g = forMatch(ShockFront.geometry ??= ShockFront.grid());
    this.u = { ...shared(), uR: { value: 1 }, uL: { value: 1 }, uBow: { value: .7 }, uSeed: { value: 0 }, uTear: { value: 0 }, uGain: { value: 1 }, uHeat: { value: 1 }, uShell: { value: 3 }, uWild: { value: 5.5 }, uFreq: { value: 1 }, uRay: { value: 0 }, uLens: { value: 0 }, uFore: { value: 0 }, uBend: { value: .02 }, uLobe: { value: 0 }, uLean: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: CONE_VERT, fragmentShader: CONE_FRAG }));
    this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...WARP, uniforms: this.u, vertexShader: CONE_VERT, fragmentShader: CONE_WARP }));
    this.mesh.name = "aegis17-front"; this.mesh.renderOrder = 11;
    for (const m of [this.mesh, this.warp]) { m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; }
    parent.add(this.mesh); warpScene.add(this.warp);
  }
  private static readonly q = new THREE.Quaternion();
  private static readonly one = new THREE.Vector3(1, 1, 1);
  private static readonly size = new THREE.Vector3();
  set(at: THREE.Vector3, axis: THREE.Vector3, o: { r: number; l: number; bow: number; tear: number; gain: number; heat: number; shell: number; bend: number; seed: number; wild?: number; freq?: number; lobe?: number; lean?: readonly [number, number, number]; ray?: boolean; lens?: boolean; /** Bearing (x, z) and length factor of a front on the ground; `fore` 0…1 keeps only its leading side. */ along?: readonly [number, number, number]; fore?: number }) {
    const u = this.u;
    if (o.along) this.mesh.matrix.compose(at, ShockFront.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -Math.atan2(o.along[1], o.along[0])), ShockFront.size.set(o.along[2], 1, 1));
    else this.mesh.matrix.compose(at, ShockFront.q.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis), ShockFront.one);
    u.uFore!.value = o.fore ?? 0;
    this.warp.matrix.copy(this.mesh.matrix);
    this.mesh.matrixWorldNeedsUpdate = this.warp.matrixWorldNeedsUpdate = true;
    u.uR!.value = o.r; u.uL!.value = o.l; u.uBow!.value = o.bow; u.uTear!.value = o.tear; u.uGain!.value = o.gain; u.uHeat!.value = o.heat; u.uShell!.value = o.shell; u.uWild!.value = o.wild ?? 5.5; u.uFreq!.value = o.freq ?? 1; u.uBend!.value = o.bend; u.uSeed!.value = o.seed; u.uLobe!.value = o.lobe ?? .25; u.uRay!.value = o.ray ? 1 : 0; u.uLens!.value = o.lens ? 1 : 0; (u.uLean!.value as THREE.Vector3).set(o.lean?.[0] ?? 0, o.lean?.[1] ?? 0, o.lean?.[2] ?? 0);
    this.mesh.visible = o.gain > .004 && o.tear < 1;
    this.warp.visible = o.bend > .0004 && o.tear < 1;
  }
  hide() { this.mesh.visible = this.warp.visible = false; }
}

// ── Jets ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const JETS = 12;
/** Thick tongues of melt thrown out of a blow: each its own reach, height and width, streaming threads with dark gaps between, torn from the root out. */
export class Jets {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(JETS * 4), 4); // direction, seed
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(JETS * 4), 4); // reach, height, width, delay
  private n = 0;
  readonly u: U;
  constructor(parent: THREE.Object3D) {
    const base = strip(40);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index);
    this.g.setAttribute("iA", this.a); this.g.setAttribute("iB", this.b);
    this.u = { ...shared(), uO: { value: new THREE.Vector3() }, uAge: { value: 0 }, uGain: { value: 1 }, uLife: { value: .5 } };
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: BILLBOARD + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uO; uniform float uAge, uLife, uTime; uniform sampler2D uNoise; varying float vU, vS, vX, vK, vA;
      vec3 at(float u, float grow) {
        float n = texture2D(uNoise, vec2(u * .5 + iA.w * 3.1, iA.w + uAge * .5)).r - .5, r = iB.x * grow * u;
        vec3 side = normalize(cross(iA.xyz, vec3(0., 1., 0.)) + 1e-4);
        return uO + iA.xyz * r + side * n * iB.x * .5 * u + vec3(0., iB.y * grow * u * (1.25 - .75 * u) + n * u, 0.);
      }
      void main() {
        float age = max(uAge - iB.w, 0.), k = clamp(age / .26, 0., 1.), grow = 1. - pow(1. - k, 2.8), u = position.x;
        vec3 p = at(u, grow), q = at(u + .02, grow), dir = normalize(q - p + 1e-4), side = sideOf(p, dir);
        float w = iB.z * (.22 + 1.1 * pow(u, .75)) * (1.12 - .55 * u * u) * (.6 + .4 * grow);
        vU = u; vS = position.y; vX = u * iB.x; vK = iA.w; vA = age / uLife;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * w, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying float vU, vS, vX, vK, vA;
      void main() {
        float w = texture2D(uNoise, vec2(vX * .07 - uTime * .9 + vK, vS * .2 + vK * 3.)).r - .5, y = vS + w * .8;
        float f = texture2D(uNoise, vec2(vX * .075 - uTime * 1.5 + vK * 5., y * .42 + vK)).g * .6 + texture2D(uNoise, vec2(vX * .19 - uTime * 2.6, y * .9 + vK * 7.)).g * .4;
        float s = abs(vS) / (.45 + .75 * f), body = exp(-s * s * 2.2) * smoothstep(1., .82, abs(vS));
        float e = vA * 1.15 - .28 + .34 * vU * vU - .12 * (1. - vU) * step(vA, .3), have = f * .85 + body * .22;
        float cut = smoothstep(e, e + .14, have) * smoothstep(1., .75, vU) * smoothstep(0., .08, vU);
        float heat = .3 + .85 * pow(f, 2.) * body + .22 * (1. - vU) - .42 * vA;
        gl_FragColor = vec4(ramp(heat) * body * (.012 + 1.7 * pow(f, 3.4)) * cut * (.25 + .75 * smoothstep(0., .35, vU)) * uGain, 1.);
      }` }));
    this.mesh.name = "aegis17-jets"; this.mesh.renderOrder = 13; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  plan() { this.n = 0; }
  add(dir: THREE.Vector3, reach: number, height: number, width: number, delay: number, seed: number) {
    if (this.n >= JETS) return;
    this.a.setXYZW(this.n, dir.x, dir.y, dir.z, seed); this.b.setXYZW(this.n++, reach, height, width, delay);
    this.g.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true;
  }
  show(at: THREE.Vector3, age: number, life: number, gain: number) {
    (this.u.uO!.value as THREE.Vector3).copy(at); this.u.uAge!.value = age; this.u.uLife!.value = life; this.u.uGain!.value = gain;
    this.mesh.visible = this.n > 0 && gain > .004 && age < life;
  }
  hide() { this.mesh.visible = false; }
}

const SPIKES = 24;
/** Shards of light that stand up out of a blow: slim double-edged spikes, each its own lean and height, gone in a fifth of a second. */
export class Spikes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(SPIKES * 4), 4); // direction, height
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(SPIKES * 4), 4); // foot x, z, width, delay
  private n = 0;
  constructor(parent: THREE.Object3D) {
    const base = strip(24);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index); this.g.setAttribute("iA", this.a); this.g.setAttribute("iB", this.b);
    this.u = { ...shared(), uO: { value: new THREE.Vector3() }, uAge: { value: 0 }, uGain: { value: 1 }, uLife: { value: .2 } };
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: this.u, vertexShader: BILLBOARD + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uO; uniform float uAge, uLife; varying float vU, vS, vA, vK;
      void main() {
        float age = max(uAge - iB.w, 0.) / uLife, grow = 1. - pow(1. - clamp(age * 3.2, 0., 1.), 2.4), u = position.x;
        vec3 p = uO + vec3(iB.x, 0., iB.y) * (1. + .5 * grow) + iA.xyz * iA.w * grow * u, side = sideOf(p, iA.xyz);
        float w = iB.z * (.12 + pow(sin(3.14159 * pow(u, .55)), 1.2)) * (1. - .55 * clamp(age, 0., 1.));
        vU = u; vS = position.y; vA = uAge < iB.w ? 2. : age; vK = iB.x + iB.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.y * w, 1.);
      }`, fragmentShader: HEAT + /* glsl */ `
      uniform sampler2D uNoise; uniform float uGain; varying float vU, vS, vA, vK;
      void main() {
        if (vA >= 1.) discard;
        float n = texture2D(uNoise, vec2(vS * .35 + vK, vU * .5 - vA * .8)).g, s = abs(vS);
        float core = exp(-pow(s / .16, 2.)), body = pow(max(0., 1. - s), 1.8) * (.25 + n * n);
        float cut = smoothstep(vA * 1.25 - .15, vA * 1.25 + .15, vU * .75 + n * .4) * smoothstep(1., .8, vU);
        gl_FragColor = vec4(ramp(.86 - .3 * vU - .35 * vA + .1 * core) * (core * .9 + body * .5) * cut * uGain, 1.);
      }` }));
    this.mesh.name = "aegis17-spikes"; this.mesh.renderOrder = 13; this.mesh.frustumCulled = false; this.mesh.visible = false;
    parent.add(this.mesh);
  }
  plan() { this.n = 0; }
  add(dir: THREE.Vector3, height: number, x: number, z: number, width: number, delay: number) {
    if (this.n >= SPIKES) return;
    this.a.setXYZW(this.n, dir.x, dir.y, dir.z, height); this.b.setXYZW(this.n++, x, z, width, delay);
    this.g.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true;
  }
  show(at: THREE.Vector3, age: number, life: number, gain: number) {
    (this.u.uO!.value as THREE.Vector3).copy(at); this.u.uAge!.value = age; this.u.uLife!.value = life; this.u.uGain!.value = gain;
    this.mesh.visible = this.n > 0 && gain > .004 && age < life * 1.4;
  }
  hide() { this.mesh.visible = false; }
}

// ── Lens light: glow, hot ball, thin horizontal lines, flash rays ────────────────────────────────────────────────────
const FLARE_CAP = 72;
export class Flares {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(FLARE_CAP * 4), 4);
  private readonly k = new THREE.InstancedBufferAttribute(new Float32Array(FLARE_CAP * 4), 4);
  private n = 0;
  constructor(parent: THREE.Object3D) {
    const base = new THREE.PlaneGeometry(2, 2);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index);
    this.g.setAttribute("iAt", this.at); this.g.setAttribute("iK", this.k);
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: shared(), vertexShader: /* glsl */ `
      attribute vec4 iAt, iK; varying vec2 vP; varying vec4 vK;
      void main() { vP = position.xy; vK = iK; vec4 v = viewMatrix * vec4(iAt.xyz, 1.); vec2 q = position.xy * vec2(iAt.w, iAt.w * iK.y);
        // Kind 4 lies along the thrust: its seed is the screen angle.
        if (iK.x > 3.5) { float a = iK.w, ca = cos(a), sa = sin(a); q = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca); }
        v.xy += q; gl_Position = projectionMatrix * v; }`,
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
          // Three stacked widths that taper to nothing; the second streak sits a little off and is shorter.
          float x = abs(vP.x), t1 = max(0., 1. - x), t2 = max(0., 1. - abs(vP.x + .16) * 1.75), y = vP.y;
          float a = exp(-pow(y / (.03 + .13 * t1 * t1), 2.)) * pow(t1, 1.7) + exp(-pow(y / (.08 + .5 * t1), 2.)) * .13 * t1 * t1;
          a += exp(-pow((y - .5) / (.03 + .08 * t2), 2.)) * .35 * t2 * t2;
          c = mix(uRamp[2] * .9, uRamp[4], smoothstep(.15, .85, t1)) * a;
        }
        else if (vK.x > 3.5) {
          // The blow-out: a white-hot swell torn along the thrust. Fingers of light instead of a disc.
          float ang = atan(vP.y, vP.x) * .159155, lx = vP.x + .12;
          float n = texture2D(uNoise, vec2(ang * 3. + vK.w, r * .12)).g, m = texture2D(uNoise, vec2(ang * 9. + vK.w, r * .06)).g;
          float comb = texture2D(uNoise, vec2(vP.x * .2 + vK.w, vP.y * 1.1)).g;
          float reach = .3 + .34 * n + .3 * m * m + .12 * comb, d = length(vec2(lx * (lx > 0. ? .82 : 1.25), vP.y)) / reach;
          float a = exp(-d * d * 2.1) * smoothstep(1., .75, r);
          c = ramp(.36 + .75 * a) * a;
        }
        else {
          float ang = atan(vP.y, vP.x) * .159155;
          float n = texture2D(uNoise, vec2(ang + vK.w, vK.w)).r, m = texture2D(uNoise, vec2(ang * 7. + vK.w, .3)).r;
          n = .35 + .65 * smoothstep(.35, .7, n); float ray = pow(smoothstep(.36, .8, m), 2.2) * n;
          c = ramp(.55 + .3 * (1. - r)) * ray * pow(max(0., 1. - r / (.45 + .6 * n)), 1.4) * .7;
        }
        gl_FragColor = vec4(c * vK.z, 1.);
      }` }));
    this.mesh.name = "aegis17-flares"; this.mesh.renderOrder = 20; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  /** kind: 0 glow (≤ .9), 1 hot ball, 2 horizontal lens line, 3 flash rays, 4 soft blow-out. */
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
  constructor(parent: THREE.Object3D, private readonly camera: THREE.Camera) {
    const g = new THREE.BufferGeometry(), index = new Uint16Array((BOLT_VERTS / 2) * 6);
    for (let i = 0; i < BOLT_VERTS / 2 - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    g.setAttribute("position", this.p); g.setAttribute("aD", this.d); g.setIndex(new THREE.BufferAttribute(index, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, depthTest: false, uniforms: shared(),
      vertexShader: `attribute vec3 aD; varying vec3 vD; void main() { vD = aD; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragmentShader: HEAT + /* glsl */ `varying vec3 vD; // across, gain, heat
        void main() {
          float s = abs(vD.x), core = 1. - smoothstep(.1, .24, s), halo = pow(max(0., 1. - s), 2.6);
          gl_FragColor = vec4((ramp(vD.z) * core * 1.15 + min(ramp(vD.z * .56), vec3(.9)) * halo * .5) * vD.y, 1.);
        }` }));
    this.mesh.name = "aegis17-bolts"; this.mesh.renderOrder = 14; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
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
  private ribbon(pts: readonly THREE.Vector3[], count: number, width: number, gain: number, heat: number, tip: number, seedW = 0) {
    if (this.n + count * 2 + 4 > BOLT_VERTS) return;
    const { t, s, e } = this;
    // A dead pair at each end keeps neighbouring strips apart.
    this.deadPair(pts[0]!, heat);
    for (let j = 0; j < count; j++) {
      const p = pts[j]!, u = j / (count - 1);
      t.subVectors(pts[Math.min(count - 1, j + 1)]!, pts[Math.max(0, j - 1)]!);
      s.crossVectors(t, e.subVectors(this.camera.position, p)).normalize();
      // Thick here, a hair there (about 1:5), with knots that burn and stretches that nearly go out.
      const v = Math.max(0, Bolts.jag(seedW, u, 6.3) * .5 + .5), knot = v * v * (3 - 2 * v);
      const w = width * (tip * (1 - u) + (1 - tip) * Math.sin(Math.PI * Math.min(1, u + .08)) + .12) * (.32 + 1.35 * knot), g = gain * Math.min(1, (1 - u) * 8) * Math.min(1, u * 14 + .25) * (.22 + 1.05 * Math.min(1, knot * 1.5));
      for (let k = -1; k <= 1; k += 2) { this.p.setXYZ(this.n, p.x + s.x * w * k, p.y + s.y * w * k, p.z + s.z * w * k); this.d.setXYZ(this.n++, k, g, heat); }
    }
    this.deadPair(pts[count - 1]!, heat);
  }
  /** One arc from a to b that bows out by `bow` along `out`, with `forks` branches. frame: whole frames (re-seeds in twos). */
  arc(a: THREE.Vector3, b: THREE.Vector3, out: THREE.Vector3, bow: number, rough: number, width: number, gain: number, heat: number, seed: number, frame: number, forks: number, tail = .45) {
    if (gain <= .01) return;
    const N = 34, len = a.distanceTo(b), axis = this.axis.subVectors(b, a).normalize(), y = this.cross.crossVectors(axis, out).normalize(), tick = Math.floor(frame / 2) * 37.7;
    for (let j = 0; j < N; j++) {
      const u = j / (N - 1), env = Math.sin(Math.PI * u) ** .55, drift = Math.floor(frame / 8) * 5.3;
      const k1 = Bolts.jag(seed, u, 5) * .6 + Bolts.jag(seed + 91 + drift, u, 9) * .3 + Bolts.jag(seed + 200 + tick, u, 19) * .2;
      const k2 = Bolts.jag(seed + 50, u, 5) * .5 + Bolts.jag(seed + 151 + tick, u, 14) * .3;
      this.pts[j]!.copy(a).addScaledVector(axis, u * len).addScaledVector(out, env * (bow + k1 * rough)).addScaledVector(y, env * k2 * rough);
      if (this.pts[j]!.y < .08) this.pts[j]!.y = .08;
    }
    this.ribbon(this.pts, N, width, gain, heat, tail, seed * 1.7 + Math.floor(frame / 3) * 3.1);
    for (let f = 0; f < forks; f++) {
      const at = 5 + Math.floor(Bolts.h(seed + f * 7.7 + Math.floor(frame / 6)) * 22), o = this.pts[at]!, M = 16, L = rough * (1.3 + 1.6 * Bolts.h(seed + f * 3.1));
      const turn = Bolts.h(seed + f * 11.3) * 2 - 1;
      for (let j = 0; j < M; j++) {
        const u = j / (M - 1);
        this.kid[j]!.copy(o).addScaledVector(axis, u * L * (.75 + .3 * turn)).addScaledVector(out, u * L * .75 + Bolts.jag(seed + f * 31 + tick, u, 8) * rough * .22 * Math.min(1, u * 4)).addScaledVector(y, u * L * turn + Bolts.jag(seed + f * 41 + tick, u, 7) * rough * .2 * Math.min(1, u * 4));
        if (this.kid[j]!.y < .08) this.kid[j]!.y = .08;
      }
      this.ribbon(this.kid, M, width * .55, gain * .8, heat, .9, seed * 2.3 + f * 9.1);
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
const SPARK_CAP = 3600;
/** Ballistic streaks solved in the vertex shader (drag, gravity, a curl from the noise): one draw, no per-frame CPU. */
export class Sparks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly g = new THREE.InstancedBufferGeometry();
  private readonly attr = ["iPos", "iVel", "iLife", "iKind"].map((_, i) => new THREE.InstancedBufferAttribute(new Float32Array(SPARK_CAP * (i < 2 ? 3 : 4)), i < 2 ? 3 : 4));
  private at = 0;
  private written = 0;
  constructor(parent: THREE.Object3D) {
    const base = new THREE.PlaneGeometry(2, 2);
    this.g.setAttribute("position", base.getAttribute("position")); this.g.setIndex(base.index);
    ["iPos", "iVel", "iLife", "iKind"].forEach((n, i) => this.g.setAttribute(n, this.attr[i]!));
    // Three r170 clears ranges on bufferSubData but not on the first bufferData.
    for (const a of this.attr) a.onUpload(a.clearUpdateRanges);
    this.g.instanceCount = SPARK_CAP;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...ADD, uniforms: shared(), vertexShader: /* glsl */ `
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
        vP = position.xy; vH = iKind.y * (1. - .72 * k); vA = smoothstep(0., .16, k) * (1. - smoothstep(.65, 1., k));
        gl_Position = projectionMatrix * a;
      }`, fragmentShader: HEAT + /* glsl */ `varying vec2 vP; varying float vH, vA;
        void main() { float r = length(vP); float a = 1. - smoothstep(.25, 1., r); gl_FragColor = vec4(ramp(vH + .12 * (1. - r)) * a * a * vA, 1.); }` }));
    this.mesh.name = "aegis17-sparks"; this.mesh.renderOrder = 15; this.mesh.frustumCulled = false;
    parent.add(this.mesh);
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
  constructor(parent: THREE.Object3D) {
    const g = new THREE.BufferGeometry(), v: number[] = [], index: number[] = [], A = 128, B = 6;
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { v.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; index.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index);
    this.u = { ...shared(), uO: { value: new THREE.Vector3() }, uR: { value: 2 }, uH: { value: new THREE.Vector2(.3, 2.4) }, uAng: { value: new THREE.Vector3() }, uOn: { value: new THREE.Vector3(1, 1, 1) }, uGain: { value: 1 } };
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
    parent.add(this.mesh);
  }
}

// ── Refraction, floor light and thrust blur, before the bloom ────────────────────────────────────────────────────────
export const LAMPS = 8;
/** One pass between the scene and the bloom. (1) Samples the frame through the warp buffer (split a little by colour).
 * (2) Gilds the paving: each lamp is a capsule over the ground; the pixel's floor point is solved from its view ray, and the
 * scene's own colour is multiplied, so the tile grain and joints stay. (3) A short radial blur for the third sword. */
export class RefractPass extends Pass {
  readonly scene = new THREE.Scene();
  readonly lampA = Array.from({ length: LAMPS }, () => new THREE.Vector4()); // xyz, radius
  readonly lampB = Array.from({ length: LAMPS }, () => new THREE.Vector4()); // xyz, power
  readonly target = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly quad: FullScreenQuad;
  private readonly cleared = new THREE.Color();
  readonly material: THREE.ShaderMaterial;
  constructor(readonly camera: THREE.PerspectiveCamera) {
    super();
    this.material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { tDiffuse: { value: null }, tWarp: { value: this.target.texture }, uWarp: { value: 0 }, uAspect: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() },
        uA: { value: this.lampA }, uB: { value: this.lampB }, uTint: FLOOR, uBlur: { value: 0 }, uLemon: LEMON, uDim: { value: 1 }, uCast: { value: 0 }, uCap: { value: 3.2 }, uGhost: { value: new THREE.Vector4(.5, .5, 0, 0) }, uHero: { value: new THREE.Vector3(.5, .5, .1) }, uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) }, uNoise: NOISE, uWave: { value: new THREE.Vector4() }, uWaveDir: { value: new THREE.Vector2(1, 0) }, uAt: { value: new THREE.Vector2(.5, .5) } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse, tWarp, uNoise; uniform vec4 uWave; uniform vec2 uWaveDir; uniform float uWarp, uAspect, uBlur, uLemon, uDim, uCast, uCap; uniform vec4 uGhost; uniform vec3 uHero; uniform vec2 uTexel; uniform mat4 uInv; uniform vec3 uEye, uTint; uniform vec4 uA[${LAMPS}], uB[${LAMPS}]; uniform vec2 uAt; varying vec2 vUv;
        void main() {
          vec2 w = uWarp > 0. ? texture2D(tWarp, vUv).xy * vec2(1. / uAspect, 1.) : vec2(0.);
          // Bent air shows on the set; fire in it keeps its shape instead of smearing along the front.
          if (dot(w, w) > 1e-9) w *= 1. - .88 * smoothstep(.4, 1.1, max(texture2D(tDiffuse, vUv).r, texture2D(tDiffuse, vUv + w).r));
          vec3 c;
          if (uBlur > .0005) {
            // Clamped and evenly jittered (interleaved gradient noise): smooth streaks, no grain; the hero keeps most of his drawing.
            float keep = 1. - .75 * smoothstep(uHero.z * 1.9, uHero.z * .5, length((vUv - uHero.xy) * vec2(uAspect, 1.)));
            vec2 d = (uAt - vUv) * uBlur * keep; vec3 sum = vec3(0.); float n = 0.;
            float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
            for (int i = 0; i < 22; i++) { float k = (float(i) + j) / 22., g = 1. - .55 * k; vec3 q = texture2D(tDiffuse, vUv + w + d * k).rgb; q *= min(1., 2.2 / max(max(q.r, max(q.g, q.b)), .001)); sum += q * g; n += g; }
            c = max(sum / n, texture2D(tDiffuse, vUv + w).rgb * smoothstep(1.2, 2.6, texture2D(tDiffuse, vUv + w).r));
            c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(1.06, 1., .9), .8 * smoothstep(-.1, .06, (min(c.r, c.b) - c.g) / max(c.r, .02)));
          } else if (dot(w, w) > 1e-9) c = vec3(texture2D(tDiffuse, vUv + w * .9).r, texture2D(tDiffuse, vUv + w).g, texture2D(tDiffuse, vUv + w * 1.12).b);
          else c = texture2D(tDiffuse, vUv).rgb;
          vec4 f = uInv * vec4((vUv + w) * 2. - 1., 1., 1.);
          vec3 ray = f.xyz / f.w - uEye, g = uEye - ray * (uEye.y / min(ray.y, -.001));
          float lit = 0.; vec2 from = vec2(0.);
          for (int i = 0; i < ${LAMPS}; i++) {
            if (uB[i].w <= 0.) continue;
            vec3 a = uA[i].xyz, b = uB[i].xyz - a; float t = clamp(dot(g - a, b) / max(dot(b, b), .001), 0., 1.);
            vec3 q = a + b * t - g; float d2 = dot(q, q), r2 = uA[i].w * uA[i].w;
            // Lambert on a level floor: a low lamp falls off faster sideways than a high one.
            float l = uB[i].w * (r2 / (r2 + d2)) * (r2 / (r2 + d2)) * (.35 + .65 * abs(q.y) / sqrt(d2 + .01));
            lit += l; from += l * vec2(q.x, -q.z) / sqrt(d2 + .4);
          }
          if (uWave.w > .01) {
            // The blast running over the paving: a broad band of light, sharp ahead, long behind, further down the shot than back, broken by the air.
            vec2 o = g.xz - uWave.xy; float al = dot(o, uWaveDir), sd = dot(o, vec2(-uWaveDir.y, uWaveDir.x)); al /= al > 0. ? 1.5 : .8;
            float r = length(vec2(al, sd)), an = atan(sd, al), n = texture2D(uNoise, vec2(an * .47746, r * .03)).r, m = texture2D(uNoise, vec2(an * 1.90985 + .3, r * .05 - uWave.z * .04)).g;
            float edge = uWave.z * (.72 + .56 * n), band = smoothstep(edge - .3 * uWave.z - .8, edge - .3, r) * smoothstep(edge + 1.5, edge - .5, r);
            float w1 = uWave.w * band * (.1 + 1.6 * m * m) * smoothstep(-.7, .6, cos(an) + (n - .5));
            lit += w1; from -= w1 * o * vec2(1., -1.) / (r + .3);
          }
          float peak = max(c.r, max(c.g, c.b));
          // The set steps back while the skill plays: greens, violets and blues go grey and down with the floor. Gold, foes and the hero keep their colour.
          float grey = dot(c, vec3(.2126, .7152, .0722)), warm = smoothstep(-.02, .22, (c.r - max(c.g * 1.04, c.b)) / max(peak, .02)) * smoothstep(.12, -.08, (c.b - c.g) / max(peak, .02));
          float own = uLemon > .5 ? max(warm * mix(.25, 1., smoothstep(.028, .1, peak)), smoothstep(.9, 1.6, c.r)) : smoothstep(.75, 1.3, peak);   // the dim brown road is set, not fire
          vec2 hd = (vUv - uHero.xy) * vec2(uAspect, 1.);
          float set = uCast * (1. - own) * smoothstep(uHero.z * .55, uHero.z, length(hd));
          if (uLemon > .5) c.b = mix(c.b, min(c.b, c.g * .95 + .002), max(.75 * set, step(.0005, uBlur)));   // violet is the one hue that fights gold
          c = mix(c, vec3(grey), .84 * set) * (1. - .56 * set * smoothstep(.02, .12, peak));
          // The dark keeps its drawing: the lamps are down but the boards still part into light and dark.
          vec3 base = c / uDim;
          c *= mix(1., clamp(pow(max(grey, .0004) / (.115 * uDim), .6), .35, 1.45), uCast * (1. - smoothstep(.08, .3, peak)));
          // Light on the paving: its own albedo (the lamps' dimming undone) times the light, with the joints and grain catching it from the lamp's side.
          base = .22 * (1. - exp(-base / .22)); base *= .4 + base * 3.2;
          if (lit > .06 && uBlur < .0005) {
            float l0 = dot(texture2D(tDiffuse, vUv + w + uTexel * vec2(1.6, 0.)).rgb - texture2D(tDiffuse, vUv + w - uTexel * vec2(1.6, 0.)).rgb, vec3(.33)) / uDim;
            float l1 = dot(texture2D(tDiffuse, vUv + w + uTexel * vec2(0., 1.6)).rgb - texture2D(tDiffuse, vUv + w - uTexel * vec2(0., 1.6)).rgb, vec3(.33)) / uDim;
            base *= clamp(1. - 4.5 * dot(clamp(vec2(l0, l1), -.09, .09), from / max(lit, .001)), .45, 1.8);
          }
          // Stone takes the light, light itself does not: the hotter the pixel already is, the less is added (and never less than it was).
          vec3 add = base * uTint * lit * .58 * (.35 + .65 * smoothstep(uHero.z * .5, uHero.z * .8, length(hd)));
          add /= 1. + max(add.r, max(add.g, add.b)) / 1.15;
          c += add * max(0., 1. - peak / 1.2);
          // Fire keeps its hue: hot gold stays between amber and yellow instead of folding to pink or cream, and stacked light rolls off.
          float rb = c.r - c.b;
          c.g = mix(c.g, max(c.g, c.b + rb * mix(.42, .55, smoothstep(.9, 3., c.r))), smoothstep(.7, 1.2, c.r) * step(c.b, c.r) * uLemon);
          // And faint fire is orange, never mustard: the dimmer a warm pixel, the redder it may stay.
          c.g = mix(c.g, min(c.g, c.b + rb * mix(.42, .62, smoothstep(.12, 1.7, c.r))), smoothstep(.3, .6, rb / max(c.r, .01)) * smoothstep(.03, .12, c.r) * step(c.b, c.r) * uLemon);
          c.b *= 1. - .25 * smoothstep(.9, 2.4, c.r) * uLemon * step(uCap, 4.);
          c.gb = mix(c.gb, c.rr * vec2(.98, .9), .62 * smoothstep(2.5, 6., c.r) * uLemon);                 // only the densest core goes white
          peak = max(c.r, max(c.g, c.b));
          if (peak > 1.5) { float to = 1.5 + (uCap - 1.5) * (1. - exp(-(peak - 1.5) / uCap)); c = mix(c * to / peak, min(c, vec3(to)), .3); }
          if (uGhost.z > .002) {
            // The lens answers a flash with one faint cool-to-red wedge beside it, for a few frames.
            vec2 g1 = (vUv - uGhost.xy) * vec2(uAspect, 1.); float x = -g1.x * uGhost.w, along = smoothstep(.05, .16, x) * smoothstep(.62, .2, x), y = (g1.y + .012 + .05 * x) / (.006 + .055 * x);
            c += vec3(exp(-pow((y - .75) * 1.7, 2.)), exp(-y * y * 2.9) * .8, exp(-pow((y + .75) * 1.7, 2.)) * 1.3) * along * uGhost.z;
          }
          if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.);
          gl_FragColor = vec4(c, 1.);
        }` });
    this.quad = new FullScreenQuad(this.material);
    this.enabled = false;
  }
  override dispose(): void { releaseQuad(this.quad); }
  override setSize(w: number, h: number) { this.target.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); this.material.uniforms.uAspect!.value = w / Math.max(1, h); }
  override render(renderer: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    if (this.target.width !== read.width >> 1) this.setSize(read.width, read.height);
    const u = this.material.uniforms, warps = this.scene.children.some(o => o.visible);
    if (warps) {
      const alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
      renderer.getClearColor(this.cleared);
      renderer.setRenderTarget(this.target); renderer.setClearColor(0, 0); renderer.autoClear = true;
      renderer.render(this.scene, this.camera);
      renderer.setClearColor(this.cleared, alpha); renderer.autoClear = auto;
    }
    u.tDiffuse!.value = read.texture; u.uWarp!.value = warps ? 1 : 0;
    (u.uInv!.value as THREE.Matrix4).multiplyMatrices(this.camera.matrixWorld, this.camera.projectionMatrixInverse);
    (u.uEye!.value as THREE.Vector3).setFromMatrixPosition(this.camera.matrixWorld);
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}
