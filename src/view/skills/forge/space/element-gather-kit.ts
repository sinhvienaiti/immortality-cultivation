import { forMatch } from "../../../match-resources";
// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-gather-kit.ts sha256 3b4f226ece8f @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Parts of the elemental gathering library (Claude, 23/12/2026). Every main shape has a real body: ray-marched volumes that shade themselves,
 * round limbs (ropes, roots, streams), solid pieces that fly to a slot on the blade, spires that break out of the ground, sheets of liquid.
 * One geometry class serves several elements, but the GLSL that gives it its form, motion and matter is chosen per element (`matter`, `path`). */
import * as THREE from "three";
import { clamp, hash, TAU, type Tone } from "../light-skill-kit";

type U = Record<string, THREE.IUniform>;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** 64³ tileable: R smooth fbm, G billows (1 on the bumps, 0 in the creases), B fine billows, A ridged threads. Built once. */
let grain3: THREE.Data3DTexture | null = null;
export function volumeNoise(): THREE.Data3DTexture {
  if (grain3) return forMatch(grain3);
  const S = 64, px = new Uint8Array(S ** 3 * 4), perm = new Uint8Array(512);
  { let s = 977; const a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j]!, a[i]!]; } for (let i = 0; i < 512; i++) perm[i] = a[i & 255]!; }
  const h3 = (x: number, y: number, z: number, n: number) => perm[perm[perm[((x % n) + n) % n]! + ((y % n) + n) % n]! + ((z % n) + n) % n]!;
  const f = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const grad = (h: number, x: number, y: number, z: number) => { const g = h & 15, u = g < 8 ? x : y, v = g < 4 ? y : g === 12 || g === 14 ? x : z; return (g & 1 ? -u : u) + (g & 2 ? -v : v); };
  const perlin = (x: number, y: number, z: number, n: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = f(a), v = f(b), w = f(c), g = (i: number, j: number, k: number) => grad(h3(X + i, Y + j, Z + k, n), a - i, b - j, c - k);
    return mix(mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 1, 0), g(1, 1, 0), u), v), mix(mix(g(0, 0, 1), g(1, 0, 1), u), mix(g(0, 1, 1), g(1, 1, 1), u), v), w);
  };
  const seeds = (n: number, k: number) => { const p = new Float32Array(n ** 3 * 3); for (let i = 0; i < p.length; i++) p[i] = hash(i * 1.37 + k); return p; };
  const p4 = seeds(4, 3), p8 = seeds(8, 71), p16 = seeds(16, 191);
  const worley = (x: number, y: number, z: number, n: number, p: Float32Array) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let d = 9;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const a = ((X + i) % n + n) % n, b = ((Y + j) % n + n) % n, c = ((Z + k) % n + n) % n, q = (a + b * n + c * n * n) * 3, dx = X + i + p[q]! - x, dy = Y + j + p[q + 1]! - y, dz = Z + k + p[q + 2]! - z;
      d = Math.min(d, dx * dx + dy * dy + dz * dz);
    }
    return 1 - Math.min(1, Math.sqrt(d) * .98);
  };
  for (let z = 0, o = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, o += 4) {
    const u = x / S, v = y / S, w = z / S, a = perlin(u * 4, v * 4, w * 4, 4), b = perlin(u * 8, v * 8, w * 8, 8), c = perlin(u * 16, v * 16, w * 16, 16);
    const w4 = worley(u * 4, v * 4, w * 4, 4, p4), w8 = worley(u * 8, v * 8, w * 8, 8, p8), w16 = worley(u * 16, v * 16, w * 16, 16, p16);
    const put = (k: number, q: number) => { px[o + k] = Math.max(0, Math.min(255, Math.round(q * 255))); };
    put(0, .5 + .5 * (a + .5 * b + .25 * c) * 1.05); put(1, w4 * .68 + w8 * .32 + .10); put(2, w8 * .55 + w16 * .45 + .08); put(3, ((1 - Math.abs(a) * 1.7) * .5 + (1 - Math.abs(b) * 1.7) * .32 + (1 - Math.abs(c) * 1.7) * .18) ** 2.2);
  }
  const t = new THREE.Data3DTexture(px, S, S, S);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return forMatch(grain3 = t);
}

/** Shared by every shader here. `env` is a dark studio: a high soft window, a low warm floor and the element's own light, so wet and polished matter has something to mirror. */
export const LIB = /* glsl */ `
precision highp sampler3D;
uniform vec3 uRamp[5], uAim; uniform sampler2D uNoise; uniform sampler3D uVol; uniform float uTime; // uAim: the way of the thrust over the court
vec3 heat(float h) { h = clamp(h, 0., 1.) * 4.; vec3 c = mix(uRamp[0], uRamp[1], clamp(h, 0., 1.)); c = mix(c, uRamp[2], clamp(h - 1., 0., 1.)); c = mix(c, uRamp[3], clamp(h - 2., 0., 1.)); return mix(c, uRamp[4], clamp(h - 3., 0., 1.)); }
float h11(float x) { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
float gauss(float x) { return exp(-x * x); }
/** Real points of light on a grid, few of them large. */
vec3 stars(vec2 p) { vec3 c = vec3(0.); for (int i = 0; i < 2; i++) { vec2 g = floor(p), f = p - g; float h = h11(dot(g, vec2(1., 57.3)) + float(i) * 13.), h2 = h11(h * 91.7 + 3.); vec2 o = vec2(.2 + .6 * h2, .2 + .6 * h11(h * 37.1 + 9.)); float s = pow(h11(h * 11.3 + 1.), 9.), d = distance(f, o); c += mix(vec3(.7, .8, 1.5), vec3(1.5, 1.3, 1.2), h2) * step(.45, h) * (exp(-d * d * mix(900., 160., s)) * mix(.8, 3.4, s) + s * .5 * exp(-d * d * 30.)); p = p * 2.13 + 7.7; } return c; }
vec3 env(vec3 r) {
  float win = smoothstep(.84, .97, dot(r, normalize(vec3(-.45, .78, .44)))), bar = smoothstep(.10, .0, abs(dot(r, normalize(vec3(.70, .52, .49))) - .72)), low = smoothstep(.1, -.8, r.y);
  return vec3(.80, .92, 1.) * (win * 2.6 + bar * 1.1 + .06 + .16 * smoothstep(-.2, 1., r.y)) + uRamp[2] * low * .30;
}`;

