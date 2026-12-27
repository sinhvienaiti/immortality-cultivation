// Source: captures/tu-tien/sword-storm/r6-src/storm-heat.ts sha256 56627db22fce (25/12/2026).
/** How Sword Rain ends (Claude, 25/12/2026, r5; brief docs/work/tasks/mua-kiem-moi-r5.md). The bolt makes the great sword red-hot; its heat runs under the wet earth from grave to grave and climbs each
 * blade from the foot; all hold their breath at their hottest; then all of them drive themselves into the ground in one stroke and the water in it explodes. Steel stays steel: hard, straight, whole. */
import * as THREE from "three";
import { volumeNoise, type Kit } from "../meteor/element-gather-kit";
import { hash } from "../light-skill-kit";
import { LIT, PRE } from "./storm-held";

type U = Record<string, THREE.IUniform>;
/** Seconds: the bolt · all swords plunge · the great one, three frames later · the court closes. */
import * as ticks from "../../../../content/data/sword-rain-clock";
export const STRUCK = ticks.STRUCK / 60, PLUNGE = ticks.PLUNGE / 60, KINGFALL = ticks.KINGFALL / 60, CLOSE = ticks.CLOSE / 60, STROKE = ticks.STROKE / 60;
/** When the heat comes to a place, seconds after the bolt, by its distance from the great sword (m). One front for the veins, the light and the steel. */
export const arrives = (r: number) => .10 + .62 * Math.min(1, r / 27) ** .85;
/** What is hot. 1 a grave sword: from its foot upwards · 2 the great one: from the top down · 4 a piece that lies there. */
export const HOT = { grave: 1, king: 2, lies: 4 } as const;
const GUARD = .80, f = (x: number) => x.toFixed(4);

/** Vertex side. iF: what it is, when it goes down, how deep (lengths), how far it lifts before. */
export const ENDS = /* glsl */ `
attribute vec4 iF, iR;
vec3 footOf() { return iG.xyz - iD.xyz * iH.w * iO.x; } // where it goes into the ground
float driven() { float k = clamp((uTime - iF.y) / ${f(STROKE)}, 0., 1.); return iF.x < .5 ? 0. : k * k * (1.5 - .5 * k); }
float kept() { return mild((uTime - ${f(CLOSE)} - .28 * h1(iT.w + 8.)) / .80); }
/** The breath before, one hard stroke, and it stands. The court takes the hilt at last. */
void ended(float L, float len, vec3 up, inout vec3 P, inout vec3 N, inout vec3 Z) {
  float o = uTime - iF.y, sink = kept(), k = driven(), high = smoothstep(iO.x, 1., L); if (iF.x > 3.5) { P.y -= 2.6 * k + 2. * sink; return; }
  if (iF.x > .5) { float held = mild((o + .24) / .20) * (1. - k); P += up * len * (iF.w * held - iF.z * k); P += Z * len * high * (.0045 * (h1(floor(uTime * 60.) + iT.w) - .5) * held + (o > 0. ? .014 * sin(o * 88.) * exp(-o * 10.) : 0.)); }
  P -= up * len * 1.02 * sink * sink * (1.6 - .6 * sink);
}`;

