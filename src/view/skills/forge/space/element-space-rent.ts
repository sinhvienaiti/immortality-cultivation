// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-space-rent.ts sha256 90f8ae41d361 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Space, the great cut after the last blow (Claude, 24/12/2026, round 12; owner: "đang bị lạm dụng xoáy quá nhiều"; two blind judges on round 11: too dark, the slicing cannot be seen, the jet reads as a camp fire).
 * One clean cut runs across the whole court and through the road. The two halves carry the picture of everything that stands on them (`Halves`), so road, trees and foes are cut in two; they slide apart along the cut in
 * two hard jerks, stand out of line, and grind back. Their cut faces are bright as fresh glass, with the paving seen in section. Between them one looks straight down into the storm of space, the brightest thing there,
 * and columns of violet-white light well up along the whole cut (`Columns`). Nothing turns. World metres; u runs along the cut, y across it (y > 0 the near half). */
import * as THREE from "three";
import { clamp, ease, hash } from "../light-skill-kit";
import { v3, type HoleFrame, type U } from "./element-space-hole";
import { OVER } from "./element-space-end";
import { NIGHT, PX } from "./element-space-night";
import { LAND } from "./element-space-swept";
import { acrossAxis, alongAxis, AXIS, FAR_END, GATHERS_AT, HEALS, HEAT, JERK1, JERK2, NEAR_END, pourAt, SHUTS, STEPS_IN, TORN, wellAt } from "./element-space-clock";

/** The line of the thrust, through the point of the stab. */
export const CUT = { x: 0, z: 0, dx: AXIS.dx, dz: AXIS.dz } as const;
export const alongCut = alongAxis, acrossCut = acrossAxis;
export const LONG = 17.5;
const out3 = (x: number) => 1 - (1 - clamp(x)) ** 3, step3 = (a: number, b: number, x: number) => ease((x - a) / (b - a));
/** Key points joined by eased steps. */
const keyed = (k: readonly (readonly [number, number])[], c: number) => { if (c <= k[0]![0]) return k[0]![1]; for (let i = 1; i < k.length; i++) if (c < k[i]![0]) { const [a, va] = k[i - 1]!, [b, vb] = k[i]!; return va + (vb - va) * ease((c - a) / (b - a)); } return k[k.length - 1]![1]; };
/** How wide it stands, seconds after the burst: torn open while the burst still covers it; from then on it only closes, a clench with every step and a little between them. */
const GIRTH: readonly (readonly [number, number])[] = [[.14, 0], [TORN, 1.50], [HEALS, 1.66], ...STEPS_IN.flatMap((t, i): (readonly [number, number])[] => { const w = [1.38, 1.14, .92, .72, .54, .42][i]!; return [[t + .12, w + .05], [STEPS_IN[i + 1] ?? SHUTS, w]]; })];
export const girth = (c: number) => keyed(GIRTH, c);
/** Its halves are out of line from the burst on, and grind home with every step. Metres between what used to meet. */
export const JOLTS = [TORN, ...STEPS_IN] as const;
const SLIP: readonly (readonly [number, number, number])[] = [[TORN, 2.10, .10], ...STEPS_IN.map((t, i): readonly [number, number, number] => [t, [1.75, 1.40, 1.02, .66, .32, 0][i]!, .10])];
const CLOSING = [.10, .11, .11, .11, .10, .07] as const;
/** How far from the stab it still gapes while it closes. */
export function holds(c: number) {
  if (c < HEALS) return 99;
  let closed = 0;
  for (let i = 0; i < STEPS_IN.length; i++) closed += CLOSING[i]! * out3((c - STEPS_IN[i]!) / .16);
  return 17 * (1 - .40 * clamp((c - HEALS) / (SHUTS - HEALS)) - closed);
}
/** It is broken, not ruled: a line of straight stretches, like the crack of a blow in stone; it runs through the point of the stab. */
const KINK = (() => { const out: { u: number; y: number }[] = []; let u = -19, y = 0; for (let i = 0; u < 19; i++) { out.push({ u, y }); const run = .8 + 4.2 * hash(i * 3.71 + 2) ** 1.6; u += run; const to = 1.55 * (2 * hash(i * 5.93 + 4) - 1), aim = Math.abs(to - y) < .5 ? -.8 * Math.sign(y || 1) : to; /* never so steep that the halves, slipping along it, shut it again */ y += Math.max(-.48 * run, Math.min(.48 * run, aim - y)); } out.push({ u: 24, y: 0 }); return out; })();
export const kink = (u: number) => { let k = 1; while (k < KINK.length - 1 && KINK[k]!.u < u) k++; const a = KINK[k - 1]!, b = KINK[k]!; return (a.y + (b.y - a.y) * clamp((u - a.u) / (b.u - a.u))) * clamp(Math.abs(u) / 2.2) * clamp((u - FAR_END - .4) / 1.8) * clamp((NEAR_END - .4 - u) / 1.8); };
export function slip(c: number) { let v = 0; for (const [t, to, len] of SLIP) if (c > t) { const q = clamp((c - t) / len), over = Math.exp(-(c - t) * 12) * Math.sin((c - t) * 50) * .16 * (to > v ? 1 : -.4); v += (to - v) * out3(q); if (q >= 1) v += over; } return v; }
/** What of it each half takes; the hero stands on the near one. */
export const slipOf = (side: number, c: number) => slip(c) * (side > 0 ? -.30 : .70);
/** Stretches of the lip that break away: where, which lip, half as long, how deep, when. */
export const BREAKS = [[-5.2, 1, 1.6, 1.4, 1.22], [3.4, -1, 1.7, 1.6, 1.26], [7.2, -1, 1.8, 1.5, 1.30], [-8.4, -1, 1.7, 1.3, 1.34], [-2.4, -1, 1.5, 1.4, 1.40]] as const;
const N = 240, ROW = 6;
/** The court breaks along the joints of its paving: which slab stands at column i, on either lip. */
const SLAB = [0, 1].map(s => { const out = new Uint8Array(N + 1); let id = 0, end = 0; for (let i = 0; i <= N; i++) { if (i >= end) { id++; end = i + 5 + Math.floor(13 * hash(id * 3.3 + s * 11) ** 1.4); } out[i] = id; } return out; });
const slabAt = (u: number, side: number) => SLAB[side > 0 ? 0 : 1]![Math.max(0, Math.min(N, Math.round((u + LONG) / (2 * LONG) * N)))]!;
/** The same line while it closes: where the halves have met again it has ground itself straight. */
export const kinkAt = (u: number, c: number) => c < HEALS ? kink(u) : kink(u) * clamp((holds(c) - Math.abs(u)) / 3);
/** Where the hero stands beside the line of the wound: along it and across it (m from the stab). In the film 8.4 and 4.26; in the game he may have stepped aside. */
export const standing = { u: 8.4, y: 4.26 };
/** Half the width of the gap at u on one lip: widest where the sword had stood, narrow where it leaves the court. */
export function lipAt(u: number, side: number, c: number): number {
  return lipWidth(u, side, c, girth(c), holds(c));
}
function lipWidth(u: number, side: number, c: number, g: number, hold: number) {
  if (g <= .001) return 0; const id = slabAt(u, side), joint = (hash(id * 5.3 + (side > 0 ? 0 : 3.1)) - .5) * .75 * Math.min(1, g * 1.6), ends = clamp((u - FAR_END) / 2.2) * clamp((NEAR_END - u) / 2.6); let w = (.95 + 3.15 * Math.exp(-(((u + .6) / 6.4) ** 2)) + .55 * Math.exp(-(((u - 9) / 3.5) ** 2))) * g + joint * step3(0, .5, g);
  for (let i = 0; i < BREAKS.length; i++) {
    const b = BREAKS[i]!;
    if (b[1] === side && c > b[4]) w += b[3] * out3((c - b[4]) / .075) * clamp((b[2] - Math.abs(u - b[0])) / (b[2] * .28)) * (.86 + .28 * hash(id * 1.7 + side * 3)) * Math.min(1, g);
  }
  // Broken stone, and never at rest: it trembles along its whole length.
  w += step3(.05, .4, g) * (.18 * (hash(Math.round(u * 6.8) * 1.31 + (side > 0 ? 5 : 0)) - .5) + .10 * Math.sin(c * 58 + u * 1.7 + side) + .07 * Math.sin(c * 41 - u * 2.9));
  // It never reaches the ground the hero stands on.
  { const { u: at, y } = standing, own = y < 0 ? -1 : 1, off = Math.abs(y), G = Math.exp(-(((u - at) / 3.4) ** 2)); if (side === own) w = Math.min(w, 5.2 - (5.2 - Math.max(0, off - 2.56)) * G - Math.max(0, own * kink(u)) * G);
    if (off < 2.56) w *= 1 - clamp((2.56 - off) / 1.2) * clamp(1.7 - Math.abs(u - at) / 2.2); /* on the very line: it does not open under him */ }
  if (c > HEALS) w *= clamp((hold - Math.abs(u)) / 4.5) ** 1.2; return Math.max(0, w) * ends;
}
/** The seam the sword tears on its way: half its width at u on one lip. `tip` how far the point has come, `core` how far the hole has eaten it from the middle, `wide` metres. */
function seamAt(u: number, side: number, tip: number, core: number, wide: number, c: number, near: number): number {
  const ends = clamp((near - u) / 1.4) * clamp((u - tip) / 2.4) * clamp((Math.abs(u) - core) / 1.6 + (core > .01 ? 0 : 1)); if (ends <= 0) return 0; const id = slabAt(u, side);
  return ends * wide * (.40 + .75 * hash(id * 5.3 + (side > 0 ? 0 : 3.1)) + .55 * hash(Math.round(u * 5.2) * 1.31 + (side > 0 ? 5 : 0)) + .10 * Math.sin(c * 58 + u * 1.7 + side));
}
/** What wells up, wave by wave: when it starts, how long it stands, how high (metres), how many columns. Each wave is higher than the last; the last one just before the halves slam. */
const WAVES = [[1.0, .50, 6.5, 3], [JERK1 + .02, .50, 7.5, 4], [JERK2 + .02, .50, 6.0, 3], [STEPS_IN[2], .46, 4.0, 3]] as const;
interface Column { u: number; t: number; life: number; tall: number; wide: number; seed: number }
const COLUMNS: readonly Column[] = WAVES.flatMap(([t, life, tall, n], w) => Array.from({ length: n }, (_, i): Column => { const h = (k: number) => hash(w * 7.9 + i * 3.7 + k * 1.31), u = -10.5 + 23 * (i + .15 + .7 * h(0)) / n; return { u, t: t + (w === 3 ? .10 : .22) * h(1), life: life * (.75 + .45 * h(2)), tall: tall * (.42 + .58 * h(3) ** .8) * (1 - .45 * Math.abs(u) / 13), wide: (1.9 + 1.5 * h(4)) * (.85 + .08 * w), seed: h(5) }; }));
const powerOf = (k: Column, c: number) => { const q = (c - k.t) / k.life; return q <= 0 || q >= 1 ? 0 : ease(q / .18) * (1 - ease((q - .55) / .45)); };
/** How strongly the columns light the court now (0…1.4), and where along the cut the light stands. */
export function columnsNow(c: number): { power: number; u: number } { let p = 0, u = 0; for (const k of COLUMNS) { const a = powerOf(k, c) * k.tall / 11; p += a; u += a * k.u; } return { power: Math.min(1.4, p * .42), u: p > .01 ? u / p : 0 }; }