export interface Kit { tone: Tone; vol: { value: THREE.Data3DTexture }; aim: { value: THREE.Vector3 } }
export const makeKit = (tone: Tone): Kit => ({ tone, vol: { value: volumeNoise() }, aim: { value: v3(0, 0, -1) } });
/** Across the blade: X level, Z up over it. Every part that wraps the steel stands on these two, never on the vertical. */
export const bladeBasis = (d: THREE.Vector3, X: THREE.Vector3, Z: THREE.Vector3) => { X.crossVectors(d, THREE.Object3D.DEFAULT_UP).normalize(); Z.crossVectors(X, d).normalize(); };
const shared = (k: Kit): U => ({ uRamp: { value: k.tone.ramp }, uNoise: k.tone.grain, uVol: k.vol, uTime: k.tone.time, uAim: k.aim });
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, premultipliedAlpha: true } as const;
export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true } as const;
export const WARP = { transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;

// ── Ray-marched volume ───────────────────────────────────────────────────────────────────────────────────────────────
const BOX_VERTEX = "uniform vec3 uMin, uMax; varying vec3 vW; void main() { vW = mix(uMin, uMax, position + .5); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }";
/** `form` returns the undisplaced signed distance (metres, < 0 inside) and may move `q`, the point the grain is read at.
 * `shade` turns (den, crease, depth, sun) into emission `e` and smoke colour `s`, and thickness `k`. */
export class Volume {
  readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, form: string, shade: string, order: number, steps = 40, vertexShader = BOX_VERTEX) {
    this.u = { ...shared(kit), uLobeCount: { value: 9 }, uC: { value: v3() }, uA: { value: v3() }, uB: { value: v3() }, uMin: { value: v3() }, uMax: { value: v3() }, uR: { value: 1 }, uH: { value: 1 }, uAge: { value: 0 }, uGrow: { value: 1 }, uErode: { value: 0 }, uHot: { value: 1 }, uGain: { value: 1 }, uDense: { value: 2 }, uAmp: { value: 1 }, uFreq: { value: .12 }, uStep: { value: .25 }, uSeed: { value: 0 }, uTall: { value: 1 }, uRise: { value: .5 }, uLick: { value: 0 }, uSink: { value: 0 }, uFlow: { value: v3() }, uHero: { value: v3(0, 0, 99) } };
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({ ...PRE, side: THREE.BackSide, depthTest: false, uniforms: this.u,
      vertexShader,
      fragmentShader: LIB + /* glsl */ `
      uniform vec3 uC, uA, uB, uMin, uMax, uFlow, uHero; uniform float uTall, uRise, uLick, uR, uH, uAge, uGrow, uErode, uHot, uGain, uDense, uAmp, uFreq, uStep, uSeed; varying vec3 vW;
      float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
      ${form}
      float bump, soft;
      float field(vec3 p) {
        vec3 q = p; float d = form(p, q); bump = .5; soft = .5; if (d > uAmp) return d - uAmp * .85;
        q = q * uFreq + uFlow + uSeed; vec4 a = texture(uVol, q), b = texture(uVol, q * 2.63 + a.r * .22 + uFlow * .6);
        soft = a.r; bump = a.g * .50 + b.g * .29 + b.b * .21; return d + uAmp * (.92 - 1.75 * bump) + uAmp * uErode * (.4 + 1.4 * (1. - a.r) + 1.2 * b.r);
      }
      void shade(vec3 p, float den, float crease, float depth, float sun, out vec3 e, out vec3 s, out float k) { ${shade} }
      void main() {
        vec3 ro = cameraPosition, rd = normalize(vW - ro), inv = 1. / rd, t0 = (uMin - ro) * inv, t1 = (uMax - ro) * inv, lo = min(t0, t1), hi = max(t0, t1);
        float t = max(max(lo.x, lo.y), max(lo.z, 0.)), end = min(hi.x, min(hi.y, hi.z));
        #ifdef SPLIT_DISTANCE
        float surfaceT = end;
        #endif
        vec4 acc = vec4(0.);
        t += uStep * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        for (int i = 0; i < ${steps}; i++) {
          if (t > end || acc.a > .985) break;
          vec3 p = ro + rd * t; float d = field(p);
          if (d > 0.) { t += max(d * .8, uStep * .45); continue; }
          float crease = 1. - smoothstep(.36, .72, bump), den = clamp(-d / (uStep * 1.6), 0., 1.), keep = bump, keep2 = soft;
          float sun = clamp(.22 + 1.05 * (field(p + vec3(-.80, .34, -.49) * uStep * 2.4) - d) / (uStep * 2.4), 0., 1.) * (.25 + .75 * smoothstep(.34, .70, keep)); bump = keep; soft = keep2;
          vec3 e, s; float k; shade(p, den, crease, -d, sun, e, s, k);
          float a = (1. - exp(-den * k * uDense * uStep)) * smoothstep(1.6, 3.2, distance(p.xz, uHero.xz)); acc.rgb += (1. - acc.a) * (e + s) * a; acc.a += (1. - acc.a) * a * step(.0001, k);
          #ifdef SPLIT_DISTANCE
          if (acc.a > .08) surfaceT = min(surfaceT, t);
          #endif
          t += uStep;
        }
        #ifdef SPLIT_DISTANCE
        gl_FragDepth = surfaceT / 1024.;
        #endif
        gl_FragColor = acc * uGain;
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-volume"; parent.add(this.mesh);
  }
  box(min: readonly [number, number, number], max: readonly [number, number, number]) { (this.u.uMin!.value as THREE.Vector3).set(...min); (this.u.uMax!.value as THREE.Vector3).set(...max); }
  set(o: Partial<Record<"uR" | "uH" | "uAge" | "uGrow" | "uErode" | "uHot" | "uGain" | "uDense" | "uAmp" | "uFreq" | "uStep" | "uSeed", number>>) { for (const [k, v] of Object.entries(o)) this.u[k]!.value = v; this.mesh.visible = (this.u.uGain!.value as number) > .004; }
  hide() { this.mesh.visible = false; }
}
/** A mushroom: a cap on a stem, a roll of the same matter pushed out along the ground. */
export const MUSHROOM = /* glsl */ `
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz), g = uGrow, hc = uH * (.25 + .75 * g), rc = uR * .56 * (.35 + .65 * g);
  float cap = (length(vec3(o.x, (o.y - hc) * 1.30, o.z)) - rc) * .86, stem = max(r - uR * (.17 + .13 * gauss(o.y / (uH * .30))) * (.4 + .6 * g), o.y - hc);
  float roll = length(vec2(r - uR * .78 * g, (o.y - uR * .07) * 1.05)) - uR * .155 * (.4 + .6 * g);
  // The grain turns with the ring, so the cap rolls over itself instead of sliding.
  float turn = uAge * 1.5 / (.5 + uAge); vec2 c = vec2(r - rc * .55, o.y - hc); float ca = cos(turn), sa = sin(turn); c = mat2(ca, -sa, sa, ca) * c; vec2 dir = o.xz / max(r, .01); q = vec3(dir.x * (c.x + rc * .55), c.y, dir.y * (c.x + rc * .55));
  return smin(smin(cap, stem, uR * .16), roll, uR * .12);
}`;
/** A blast: a broad boiling dome out of which uneven lobes break one after another; the crown climbs later. Never one smooth ball. */
// Each lobe depends only on this draw's uniforms. Compute it on the box vertices
// and pass it flat so the view and shadow rays use exactly the same nine spheres.
// A uniform trip count preserves the dynamic index in h11: constant folding
// changes the seed rounding on Metal and visibly moves the lobes.
export const BALL_VERTEX = /* glsl */ `uniform vec3 uMin, uMax, uAim;
uniform float uR, uH, uGrow, uSeed, uAge;
uniform int uLobeCount;
varying vec3 vW;
flat out vec4 vLobe[9];
float h11(float x) { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
void main() {
  vW = mix(uMin, uMax, position + .5);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  for (int i = 0; i < uLobeCount; i++) {
    float f = float(i), h = h11(f + uSeed), h2 = h11(f * 3.7 + uSeed + 2.), w = f * 2.39996 + h;
    float late = 1. - exp(-max(0., uAge - .07 * h2) * (3.5 + 4. * h));
    vec3 c = vec3(cos(w), 0., sin(w)) * uR * (.34 + .34 * h2) * late * uGrow;
    c.xz *= 1. + .45 * dot(normalize(c.xz + 1e-4), uAim.xz);
    c.y = uH * (.05 + .34 * h * h) * (.4 + .6 * late);
    vLobe[i] = vec4(c, uR * (.13 + .15 * h) * (.3 + .7 * late) * uGrow);
  }
}`;
export const BALL = /* glsl */ `
flat in vec4 vLobe[9];
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float g = uGrow, d = (length(vec3(o.x, (o.y - uH * .16 * g) * 1.15, o.z)) - uR * .46 * g) * .9; float up = 1. - exp(-uAge * 1.5); d = smin(d, length(vec3(o.x * .95, (o.y - uH * (.30 + .55 * up)) * 1.05, o.z)) - uR * (.24 + .08 * up) * g, uR * .20);
  if (d < uR * .75) for (int i = 0; i < 9; i++) {
    vec4 lobe = vLobe[i];
    d = smin(d, length(o - lobe.xyz) - lobe.w, uR * .10);
  }
  q = o * (1. - .10 * min(uAge, 2.)); q.y = q.y * uTall - uAge * uRise; return d;
}`;
/** A sea of flame lying on the court: one unbroken bed with hills in it that wander, out of which tongues climb. uR reach, uH the highest tongue, uGrow 0…1 how far it has run,
 * uAge its own clock; the grain is drawn out upwards and climbs. uSink 0…1 eats it from the rim and the hollows, so it goes out in patches. */
export const SEA = /* glsl */ `
float seaH; uniform float uSink;
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz); vec2 g = o.xz * .036 + uSeed; vec3 a = texture2D(uNoise, g + vec2(uAge * .011, -uAge * .007)).rgb, b = texture2D(uNoise, o.xz * .094 - uAge * .020 + a.rg * .12).rgb;
  float lim = uR * uGrow * (.76 + .46 * a.r), rim = 1. - smoothstep(lim - uR * .22, lim, r), hill = clamp(1.5 * (a.g * .62 + b.r * .55 - .42), 0., 1.2), heart = gauss(r / (uR * .52));
  seaH = uH * (.16 + .34 * heart + .72 * hill * hill * (.45 + .55 * heart)) * (.25 + .75 * rim) + .02;
  float up = max(o.y, 0.) / seaH, w = o.y * .10; vec2 lick = (texture2D(uNoise, vec2(o.x * .05 + o.z * .031, o.y * .05 - uAge * .55)).rg - .5) * w * 5.;
  q = vec3(o.x + lick.x, o.y * .40 - uAge * uRise, o.z + lick.y); float gone = (1. - rim) * 1.2 + uSink * (.55 + 1.3 * (1. - b.g) + .5 * r / uR);
  return uAmp * 1.75 * (.70 * pow(up, .72) - .30 + gone);
}`;
/** A sleeve round the blade, uA (pommel side) to uB (point), fat at the guard, drawn out at both ends; the grain runs down it and winds. uLick > 0: tongues climb off its upper side; < 0: it hangs from the lower one. */
export const SLEEVE = /* glsl */ `
float form(vec3 p, inout vec3 q) {
  vec3 ax = uB - uA; float L = length(ax); ax /= L; float s = dot(p - uA, ax); vec3 o = p - uA - ax * s; if (o.y * uLick > 0.) { float up = abs(uLick) * gauss((s / L - .45) / .42); o *= 1. - up / (1. + up) * smoothstep(.0, .9, abs(o.y) / uR); } float r = length(o), u = clamp(s / L, 0., 1.);
  float over = max(max(-s, s - L), 0.), w = uR * (.30 + .70 * gauss((u - .30) / .34)); vec3 x = normalize(cross(ax, vec3(0., 1., 0.))), y = cross(x, ax); float a = s * .42 + uTime * 1.6, ca = cos(a), sa = sin(a), px = dot(o, x), py = dot(o, y);
  q = vec3(px * ca - py * sa, s * .62, px * sa + py * ca) * 1.15; q.xz -= vec2(0., uTime * 1.6 * max(uLick, 0.)); return length(vec2(r, over)) - w;
}`;
/** Matter that lies on the court and runs in to uC along bent arms; uR is how far out it still reaches, uGrow how close it has come. */
export const CREEP = /* glsl */ `
float form(vec3 p, inout vec3 q) {
  vec3 o = p - uC; float r = length(o.xz); vec2 dir = o.xz / max(r, .05); float a = atan(o.z, o.x) + uSeed, w0 = texture2D(uNoise, o.xz * .045 + uSeed).r - .5, lane = a + .22 * log(r + 1.) + .9 * w0; vec2 in1 = o.xz + dir * uTime * 2.8;
  // Patches of uneven size drawn out along the way in, never arms of a wheel.
  float patchy = texture2D(uNoise, in1 * .052 + uSeed * .3).r, big = texture2D(uNoise, o.xz * .021 + uSeed).r, comb = texture2D(uNoise, vec2(lane * .7957, r * .035 + uTime * .20)).g, arm = smoothstep(.42, .70, patchy * .62 + comb * .30 + big * .16);
  float mask = arm * smoothstep(uR * 1.12, uR * (.74 + .3 * w0), r), top = uH * (.05 + 1.3 * arm * (.6 + .8 * big)) + uH * 1.1 * gauss((r - uGrow) / 1.9) * step(.01, uGrow); mask = max(mask, gauss((r - uGrow) / 2.4) * step(.01, uGrow));
  q = vec3(o.x + dir.x * uTime * 3.4, o.y * 1.5 - uTime * 1.1, o.z + dir.y * uTime * 3.4); q.xz += dir * r * -.35; return (o.y - top) * .62 + uAmp * 1.7 * (1. - mask);
}`;

/** Lays a SLEEVE volume along the blade: from `butt` (moved `from` blade lengths down the line) to `tip`, R thick, with room for tongues or drips. */
export function wrapBlade(v: Volume, m: { butt: THREE.Vector3; tip: THREE.Vector3; d: THREE.Vector3; L: number }, R: number, from = .1, lick = 0) {
  const a = (v.u.uA!.value as THREE.Vector3).copy(m.butt).addScaledVector(m.d, from * m.L), b = (v.u.uB!.value as THREE.Vector3).copy(m.tip), pad = R * 1.6 + .8, up = pad + Math.max(0, lick) * R * 1.6;
  v.u.uLick!.value = lick; v.box([Math.min(a.x, b.x) - pad, .04, Math.min(a.z, b.z) - pad], [Math.max(a.x, b.x) + pad, Math.max(a.y, b.y) + up, Math.max(a.z, b.z) + pad]);
}

// ── Round limbs ──────────────────────────────────────────────────────────────────────────────────────────────────────
const tube = (N: number, R: number, end = false) => {
  const g = new THREE.InstancedBufferGeometry(), v: number[] = [], ix: number[] = []; void end;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= R; i++) { v.push(j / N, i / R, 0); if (j < N && i < R) { const a = j * (R + 1) + i; ix.push(a, a + R + 1, a + 1, a + 1, a + R + 1, a + R + 2); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g;
};
/** `path`: vec3 at(float u) and float girth(float u) from iA, iB. `matter`: fragment body that writes `c` (vec3) and `al`, given n, v, vU (along), vR (round), vK (seed), ndv. */
export class Limbs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  readonly u: U;
  readonly a: THREE.InstancedBufferAttribute;
  readonly b: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, warp: THREE.Object3D | null, kit: Kit, readonly n: number, path: string, matter: string, order: number, seg = 72, round = 10, extra: U = {}) {
    const g = tube(seg, round); this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = n;
    for (let i = 0; i < n; i++) { this.a.setXYZW(i, i / n * TAU + .5 * hash(i + 3), hash(i * 1.7 + 9), hash(i * 2.3 + 5), hash(i * 3.1 + 1)); this.b.setXYZW(i, hash(i * 4.1 + 2), hash(i * 5.3 + 7), hash(i * 6.1 + 4), hash(i * 7.7 + 8)); }
    this.u = { ...shared(kit), uC: { value: v3() }, uA: { value: v3() }, uB: { value: v3() }, uX: { value: v3(1) }, uZ: { value: v3(0, 0, 1) }, uGrow: { value: 0 }, uAge: { value: 0 }, uGirth: { value: 1 }, uTight: { value: 0 }, uReach: { value: 8 }, uHigh: { value: 5 }, uPulse: { value: 0 }, uErode: { value: 0 }, uGain: { value: 1 }, uSeed: { value: 0 }, ...extra };
    const vert = LIB + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uC, uA, uB, uX, uZ; uniform float uGrow, uAge, uGirth, uTight, uReach, uHigh, uPulse, uErode, uSeed; varying vec3 vN, vW, vD; varying float vU, vR, vK, vG;
      ${path}
      void main() {
        float u = position.x, th = position.y * 6.2831853; vec3 p = at(u), f = at(min(1., u + .012)) - at(max(0., u - .012)), d = normalize(f + vec3(1e-5, 2e-5, 1e-5)), x = normalize(cross(d, abs(d.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), y = cross(x, d);
        float g = girth(u) * uGirth, k = texture(uVol, vec3(u * 2.3 + iA.w * 3., position.y, iA.y * 5. - uTime * .25)).r - .5; vN = x * cos(th) + y * sin(th); vD = d; p += vN * g * (1. + .9 * k); vW = p; vU = u; vR = position.y; vK = iA.w; vG = g;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); if (g < .002) gl_Position = vec4(2., 2., 2., 1.);
      }`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.FrontSide, uniforms: this.u, vertexShader: vert, fragmentShader: LIB + /* glsl */ `
      uniform float uPulse, uErode, uGain, uAge, uGrow; varying vec3 vN, vW, vD; varying float vU, vR, vK, vG;
      void main() {
        if (vW.y < .02) discard; vec3 n = normalize(vN), v = normalize(cameraPosition - vW), c = vec3(0.); float al = 1.;
        vec3 g3 = texture(uVol, vec3(vU * 3.1 + vK * 7. - uTime * .35, vR * 1., vK * 3.)).rgb;
        if (uErode > .001) { float cut = g3.g * .7 + g3.b * .45 - uErode * 1.15; if (cut < 0.) discard; }
        ${matter}
        gl_FragColor = vec4(c * uGain, al);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-limbs"; parent.add(this.mesh);
    if (warp) {
      this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...WARP, side: THREE.FrontSide, uniforms: this.u, vertexShader: vert, fragmentShader: "varying vec3 vN, vW, vD; varying float vU, vR, vK, vG; uniform float uGain; void main() { vec3 n = mat3(viewMatrix) * normalize(vN); gl_FragColor = vec4(n.xy * .008 * uGain, 0., 1.); }" }));
      this.warp.frustumCulled = false; this.warp.visible = false; warp.add(this.warp);
    }
  }
  set(o: Partial<Record<"uGrow" | "uAge" | "uGirth" | "uTight" | "uReach" | "uHigh" | "uPulse" | "uErode" | "uGain" | "uSeed", number>>) { for (const [k, v] of Object.entries(o)) this.u[k]!.value = v; this.mesh.visible = (this.u.uErode!.value as number) < 1; if (this.warp) this.warp.visible = this.mesh.visible; }
  hide() { this.mesh.visible = false; if (this.warp) this.warp.visible = false; }
}
/** From far out over the floor, in under the blade, up to its own place on it, then wound down the steel to the point. uA guard, uB point. uTight closes the coils on the steel; uGrow is how far the head has come (0…1.2). */
export const CLIMB = /* glsl */ `
vec3 at(float u) {
  float head = clamp(uGrow * (1. + .35 * iB.x) - .22 * iB.x, 0., 1.), tail = clamp(uGrow * 1.25 - 1.02 + .10 * iB.y, 0., .55) , s = mix(tail, head, u);
  vec3 ax = uB - uA; float L = length(ax); vec3 d = ax / L, x = normalize(cross(d, vec3(0., 1., 0.))), y = cross(x, d); float k = smoothstep(.32, .56, s), c = clamp((s - .42) / .58, 0., 1.), a = iA.x + s * 2.6, land = .52 * iB.w - .14;
  float n = textureLod(uNoise, vec2(s * 1.3 + iA.w * 3., iA.y + uTime * .10), 3.5).r - .5, m = textureLod(uNoise, vec2(s * 2.9 + iA.w, iA.z + uTime * .16), 3.5).r - .5;
  vec3 foot = uA + ax * land; float r = uReach * (.75 + .5 * iA.y) * pow(1. - clamp(s / .46, 0., 1.), 1.25) + .25; vec3 flo = vec3(foot.x + cos(a + n * 1.7) * r, .10 + .32 * iB.z * sin(3.14159 * clamp(s / .46, 0., 1.)) + .4 * max(0., m), foot.z + sin(a + n * 1.7) * r);
  // It comes up from below on the side it ran in from, and goes on round the steel towards the point.
  float side = sign(sin(a) * d.x - cos(a) * d.z + .001), ph = -1.5708 + side * (.9 + c * (6. + 4. * iA.z)), rr = mix(1.25, .34, uTight) * (1.1 - .60 * c) * (.7 + .7 * iB.y) * L * .10 + .10 * m; vec3 up = foot + ax * c * (.98 - land) * (.80 + .20 * iB.z) + (x * cos(ph) + y * sin(ph)) * rr;
  return mix(flo, up, k) + vec3(0., .55 * sin(3.14159 * k) * (iB.x - .2), 0.);
}
float girth(float u) { float beatv = .5 + .5 * sin(u * 26. - uTime * 9. + iA.w * 40.); return (.35 + .65 * iB.w) * pow(clamp(u * 9., 0., 1.), .6) * (1. - pow(u, 7.) * .9) * (1. + uPulse * .55 * beatv) * step(.001, uGrow); }`;

// ── Pieces that fly to the blade and lock ────────────────────────────────────────────────────────────────────────────
export type Piece = "slab" | "splinter" | "leaf" | "petal" | "glass" | "drop" | "crust";
export function pieceGeometry(kind: Piece): THREE.BufferGeometry {
  if (kind === "leaf" || kind === "petal") {
    const g = new THREE.PlaneGeometry(1, 1, 4, 6), p = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const u = p.getY(i) + .5, s = p.getX(i) * 2, w = kind === "leaf" ? Math.sin(Math.PI * u ** .8) * .27 : Math.sin(Math.PI * u ** 1.5) * .42; p.setXYZ(i, s * w, u - .5, .22 * Math.sin(u * 2.6) + .34 * w * s * s); }
    g.computeVertexNormals(); return g;
  }
  let g: THREE.BufferGeometry;
  if (kind === "drop") g = new THREE.IcosahedronGeometry(.5, 2);
  else if (kind === "splinter") { g = new THREE.OctahedronGeometry(.5, 0); g.scale(.24, 1.5, .10); }
  else if (kind === "glass") g = new THREE.CylinderGeometry(.5, .5, .06, 3, 1);
  else { g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 2); g.scale(.72, 1, kind === "crust" ? .22 : .42); }
  if (g.index) g = g.toNonIndexed();
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  if (kind === "slab" || kind === "crust") for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = Math.round(x * 97) * 13 + Math.round(y * 89) * 7 + Math.round(z * 101) * 3; p.setXYZ(i, x * (.82 + .32 * hash(k)) + .10 * (hash(k + 5) - .5), y * (.84 + .28 * hash(k + 1)), z * (.7 + .6 * hash(k + 2)) + (kind === "crust" ? .30 * x * x : 0)); }
  if (kind === "glass") for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = .35 + 1.0 * hash(Math.round(a * 3) + 5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k * .8); }
  g.computeVertexNormals(); return g;
}
/** Every piece lies somewhere on the court, lifts when its turn comes, flies in on a bent path and sits in its slot; on the blow it is thrown out, bounces and is eaten away. */
export class Pieces {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, readonly n: number, kind: Piece, matter: string, order: number, o: { layout: string; opaque?: boolean; size: number; vary?: number; add?: boolean }) {
    const base = pieceGeometry(kind), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", base.getAttribute("position")); g.setAttribute("normal", base.getAttribute("normal")); if (base.index) g.setIndex(base.index); g.instanceCount = n;
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a.set([i / n, hash(i * 1.37 + 3), hash(i * 2.11 + 7), hash(i * 3.7 + 1)], i * 4); b.set([hash(i * 4.3 + 2), hash(i * 5.9 + 6), hash(i * 6.7 + 8), hash(i * 7.3 + 4)], i * 4); }
    g.setAttribute("iA", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("iB", new THREE.InstancedBufferAttribute(b, 4));
    this.u = { ...shared(kit), uC: { value: v3() }, uP: { value: v3() }, uD: { value: v3(0, -1, 0) }, uX: { value: v3(1) }, uZ: { value: v3(0, 0, 1) }, uHero: { value: v3() }, uL: { value: 5 }, uT: { value: 0 }, uHush: { value: 1.7 }, uAge: { value: -1 }, uReach: { value: 9 }, uSize: { value: o.size }, uVary: { value: o.vary ?? .8 }, uPulse: { value: 0 }, uErode: { value: 0 }, uGain: { value: 1 }, uHeat: { value: 0 }, uPow: { value: 1 }, uSpin: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...(o.add ? ADD : { transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true }), uniforms: this.u, vertexShader: LIB + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uC, uP, uD, uX, uZ, uHero; uniform float uL, uT, uHush, uAge, uReach, uSize, uVary, uPulse, uPow, uSpin; varying vec3 vN, vW, vL; varying float vK, vLock, vFly;
      vec3 turn(vec3 p, vec3 a, float t) { return p * cos(t) + cross(a, p) * sin(t) + a * dot(a, p) * (1. - cos(t)); }
      /* slot: s along the blade from the point (0) to the pommel (1), angle, distance from the axis in blade lengths, size factor; ax: how the piece lies, 0 along the blade … 1 across */
      ${o.layout}
      void main() {
        vec4 sl = slot(); float size = uSize * mix(1., sl.w, .8) * (1. - uVary * .5 + uVary * iB.w), go = uHush * (.03 + .46 * iA.y), dur = uHush * (.22 + .16 * iB.x), k = clamp((uT - go) / dur, 0., 1.), lift = smoothstep(0., .35, k), fly = smoothstep(.22, 1., k); fly = fly * fly * (.6 + .4 * fly);
        float w0 = iA.z * 6.2831853, r0 = uReach * (.32 + .75 * sqrt(iA.w)); vec3 from = vec3(uC.x + cos(w0) * r0, .10 + .9 * lift * (.4 + iB.y), uC.z + sin(w0) * r0 * .8);
        vec3 rad = uX * cos(sl.y) + uZ * sin(sl.y), home = uP + uD * uL * (.5 - sl.x) + rad * sl.z * uL, mid = mix(from, home, .5) + vec3(-sin(w0), .4, cos(w0)) * r0 * .42;
        vec3 p = mix(mix(from, mid, fly), mix(mid, home, fly), fly), axis = normalize(vec3(iB.x - .5, iB.y - .4, iB.z - .5) + .01); float spin = (uT * (1.5 + 3. * iB.z) + iB.w * 9.) * (1. - fly) * lift;
        // At home the piece's long side follows the blade, its flat back lies on it.
        vec3 l = position, nn = normal, y = normalize(-uD + rad * lean()), z = normalize(rad - y * dot(rad, y)), x = cross(y, z); vec3 hl = x * l.x + y * l.y + z * l.z, hn = x * nn.x + y * nn.y + z * nn.z, fl = turn(l, axis, spin + iB.w * 6.), fn = turn(nn, axis, spin + iB.w * 6.);
        vec3 off = mix(fl, hl, smoothstep(.55, 1., fly)) * size, N = normalize(mix(fn, hn, smoothstep(.55, 1., fly))); p += off * smoothstep(0., .08, uT - go + .10 * uHush); vLock = smoothstep(.9, 1., fly); vFly = lift * (1. - vLock);
        if (uAge >= 0.) {
          float w = iA.z * 6.2831853 + iB.x, v = (5. + 13. * iB.y * iB.y) * uPow * (1. + .55 * dot(vec2(cos(w), sin(w)), uAim.xz)), up = (5. + 11. * iB.z) * uPow, G = grav(), t = uAge, land = 2. * up / max(G, .1), tt = min(t, land); vec3 s0 = uC + vec3(0., .4 + 3. * iA.y, 0.) + rad * .6;
          p = s0 + vec3(cos(w) * v, 0., sin(w) * v) * (1. - exp(-tt * drag())) / drag() + vec3(0., up * tt - .5 * G * tt * tt, 0.); vec2 h = p.xz - uHero.xz; float hd = length(h); p.xz += h / max(hd, .01) * max(0., 2.6 - hd); p.y = max(p.y, .06);
          float sp = min(t, land) * (4. + 9. * iB.w) * uSpin; off = turn(l, axis, sp + iB.x * 6.) * size * thrown(); N = turn(nn, axis, sp + iB.x * 6.); p += off; vLock = 0.; vFly = 1.;
        }
        vW = p; vN = N; vL = l; vK = iB.w + iA.x; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`, fragmentShader: LIB + /* glsl */ `
      uniform float uPulse, uErode, uGain, uHeat, uAge, uT; varying vec3 vN, vW, vL; varying float vK, vLock, vFly;
      void main() {
        if (vW.y < .0) discard; vec3 g3 = texture(uVol, vL * .42 + vK * 7.3).rgb; float cut = g3.r * .5 + g3.b * .5 + .12; if (uErode > .001 && cut < uErode * 1.1) discard;
        vec3 v = normalize(cameraPosition - vW), n = normalize(vN); if (dot(n, v) < 0.) n = -n; vec3 c = vec3(0.); float al = 1., lip = uErode > .001 ? smoothstep(.10, .0, cut - uErode * 1.1) : 0.;
        ${matter}
        gl_FragColor = vec4(c * uGain, al);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-pieces"; parent.add(this.mesh);
  }
  set(o: Partial<Record<"uL" | "uT" | "uHush" | "uAge" | "uReach" | "uPulse" | "uErode" | "uGain" | "uHeat" | "uPow" | "uSize", number>>) { for (const [k, v] of Object.entries(o)) this.u[k]!.value = v; this.mesh.visible = (this.u.uErode!.value as number) < 1; }
  hide() { this.mesh.visible = false; }
}
/** Default throw of a piece: falls like a stone. Override by writing your own three. */
export const STONE_THROW = "float grav() { return 20.; } float drag() { return 1.1; } float thrown() { return 1.; }";

// ── Spires that break out of the ground ──────────────────────────────────────────────────────────────────────────────
/** One body each, at iA (x, z, height, delay) leaning by iB (dx, dz, width, seed). `shape` bends the local column: float wide(float y, float a) and vec3 bend(vec3 p). */
export class Spires {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  private n = 0;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly b: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, kit: Kit, readonly cap: number, sides: number, shape: string, matter: string, order: number, facet = false) {
    const N = facet ? 5 : 18, g = tube(N, sides); this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.instanceCount = 0;
    this.u = { ...shared(kit), uC: { value: v3() }, uAge: { value: 0 }, uErode: { value: 0 }, uGain: { value: 1 }, uSink: { value: 0 }, uHeat: { value: 0 }, uFast: { value: .16 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: LIB + /* glsl */ `
      attribute vec4 iA, iB; uniform vec3 uC; uniform float uAge, uSink, uFast; varying vec3 vN, vW, vL; varying float vK, vV, vH, vAge;
      ${shape}
      vec3 at(float y, float a, float g) { float w = wide(y, a) * iB.z; vec3 p = vec3(cos(a) * w, y * iA.z, sin(a) * w); p = bend(p, y); p.y -= iA.z * (1. - g); return p; }
      void main() {
        float t = uAge - iA.w, k = clamp(t / uFast, 0., 1.), g = t <= 0. ? 0. : (1. - pow(1. - k, 3.)) * (1. + .07 * exp(-t * 9.) * sin(t * 46.)) - uSink; float y = position.x, a = position.y * 6.2831853;
        vec3 p = at(y, a, g), e1 = at(min(1.02, y + .03), a, g) - at(y - .03, a, g), e2 = at(y, a + .12, g) - at(y, a - .12, g); vN = normalize(cross(e2, e1) + 1e-6); vL = p; vec3 w = uC + vec3(iA.x, 0., iA.y) + p; vW = w; vK = iB.w; vV = y; vH = iA.z; vAge = t;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (g <= .001) gl_Position = vec4(2., 2., 2., 1.);
      }`, fragmentShader: LIB + /* glsl */ `
      uniform float uAge, uErode, uGain, uHeat; varying vec3 vN, vW, vL; varying float vK, vV, vH, vAge;
      void main() {
        if (vW.y < .0) discard; vec4 g3 = texture(uVol, vL * .16 + vK * 5.), g4 = texture(uVol, vL * .52 + vK * 3.); float cut = g3.g * .55 + g4.b * .4 + .10 * (1. - vV); if (uErode > .001 && cut < uErode * 1.05) discard; float lip = uErode > .001 ? smoothstep(.09, .0, cut - uErode * 1.05) : 0.;
        vec3 v = normalize(cameraPosition - vW), n = ${facet ? "normalize(cross(dFdx(vW), dFdy(vW)))" : "normalize(vN)"}; if (dot(n, v) < 0.) n = -n; vec3 c = vec3(0.); float al = 1.;
        ${matter}
        gl_FragColor = vec4(c * uGain, al);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-spires"; parent.add(this.mesh);
  }
  plan() { this.n = 0; }
  add(x: number, z: number, high: number, delay: number, dx: number, dz: number, wide: number, seed: number) { if (this.n >= this.cap) return; this.a.setXYZW(this.n, x, z, high, delay); this.b.setXYZW(this.n++, dx, dz, wide, seed); this.mesh.geometry.instanceCount = this.n; this.a.needsUpdate = this.b.needsUpdate = true; }
  show(at: THREE.Vector3, age: number, o: { erode?: number; sink?: number; gain?: number; heat?: number } = {}) { (this.u.uC!.value as THREE.Vector3).copy(at); this.u.uAge!.value = age; this.u.uErode!.value = o.erode ?? 0; this.u.uSink!.value = o.sink ?? 0; this.u.uGain!.value = o.gain ?? 1; this.u.uHeat!.value = o.heat ?? 0; this.mesh.visible = age >= 0 && (o.erode ?? 0) < 1 && this.n > 0; }
  hide() { this.mesh.visible = false; }
}