/** Light of hot steel by its heat: 0 dark · .3 the first dull red · .5 cherry · .7 orange · .85 yellow · 1 nearly white. */
export const EMBER = /* glsl */ `
vec3 ember(float h) { vec3 c = mix(vec3(0.), vec3(.050, .0030, .0010), smoothstep(.05, .26, h)); c = mix(c, vec3(.300, .0150, .0030), smoothstep(.24, .46, h)); c = mix(c, vec3(.92, .092, .009), smoothstep(.44, .66, h)); c = mix(c, vec3(1.70, .43, .036), smoothstep(.64, .84, h)); return mix(c, vec3(2.45, 1.38, .36), smoothstep(.83, 1.04, h)); }`;
/** Fragment side of the blade. L up the blade, q since the heat came, e from ridge to edge, deep where the earth is, kind as above, big how large on the picture. */
export const HEATED = EMBER + /* glsl */ `
float heatAt(float L, float q, float deep, float kind) { float u = clamp((L - deep) / max(${f(GUARD)} - deep, .08), 0., 1.), king = step(1.5, kind) * step(kind, 2.5), way = mix(u, 1. - u, king), since = q - way * mix(.36, .15, king); if (since <= 0.) return 0.;
  float rise = 1. - exp(-since * mix(4.2, 15., king)), full = smoothstep(${f(PLUNGE - .55)}, ${f(PLUNGE - .16)}, uTime); return rise * (mix(mix(.77, .43, pow(way, 1.4)), mix(.96, .43, way), king) + full * mix(mix(.05, .13, way), mix(.0, .27, way), king)); }
/** Hot steel, not a lamp: its faces, its scale and its scars are still there, thin places are hottest, the thick ridge is a shade behind. */
vec3 heated(vec3 cold, float h0, float L, float e, float z, float s, float side, float lit, float hair, float ridge, float fine, float big) {
  if (h0 <= .01) return cold; float n1 = texture2D(uNoise, vec2(z * 7. + s, L * 1.35)).r, n2 = texture2D(uNoise, vec2(z * 21. - s, L * 4.6)).g, n3 = texture2D(uNoise, vec2(z * 46. + s, L * 1.6)).r, near = smoothstep(2.2, 4.5, big);
  float h = h0 + .12 * (fract(s * 7.7) - .5) + .20 * smoothstep(.45, .98, e) - .11 * (1. - smoothstep(.0, .42, e)) + .060 * side + .20 * (n1 - .5) + .10 * (n3 - .5) * near; // drawn out under the hammer: fine streaks along it
  float scale = smoothstep(.535, .60, n2 * .62 + n1 * .38), crumb = smoothstep(.50, .535, n2 * .62 + n1 * .38) * (1. - scale); h -= (.25 * scale - .06 * crumb) * mix(.45, 1., near) * smoothstep(1.02, .6, h); // grey scale lies on it in patches, their rims glow
  h -= .13 * ridge * fine; vec3 glow = ember(h) * (.74 + .42 * lit); return cold * mix(1., .42, smoothstep(.2, .7, h)) + glow + vec3(1.15, .62, .30) * hair * smoothstep(.45, .9, h) * .55;
}`;

/** What the ground knows of the heat. uVein: r a vein (1 in its middle, 0 half a metre away), g light of the swords that stand there, b the cracks round each slot. uHeat: seconds since the bolt, all at their hottest, seconds since the plunge, – */
export const WARM = EMBER + /* glsl */ `
uniform sampler2D uVein; uniform vec4 uHeat, uVeinAt; vec2 veinUv(vec2 p) { return p * uVeinAt.xy + uVeinAt.zw; }
float came(vec2 p, vec2 king) { return uHeat.x - .10 - .62 * pow(min(1., distance(p, king) / 27.), .85); }
/** Red light of the swords near by, on a thing that looks along n. Out as soon as they are gone; for a moment the light of the fire instead. */
float glareAt(vec2 p, vec2 king) { float e = came(p, king) - .06, o = uHeat.z; return smoothstep(0., .55, e) * (.72 + .38 * uHeat.y) * (o > 0. ? exp(-o * 9.) : 1.) + (o > 0. ? 1.9 * exp(-o * 3.4) * smoothstep(0., .05, o) + .26 * exp(-o * 2.6) : 0.); }
vec3 redOn(vec3 alb, vec3 n, vec3 p, float wet, vec2 king) { if (uHeat.x <= .05) return vec3(0.); float k = glareAt(p.xz, king); if (k < .004) return vec3(0.); vec2 q = veinUv(p.xz); float g = textureLod(uVein, q, 1.).g; if (g * k < .006) return vec3(0.); float gx = textureLod(uVein, q + vec2(.7 * uVeinAt.x, 0.), 1.).g - g, gz = textureLod(uVein, q + vec2(0., .7 * uVeinAt.y), 1.).g - g; vec2 way = vec2(gx, gz); float l = length(way);
  vec3 to = normalize(vec3(way / max(l, .004) * smoothstep(.0, .03, l), .55)).xzy; float d = max(0., dot(n, to)), gloss = pow(max(0., dot(n, normalize(to + normalize(cameraPosition - p)))), 26.) * wet; return (alb * min(1., .020 / max(alb.r, .001)) * vec3(34., 4.4, .70) * d + vec3(1.0, .15, .020) * (.012 + .40 * gloss)) * g * k; }`;