/** The walls: how deep each row lies (m) and how far it stands in from the lip. Broken paving, then banks of rock with ledges, down into the dark. */
const DEEP = [.30, .90, 1.5, 2.3, 3.2, 4.3, 5.6, 7.2, 9.0, 11.0, 13.2] as const, INN = [.00, .05, .42, .24, .62, .34, .70, .40, .66, .50, .80] as const, WR = DEEP.length;
/** What breaks off and falls: where, on which side, when, how large. */
const FALLS = Array.from({ length: 34 }, (_, i) => { const h = (k: number) => hash(i * 5.7 + k * 1.9), wave = [HEALS - .10, HEALS, JERK1, JERK2, STEPS_IN[2]][i % 5]!; return { u: -8.5 + 18.5 * h(0), side: h(1) > .5 ? 1 : -1, t: wave + .26 * h(2), size: .26 + .80 * h(3) ** 2.2, spin: h(4), flat: .30 + .45 * h(5), wide: .7 + .7 * h(6) }; });
export class Rent {
  readonly halves: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly sky: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly face: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly blocks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly walls: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly pw: Float32Array; /** Where the eye is (world). */ readonly eye = v3(0, 44, 26); private readonly fall = v3(); readonly columns: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; readonly u: U;
  /** Width of the gap at every point of the cut faces. */ private readonly wide: Float32Array; private readonly ps: Float32Array; private readonly pt: Float32Array; private readonly pg: Float32Array; private readonly es: Float32Array; readonly mid = v3(); private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly q2 = new THREE.Quaternion(); private readonly p = v3(); private readonly z = v3(); private readonly ax = v3(); private readonly d = v3(CUT.dx, 0, CUT.dz);
  /** `picture`, `vp`: the photograph of the scene the halves carry, and the eye it was taken with. */
  constructor(parent: THREE.Object3D, private readonly f: HoleFrame, clouds: THREE.IUniform, galaxy: THREE.IUniform, court: { u: U }, picture: THREE.IUniform, vp: THREE.IUniform, land: THREE.IUniform) {
    this.u = { uLand: land, uTime: f.time, uNoise: f.noise, uClouds: clouds, uGalaxy: galaxy, uMid: { value: this.mid }, /** How hot the rim is; behind which point of a flying tip, and how fast it cools there (0: it is the wound). */ uBurn: { value: v3() }, uWell: { value: 0 }, uPour: { value: 0 }, uSurge: { value: new THREE.Vector2(9, 0) }, uDir: { value: new THREE.Vector2(CUT.dx, CUT.dz) }, uHeart: { value: 1 }, uRun: { value: 0 }, uSlip: { value: new THREE.Vector2() }, uFlash: { value: 0 }, uHeroAt: { value: v3(99, 0, 99) }, uGap: { value: v3(1, 1, 1) }, uSlide: { value: v3() }, uGain: { value: 1 }, uLight: { value: 1 }, uC: { value: 0 }, uHold: { value: 99 }, uCalm: { value: 1 }, uPicture: picture, uVP: vp, uDim: court.u.uDim! };
    const V = N + 1; this.ps = new Float32Array(V * 9); this.es = new Float32Array(V * 3); this.pt = new Float32Array(V * 2 * ROW * 3); this.pg = new Float32Array(V * 4 * 3);
    const quads = (ix: number[], a: number, b: number, n: number) => { for (let i = 0; i < n - 1; i++) ix.push(a + i, a + i + 1, b + i, b + i, a + i + 1, b + i + 1); }, geo = (pos: Float32Array, ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); return g; };
    // The gap: one lip, the middle, the other lip.
    const is: number[] = []; quads(is, 0, V, V); quads(is, V, 2 * V, V); const gs = geo(this.ps, is); gs.setAttribute("aE", new THREE.BufferAttribute(this.es, 1).setUsage(THREE.DynamicDrawUsage));
    { const near: number[] = []; for (let r = 0; r < 3; r++) for (let i = 0; i < V; i++) near.push(r === 0 ? 1 : 0); gs.setAttribute("aNear", new THREE.Float32BufferAttribute(near, 1)); }
    this.sky = new THREE.Mesh(gs, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: "attribute float aE, aNear; varying vec3 vW; varying float vE, vNear; void main() { vW = position; vE = aE; vNear = aNear; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z = gl_Position.w * .999998; }", fragmentShader: "uniform sampler2D uNoise, uClouds; uniform float uTime, uRun, uWell; uniform vec3 uSlide, uMid; uniform vec2 uDir; varying vec3 vW; varying float vE, vNear;\n" + NIGHT + /* glsl */ `
      void main() { vec3 d = normalize(vW - cameraPosition), dm = normalize(uMid - cameraPosition); vec2 a = d.xz / max(-d.y, .3) - dm.xz / max(-dm.y, .3), w = vW.xz - uMid.xz;
        // The sheets of stars slide past each other: one with the near half, one against it; the last stands still.
        vec3 c = night(uNoise, uClouds, w, a, vec3(${PX.join(", ")}), uDir * uSlide.x, uDir * uSlide.y * .55 + vec2(.4, -.2) * uTime * .5, vec2(0.), vec2(-3., 14.));
        // Two banks of cloud far down, one behind the other: they drift along the wound at their own pace, so the eye sees how deep it is. Most of it stays black.
        if (uWell > .01) for (int k = 0; k < 2; k++) { float H = k == 0 ? 95. : 38., go = k == 0 ? .050 : -.105; vec2 o = w + a * H; float al = dot(o, uDir), ac = dot(o, vec2(-uDir.y, uDir.x)), bend = 3.2 * (textureLod(uNoise, vec2(al * .014 + float(k) * .4, .3), 2.).r - .5); vec3 t = textureLod(uClouds, vec2(al * (k == 0 ? .021 : .034) + uTime * go, ac * (k == 0 ? .034 : .050) + .37 + .3 * float(k)), 0.).rgb; float f = pow(clamp(sqrt(dot(t, vec3(.34, .33, .33))) * 1.28, 0., 1.3), k == 0 ? 3.8 : 5.5), band = exp(-pow((ac * (k == 0 ? .20 : .30) - bend), 2.)) * smoothstep(.34, .62, textureLod(uNoise, vec2(al * .018 - uTime * go * .5 + float(k) * .5, .7), 1.5).g);
          c += (k == 0 ? mix(vec3(.09, .035, .42), vec3(1.15, .55, 1.0), clamp(f, 0., 1.)) : mix(vec3(.05, .05, .30), vec3(.75, .72, 1.6), clamp(f, 0., 1.)) * .55) * f * band * uWell * 1.5; }
        gl_FragColor = vec4(c * smoothstep(1., .72, vNear), 1.); }` }));
    // The cut faces: from the foot of the glass up to the lip, over its edge and a little way back over the court.
    const it: number[] = [], how: number[] = [], tone: number[] = []; for (let s = 0; s < 2; s++) { const base = s * V * ROW; for (let r = 0; r < ROW - 1; r++) quads(it, base + r * V, base + (r + 1) * V, V); for (let r = 0; r < ROW; r++) for (let i = 0; i < V; i++) { how.push(i / N * 2 * LONG - LONG, r, s ? -1 : 1); tone.push(hash(SLAB[s]![i]! * 4.9 + s * 19)); } }
    const gt = geo(this.pt, it); gt.setAttribute("aHow", new THREE.Float32BufferAttribute(how, 3)); gt.setAttribute("aTone", new THREE.Float32BufferAttribute(tone, 1)); this.wide = new Float32Array(V * 2 * ROW); gt.setAttribute("aWide", new THREE.BufferAttribute(this.wide, 1).setUsage(THREE.DynamicDrawUsage));
    this.face = new THREE.Mesh(gt, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: "attribute vec3 aHow; attribute float aTone, aWide; uniform mat4 uVP; uniform vec2 uSlip, uDir; varying vec3 vW, vH; varying float vT, vWide; varying vec4 vC; void main() { vH = aHow; vT = aTone; vWide = aWide; vW = position; float go = aHow.z > 0. ? uSlip.x : uSlip.y; vC = uVP * vec4(position.x - uDir.x * go, 0., position.z - uDir.y * go, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(position + vec3(0., .22, 0.), 1.); gl_Position.z = up.z / up.w * gl_Position.w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise, uPicture; uniform vec3 uMid, uBurn; uniform float uDim, uLight, uFlash, uRun, uGain, uC, uTime, uWell, uPour; uniform vec2 uSlip, uDir; varying vec3 vW, vH; varying float vT, vWide; varying vec4 vC;
      ${HEAT}
      ${LAND}
      void main() { if (uC < 1.44 && uC < landing(vW.xz - uMid.xz - uDir * (vH.z > 0. ? uSlip.x : uSlip.y) + vec2(-uDir.y, uDir.x) * vH.z * .7).x) discard; if (vWide < .015) discard; /* where it has no width there is no edge */ float burn = uBurn.x * (uBurn.z > 0. ? step(uBurn.y, vH.x) * (.22 + exp(-max(0., vH.x - uBurn.y) * uBurn.z)) : heatAt(vH.x, uC)); float u = vH.x, y = vW.y; vec3 n = textureLod(uNoise, vec2(u * .11 + vH.z * .3, y * .16), 1.).rgb, m = textureLod(uNoise, vec2(u * .42 + vT * 3., y * .10 + vT), .5).rgb, c; float edge = exp(-abs(y - .12) * mix(16., 5., n.g));
        if (vH.y < 2.02) { // the fracture: thin dark stone, rough, that burns where it has just been torn, here and there, never along its whole length
          vec3 g = normalize(cross(dFdx(vW), dFdy(vW))); if (g.y < 0.) g = -g; vec3 r1 = textureLod(uNoise, vec2(u * .23 + vT, y * .55), .5).rgb, r2 = textureLod(uNoise, vec2(u * .72, y * 1.6 + vT * 3.), .5).rgb; float deep = clamp(-y / .9, 0., 1.), j = abs(fract(u / 1.15 + .37 * vT) - .5) * 1.15, fire = smoothstep(.46, .74, textureLod(uNoise, vec2(u * .055 + vH.z * .3, uRun * .14 + .2), 1.5).g * .62 + r1.b * .42), vein = smoothstep(.035, .0, abs(r1.r - .5)) + .6 * smoothstep(.03, .0, abs(r2.g - .5));
          c = vec3(.105, .096, .140) * (.25 + 1.2 * r1.g) * (.55 + .8 * r2.r) * (.55 + .7 * uDim) * (1. - .75 * smoothstep(.05, .02, j) * step(-.4, y)); 
          c += (vec3(1.5, 1.2, 2.5) * (exp(-abs(y - .05) * 26.) + .30 * vein) + vec3(2.6, 1.6, 1.1) * exp(-abs(y - .05) * 48.)) * fire * (.12 + 1.5 * uFlash);
          // Where the burst has torn it it still burns: white at the very edge, violet under it, molten in the cracks; it flickers, and cools from the ends inwards.
          float uneven = (.07 + 1.55 * fire * fire + .55 * fire * r1.b) * (.80 + .40 * textureLod(uNoise, vec2(u * .31 - uTime * .9, uTime * .7), 1.).r), q = abs(y - .05); c += (vec3(4.4, 3.9, 5.4) * exp(-q * 30.) + vec3(1.10, .48, 3.0) * exp(-q * 6.5) * (.30 + .9 * r1.g) + vec3(2.2, 1.6, 3.6) * vein * exp(min(0., y) * 1.6)) * burn * uneven; }
        else { float fire = smoothstep(.46, .74, textureLod(uNoise, vec2(u * .055 + vH.z * .3, uRun * .14 + .2), 1.5).g * .62 + n.b * .42); c = max(vec3(0.), textureLod(uPicture, vC.xy / vC.w * .5 + .5, 0.).rgb) * uDim * (.75 + .6 * vT) * (.7 + .6 * m.r) + vec3(1.2, .95, 2.0) * exp(-(vH.y - 2.) * 4.2) * fire * (.05 + 1.0 * uFlash) + (vec3(2.8, 2.2, 4.4) * exp(-(vH.y - 2.) * 5.5) + vec3(.75, .32, 2.1) * exp(-(vH.y - 2.) * 1.7) * n.g) * burn * (.05 + 1.25 * fire * fire) + max(vec3(0.), textureLod(uPicture, vC.xy / vC.w * .5 + .5, 0.).rgb) * (vec3(.95, .68, 2.35) * 1.5 * (burn * .60 + uWell * .22) + vec3(.80, .56, 1.95) * uPour * .5); if (vH.y > 2.35 + 1.25 * m.r) discard; }
        gl_FragColor = vec4(c * uGain, 1.); }` }));
    // The walls go down for real: the far one is seen, the near rim hides its own. Light comes only from far below and dies on the way up; dust and threads of light run down them.
    { const iw: number[] = [], wh: number[] = []; this.pw = new Float32Array(V * 2 * WR * 3); for (let s = 0; s < 2; s++) { const base = s * V * WR; for (let r = 0; r < WR - 1; r++) quads(iw, base + r * V, base + (r + 1) * V, V); for (let r = 0; r < WR; r++) for (let i = 0; i < V; i++) wh.push(i / N * 2 * LONG - LONG, r, s ? -1 : 1); }
      const gw = geo(this.pw, iw); gw.setAttribute("aHow", new THREE.Float32BufferAttribute(wh, 3)); this.walls = new THREE.Mesh(gw, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: "attribute vec3 aHow; varying vec3 vW, vH; void main() { vH = aHow; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec2 uDir, uSurge, uSlip; uniform vec3 uBurn, uMid; uniform float uTime, uDim, uFlash, uLight, uWell, uC, uRun; varying vec3 vW, vH;
      ${HEAT}
      ${LAND}
      float fireAt(float u) { return smoothstep(.46, .74, textureLod(uNoise, vec2(u * .055 + vH.z * .3, uRun * .14 + .2), 1.5).g + .10); }
      void main() { if (uC < 1.44 && uC < landing(vW.xz - uMid.xz - uDir * (vH.z > 0. ? uSlip.x : uSlip.y) + vec2(-uDir.y, uDir.x) * vH.z * 1.6).x) discard; float u = vH.x, deep = -vW.y; vec3 v = normalize(cameraPosition - vW), g = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(g, v) < 0.) g = -g;
        vec2 q = vec2(u + vH.z * 31., deep); vec3 n1 = textureLod(uNoise, q * .09, 1.).rgb, n2 = textureLod(uNoise, q * vec2(.30, .38), .5).rgb, n3 = textureLod(uNoise, q * vec2(.95, 1.2), 0.).rgb; vec3 n = normalize(g + (vec3(n2.r, n2.g, n2.b) - .5) * .9 + (n3 - .5) * .5);
        // Banks of rock, thick, each its own tone, broken across into blocks; a dark joint between them.
        float bed = deep * .46 + (n1.r - .5) * 1.1 + .12 * sin(u * .7 + vH.z), id = floor(bed), f = fract(bed), joint = smoothstep(.0, .13, f), wide1 = 1.5 + 1.9 * fract(sin(id * 7.3 + vH.z) * 91.7), across = u / wide1 + id * .37 + (n1.b - .5) * .5, bid = floor(across), cross1 = smoothstep(0., .05, fract(across)) * smoothstep(1., .96, fract(across)), tone = .45 + .85 * fract(sin(id * 12.7 + bid * 4.1 + vH.z) * 437.5);
        vec3 rock = mix(vec3(.13, .12, .14), vec3(.33, .30, .32), n2.g) * tone * (.25 + 1.25 * n3.r * n3.r * 1.6) * mix(.18, 1., joint) * mix(.35, 1., cross1);
        // From above only the first metre and what juts out is lit; a hard shade under the rim; far down it is black against the stars, with a breath of their cold light on it.
        float day = (exp(-deep / 1.7) + .10 * exp(-deep / 5.)) * (.12 + max(dot(n, normalize(vec3(-.35, .86, .38))), 0.)) * mix(1., .22, smoothstep(.25, .50, deep) * smoothstep(1.9, .8, deep));
        float under = smoothstep(2.4, 7.5, deep) * smoothstep(12.5, 8.5, deep), up = .30 + .70 * max(dot(n, normalize(vec3(v.x * .6, -.75, v.z * .6))), 0.); if (deep < .02 || deep + (n1.g - .5) * 7. + (n2.r - .5) * 2.4 > 8.6) discard; // it ends broken off over the open
        vec3 c = rock * vec3(1.05, 1.02, 1.08) * day * (.55 + .9 * uDim) * 2.4 + rock * vec3(.50, .47, .98) * under * up * (.42 + 1.1 * uFlash);
        // Light wells up out of the deep, wave after wave: it runs up the rock and shows every ledge; under the rim the cracks are still molten.
        { float wave = uSurge.y * exp(-pow((deep - uSurge.x + 1.6 * (n1.b - .5)) / 2.3, 2.)), foot = smoothstep(.6, 6.5, deep), melt = smoothstep(.035, .0, abs(n2.r - .5)) + .7 * smoothstep(.03, .0, abs(n1.g - .5)), hot = uBurn.z > 0. ? 0. : heatAt(u, uC) * uBurn.x; float ledge = up * up * smoothstep(.30, .85, n2.g * .55 + n3.r * .5); c += rock * vec3(1.45, 1.10, 3.7) * ledge * uWell * (.26 * foot + 1.35 * wave) + (vec3(2.3, 1.7, 3.8) * melt * exp(-deep * 1.7) * (.15 + fireAt(u)) + rock * vec3(2.6, 1.6, 6.4) * exp(-deep * 1.55)) * hot * .8; }
        float L = u * 2.3 + vH.z * 7., l = floor(L), h = fract(sin(l * 91.7) * 4375.5), x = abs(fract(L) - .5 + .25 * (n1.b - .5)) / 2.3, run = fract(h * 9. + deep * (.085 + .05 * h) - uTime * (.75 + .7 * h)); c += vec3(.75, .62, 1.7) * step(.74, h) * exp(-x / (.008 + .010 * h)) * pow(run, 9.) * smoothstep(.6, 2.5, deep) * smoothstep(10., 6., deep) * 1.3;
        c += vec3(.10, .095, .12) * smoothstep(.60, .85, textureLod(uNoise, vec2(u * .8, deep * .16 - uTime * 1.1), .5).g) * smoothstep(.5, 2., deep) * smoothstep(11., 5., deep) * .5; // dust that trickles over the ledges
        gl_FragColor = vec4(c, 1.); }` })); }
    // The two halves of the court with all that stands on them, and the light of the gap over them: it sweeps, broken by the shadows of what moves below.
    const ig: number[] = []; for (let s = 0; s < 2; s++) quads(ig, s * 2 * V, (s * 2 + 1) * V, V); const gg = geo(this.pg, ig), way: number[] = []; for (let s = 0; s < 2; s++) for (let r = 0; r < 2; r++) for (let i = 0; i < V; i++) way.push(s ? -1 : 1, r); gg.setAttribute("aWay", new THREE.Float32BufferAttribute(way, 2));
    this.halves = new THREE.Mesh(gg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthFunc: THREE.AlwaysDepth, uniforms: this.u, vertexShader: "attribute vec2 aWay; varying vec3 vW; varying vec2 vS; void main() { vS = aWay; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); vec4 up = projectionMatrix * viewMatrix * vec4(position + vec3(0., .16, 0.), 1.); gl_Position.z = up.z / up.w * gl_Position.w; }", fragmentShader: /* glsl */ `
      uniform sampler2D uPicture, uNoise; uniform mat4 uVP; uniform vec3 uHeroAt, uMid; uniform vec2 uDir, uSlip; uniform vec3 uBurn; uniform float uDim, uFlash, uTime, uRun, uLight, uGain, uHold, uCalm, uC, uWell, uPour; varying vec3 vW; varying vec2 vS;
      ${HEAT}
      ${LAND}
      void main() { float near = distance(vW.xz, uHeroAt.xz); if (near < 1.9) discard; vec2 o = vW.xz - uMid.xz, perp = vec2(-uDir.y, uDir.x); float u = dot(o, uDir), far = vS.y * 43., go = (vS.x > 0. ? uSlip.x : uSlip.y) * smoothstep(1.9, 6.0, near); vec4 at = uVP * vec4(vW.x - uDir.x * go, 0., vW.z - uDir.y * go, 1.);
        vec3 pic = clamp(textureLod(uPicture, at.xy / at.w * .5 + .5, 0.).rgb, 0., 8.) * uDim; float lean = .55 * sin(uRun * 1.9) + .25 * sin(uRun * 4.3 + 1.), s1 = textureLod(uNoise, vec2((u - go + far * lean * vS.x) * .024 + vS.x * .21, uRun * .10), 2.5).r, s2 = textureLod(uNoise, vec2((u - go + far * (lean * .6 - .2)) * .055, uRun * .19 + .5), 2.5).g, shade = smoothstep(.30, .66, s1 * .62 + s2 * .40), on = mix(.22, 1., smoothstep(20.8, 19.6, abs(o.x)) * smoothstep(13.6, 12.6, abs(vW.z + 5.))) * smoothstep(1.9, 5.5, near);
        float fall = exp(-far / 5.2) + .30 * exp(-far / 15.), l = fall * (.16 + 1.10 * shade) * (.05 + .05 * uLight + .14 * uFlash) * on * uCalm; /* no glow lies on the floor */ vec3 c = pic * (vec3(1.) + vec3(1.75, 1.15, 4.0) * l);
        // The burning rim and the deep light the paving itself: strong at the edge, broken by the shadows of what moves below, gone a few metres on. Only the stone takes it, no haze.
        { float hot = heatAt(u - go, uC) * uBurn.x, near1 = 1.15 * exp(-far / 1.1) + .62 * exp(-far / 4.2) * (.25 + 1.1 * shade); c += pic / max(uDim, .05) * vec3(.95, .68, 2.35) * near1 * on * (hot * .60 + uWell * .22) * uCalm;
          // At first the burst still pours out of it, right over the court, in broad beams that sweep between the shadows.
          c += pic / max(uDim, .05) * vec3(.80, .56, 1.95) * uPour * (.12 + 1.15 * shade * shade) * (.30 + .70 * exp(-far / 7.5)) * mix(.45, 1., on) * 1.55; }
        // Where the halves have met again the seam is hot, uneven, and cools behind the closing.
        { float since = abs(u) - uHold; if (since > -.6) { vec3 h0 = textureLod(uNoise, vec2(u * .31, .2), 1.).rgb; float heat = exp(-max(0., since) / 3.2) * smoothstep(-.6, .2, since) * smoothstep(17., 12., abs(u)); c += (mix(vec3(.70, .35, 1.9), vec3(3.2, 2.2, 1.7), heat * heat) * exp(-far / (.03 + .16 * h0.r * h0.r)) ) * heat * (.25 + 1.5 * smoothstep(.36, .66, h0.g)); } }
        // Piece after piece it has come down again: before that there is no floor here; then its joints still glow, unevenly, and go out.
        if (uC < 2.0) { vec2 L0 = landing(vec2(vW.x - uDir.x * go, vW.z - uDir.y * go) - uMid.xz); float since = uC - L0.x; if (since < 0.) discard; vec3 h1 = textureLod(uNoise, o * .17, 1.).rgb; float some = smoothstep(.36, .64, h1.g * .6 + h1.b * .45), cool = exp(-since * 4.6); c += (mix(vec3(.62, .30, 1.9), vec3(2.6, 2.1, 3.8), cool) * exp(-L0.y / mix(.03, .10, h1.r)) * some + pic * vec3(.9, .7, 2.0) * 1.6 * exp(-L0.y / .5)) * cool * step(.01, L0.x); }
        gl_FragColor = vec4(c, 1.); }` }));
    // Stretches of the lip that broke away: blocks of paving on glass, going down into the light.
    const box = new THREE.BoxGeometry(1, 1, 1, 2, 1, 2), bp = box.getAttribute("position"); for (let i = 0; i < bp.count; i++) { const k = Math.round(bp.getX(i) * 4) * 7 + Math.round(bp.getY(i) * 4) * 13 + Math.round(bp.getZ(i) * 4) * 3, h = (j: number) => hash(k * 1.7 + j * 2.9) - .5; bp.setXYZ(i, bp.getX(i) * (1 + .4 * h(1)) + .14 * h(2), bp.getY(i) * (1 + .3 * h(3)), bp.getZ(i) * (1 + .4 * h(4)) + .14 * h(5)); }
    this.blocks = new THREE.InstancedMesh(box, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: "varying vec3 vW, vL; void main() { vL = position; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "uniform sampler2D uNoise; uniform vec3 uMid; uniform float uDim, uLight, uWell; varying vec3 vW, vL; void main() { vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.) n = -n; float t = textureLod(uNoise, vL.xz * .4 + vL.y * .5, 1.).g * .55 + textureLod(uNoise, vL.xy * 1.1 + vL.z * .9, 0.).r * .55, up = max(dot(n, vec3(-.35, .80, .49)), 0.), below = max(-n.y, 0.) + .5 * max(1. - abs(n.y), 0.), lost = 0.; gl_FragColor = vec4(vec3(.21, .20, .225) * (.25 + 1.2 * t * t * 1.8) * (.10 + up) * (.05 + 1.15 * uDim) * (1. - lost) * smoothstep(-26., -2., vW.y) + vec3(.42, .29, 1.25) * below * (.10 + 1.1 * t * t) * (.25 + 1.1 * uWell), 1.); }" }), BREAKS.length * 2 + FALLS.length);
    // Columns of light: they well up from the depth, smooth streams that run upwards round a thin heart of gold; at the top they thin out and are gone. No tongues.
    const S = 22, vv: number[] = [], vi: number[] = []; for (let j = 0; j <= S; j++) { vv.push(j / S, -1, 0, j / S, 1, 0); if (j < S) { const i = j * 2; vi.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); } } const gc = new THREE.InstancedBufferGeometry(); gc.setAttribute("position", new THREE.Float32BufferAttribute(vv, 3)); gc.setIndex(vi); gc.instanceCount = COLUMNS.length;
    gc.setAttribute("iA", new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS.flatMap(k => [k.u, k.t, k.life, k.tall])), 4)); gc.setAttribute("iB", new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS.flatMap(k => [k.wide, k.seed, kink(k.u)])), 3));
    this.columns = new THREE.Mesh(gc, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, uniforms: this.u, vertexShader: /* glsl */ `
      attribute vec4 iA; attribute vec3 iB; uniform vec3 uMid; uniform vec2 uDir; uniform float uC; uniform sampler2D uNoise; varying vec2 vP; varying float vQ, vK, vHigh, vWide;
      void main() { float q = (uC - iA.y) / iA.z; if (q <= 0. || q >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float grow = 1. - pow(1. - min(1., q * 2.4), 3.), v = position.x, high = mix(-5., iA.w * (1. + .10 * q), v * grow); vec3 p = vec3(uMid.x + uDir.x * iA.x - uDir.y * iB.z, high, uMid.z + uDir.y * iA.x + uDir.x * iB.z), side = normalize(cross(vec3(0., 1., 0.), cameraPosition - p));
        float sway = (textureLod(uNoise, vec2(v * .22 + iB.y * 5., uC * .35 + iB.y), 2.).r - .5) * 1.1 * v, w = iB.x * (.62 + .85 * exp(-v * 5.5) + .55 * v * v) * (.65 + .35 * grow); vP = vec2(v, position.y); vQ = q; vK = iB.y; vHigh = high; vWide = w; gl_Position = projectionMatrix * viewMatrix * vec4(p + side * (position.y * w + sway), 1.); }`, fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform float uTime, uGain; varying vec2 vP; varying float vQ, vK, vHigh, vWide;
      void main() { float v = vP.x, y = vP.y, a = textureLod(uNoise, vec2(y * .22 + vK * 7., vHigh * .020 - uTime * .75), 3.5).r, b = textureLod(uNoise, vec2(y * .55 + vK * 3., vHigh * .060 - uTime * 1.7), 1.).g, bend = (a - .5) * .62, body = exp(-(y + bend * .5) * (y + bend * .5) * 3.4) * smoothstep(1., .55, abs(y)), stream = smoothstep(.30, .74, a * .5 + b * .55);
        float top = 1. - smoothstep(.42 + .28 * a, 1., v), foot = smoothstep(0., .22, v), on = smoothstep(0., .10, vQ) * (1. - smoothstep(.52, 1., vQ + .25 * (1. - a) * vQ)); vec3 c = vec3(.42, .25, 1.45) * body * (.30 + .95 * stream) + vec3(1.05, .93, 1.70) * exp(-(y + bend) * (y + bend) * 5.0) * (.22 + stream * stream) * 1.05 + vec3(3.0, 1.65, .50) * exp(-pow((y + bend) * vWide / (.07 + .10 * b), 2.)) * stream * (.10 + .75 * b) * (1. - .75 * v);
        gl_FragColor = vec4(c * top * foot * on * uGain * 1.05, 1.); }` }));
    this.halves.renderOrder = 1.5; this.sky.renderOrder = 3; this.face.renderOrder = 4; this.blocks.renderOrder = 5; this.columns.renderOrder = 14; this.walls.renderOrder = 3.6; [this.halves, this.sky, this.face, this.blocks, this.columns, this.walls].forEach((m, i) => { m.frustumCulled = false; m.visible = false; m.name = ["space-cut-halves", "space-cut-depth", "space-cut-faces", "space-cut-blocks", "space-cut-columns", "space-cut-walls"][i]!; parent.add(m); });
  }
  private put(a: Float32Array, i: number, u: number, h: number, y: number) { a[i * 3] = this.mid.x + this.d.x * u - this.d.z * y; a[i * 3 + 1] = h; a[i * 3 + 2] = this.mid.z + this.d.z * u + this.d.x * y; }
  /** The cut c seconds after the blow. */
  shape(c: number, hero: THREE.Vector3, run: number, gain: number) {
    const g = girth(c), hold = holds(c);
    this.lay(c, hero, run, gain, (u, side) => lipWidth(u, side, c, g, hold), slipOf(1, c), slipOf(-1, c), g);
  }
  /** The seam behind the flying point, the same line that is the wound at the end: only the depth and its broken lips; the court round it is the real one. */
  tear(age: number, tip: number, core: number, wide: number, hero: THREE.Vector3, gain: number, burn = 0, near = GATHERS_AT + .5) { (this.u.uBurn!.value as THREE.Vector3).set(burn, tip, .16); this.columns.visible = this.blocks.visible = this.halves.visible = false; this.sky.visible = this.face.visible = this.walls.visible = gain > .01; if (gain > .01) this.lay(age + 9, hero, 1.6 * age + 1, gain, (u, side) => seamAt(u, side, tip, core, wide, age, near), 0, 0, .4, true); }
  private lay(c: number, hero: THREE.Vector3, run: number, gain: number, lip: (u: number, side: number) => number, near: number, away: number, g: number, seam = false) {
    this.mid.set(this.f.centre.x + CUT.x, 0, this.f.centre.z + CUT.z); const V = N + 1, uu = this.u; (uu.uSlip!.value as THREE.Vector2).set(near, away);
    for (let i = 0; i < V; i++) { const u = i / N * 2 * LONG - LONG, w0 = lip(u, 1), w1 = lip(u, -1); const mid = seam ? kink(u) : kinkAt(u, c); this.put(this.ps, i, u + near, .01, mid + w0); this.put(this.ps, V + i, u, .01, mid + (w0 - w1) * .5); this.put(this.ps, 2 * V + i, u + away, .01, mid - w1); this.es[i] = this.es[2 * V + i] = 0; this.es[V + i] = (w0 + w1) * .5;
      for (let s = 0; s < 2; s++) {
        const side = s ? -1 : 1, w = s ? w1 : w0, v = Math.min(1, w / .7), go = u + (s ? away : near);
        const id = SLAB[s]![i]!, salt = id * 2.13;
        const foot = -(.26 + .34 * hash(salt + s * 31) + .62 * hash(i * 1.9 + s * 7) ** 2.2);
        const jut = Math.min(w * .6, .10 * hash(salt + 5.7 + s * 31) + .20 * hash(i * 2.7 + s * 3));
        const high = .07 + .10 * hash(salt + 2 * 5.7 + s * 31) + .05 * hash(i * 3.3 + s);
        // Six face rows, written directly in the original vertex order.
        const start = s * V * ROW + i;
        for (let r = 0; r < ROW; r++) this.wide[start + r * V] = w;
        this.put(this.pt, start, go, foot * v, mid + side * (w - jut * .5));
        this.put(this.pt, start + V, go, foot * .45 * v, mid + side * (w - (jut + .10 * hash(i * 4.1 + s) * v)));
        this.put(this.pt, start + 2 * V, go, .02 + high * v, mid + side * (w - jut * .8));
        this.put(this.pt, start + 3 * V, go, .02 + (high + .03) * v, mid + side * (w + .06 * v));
        this.put(this.pt, start + 4 * V, go, .02 + (high * .5 + .03) * v, mid + side * (w + .26 * v));
        this.put(this.pt, start + 5 * V, go, .02 + .02 * v, mid + side * (w + .46 * v));
        const v2 = Math.min(1, w / 1.5) * (.55 + .45 * Math.min(1, w / 3)); for (let r = 0; r < WR; r++) { const size = 1.0 + .85 * ((r * 7) % 4), block = Math.floor((u + r * .73) / size), out1 = r < 1 ? 0 : (hash(block * 3.1 + r * 7.7 + s * 13) - .40) * (.55 + .13 * r) + (hash(i * 1.7 + r * 3.3 + s) - .5) * .16, inn = Math.max(-.25, Math.min(w * .78, INN[r]! + out1)) * v2; this.put(this.pw, s * V * WR + r * V + i, go + (r ? (hash(i * 2.9 + r * 5.1 + s * 3) - .5) * .16 * v2 : 0), -DEEP[r]! * v2 - (r ? (hash(block * 1.3 + r) - .5) * .35 * v2 : 0), mid + side * (w - inn)); }
        const X = i === 0 ? -70 : i === N ? 70 : go; this.put(this.pg, s * 2 * V + i, X, .04, mid * clamp((17 - Math.abs(u)) / 2) + side * w); this.put(this.pg, (s * 2 + 1) * V + i, X, .04, side * (w + 43)); } }
    this.sky.geometry.getAttribute("position").needsUpdate = true;
    this.face.geometry.getAttribute("position").needsUpdate = true;
    this.halves.geometry.getAttribute("position").needsUpdate = true;
    this.walls.geometry.getAttribute("position").needsUpdate = true;
    this.sky.geometry.getAttribute("aE").needsUpdate = this.face.geometry.getAttribute("aWide").needsUpdate = true;
    if (!seam) BREAKS.forEach(([ex, side, half, deep, t], k) => { for (let j = 0; j < 2; j++) { const h = (n: number) => hash(k * 4.3 + j * 7.7 + n * 1.9), a = c - t - .05 * j, id = k * 2 + j; if (a < 0 || a > .85) { this.blocks.setMatrixAt(id, this.m.makeScale(0, 0, 0)); continue; }
      const u = ex + (j - .5) * half * .9 + .3 * (h(0) - .5), w = lipAt(u, side, t - .001) + deep * .45, q = a / .85, inn = 1.2 * a + 2.6 * a * a, ou = u + (side > 0 ? near : away), oy = kinkAt(u, c) + side * (w - inn); this.p.set(this.mid.x + this.d.x * ou - this.d.z * oy, .15 + .9 * a - 11 * a * a, this.mid.z + this.d.z * ou + this.d.x * oy);
      this.q.setFromAxisAngle(this.ax.copy(this.d), side * (2.2 * a + 5 * a * a)).multiply(this.q2.setFromAxisAngle(this.ax.set(0, 1, 0), (h(1) - .5) * .8 + 2 * (h(5) - .5) * a)); const size = (1 - .45 * q) * (1 - ease((q - .75) / .25)); this.blocks.setMatrixAt(id, this.m.compose(this.p, this.q, this.z.set(half * (.55 + .3 * h(6)) * size, (.60 + .35 * h(7)) * size, deep * (.50 + .3 * h(8)) * size))); } }); if (!seam) FALLS.forEach((o, k) => { const id = BREAKS.length * 2 + k, a = c - o.t; if (a < -.16 || a > 1.35) { this.blocks.setMatrixAt(id, this.m.makeScale(0, 0, 0)); return; }
      const w = lipAt(o.u, o.side, Math.min(c, o.t + .1)), tip = clamp((a + .16) / .16), b = Math.max(0, a), far = 2 * b + 20 * b * b + 160 * b ** 4, near1 = Math.min(far, 34), oy = kinkAt(o.u, c) + o.side * (w + .35 - 1.5 * tip - .9 * b), ou = o.u + (o.side > 0 ? near : away); this.p.set(this.mid.x + this.d.x * ou - this.d.z * oy, .25 + .3 * Math.sin(Math.PI * tip), this.mid.z + this.d.z * ou + this.d.x * oy);
      this.fall.copy(this.p).sub(this.eye).normalize(); this.fall.y -= .10; this.p.addScaledVector(this.fall, near1); const size = o.size * (52 + near1) / (52 + far) * (1 - ease((a - 1.1) / .25));
      this.q.setFromAxisAngle(this.ax.copy(this.d), o.side * (.7 * tip * tip + (2 + 4 * o.spin) * b)).multiply(this.q2.setFromAxisAngle(this.ax.set(.3, 1, o.spin - .5).normalize(), (o.spin - .5) * 9 * b + o.spin * 6)); this.blocks.setMatrixAt(id, this.m.compose(this.p, this.q, this.z.set(o.size > .1 ? size * (1 + o.wide) : 0, size * o.flat * 1.2, size * 1.25))); });
    this.blocks.instanceMatrix.needsUpdate = true;
    const now = seam ? { power: .5, u: 0 } : columnsNow(c); uu.uRun!.value = run; uu.uC!.value = c; uu.uHold!.value = seam ? 99 : holds(c); uu.uCalm!.value = seam ? 1 : 1 - step3(SHUTS - .55, SHUTS - .05, c); /* its light goes with it, before the picture does */ uu.uGain!.value = gain; uu.uLight!.value = .75 + .75 * now.power; (uu.uHeroAt!.value as THREE.Vector3).copy(hero); uu.uFlash!.value = seam ? .6 : JOLTS.reduce((k, t) => c > t ? Math.max(k, Math.exp(-(c - t) * 8)) : k, 0);
    { const well = seam ? 0 : wellAt(c), T = JOLTS.reduce((k, t) => c >= t ? t : k, TORN), s = c - T; uu.uWell!.value = well; uu.uPour!.value = seam ? 0 : pourAt(c); (uu.uSurge!.value as THREE.Vector2).set(11 - 26 * s, .55 + .45 * Math.exp(-s * 3)); if (!seam) (uu.uBurn!.value as THREE.Vector3).set(1.15 * Math.min(1, (c - TORN) / .06 + .4) * (c > SHUTS - .2 ? clamp((SHUTS + .05 - c) / .25) : 1), 0, 0); }
    (uu.uSlide!.value as THREE.Vector3).set(1.7 * c + 3.0 * out3((c - JOLTS[0]) / .12), -2.4 * c - 3.4 * out3((c - JOLTS[1]) / .12), 0); (uu.uGap!.value as THREE.Vector3).set(2.0 + 1.5 * g, 4.4 + 2.6 * g, 50);
  }
  show(on: boolean) { this.halves.visible = this.sky.visible = this.face.visible = this.blocks.visible = this.walls.visible = on; this.columns.visible = false; }
}

/** The groove the thrust burns into the court: black, with embers that run along it and go out. */
export class Groove {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly u: U;
  constructor(parent: THREE.Object3D, f: HoleFrame) {
    this.u = { uTime: f.time, uNoise: f.noise, uA: { value: v3() }, uB: { value: v3() }, uAge: { value: 0 }, uGain: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 2, 1, 1), new THREE.ShaderMaterial({ ...OVER, uniforms: this.u, vertexShader: "uniform vec3 uA, uB; varying vec2 vP; void main() { vec3 d = uB - uA; float L = length(d); d /= L; vec3 s = vec3(-d.z, 0., d.x); vP = vec2((position.x + .5) * L, position.y * 1.7); vec3 p = mix(uA, uB, position.x + .5) + s * vP.y; p.y = .07; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }", fragmentShader: /* glsl */ `
      uniform sampler2D uNoise; uniform vec3 uA, uB; uniform float uTime, uAge, uGain; varying vec2 vP;
      void main() { float L = length(uB - uA), u = vP.x / L; vec3 n = texture2D(uNoise, vec2(vP.x * .11, vP.y * .23)).rgb, m = texture2D(uNoise, vec2(vP.x * .37, vP.y * .6 + .3)).rgb; float mid = vP.y - (n.r - .5) * .9, w = (.34 + .55 * m.g) * smoothstep(0., .08, u) * smoothstep(1.02, .85, u), e = w - abs(mid), in0 = smoothstep(-.02, .10, e), soot = exp(-max(0., -e) * 2.2) * (.35 + .8 * n.g) * smoothstep(0., .1, u) * smoothstep(1., .9, u);
        float run = pow(.5 + .5 * sin(vP.x * 1.3 - uAge * 26.), 3.), cool = exp(-uAge * 1.9), rim = exp(-abs(e) * 13.) * smoothstep(.40, .72, m.r * .6 + n.b * .5); vec3 c = vec3(.010, .006, .020) * in0 + mix(vec3(.55, .16, 1.5), vec3(2.6, 1.6, 2.4), run * cool) * (rim * 1.3 + in0 * smoothstep(.62, .85, m.b) * .8) * (cool * 1.2 + .10) * (.35 + .9 * run); gl_FragColor = vec4(c, clamp(in0 * .85 + soot * .55, 0., .9)) * uGain; }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; this.mesh.name = "space-groove"; parent.add(this.mesh);
  }
  set(a: THREE.Vector3, b: THREE.Vector3, age: number, gain: number) { (this.u.uA!.value as THREE.Vector3).copy(a); (this.u.uB!.value as THREE.Vector3).copy(b); this.u.uAge!.value = age; this.u.uGain!.value = gain; this.mesh.visible = gain > .01; }
}