// ── Sheets of liquid ─────────────────────────────────────────────────────────────────────────────────────────────────
/** A closed skirt of matter: polar grid, `shape`: vec3 at(float a, float v) (a 0…1 round, v 0 foot … 1 lip) from uAge, uR, uH; `matter` as elsewhere plus vV, vA. */
export class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly warp: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  readonly u: U;
  constructor(parent: THREE.Object3D, warp: THREE.Object3D | null, kit: Kit, shape: string, matter: string, order: number, A = 168, B = 34) {
    const g = new THREE.BufferGeometry(), p: number[] = [], ix: number[] = []; for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B, 0); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + 1, i + A + 2, i + A + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.u = { ...shared(kit), uC: { value: v3() }, uHero: { value: v3() }, uAge: { value: 0 }, uR: { value: 1 }, uH: { value: 1 }, uTear: { value: 0 }, uGain: { value: 1 }, uSeed: { value: 0 }, uHeat: { value: 0 }, uT: { value: 0 }, uAxis: { value: v3(0, 1, 0) } };
    const vert = LIB + /* glsl */ `
      uniform vec3 uC, uHero, uAxis; uniform float uAge, uR, uH, uSeed, uTear, uT; varying vec3 vN, vW; varying float vA, vV, vNear;
      ${shape}
      void main() { float a = position.x, v = position.y; vec3 p = at(a, v), e1 = at(a + .004, v) - at(a - .004, v), e2 = at(a, min(1.01, v + .02)) - at(a, max(0., v - .02)); vN = normalize(cross(e1, e2) + 1e-6); vec3 w = uC + p; vW = w; vA = a; vV = v; vNear = distance(w.xz, uHero.xz); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: vert, fragmentShader: LIB + /* glsl */ `
      uniform float uAge, uTear, uGain, uSeed, uHeat, uT; varying vec3 vN, vW; varying float vA, vV, vNear;
      void main() {
        if (vW.y < .0) discard; vec3 v = normalize(cameraPosition - vW), n = normalize(vN), c = vec3(0.); float al = 1., back = dot(n, v) < 0. ? 1. : 0.; if (back > .5) n = -n;
        ${matter}
        al *= smoothstep(1.4, 3., vNear); if (al < .02) discard; gl_FragColor = vec4(c * uGain, al);
      }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-sheet"; parent.add(this.mesh);
    if (warp) { this.warp = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...WARP, uniforms: this.u, vertexShader: vert, fragmentShader: "uniform float uTear; varying vec3 vN, vW; varying float vA, vV, vNear; void main() { vec3 n = mat3(viewMatrix) * normalize(vN); gl_FragColor = vec4(n.xy * .007 * smoothstep(1., .5, vV) * (1. - uTear), 0., 1.); }" })); this.warp.frustumCulled = false; this.warp.visible = false; warp.add(this.warp); }
  }
  show(at: THREE.Vector3, o: { age: number; r: number; h: number; tear?: number; gain?: number; seed?: number; heat?: number; t?: number }) { const u = this.u; (u.uC!.value as THREE.Vector3).copy(at); u.uAge!.value = o.age; u.uR!.value = o.r; u.uH!.value = o.h; u.uTear!.value = o.tear ?? 0; u.uGain!.value = o.gain ?? 1; u.uSeed!.value = o.seed ?? 0; u.uHeat!.value = o.heat ?? 0; u.uT!.value = o.t ?? 0; this.mesh.visible = (o.tear ?? 0) < 1; if (this.warp) this.warp.visible = this.mesh.visible; }
  hide() { this.mesh.visible = false; if (this.warp) this.warp.visible = false; }
}