export interface Stand { x: number; y: number; z: number; up: THREE.Vector3; seen: number; kind: number; great: boolean; seed: number }
export const FIELD = { w: 72, h: 44, px: 16 } as const;
/** Seen from above, once for each way they lie: the veins from grave to grave, the light round each sword, the cracks that burst open round each slot. */
export function veinMap(spots: readonly Stand[]): THREE.CanvasTexture {
  const S = FIELD.px, W = FIELD.w * S, H = FIELD.h * S, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!, X = (x: number) => (x + FIELD.w / 2) * S, Z = (z: number) => (z + FIELD.h / 2) * S; g.fillStyle = "#000"; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = "round";
  type P = readonly [number, number]; const trace = (ps: readonly P[], wide: number, ch: 0 | 2, from: number, to: number) => { g.globalCompositeOperation = "lighten"; for (let i = 1; i <= 9; i++) { const v = Math.round(255 * i / 9); g.strokeStyle = ch ? `rgb(0,0,${v})` : `rgb(${v},0,0)`; for (let j = 1; j < ps.length; j++) { const u = j / (ps.length - 1), w = (from + (to - from) * u) * wide; g.lineWidth = Math.max(.5, w * S * (1.08 - i / 9)); g.beginPath(); g.moveTo(X(ps[j - 1]![0]), Z(ps[j - 1]![1])); g.lineTo(X(ps[j]![0]), Z(ps[j]![1])); g.stroke(); } } };
  const jag = (a: P, b: P, seed: number, wild: number): P[] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(2, Math.round(l / .62)), out: P[] = []; for (let i = 0; i <= n; i++) { const u = i / n, k = Math.sin(Math.PI * u) ** .5 * wild, o = k * ((hash(seed + i * 1.7) - .5) * .62 + Math.sin(u * 5 + seed) * .055 * l); out.push([a[0] + (b[0] - a[0]) * u - (b[1] - a[1]) / l * o, a[1] + (b[1] - a[1]) * u + (b[0] - a[0]) / l * o]); } return out; };
  const king = spots[0]!, order = spots.map((s, i) => ({ s, i, d: i ? .1 + Math.hypot(s.x - king.x, s.z - king.z) : 0 })).filter(o => o.s.kind !== 2 && Math.abs(o.s.x) < 34 && Math.abs(o.s.z) < 21).sort((a, b) => a.d - b.d), done: typeof order = [], load = new Map<number, number>(), from = new Map<number, number>();
  for (const o of order) { if (done.length) { let best = done[0]!, near = 1e9; for (const p of done) { const r = Math.hypot(p.s.x - o.s.x, p.s.z - o.s.z) + .35 * p.d; if (r < near) { near = r; best = p; } } from.set(o.i, best.i); } done.push(o); }
  for (const o of [...order].reverse()) { const p = from.get(o.i); load.set(o.i, (load.get(o.i) ?? 0) + 1); if (p !== undefined) load.set(p, (load.get(p) ?? 0) + load.get(o.i)!); } // near the great one the veins are thick: all that goes further goes through them
  for (const o of order) { const p = from.get(o.i); if (p === undefined) continue; const a = spots[p]!, w = .34 + .30 * Math.min(1, load.get(o.i)! / 14) ** .6, line = jag([a.x, a.z], [o.s.x, o.s.z], o.i * 7.3, 1); trace(line, 1, 0, w * 1.15, w * .8);
    for (let j = 2; j < line.length - 1; j += 2) { if (hash(o.i * 3.1 + j) > .62) continue; const at = line[j]!, b = Math.atan2(o.s.z - a.z, o.s.x - a.x) + (hash(o.i + j * 2.3) < .5 ? -1 : 1) * (.5 + .8 * hash(o.i * 1.7 + j)), l = .7 + 1.7 * hash(o.i * 2.9 + j); trace(jag(at, [at[0] + l * Math.cos(b), at[1] + l * Math.sin(b)], j + o.i * 5.1, .8), 1, 0, w * .62, .06); } }
  for (const [i, s] of spots.entries()) { if (s.kind === 2) continue; const n = s.great ? 9 : s.seen > 2.4 ? 6 : 4, R = (i ? .45 + .42 * s.seen : 5.4); for (let j = 0; j < n; j++) { const a = 6.2832 * (j + .7 * hash(i * 9.1 + j)) / n, l = R * (.5 + .7 * hash(i * 4.7 + j * 3)); const line = jag([s.x, s.z], [s.x + l * Math.cos(a), s.z + l * Math.sin(a)], i * 11 + j * 3.3, .9); trace(line, 1, 2, i ? .30 + .10 * Math.min(4, s.seen) : 1.15, .05); } }
  g.globalCompositeOperation = "lighter"; for (const [i, s] of spots.entries()) { if (s.kind === 2) continue; const lean = Math.min(1.6, .25 * s.seen), x = X(s.x + s.up.x * lean), z = Z(s.z + s.up.z * lean), r = (i ? 1.1 + .72 * s.seen : 9.5) * S, k = Math.min(1, .26 + .13 * s.seen), q = g.createRadialGradient(x, z, 0, x, z, r); for (const [at, v] of [[0, 1], [.12, .72], [.3, .34], [.55, .12], [.8, .03], [1, 0]] as const) q.addColorStop(at, `rgb(0,${Math.round(255 * k * v)},0)`); g.fillStyle = q; g.fillRect(x - r, z - r, 2 * r, 2 * r); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 1; return t;
}

const LEFT_UP = `float top1 = iO.w > .5 ? iO.z : ${f(GUARD)}, len = iH.w, k = driven(), q = uTime - iB.x, o = uTime - iF.y; vec3 up = iQ.xyz, a = footOf(), b = a + up * len * max(top1 - iO.x - iF.z * k, .0);`;
/** Hot air round a blade, and behind it when it goes down: soft, uneven, brightest at the steel. */
export const halo = (path: string, own: U, held: U) => new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held }, vertexShader: path + /* glsl */ `
  varying vec2 vP; varying vec4 vS, vQ; void main() { ${LEFT_UP} float long1 = distance(a, b), hw = .030 * len, m = .45 + .115 * long1, tail = o > 0. ? len * iF.z * 1.25 * smoothstep(0., .07, o) : 0.; vec3 to = normalize(cameraPosition - a), side = normalize(cross(up, to)); float y = mix(-m, long1 + tail + m, position.y * .5 + .5), x = position.x * (m + hw); vP = vec2(x, y); vS = vec4(long1, hw, m, tail); vQ = vec4(q, o, iT.w, iF.x); vec4 v = viewMatrix * vec4(a + up * y + side * x, 1.); gl_Position = projectionMatrix * v; if (iF.x < .5 || iF.x > 3.5 || q < .0 || o > .36) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vS, vQ; ${LIT}
  void main() { behind(.25); float y = vP.y, d = length(vec2(max(0., abs(vP.x) - vS.y * .6), max(0., max(-y, y - vS.x)))) / vS.z, king = step(1.5, vQ.w), u = clamp(y / max(vS.x, .2), 0., 1.), on = mix(smoothstep(0., .5, vQ.x - .36 * u), smoothstep(0., .12, vQ.x - .15 * (1. - u)), king), n = .5; if (d > 1. && (vS.w <= 0. || abs(vP.x) > vS.y * 1.5)) discard; n = texture2D(uNoise, vec2(vP.x * .20 + vQ.z, y * .13 - uTime * .55)).r;
    float g = pow(max(0., 1. - d), 3.2) * (.45 + 1.1 * smoothstep(.34, .66, n)) * on * (vQ.y > 0. ? exp(-vQ.y * 9.) : 1.); vec3 c = mix(vec3(.17, .020, .003), vec3(.34, .070, .010), king * u) * g;
    if (vS.w > 0.) { float t = clamp((y - vS.x * .5) / vS.w, 0., 1.), w = vS.y * mix(1.5, .5, t), s = texture2D(uNoise, vec2(vP.x * 1.7 + vQ.z, y * .10 + vQ.y * 1.4)).r; c += vec3(1.5, .46, .06) * smoothstep(w, w * .1, abs(vP.x)) * (1. - t) * smoothstep(.30, .62, s) * step(vS.x * .3, y) * exp(-vQ.y * 11.) * 1.3; }
    gl_FragColor = vec4(c, 0.); }` });