// ── The floor ────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What the element does to the paving, in polar metres round uC. `matter` writes premultiplied c and al from r, a, p (xz), ray. */
export class Film {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly u: U;
  constructor(parent: THREE.Object3D, kit: Kit, matter: string, order: number, size = 30, fns = "") {
    this.u = { ...shared(kit), uC: { value: v3() }, uHero: { value: v3() }, uR: { value: 1 }, uIn: { value: 0 }, uT: { value: 0 }, uAge: { value: -1 }, uHot: { value: 0 }, uFade: { value: 1 }, uSeed: { value: 0 }, uFlow: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...PRE, uniforms: this.u,
      vertexShader: "uniform vec3 uC; varying vec3 vP, vE; void main() { vP = position; vec4 w = vec4(position + vec3(uC.x, .06, uC.z), 1.); vE = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: LIB + /* glsl */ `
      uniform vec3 uC, uHero; uniform float uR, uIn, uT, uAge, uHot, uFade, uSeed, uFlow; varying vec3 vP, vE; ${fns}
      void main() { vec2 p = vP.xz; float r = length(p), a = atan(p.y, p.x), w = a * .1591549, al = 0.; vec3 ray = normalize(vE), c = vec3(0.); ${matter} float k = uFade * smoothstep(${(size / 2).toFixed(1)}, ${(size / 2 - 2).toFixed(1)}, r); gl_FragColor = vec4(c, al) * k; }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false; this.mesh.name = "gather-film"; parent.add(this.mesh);
  }
  show(at: THREE.Vector3, o: { r: number; t: number; age?: number; hot?: number; fade?: number; seed?: number; inner?: number; flow?: number }) { const u = this.u; (u.uC!.value as THREE.Vector3).copy(at); u.uR!.value = o.r; u.uT!.value = o.t; u.uAge!.value = o.age ?? -1; u.uHot!.value = o.hot ?? 0; u.uFade!.value = clamp(o.fade ?? 1); u.uSeed!.value = o.seed ?? 0; u.uIn!.value = o.inner ?? 0; u.uFlow!.value = o.flow ?? 0; this.mesh.visible = (o.fade ?? 1) > .004; }
  hide() { this.mesh.visible = false; }
}

// ── Matters ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Wet: a body colour that is darkest where it is thickest, a thin rim where light comes through, hard glints. Needs n, v; writes c, al. */
export const wet = (deep: string, body: string, rim: string, gloss: string, o: { bump: string; glow?: string; alpha?: string; tint?: string }) => /* glsl */ `
  { vec3 g = ${o.bump}; n = normalize(n + (g - .5) * 1.5); float ndv = clamp(dot(n, v), 0., 1.), fr = pow(1. - ndv, 3.2), thick = ndv * ndv; vec3 r = reflect(-v, n), h = normalize(normalize(vec3(-.45, .78, .44)) + v), h2 = normalize(normalize(vec3(.6, .55, -.35)) + v);
    c = mix(${body}, ${deep}, smoothstep(.10, .75, thick)) + ${rim} * fr * (.55 + .9 * g.g) + (env(r) * (.05 + .45 * fr) + (pow(max(dot(n, h), 0.), 90.) * 3.4 + pow(max(dot(n, h2), 0.), 46.) * .9)) * ${o.tint ?? "vec3(1.)"} * ${gloss};
    ${o.glow ?? ""} al = ${o.alpha ?? "1."}; }`;