/** Rain that touches the hot blade is steam at once; later it comes out of the slots. Red below, from the steel, the cold night above. */
export const steam = (path: string, own: U, held: U) => new THREE.ShaderMaterial({ ...PRE, uniforms: { ...own, ...held }, vertexShader: path + /* glsl */ `
  varying vec2 vP; varying vec4 vS; void main() { ${LEFT_UP} float after = step(.30, o), late = o - .30 - .25 * h1(iT.w), W = (.40 + .16 * len) * mix(1., 1.4, after), H = mix(1.2 + distance(a, b) * 1.12, 2.0 + .45 * len, after), g = after > .5 ? 1. - exp(-late * 2.2) : 1.; vec3 to = cameraPosition - a; to.y = 0.; vec3 side = normalize(cross(vec3(0., 1., 0.), to)); float v = position.y * .5 + .5; vec3 P = a + mix(up * distance(a, b) * .15, vec3(0.), after) + mix(normalize(up + vec3(0., 1., 0.)), vec3(.22, 1., -.1), after) * v * H * mix(.4, 1., g) + vec3(.55, 0., -.2) * v * v * .8 + side * position.x * W * mix(.75, 1.35, v);
  vP = position.xy; float on = after > .5 ? smoothstep(0., .35, late) * smoothstep(${f(CLOSE - .4)}, ${f(CLOSE - 1.5)}, uTime) * .95 : smoothstep(.12, .55, q) * smoothstep(.06, -.02, o); vS = vec4(iT.w, on, after > .5 ? exp(-late * 1.5) : 1., H); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); if (iF.x < .5 || iF.x > 3.5 || on < .01 || len < mix(2.2, 4.4, after)) gl_Position = vec4(2., 2., 2., 1.); }`, fragmentShader: /* glsl */ `varying vec2 vP; varying vec4 vS; ${LIT}
  void main() { behind(.4); float v = vP.y * .5 + .5, s = vS.x, t = uTime; vec2 p = vec2(vP.x * .20, v * vS.w * .085); float n1 = texture2D(uNoise, p + vec2(s, -t * .16)).r, n2 = texture2D(uNoise, p * 2.7 + vec2(s * 1.7 + n1 * .20, -t * .36)).g, n = n1 * .58 + n2 * .42, side = max(0., 1. - vP.x * vP.x), a = smoothstep(.44, .68, n + .10 * side) * side * side * smoothstep(0., .16, v) * pow(max(0., 1. - v), .8) * vS.y; if (a < .004) discard;
    float roll = smoothstep(.36, .64, n2), low = exp(-v * 3.); vec3 c = vec3(.080, .096, .115) * (.35 + 1.3 * roll) * (.35 + reach(gl_FragCoord.xy / vec2(uSee.x * 1080., 1080.))) + vec3(.62, .085, .012) * low * (.30 + 1.0 * (1. - roll)) * vS.z; gl_FragColor = vec4(c * a, a * .62); }` });

/** The blow: columns of fire, steam and mud out of the slots, each along the way its sword went in, and one low front of pressure and hot steam over the court. One body, marched at half size. Fire and soot after fire-write-fire.ts (approved). */
const MANY = 14; // columns
/** r6: a column grows for .6 s, stands for a second, slowly turning, and dies in 1.5 s, each at its own time, the great one last. */
export const STANDS = ticks.STANDS / 60;
export class Blast {
  readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>; readonly u: U = { grain3: { value: null }, halfBox: { value: new THREE.Vector3(1, 1, 1) }, mid: { value: new THREE.Vector3() }, uAge: { value: 0 }, uSeed1: { value: 0 }, uStep1: { value: .25 }, uHero1: { value: new THREE.Vector2() }, uJet: { value: Array.from({ length: MANY }, () => new THREE.Vector4()) }, uWayUp: { value: Array.from({ length: MANY }, () => new THREE.Vector4(0, 1, 0, 0)) } }; jets: { x: number; y: number; z: number; high: number; lag: number }[] = [];
  constructor(scene: THREE.Object3D, kit: Kit) {
    this.u.grain3!.value = kit.vol.value ?? volumeNoise(); this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false, side: THREE.BackSide, vertexShader: "uniform vec3 halfBox, mid; varying vec3 local; void main() { local = position * halfBox; gl_Position = projectionMatrix * viewMatrix * vec4(local + mid, 1.); }", fragmentShader: BODY })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.name = "storm-blast"; scene.add(this.mesh);
  }
  plan(jets: { x: number; y: number; z: number; up: THREE.Vector3; high: number; lag: number }[], hero: THREE.Vector3, seed: number) { this.jets = jets.slice(0, MANY); const J = this.u.uJet!.value as THREE.Vector4[], A = this.u.uWayUp!.value as THREE.Vector4[]; for (let i = 0; i < MANY; i++) { const j = this.jets[i]; if (j) { J[i]!.set(j.x, j.y, j.z, j.high); const l = Math.hypot(jets[i]!.up.x * .45, jets[i]!.up.y + 1, jets[i]!.up.z * .45); A[i]!.set(jets[i]!.up.x * .45 / l, (jets[i]!.up.y + 1) / l, jets[i]!.up.z * .45 / l, j.lag); /* half upright, so that each stands by itself */ } else { J[i]!.set(0, -99, 0, 0); A[i]!.set(0, 1, 0, 99); } } (this.u.uHero1!.value as THREE.Vector2).set(hero.x, hero.z); this.u.uSeed1!.value = hash(seed) * .7; }
  hide() { this.mesh.visible = false; }
  /** `e` seconds since the plunge went home. */
  show(e: number) {
    if (e <= 0 || e > STANDS) return; this.mesh.visible = true; this.u.uAge!.value = e; this.u.uStep1!.value = .27 + .21 * Math.min(1, Math.max(0, e - .28) / .4) + .24 * Math.min(1, Math.max(0, e - 1.6) / .8); let x0 = 99, x1 = -99, z0 = 99, z1 = -99, y1 = 2; const g = 1 - Math.exp(-e * 6.5); for (const j of this.jets) { const h = j.high * g * 1.35 + 1.5, m = 1.6 + .34 * h; x0 = Math.min(x0, j.x - m); x1 = Math.max(x1, j.x + m); z0 = Math.min(z0, j.z - m); z1 = Math.max(z1, j.z + m); y1 = Math.max(y1, h); }
    (this.u.halfBox!.value as THREE.Vector3).set((x1 - x0) / 2, y1 / 2, (z1 - z0) / 2); (this.u.mid!.value as THREE.Vector3).set((x0 + x1) / 2, y1 / 2, (z0 + z1) / 2);
  }
}
const BODY = /* glsl */ `
precision highp sampler3D; uniform sampler3D grain3; uniform vec3 halfBox, mid; uniform float uAge, uSeed1, uStep1; uniform vec2 uHero1; uniform vec4 uJet[${MANY}], uWayUp[${MANY}]; varying vec3 local; float fall1; float sat(float a) { return clamp(a, 0., 1.); }
vec3 fire(float h) { vec3 c = mix(vec3(.004, .003, .004), vec3(.095, .0035, .0015), smoothstep(.05, .29, h)); c = mix(c, vec3(.66, .017, .002), smoothstep(.27, .52, h)); c = mix(c, vec3(1.42, .135, .004), smoothstep(.50, .70, h)); c = mix(c, vec3(1.95, .66, .030), smoothstep(.69, .83, h)); c = mix(c, vec3(2.5, 1.62, .30), smoothstep(.82, 1.0, h)); return mix(c, vec3(4.2, 3.5, 2.05), smoothstep(1.0, 1.30, h)); }
float rise(float e, int i) { return 1. - exp(-e * (i == 0 ? 5.4 : 6.5)); } float dies(int i) { return i == 0 ? 1.90 : 1.45 + .50 * fract(float(i) * .37 + .2); }
float life(float e, int i) { return .13 * sat(e / .6) + .06 * sat((e - .6) / .9) + .85 * sat((e - dies(i)) / 1.5); } float run1(float e) { return 5.2 * (1. - exp(-1.7 * e)) + 2.1 * e; }
vec4 noise3(vec3 p) { return textureLod(grain3, p + uSeed1, 0.); } const mat3 ASKEW = mat3(.36, -.80, .48, .48, .60, .64, -.80, 0., .60); vec3 bq; float bg;
vec3 tongue(vec3 q) { vec4 a = noise3(q * .081); vec3 warp = a.rgb - .5; bq = q * .187 + warp * .21; vec4 b = noise3(bq), c = noise3(q * .435 + .17 * (b.rga - .5) + warp * .21), e = noise3(q * 1.03 + .3 * (c.gbr - .5)); bg = b.g; return vec3(.45 * a.r + .33 * b.r + .22 * c.r + .17 * (e.r - .5), .52 * a.g + .30 * b.g + .18 * c.b, c.a); }
/** Wet: black mud below, steam above, cold light on its shoulders, fire on its belly. */
vec3 reek(vec3 n, float under, float mud) { float sun = sat(.42 + 2.4 * (bg - noise3(bq + vec3(-.035, .050, -.022)).g)), roll = smoothstep(.28, .74, n.y); vec3 pale = mix(vec3(.125, .140, .158), vec3(.022, .017, .015), mud); return mix(vec3(.0050, .0050, .0060), pale * (.12 + 1.2 * roll), sun * (.2 + .8 * sun)) + vec3(.50, .060, .005) * under * (1. - .85 * sun) * (.05 + .95 * roll * roll); }
int gN = 0; int gOf[4];
float body(vec3 p, out vec3 rgb) {
  float dC = 1e3, H = 1., v = 0., e0 = 0., lim = 1e3, s1 = 0., ec = 0.; vec3 r1 = vec3(0.), A = vec3(0., 1., 0.); int who = 0;
  for (int n0 = 0; n0 < gN; n0++) { int i = gOf[n0]; vec4 J = uJet[i], W = uWayUp[i]; float e = uAge - W.w, lf = life(e, i), ph = run1(e) * .85, h = J.w * rise(e, i) * (1. - .30 * smoothstep(.3, 1., lf)) + .2; vec3 o = p - J.xyz; float s = dot(o, W.xyz); vec3 r = o - W.xyz * s; float u = sat(s / h), w = (i == 0 ? .30 + .085 * J.w : .36 + .062 * J.w) * (.50 + 1.15 * u + .55 * smoothstep(.10, 0., u)) * (1. + .26 * sin(s * .95 - ph + float(i) * 2.1) * u + .13 * sin(s * 2.3 - ph * 1.6 + float(i))); r += vec3(sin(s * .55 + float(i) * 1.7 - ph * .3), 0., cos(s * .47 + float(i) * 2.9)) * (.03 + .05 * fract(float(i) * .37)) * J.w * u * u; float d = (length(vec2(length(r) / w, max(s, 0.) / h)) - 1.) * min(w, h) * .62; if (s < -.6) d = max(d, -s - .5); if (d < dC) { dC = d; H = h; v = s / h; r1 = r; e0 = lf; ec = e; A = W.xyz; who = i; s1 = s; } }
  lim = dC - .75; float man = length(p.xz - uHero1);
  if (lim > 0.) return max(.14, lim);
  float F = -1e3, heat = 0., S = -1e3; vec3 smoke = vec3(0.);
  if (dC < .8) { float k0 = float(who) * 3.7, tear = smoothstep(.22, .80, e0), cool = smoothstep(.12, .64, e0), young = exp(-ec * 7.); vec3 n = tongue(ASKEW * vec3(r1.x * 1.30 + k0, s1 * mix(.36, .62, smoothstep(.0, .9, e0)) - run1(ec), r1.z * 1.30)); // drawn out along the way it shoots
    F = -dC * 1.25 + 3.7 * (n.x - .5) * min(1., H) + .10 - 2.7 * tear * smoothstep(.36, .60, n.y + .25 * v); float h = .70 + .24 * sat(F) + 1.55 * (n.x - .5) + .34 * (n.z - .43) - .46 * sat(v - .15) - .34 * smoothstep(.46, .66, n.y) * sat(.45 + v) + .34 * young * sat(1.2 - v) - .80 * cool; heat = h;
    S = 1.15 * sat(v * 1.6 - .10) + .95 * cool - dC * .8 + 2.5 * (n.y - .56) - .60 - .42 * sat(ec * 2.) * (1. - cool) - 2.6 * smoothstep(.34, .84, e0) - 2.4 * smoothstep(.30, .95, e0) * sat(1. - 1.25 * v); smoke = reek(n, .95 * (1. - cool) * sat(1.3 - v), sat(1.05 - 1.35 * v) * (1. - .55 * cool)); }
  { float rim = smoothstep(.12, .70, dC); F -= 2.5 * rim * rim; S -= 3.2 * rim; } // torn out before the bound of the march, never cut by it
  float keep = smoothstep(1.1, 2.6, man + max(0., p.y - 3.4) * 2.), a = smoothstep(.0, .55, F) * keep, c = .88 * smoothstep(.0, .95, S) * keep, all = a + c * (1. - a); if (all < .002) return uStep1; heat -= .17 * (1. - a); vec3 burn = fire(min(heat, 1.05)) + smoke * (1. - smoothstep(.24, .50, heat)); rgb = mix(smoke, burn, a / all); return -all;
}
void main() {
  vec3 eye = cameraPosition - mid, dir = normalize(local - eye), n1 = (-halfBox - eye) / dir, f1 = (halfBox - eye) / dir, lo = min(n1, f1), hi = max(n1, f1); float t = max(max(max(lo.x, lo.y), lo.z), 0.), end = min(min(hi.x, hi.y), hi.z), grit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(uAge * 60. + .5, 64.)), vec2(.06711056, .00583715)))); vec4 sum = vec4(0.);
  // Which columns this ray comes near, and where on its way.
  float from1 = 1e3, to1 = 0.; for (int i = 0; i < ${MANY}; i++) { vec4 J = uJet[i], W = uWayUp[i]; float e = uAge - W.w; if (J.w <= 0. || e <= 0. || gN > 3 || e > dies(i) + 1.25) continue; float h = J.w * rise(e, i) * 1.08 + .9, R = i == 0 ? .9 + .225 * J.w : .8 + .165 * J.w; vec3 o = eye + mid - J.xyz; float b = dot(dir, W.xyz), d0 = dot(dir, o), e1 = dot(W.xyz, o), q = max(1. - b * b, 1e-3), s = clamp((e1 - b * d0) / q, 0., h), t1 = s * b - d0; float c = distance(o + dir * t1, W.xyz * s); if (c > R * (.75 + .25 * s / h)) continue; gOf[gN++] = i; float half1 = R / sqrt(q) + .4; from1 = min(from1, t1 - half1); to1 = max(to1, t1 + half1); }
  if (gN == 0) discard; t = max(t, from1) + uStep1 * grit; end = min(end, to1);
  for (int i = 0; i < 28; i++) { if (t >= end || sum.a > .97) break; vec3 rgb; float s = body(eye + t * dir + mid, rgb); grit = fract(grit + .618034); if (s > 0.) { t += s * (.80 + .20 * grit); continue; } float ds = uStep1 * (.66 + .68 * grit) * (1. + .012 * float(i)); sum += vec4(rgb, 1.) * (1. - sum.a) * (1. - exp(2. * s * ds)); t += ds; }
  if (sum.a < .003) discard; gl_FragColor = sum;
}`;

/** The front of the blow: a low torn wall of hot steam that runs out over the court from the great slot, once. One thin mesh. */
export class Rolling {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; readonly u: U = { uRoll: { value: new THREE.Vector4() }, uAt1: { value: new THREE.Vector4() } };
  constructor(scene: THREE.Object3D, held: U, order: number) {
    const A = 160, B = 6, v: number[] = [], ix: number[] = []; for (let k = 0; k < 1; k++) for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { v.push(i / A, j / B, k); if (i < A && j < B) { const q = (k * (B + 1) + j) * (A + 1) + i; ix.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...PRE, uniforms: { ...held, ...this.u }, vertexShader: `uniform vec4 uRoll, uAt1; uniform sampler2D uNoise; varying vec4 vP; void main() { float a = position.x * 6.2831853, v = position.y, k = position.z; vec2 d = vec2(cos(a), sin(a)); float n1 = textureLod(uNoise, d * .13 + uAt1.w + k * .3, 0.).r, n2 = textureLod(uNoise, d * .47 + uAt1.w * 1.7, 0.).g, R = uRoll.x * (.84 + .32 * n1) - k * 2.2, H = uRoll.y * (.35 + 1.3 * smoothstep(.3, .68, n1 * .5 + n2 * .5)) * mix(1., 1.35, k); vP = vec4(a * uRoll.x * .16, v, k, 0.); float hump = sin(3.14159 * pow(v, .62)); vec3 P = uAt1.xyz + vec3(d.x, 0., d.y) * max(.3, R + .8 * hump - 6.5 * v * min(1., uRoll.x * .12)) + vec3(0., hump * H, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
      fragmentShader: `varying vec4 vP; uniform vec4 uRoll; ${LIT} void main() { behind(.4); float v = vP.y; vec2 p = vec2(vP.x * .55 + vP.z * .37, v * .55); float n1 = texture2D(uNoise, p + vec2(0., -uTime * .5)).r, n2 = texture2D(uNoise, p * 2.9 + vec2(n1 * .3, -uTime * 1.1)).g, n = n1 * .55 + n2 * .45, bank = sin(3.14159 * clamp(v, 0., 1.)), a = smoothstep(.26, .84, n - .12 * (1. - uRoll.z)) * bank * bank * uRoll.z * .62; if (a < .01) discard; float roll = smoothstep(.36, .64, n2); vec3 c = vec3(.105, .098, .100) * (.45 + .8 * roll) + vec3(.55, .080, .010) * (.55 + .45 * (1. - roll)) * uRoll.w; gl_FragColor = vec4(c * a, a * .72); }` })); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.name = "storm-rolling"; scene.add(this.mesh);
  }
  hide() { this.mesh.visible = false; }
  show(at: THREE.Vector3, e: number, seed: number) { const life = 1.0; if (e <= 0 || e >= life) return; this.mesh.visible = true; const u = e / life; (this.u.uRoll!.value as THREE.Vector4).set(2 + 27 * (1 - Math.exp(-e * 3.2)), 3.0 * Math.min(1, e / .10) * (1 - .45 * u), 1 - Math.max(0, (u - .35) / .65) ** 1.3, Math.exp(-e * 2.6)); (this.u.uAt1!.value as THREE.Vector4).set(at.x, .05, at.z, seed); }
}
