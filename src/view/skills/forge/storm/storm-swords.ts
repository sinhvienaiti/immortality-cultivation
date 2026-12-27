// Source: captures/tu-tien/sword-storm/r6-src/storm-swords.ts sha256 9423a78d9581 (25/12/2026).
/** The rain that is swords (Claude, 25/12/2026; brief: docs/work/tasks/mua-kiem-moi-r1.md). One plan a cast: every drop has one unbroken way, on the graphics card, from the
 * same numbers for all its layers. It falls as rain, stops in the air as a bead, stretches from its point outwards, is a sword of clear water-steel, turns with the wind like a
 * vane, goes down on the slant of its own gust, stands quivering, is struck, blazes, cools orange, bends, and falls away in drops. Real swords of the library, seven models. */
import { gameImages } from "../../../game-assets";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import * as ticks from "../../../../content/data/sword-rain-clock";
import { hash, FORGE } from "../light-skill-kit";
import { prepareBlade } from "../sword-guard-v17-kit";
import type { Kit } from "../meteor/element-gather-kit";
import { blade as bladeLook, type Held, veil } from "./storm-held";
import { clear, glint, NEAR, MIDDLE, ROLE, Sheaths, skin } from "./storm-forge";
import { crown, gale, mark, rain, strip, wake } from "./storm-film";
import { POOL, type Grave } from "./storm-grave";
import { arrives, CLOSE, ENDS, halo, HEATED, HOT, KINGFALL, PLUNGE, steam, STRUCK } from "./storm-heat";

/** Seconds: the drops stop · each gust begins, and how long its front takes over the court · the thin rain comes again · the sky answers. */
export const STOP = ticks.STOP / 60, GUSTS = [ticks.GUSTS[0]/60, ticks.GUSTS[1]/60, ticks.GUSTS[2]/60] as const,
  SWEEP = ticks.SWEEP.map(t => t / 60), THIN = ticks.THIN / 60, BOLT = STRUCK, LAST = ticks.LAST / 60;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
/** Where each gust drives them, r6: the way his arm goes, never towards him: to the right and out, to the left and out, over his shoulders straight out. The rain itself still falls on its own slant. */
export const WAYS = [v3(.74, -.65, -.17), v3(-.74, -.65, -.17), v3(.05, -.42, -.905)] as const; const RAIN = v3(.62, -.64, .45), g3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
/** The first seven are those of the held picture; the grave has two more. */
const MODELS = ["c003", "c009", "c010", "c013r", "c017", "c058", "c064r", "galaxy/royal", "galaxy/holy"] as const, HUNG = 7, FORM = .36, DEEP = .30;
type U = Record<string, THREE.IUniform>;

/** What polished things see here: a dark sky, one pale tear in it far off, light from the upper left, and the bolt. */
export const STORM_ENV = /* glsl */ `
uniform float uFlash;
vec3 stormEnv(vec3 r) { float sky = smoothstep(-.35, .95, r.y), slit = exp(-pow((r.y - .34) / .17, 2.)) * smoothstep(-.3, .7, -r.z), key = .75 * smoothstep(.84, .99, dot(r, normalize(vec3(-.52, .74, .42)))); return vec3(.030, .044, .062) + vec3(.13, .19, .27) * sky + vec3(.72, .88, 1.02) * slit + vec3(1.15, 1.35, 1.55) * key + vec3(1.35, 1.30, 2.1) * uFlash * (.25 + sky); }`;
/** iH: where its middle hangs, length · iG: where its point ends in the ground, which gust · iT: lets go, strikes, begins to form, seed · iB: struck by the charge, roll, 1 sword 0 drop, size of the bead · iD: its own way, – */
const PATH = /* glsl */ `
#define STOP_AT ${STOP.toFixed(2)}
#define DEEP_AT ${DEEP.toFixed(2)}
attribute vec4 iH, iG, iT, iB, iD, iW, iO, iQ; uniform float uTime; // iO: how deep it is sunk (0 … 1), its breadth, where it broke, what it is (0 whole, 1 stump, 2 the rest, > 1 deep: gone in) · iQ: the way it stands at last, up
 uniform vec3 uWay[3]; uniform vec4 uGust; uniform sampler2D uNoise;
float mild(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); } float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
vec3 gDir, gMid; float gFall, gForm, gFly, gLand, gAll, gGo; // the way its point looks, its middle, 0…1 a sword, 0…1 of its flight, seconds since it struck, metres it flies, metres flown
void path() {
  float t = uTime, k = iG.w, s = iT.w; vec3 stray = (vec3(h1(s), h1(s + 1.3), h1(s + 2.9)) - .5) * .13; gForm = clamp((t - iT.z) / ${FORM.toFixed(2)}, 0., 1.);
  vec3 d = dot(iW.xyz, iW.xyz) > .5 ? iW.xyz : normalize(${g3(RAIN)} + stray * 2.6); d = mix(d, k < .5 ? iD.xyz : normalize(uWay[0] + stray), dot(iW.xyz, iW.xyz) > .5 ? mild((t - iT.x + .34) / .26) : mild((t - iT.z) / .36));
  if (k > .5) d = mix(d, k < 1.5 ? iD.xyz : normalize(uWay[1] + stray), mild((t - uGust.x - .24 - .07 * h1(s + 5.)) / .20)); if (k > 1.5) d = mix(d, iD.xyz, mild((t - uGust.y - .24 - .07 * h1(s + 5.)) / .20)); if (iT.z < 0.) d = iD.xyz; gDir = normalize(d);
  gFly = clamp((t - iT.x) / (iT.y - iT.x), 0., 1.); gLand = t - iT.y; vec3 rest = iG.xyz - iD.xyz * iH.w * .5; gAll = distance(rest, iH.xyz); float pull = .55 * mild((t - iT.x + .15) / .13); gGo = t < iT.x ? -pull : mix(-.55, gAll, pow(gFly, 1.45)); gMid = iH.xyz + iD.xyz * gGo;
  // Before he closes his hand it falls as rain, one drop after the other on the same way, and comes to a stop just there.
  gFall = 0.; { float left = (iD.w > .5 && iD.w < 2.5 ? min(STOP_AT, iT.z) : STOP_AT) - t; if (left > 0. && dot(iW.xyz, iW.xyz) > .5) { float back = left < .16 ? 30. * left * left / .32 : 30. * (left - .08); { float all = 15. + 15. * h1(iT.w + 6.); back = mod(back + all * .5, all) - all * .5; } gFall = min(1., left / .16); gMid = iH.xyz - iW.xyz * back; gGo = 0.; } }
  float fear = smoothstep(.22, .0, iT.x - t) * step(t, iT.x); gMid += (vec3(h1(s + floor(t * 60.)), h1(s + 7. + floor(t * 60.)), h1(s + 3. + floor(t * 60.))) - .5) * .05 * fear;
}
/** A sword that stands: it quivers; struck, it jumps, goes soft and leans over the way it already leans. up: from its point to its pommel. */
vec3 standing(vec3 up, vec3 X, vec3 Z, vec3 c, float L, float len, float q, inout vec3 N) {
  vec3 tip = iG.xyz, foot0 = tip - iD.xyz * len * iO.x; { float r = .070 * exp(-gLand * 4.6) * sin(gLand * 70.) * smoothstep(min(iO.x, .8), 1., L); up = normalize(up + Z * r + X * r * .6); } vec3 P = foot0 + up * (L - iO.x) * len + c * len;
  if (q > 0.) P.y += .16 * exp(-q * 6.) * sin(min(q * 9., 3.14159)) * h1(iT.w + 2.); return P;
}
`;
/** Struck, it tears the ground open and falls into the place it will keep. */
const LEAN = /* glsl */ `
vec3 lean(vec3 up) { float e = clamp(gLand / .24, 0., 1.), k = 1. - pow(1. - e, 2.) * cos(e * 3.6); return normalize(mix(up, iQ.xyz, k)); }`;
const SWORD = PATH + LEAN + ENDS, ENDING = HEATED;
/** How far a gust has come, 0…1, when it is over (x, z). */
export const along = (k: number, x: number, z: number) => Math.max(0, Math.min(1, k === 0 ? (x * .81 + z * .3 + 22) / 44 : k === 1 ? (-x * .81 + z * .3 + 22) / 44 : (10 - z) / 34));
type Row = readonly (readonly [number, number, number, number])[];
/** The great ones that pass close to the eye: where on the picture, how far off, which gust, when after its beginning. */
const GREAT: readonly (readonly [number, number, number, 0 | 1 | 2, number])[] = [[-.62, .30, 10.5, 0, .10], [-.12, -.48, 13.5, 0, .19], [.60, .34, 12, 0, .27], [.05, .62, 15.5, 0, .15], [.66, .26, 10.5, 1, .10], [.16, -.52, 13.5, 1, .20], [-.58, .22, 12, 1, .28], [-.08, .60, 15.5, 1, .15], [-.74, .16, 10, 2, .12], [.76, -.02, 9, 2, .18], [-.30, .45, 13, 2, .24], [.36, .34, 12, 2, .30], [.06, -.62, 15, 2, .09], [-.50, -.40, 12.5, 2, .33], [.52, .62, 14, 2, .13], [-.95, -.30, 11, 2, .26]];
export interface Fallen { x: number; z: number; land: number; gust: number; len: number; dir: THREE.Vector3; top: THREE.Vector3; seed: number; burn: number; spot: number; deep: number }
/** A sword that goes down into the earth: when, where, which way it stands, what was seen of it (m). */
export interface Down { t: number; x: number; y: number; z: number; up: THREE.Vector3; seen: number; kind: number; great: boolean }
const geoHalf = (g: THREE.BufferGeometry) => g.userData.half as number;
interface Forged { set: Rows; at: number; w: Rows; wat: number; plane: number; k: number; launch: number; len: number; hang: THREE.Vector3; s: number }
/** The six rows of numbers a set of swords is placed from. */
class Rows {
  readonly rows: THREE.InstancedBufferAttribute[]; n = 0; half = .034; broad = 1;
  constructor(readonly cap: number) { this.rows = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(() => new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); }
  on(g: THREE.InstancedBufferGeometry) { ["iH", "iG", "iT", "iB", "iD", "iW", "iO", "iQ", "iF", "iR"].forEach((n, i) => g.setAttribute(n, this.rows[i]!)); g.instanceCount = 0; return g; }
  add(v: readonly (readonly [number, number, number, number])[]) { if (this.n >= this.cap) return; this.rows[5]!.setXYZW(this.n, 0, 0, 0, 0); this.rows[6]!.setXYZW(this.n, DEEP, 1, 1, 0); this.rows[7]!.setXYZW(this.n, 0, 1, 0, 0); this.rows[8]!.setXYZW(this.n, 0, 1e6, 0, 0); this.rows[9]!.setXYZW(this.n, 0, 0, 0, 0); v.forEach((q, i) => this.rows[i]!.setXYZW(this.n, ...q)); this.n++; }
  /** Row `j` of another set once more, as it is. */
  take(from: Rows, j: number) { if (this.n >= this.cap) return -1; for (let i = 0; i < 10; i++) { const a = from.rows[i]!; this.rows[i]!.setXYZW(this.n, a.getX(j), a.getY(j), a.getZ(j), a.getW(j)); } return this.n++; }
  /** Those that went into the ground for good are not carried along. */
  prune() { let k = 0; for (let j = 0; j < this.n; j++) { if (this.rows[6]!.getX(j) > 1) continue; if (k !== j) for (const a of this.rows) a.setXYZW(k, a.getX(j), a.getY(j), a.getZ(j), a.getW(j)); k++; } this.n = k; }
  /** How piece `j` ends. */
  ends(j: number, f: readonly [number, number, number, number], q: readonly [number, number, number, number]) { if (j < 0) return; this.rows[8]!.setXYZW(j, ...f); this.rows[9]!.setXYZW(j, ...q); }
  done(...gs: THREE.InstancedBufferGeometry[]) { for (const r of this.rows) r.needsUpdate = true; for (const g of gs) g.instanceCount = this.n; }
}

export class StormSwords {
 readonly fallen: Fallen[] = []; private readonly u: U; private readonly drawn: { g: THREE.InstancedBufferGeometry; r: Rows }[] = []; private readonly gust: THREE.Mesh; private readonly wet: THREE.Mesh;
  /** Far, middle, close; the veil, the drops each blade has shed, the thin rain afterwards. `heldWater`: every sword of a plane once more, for its water, its streak, its crown and its marks. */
  private readonly heldFar = MODELS.map(() => new Rows(90)); private readonly heldMid = MODELS.map(() => new Rows(30)); private readonly mirrored = MODELS.map(() => new Rows(12)); private readonly heldBig = MODELS.map(() => new Rows(8)); private readonly heldGreat = MODELS.map(() => new Rows(6)); private readonly near: THREE.Mesh[] = []; private readonly plain: THREE.Mesh[] = []; private readonly heldWater = [new Rows(560), new Rows(200), new Rows(44)]; private readonly mist = new Rows(3200); private readonly shed = new Rows(700); private readonly thin = new Rows(620);
  /** Once more every sword that gets hot: for the hot air round it and the steam. */
  private readonly hot = new Rows(180); private readonly seen: { spot: number; set: Rows; at: number }[] = [];
  constructor(private readonly kit: Kit, private readonly held: Held, private readonly grave: Grave) {
    this.u = { uTime: kit.tone.time, uNoise: kit.tone.grain, uWay: { value: WAYS.map(w => w.clone()) }, uGust: { value: new THREE.Vector4(...GUSTS, THIN) }, uRain: { value: 0 }, uSweep: { value: new THREE.Vector4() }, uSheath: { value: this.sheaths.texture }, uGlint: { value: null } };
    const put = (g: THREE.InstancedBufferGeometry, r: Rows) => { r.on(g); this.drawn.push({ g, r }); return g; }, quad = (r: Rows) => put(this.quad(), r), h = held, own = this.u; h.add(quad(this.mist), veil(SWORD, own, h.u), 1, "held-veil"); h.add(quad(this.shed), veil(SWORD, own, h.u), 4.5, "held-shed"); [2, 4, 7].forEach((o, i) => { const w = this.heldWater[i]!; if (i) { h.add(quad(w), clear(SWORD, own, h.u, i === 1 ? 1.06 : 1), o, "held-lens-" + i); h.add(quad(w), skin(SWORD, own, h.u, i === 1 ? 1.06 : 1), o + .8, "held-skin-" + i); } h.add(quad(w), glint(SWORD, own, h.u), o + .9, "held-glint-" + i); h.add(put(strip(), w), wake(SWORD, own, h.u), o + .1, "held-wake-" + i); });
    for (const [i, w] of [this.heldWater[0]!, this.heldWater[1]!].entries()) { h.add(quad(w), mark(SWORD, own, h.u, false), .4 + i * .02, "held-mark-" + i); h.add(quad(w), mark(SWORD, own, h.u, true), .5 + i * .02, "held-glade-" + i); h.add(put(this.ring(), w), crown(SWORD, own, h.u), 4.2 + i * .02, "held-crown-" + i); }
    h.add(quad(this.hot), halo(SWORD, own, h.u), 4.35, "held-hot-halo"); h.add(quad(this.hot), steam(SWORD, own, h.u), 4.86, "held-hot-steam");
    this.wet = h.add(quad(this.thin), rain(SWORD, own, h.u), 4.6, "held-rain"); this.gust = h.add(this.whole(), gale(own, h.u), 1.5, "held-gale");
  }
  get uniforms() { return this.u; }
  private quad() { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setIndex(q.index); return g; }
  private whole() { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.getAttribute("position")); g.setAttribute("uv", q.getAttribute("uv")); g.setIndex(q.index); g.instanceCount = 1; return g; }
  private ring() { const A = 40, R = 5, v: number[] = [], ix: number[] = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { v.push(i / A, j / R, 0); if (i < A && j < R) { const q = j * (A + 1) + i; ix.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1); } } const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); return g; }

  async load(upload?: (t: THREE.Texture) => void) {
    this.u.uGlint!.value = await gameImages.loadAsync(FORGE + "vfx/storm/glint.png"); upload?.(this.u.uGlint!.value);
    // paint reads the embedded bitmap on CPU. A compressed KTX2 sidecar has no CanvasImageSource.
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); await Promise.all(MODELS.map(async (name, i) => {
      const { scene } = await loader.loadAsync(FORGE + "swords/" + name + ".glb"); scene.updateMatrixWorld(true); const src = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, blade = prepareBlade(src, 1), { full, lite } = paint(blade.geometry, src.geometry.index, blade.guard, blade.profile, src.material.map!);
      const of = (g: THREE.BufferGeometry) => { const x = new THREE.InstancedBufferGeometry(); x.setIndex(g.index); for (const n of ["position", "normal", "aBlade", "aTint"]) x.setAttribute(n, g.getAttribute(n)); return x; };
      const fine = keen(full, blade.guard), plain = keen(lite, blade.guard); const slim = Math.max(1, .0335 / (geoHalf(fine))); this.sheaths.bake(fine, i, slim); for (const [rows, geo, order] of [[this.heldFar, plain, 2.4], [this.heldMid, fine, 4.4], [this.heldBig, fine, 7.4], [this.heldGreat, fine, 4.41]] as const) { const r = rows[i]!, hg = r.on(of(geo)), mid = rows === this.heldMid; r.half = geo.userData.half as number; r.broad = order < 3 ? 1.75 : order < 5 ? 1.15 : 1; this.drawn.push({ g: hg, r }); const look = bladeLook(SWORD, this.u, this.held.u, order < 3 ? 1.75 : order < 5 ? 1.15 : 1, "", ENDING, order < 3 ? Math.min(1.35, slim) : slim), x = this.held.add(hg, look, order, "held-blade-" + i); if (mid) { const lg = r.on(of(plain)); this.drawn.push({ g: lg, r }); this.near.push(x); this.plain.push(this.held.add(lg, look, order, "held-blade-plain-" + i)); } }
      const r = this.mirrored[i]!, mg = r.on(of(plain)); this.drawn.push({ g: mg, r }); this.held.add(mg, bladeLook(SWORD, this.u, { ...this.held.u, uPool: this.grave.u.uPool! }, 1.2, POOL, ENDING), 1.15, "held-mirror-" + i);
    }));
  }

  // Precompute only camera-independent terms at this aspect. Keep doubles,
  // candidate order and all tests against the live hero projection.
  private readonly candidates = new Map<number, { aspect: number; data: Float64Array }>();
  prepareRain(aspect: number) {
    for (const seed of [38, 39]) this.rain(seed, aspect);
  }
  private rain(seed: number, aspect: number) {
    const cached = this.candidates.get(seed);
    if (cached?.aspect === aspect) return cached.data;
    const rnd = (i: number) => hash(seed * 2.17 + i * 1.31 + 500);
    const data = cached?.data ?? new Float64Array(14000 * 6);
    for (let i = 0, j = 0; i < 14000; i++) {
      const x = (rnd(i * 1.1) - .5) * 2.1 * aspect, y = -1.05 + 2.1 * rnd(i * 1.7 + 9);
      const d = Math.hypot(x - .42, y - 1.02);
      data[j++] = x;
      data[j++] = y;
      data[j++] = (.082 + .142 * d ** 1.40) * (.66 + .95 * rnd(i * 4.9) ** 2.2);
      data[j++] = .15 + .05 * d;
      data[j++] = rnd(i * 6.7 + 5);
      data[j++] = rnd(i * 2.3 + 4);
    }
    // The lab may use arbitrary seeds. Never retain a table per preview.
    if (seed === 38 || seed === 39) this.candidates.set(seed, { aspect, data });
    return data;
  }
  /** Where everything hangs and falls this time. `middle`: where the tallest stands; `hero`: a ring round him stays free. */
  plan(camera: THREE.PerspectiveCamera, middle: THREE.Vector3, hero: THREE.Vector3, seed: number, few: boolean) {
    for (const r of [...this.heldFar, ...this.heldMid, ...this.heldBig, ...this.heldGreat, ...this.mirrored, ...this.heldWater, this.mist, this.shed, this.thin, this.hot]) r.n = 0; this.seen.length = 0; this.bare = false; this.fallen.length = this.slots.length = 0; const q = new THREE.Vector3(), eye = camera.position, look = camera.getWorldDirection(new THREE.Vector3()), d = new THREE.Vector3(), rnd = (i: number) => hash(seed * 1.37 + i);
    const at = (x: number, y: number, deep: number) => { q.set(x, y, .5).unproject(camera).sub(eye).normalize(); return new THREE.Vector3().copy(eye).addScaledVector(q, deep / q.dot(look)); };
    const put = (set: Rows[], row: Row, s: number, all: number = HUNG, model?: number) => { let i = model ?? Math.floor(rnd(s * 7) * all); for (let j = 0; j < all && set[i]!.n >= set[i]!.cap; j++) i = (i + 1) % all; const at2 = set[i]!.n; set[i]!.add(row); return { set: set[i]!, at: at2 }; };
    let serial = 0; const stray = (k: number, i: number, by = .075) => d.copy(WAYS[k]!).add(q.set(rnd(i * 3.1) - .5, rnd(i * 5.3) - .5, rnd(i * 7.7) - .5).multiplyScalar(by)).normalize(), ground = new THREE.Vector3(), hang = new THREE.Vector3();
    const which = Math.abs(Math.round(seed)) % this.grave.layouts.length, spots = this.grave.layouts[which]!.spots, land: number[] = spots.map(() => 1e6), from: ({ row: Row; k: number; way: THREE.Vector3; len: number; deep: number; s: number } | null)[] = spots.map(() => null), foot = new THREE.Vector3();
    // The camera can change which bead reaches a grave. It cannot change
    // the spot, wave or impact tick. Fragments (kind 2) follow their stump.
    const table = ticks.FALLEN[which]!;
    const { indices } = this.grave.layouts[which]!;
    const rows = indices.map(i => table[i]!);
    /** Where sword `i` of the grave goes in, on the way `way`; `len` its whole length. */
    const strike = (i: number, k: number, len: number, deep: number, way: THREE.Vector3, hang: THREE.Vector3, go: number, at1: number, s: number, more: { form: number; turn: number; tall: number; way0?: THREE.Vector3; thick?: number }) => {
      const p = spots[i]!, [tick, gust, x, z] = rows[i]!;
      go += tick / 60 - at1; at1 = tick / 60; k = gust;
      foot.set(x, p.y, z); land[i] = at1; const g = foot.clone().addScaledVector(way, len * deep), w0 = more.way0, row: Row = [[hang.x, hang.y, hang.z, len], [g.x, g.y, g.z, k], [go, at1, more.form, s % 97], [1e6, more.turn, 1, .08], [way.x, way.y, way.z, 0], w0 ? [w0.x, w0.y, w0.z, more.thick ?? 1] : [0, 0, 0, more.tall], [deep, p.wide, p.cut, p.kind], [p.up.x, p.up.y, p.up.z, 0]]; from[i] = { row, k, way: way.clone(), len, deep, s }; return row; };
    // A few great ones in every gust pass close to the eye and are gone.
    const flybys = ticks.GREAT.flat();
    GREAT.forEach(([x, y, deep, k], i) => { const way = stray(k, 700 + i, .06).clone(), c = at(x, y, deep), len = 2.9, T = 1.15, s = 40 + i * 1.37 + (seed % 7); hang.copy(c).addScaledVector(way, -22); const ground2 = c.clone().addScaledVector(way, 26 + len * .5), cross = flybys[i]! / 60 - .584 * T, row: Row = [[hang.x, hang.y, hang.z, len], [ground2.x, ground2.y, ground2.z, k], [cross, cross + T, -9, s], [1e6, (rnd(i * 3.7) - .5) * .7, 2, .08], [way.x, way.y, way.z, 0], [0, 0, 0, 1]]; put(this.heldBig, row, i * 1.9 + 3); this.heldWater[2]!.add(row); });
    const forged: Forged[] = []; const hung: { s: number; k: number; hang: THREE.Vector3; way: THREE.Vector3; turn: number; len: number; form: number; plane: 0 | 1 | 2; thick: number; launch: number; gx: number; gz: number; S0: number }[] = [];
    serial = few ? 181 : 346; // the numbers the approved stills were laid out with
    this.picture(camera, hero, seed, few, (hang, way, turn, len, form, plane, thick) => {
      const s = ++serial * .731 + seed * .1, k = serial % 3, w = stray(k, serial + 900).clone(); ground.copy(hang).addScaledVector(w, hang.y / -w.y); let gx = ground.x, gz = ground.z; const S0 = hang.distanceTo(ground), launch = GUSTS[k]! + SWEEP[k]! * along(k, hang.x, hang.z) + .03 * rnd(s * 9);
      if (plane === 2) { w.set(gx, 0, gz).sub(hang).normalize(); ground.set(gx, 0, gz).addScaledVector(w, len * DEEP); const S = hang.distanceTo(ground), row: Row = [[hang.x, hang.y, hang.z, len], [ground.x, ground.y, ground.z, k], [launch, launch + Math.max(.15, Math.min(.46, S / 60)), form, s % 97], [1e6, turn, 2, .08], [w.x, w.y, w.z, 0], [way.x, way.y, way.z, thick]]; { const slot = put(this.heldBig, row, s); this.heldWater[2]!.add(row); forged.push({ ...slot, w: this.heldWater[2]!, wat: this.heldWater[2]!.n - 1, plane, k, launch, len, hang: hang.clone(), s }); } return; }
      hung.push({ s, k, hang: hang.clone(), way: way.clone(), turn, len, form, plane, thick, launch, gx, gz, S0 });
    });
    // Each of the hanging swords takes the free place of the grave that lies closest to its own way, a slight turn at most; those that find none go into the wet ground up to the pommel and are gone.
    const w = new THREE.Vector3(), pairs: { c: number; h: number; i: number }[] = []; hung.forEach((h, n) => spots.forEach((p, i) => { if (rows[i]?.[1] !== h.k || p.kind || p.great || p.late || p.seen > h.len * .86) return; const c = Math.hypot(p.x + middle.x - h.gx, p.z + middle.z - h.gz) / h.S0; if (c < .42) pairs.push({ c, h: n, i }); })); pairs.sort((a, b) => a.c - b.c); const gone = new Set<number>(); for (const { h: n, i } of pairs) { if (from[i] || gone.has(n)) continue; gone.add(n); const h = hung[n]!, p = spots[i]!, deep = 1 - p.seen / h.len; w.set(p.x + middle.x, p.y, p.z + middle.z).sub(h.hang).normalize(); const S = h.S0, row = strike(i, h.k, h.len, deep, w, h.hang, h.launch, h.launch + Math.max(.15, Math.min(.46, S / 60)), h.s, { form: h.form, turn: h.turn, tall: 1, way0: h.way, thick: h.thick }), slot = put([this.heldFar, this.heldMid][h.plane]!, row, h.s), wt = this.heldWater[h.plane]!; wt.add(row); forged.push({ ...slot, w: wt, wat: wt.n - 1, plane: h.plane, k: h.k, launch: h.launch, len: h.len, hang: h.hang, s: h.s }); this.keep(i, spots, from[i]!, middle, slot, wt); }
    hung.forEach((h, n) => { if (gone.has(n)) return; w.set(h.gx, 0, h.gz).sub(h.hang).normalize(); ground.set(h.gx, 0, h.gz).addScaledVector(w, h.len * 1.08); const row: Row = [[h.hang.x, h.hang.y, h.hang.z, h.len], [ground.x, ground.y, ground.z, h.k], [h.launch, h.launch + Math.max(.15, Math.min(.46, h.S0 / 60)), h.form, h.s % 97], [1e6, h.turn, 1, .08], [w.x, w.y, w.z, 0], [h.way.x, h.way.y, h.way.z, h.thick], [1.08, 1, 1, 0], [-w.x, -w.y, -w.z, 0]]; { const slot = put([this.heldFar, this.heldMid][h.plane]!, row, h.s), wt = this.heldWater[h.plane]!; wt.add(row); forged.push({ ...slot, w: wt, wat: wt.n - 1, plane: h.plane, k: h.k, launch: h.launch, len: h.len, hang: h.hang, s: h.s }); } });
    this.forge(camera, forged, seed);
    // The places nobody reached: their swords come in from beyond the picture on the slant of their gust.
    spots.forEach((p, i) => { if (from[i] || p.kind === 2) return; const s = p.seed + seed * .1, k = rows[i]![1], way = i === 0 ? v3(.16, -.985, .02) : stray(k, i + 300, .16).clone(), deep = p.deep, len = p.seen / (1 - deep), x = p.x + middle.x, z = p.z + middle.z; foot.set(x, p.y, z); let S = 9; for (; S < 46; S += 1.5) { hang.copy(foot).addScaledVector(way, -len * .5 - S); q.copy(hang).project(camera); if (Math.abs(q.x) > 1.16 || Math.abs(q.y) > 1.22) break; } const at1 = i === 0 ? LAST : p.late !== undefined ? p.late - .52 : GUSTS[k]! + .13 + SWEEP[k]! * along(k, x, z) + .06 * rnd(s * 9), mid = p.great || p.late !== undefined, row = strike(i, k, len, deep, way, hang, at1 - Math.max(.16, S / 62), at1, s, { form: -9, turn: p.turn ?? (rnd(s * 3) - .5) * (mid ? .5 : 2.0), tall: mid ? 1 : .55 }), slot = put(p.great ? this.heldGreat : mid ? this.heldMid : this.heldFar, row, s, MODELS.length, p.model), wt = this.heldWater[mid ? 1 : 0]!; wt.add(row); this.keep(i, spots, from[i]!, middle, slot, wt); });
    // What broke off lies beside its stump.
    spots.forEach((p, i) => { if (p.kind !== 2) return; const j = spots.findIndex(o => o.kind === 1 && o.seed === p.seed), f = from[j]; if (!f) return; const g = new THREE.Vector3(p.x + middle.x, p.y, p.z + middle.z).addScaledVector(f.way, f.len * p.cut), row = f.row.map(v => [...v]) as unknown as [number, number, number, number][]; land[i] = land[j]!; row[1] = [g.x, g.y, g.z, f.k]; row[6] = [p.cut, p.wide, p.cut, 2]; row[7] = [p.up.x, p.up.y, p.up.z, 0]; put(this.heldFar, row, f.s, MODELS.length, p.model); });
    // Restore the simulation order before using JETS and the heat wave.
    const fallen = this.fallen.slice(), slots = this.slots.slice();
    fallen.forEach((item,i) => {
      const n = indices[item.spot]!, [, , x, z] = table[n]!;
      item.x = x; item.z = z;
      this.fallen[n] = item; this.slots[n] = slots[i]!;
    });
    this.grave.plan(which, middle, camera.position, land); const pools = this.grave.u.uPool!.value as THREE.Vector4[], see = new THREE.Vector3(); spots.forEach((p, i) => { const f = from[i]; if (!f || p.kind || p.seen < .9) return; for (const u of [.25, .5, .75, .95]) { see.set(p.x + middle.x, p.y, p.z + middle.z).addScaledVector(p.up, p.seen * u); const k = camera.position.y / (camera.position.y + see.y), gx = camera.position.x + (see.x - camera.position.x) * k, gz = camera.position.z + (see.z - camera.position.z) * k; if (pools.some(o => o.z > 0 && Math.hypot(o.x - gx, o.y - gz) < o.z * 1.4)) { const slot = this.slots[this.fallen.findIndex(o => o.spot === i)]; if (slot) { const m = this.held7(slot.set); const mm = this.mirrored[m]!; this.seen.push({ spot: i, set: mm, at: mm.n }); mm.add(f.row); } break; } } });
    // The thin rain afterwards.
    for (let i = 0; i < (few ? 260 : 600); i++) { const u = rnd(i * 1.7 + 60), h = at((rnd(i * 3.7 + 62) - .5) * 2.1, (rnd(i * 5.9 + 63) - .5) * 2.1, u < .12 ? 9 + 8 * rnd(i * 2.1 + 61) : 17 + 26 * rnd(i * 2.1 + 61)); this.thin.add([[h.x, h.y, h.z, 0], [0, 0, 0, 0], [0, 0, 0, i * .617 % 97], [1e6, 0, 0, 0], [0, -1, 0, 0]]); }
    this.sync();
  }
  /** Who turns into a sword how and when. The near ones one after the other, seen whole; a score in the middle; far only a few broad enough to be read, and only as a glint out of the rain. All others are rain until just before their gust takes them. */
  private forge(camera: THREE.PerspectiveCamera, all: Forged[], seed: number) {
    const q = new THREE.Vector3(), rnd = (i: number) => hash(seed * 1.91 + i * 1.13 + 77), tan = Math.tan(camera.fov * Math.PI / 360), at = all.map(o => { const deep = q.copy(o.hang).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())); q.copy(o.hang).project(camera); return { x: q.x * camera.aspect, y: q.y, px: o.len / (deep * tan) * 540 }; }), set = (o: Forged, role: number, when: number, more: number) => { for (const [r, j] of [[o.set, o.at], [o.w, o.wat]] as const) { r.rows[4]!.setW(j, role); r.rows[2]!.setZ(j, when); r.rows[7]!.setW(j, more); } }, model = (o: Forged) => { for (const lot of [this.heldFar, this.heldMid, this.heldBig]) { const m = lot.indexOf(o.set); if (m >= 0) return m; } return 0; };
    const near = all.filter(o => o.plane === 2).sort((a, b) => a.launch - b.launch); near.forEach((o, i) => set(o, ROLE.near, Math.min(o.launch - NEAR[5] - .10, 1.14 + .15 * i + (i > 2 ? .12 : 0)), model(o)));
    const pick = (from: number[], most: number, gap: number) => { const got: number[] = []; for (const i of from) if (got.length < most && got.every(j => Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y) > gap)) got.push(i); return got; }, mixed = (plane: number) => all.map((_, i) => i).filter(i => all[i]!.plane === plane).sort((a, b) => rnd(a) - rnd(b)), seen = new Set<number>();
    pick(mixed(1), 21, .20).forEach((i, n) => { const o = all[i]!, last = Math.min(2.42, o.launch - MIDDLE[5] - .05); seen.add(i); set(o, ROLE.middle, 1.30 + (last - 1.30) * ((n * .618 + rnd(i + .5) * .2) % 1), model(o)); });
    pick(mixed(0).concat(mixed(1)).filter(i => !seen.has(i) && at[i]!.px * 1.35 * .105 > 5.4), 24, .15).forEach((i, n) => { const o = all[i]!, last = Math.min(2.86, o.launch - .12); seen.add(i); set(o, ROLE.flash, 1.74 + (last - 1.74) * ((n * .618) % 1), o.plane ? 1.2 : 1.36); });
    all.forEach((o, i) => { if (o.plane === 2 || seen.has(i)) return; set(o, ROLE.flash, o.k === 2 ? 3.08 + .16 * rnd(i + .3) : o.launch - .02 - .06 * rnd(i + .3), 1); });
  }
  /** The picture of the skill, laid out on the picture itself: the wind parts round him, so the air is empty where he stands and along his lee; on both sides of that lane banks of blades, small and close
   * together under the light, few and long towards the eye. Every way is the same slant, bent only as far as the wind bends. */
  private picture(camera: THREE.PerspectiveCamera, hero: THREE.Vector3, seed: number, few: boolean, hang: (at: THREE.Vector3, way: THREE.Vector3, turn: number, len: number, form: number, plane: 0 | 1 | 2, thick: number) => void) {
    const A = camera.aspect, tan = Math.tan(camera.fov * Math.PI / 360), e = camera.matrixWorld.elements, X = new THREE.Vector3(e[0]!, e[1]!, e[2]!), U = new THREE.Vector3(e[4]!, e[5]!, e[6]!), B = new THREE.Vector3(e[8]!, e[9]!, e[10]!), h = new THREE.Vector3(hero.x, 1, hero.z).project(camera), hx = h.x * A, hy = h.y, rnd = (i: number) => hash(seed * 2.17 + i * 1.31 + 500);
    const flow = (x: number, y: number): [number, number] => { const turn = .30 * x / A - .12 * y, c = Math.cos(turn), s = Math.sin(turn), ex = .64 * c + .768 * s, ey = -.768 * c + .64 * s, rx = x - hx, ry = y - hy, r2 = Math.max(.12, rx * rx + ry * ry), a2 = .19, d = (ex * rx + ey * ry) / r2, u = ex + a2 * (ex - 2 * d * rx) / r2, v = ey + a2 * (ey - 2 * d * ry) / r2, l = Math.hypot(u, v) || 1; return [u / l, v / l]; };
    const at = (x: number, y: number, deep: number, out = new THREE.Vector3()) => out.set(camera.position.x, camera.position.y, camera.position.z).addScaledVector(X, x * tan * deep).addScaledVector(U, y * tan * deep).addScaledVector(B, -deep), laid: { x: number; y: number; l: number; u: number; v: number }[] = [];
    const place = (x: number, y: number, l: number, plane: 0 | 1 | 2, i: number, gap: number, k = 1) => {
      const [u, v] = flow(x, y); for (const o of laid) { const dx = x - o.x, dy = y - o.y, al = Math.abs(dx * o.u + dy * o.v), ac = Math.abs(dx * -o.v + dy * o.u); if (al < .56 * (l + o.l) && ac < gap * (l + o.l)) return false; }
      const floor = camera.position.y / (B.y - U.y * y * tan), deep = Math.min((2.45 + .45 * rnd(i * 3.3)) / (l * tan), floor * .90), len = l * deep * tan, p = at(x, y, deep), toward = plane === 2 ? .30 * k : .24 * (rnd(i * 5.1) - .5), way = new THREE.Vector3().addScaledVector(X, u).addScaledVector(U, v).addScaledVector(B, toward).normalize(), from = Math.min(1, Math.hypot(x - hx, y - hy) / 1.7), form = STOP + .20 + .13 * from + .05 * rnd(i * 7.7) - (plane === 2 ? .04 : 0); laid.push({ x, y, l, u, v });
      hang(p, way, (rnd(i * 2.7) - .5) * (plane === 2 ? .5 : 1.0), len, form, plane, 1);
      // What it has shed, up the wind behind it: drops in a line, smaller and smaller.
      const n = plane === 2 ? 10 : plane === 1 ? 6 : 0; for (let j = plane === 1 ? 1 : 0; j < n; j++) { const back = len * (.62 + .10 * j * (1 + .05 * j) + .05 * rnd(i * 9.1 + j)), off = len * .030 * (rnd(i + j * 3.7) - .5), q = p.clone().addScaledVector(way, -back).addScaledVector(X, -v * off).addScaledVector(U, u * off); this.drop(this.shed, q, way, len * .0125 * (1 - j / (n + 1)) * (.55 + .9 * rnd(i * 1.9 + j * 5.3)), i + j * .37, 0); }
      return true; };
    // Close to the eye.
    for (const [i, [x, y, l, k]] of ([[-1.33, -.33, 1.20, .7], [1.31, .27, 1.02, .8], [.93, -.68, .74, .7], [-1.54, .68, .58, .6]] as const).entries()) place(x * A / 1.7778, y, l, 2, 11 + i, .0, k);
    // All the others hang between him and the light: small and close together under it, longer and fewer the nearer they come, so the banks run towards it. Empty: round him, and the lane in his lee.
    const side = (x: number, y: number) => { const rx = x - hx, ry = y - hy; return (rx * .768 + ry * .64) * (1 - .12 / Math.max(.14, rx * rx + ry * ry)); };
    const data = this.rain(seed, A), maxMid = few ? 28 : 50, maxFar = few ? 50 : 95;
    for (let j = 0, mid = 0, far = 0; j < data.length && (mid < maxMid || far < maxFar); j += 6) {
      const l = data[j + 2]!, plane = l < .165 ? 0 : 1;
      if (plane ? mid >= maxMid : far >= maxFar) continue;
      const x = data[j]!, y = data[j + 1]!, s = side(x, y);
      if (Math.abs(s) < data[j + 3]! || Math.hypot((x - hx) * .92, y - hy) < .40 + .35 * l) continue;
      if (data[j + 5]! > (s > 0 ? Math.exp(-(((s - .55) / .52) ** 4)) : Math.exp(-(((s + .74) / .60) ** 4)))) continue;
      const run = (x - hx) * .64 - (y - hy) * .768;
      const stream = .5 + .5 * Math.sin(s * 10.5 + 1.1 * Math.sin(run * 1.9 + seed) + seed);
      if (data[j + 4]! > .06 + .94 * stream ** 1.8) continue;
      if (place(x, y, l, plane, 100 + j / 6, plane ? .165 : .17)) plane ? mid++ : far++;
    }
    // The veil.
    const slant = new THREE.Vector3(), bead = new THREE.Vector3(); for (let i = 0; i < (few ? 1100 : 2900); i++) { const x = (rnd(i * 1.7 + 200) - .5) * 2.1 * A, y = (rnd(i * 2.3 + 201) - .5) * 2.1, c = rnd(i * 3.1 + 202), deep = c < .016 ? 7 + 6 * rnd(i * 4.1) : c < .30 ? 13 + 12 * rnd(i * 4.1) : 24 + 18 * rnd(i * 4.1), p = at(x, y, deep, bead); if (p.y < .4 || Math.hypot(x - hx, y - hy) < .22) continue; const [u, v] = flow(x, y); slant.copy(X).multiplyScalar(u).addScaledVector(U, v).normalize(); this.drop(this.mist, p, slant, deep * tan / 540 * (c < .016 ? 4 + 7 * rnd(i * 5.7) : c < .30 ? 1.3 + 2.4 * rnd(i * 5.7) ** 2 : .9 + .9 * rnd(i * 5.7)), i, 0); }
  }
  /** One small drop of the held picture. */
  private drop(set: Rows, p: THREE.Vector3, way: THREE.Vector3, r: number, i: number, shrink: number) { const k = [0, 0, 1, 1, 2][Math.floor(hash(i * 3.3 + 1) * 5)]!, d = WAYS[k]!, go = GUSTS[k]! - .03 + SWEEP[k]! * along(k, p.x, p.z) + .10 * hash(i * 9.7);
    // Thousands of veil drops per cast. Write the same six vectors directly into the instance rows.
    if (set.n >= set.cap) return;
    const j = set.n++, rows = set.rows;
    rows[0]!.setXYZW(j, p.x, p.y, p.z, 0);
    rows[1]!.setXYZW(j, p.x + d.x * p.y / -d.y, 0, p.z + d.z * p.y / -d.y, 0);
    rows[2]!.setXYZW(j, go, go + .55, 1e6, (i * 7.31) % 97);
    rows[3]!.setXYZW(j, 1e6, 0, 0, r);
    rows[4]!.setXYZW(j, d.x, d.y, d.z, 0);
    rows[5]!.setXYZW(j, way.x, way.y, way.z, shrink);
    rows[6]!.setXYZW(j, DEEP, 1, 1, 0);
    rows[7]!.setXYZW(j, 0, 1, 0, 0);
    rows[8]!.setXYZW(j, 0, 1e6, 0, 0);
    rows[9]!.setXYZW(j, 0, 0, 0, 0);
  }
  private held7(set: Rows) { return Math.max(0, this.heldFar.indexOf(set), this.heldMid.indexOf(set), this.heldGreat.indexOf(set)); }
  private keep(i: number, spots: readonly { x: number; y: number; z: number; up: THREE.Vector3; seen: number; seed: number; kind: number; cut: number }[], f: { row: Row; k: number; way: THREE.Vector3; len: number; deep: number; s: number }, middle: THREE.Vector3, slot: { set: Rows; at: number }, w: Rows) { const p = spots[i]!, x = p.x + middle.x, z = p.z + middle.z, high = p.kind ? (p.cut - f.deep) * f.len : p.seen; this.fallen.push({ x, z, land: f.row[2]![1], gust: f.k, len: f.len, dir: f.way, top: new THREE.Vector3(x, p.y, z).addScaledVector(p.up, high), seed: f.s, burn: 1e6, spot: i, deep: f.deep }); this.slots.push({ ...slot, w, wat: w.n - 1 }); }
  private readonly sheaths = new Sheaths();
  private readonly slots: { set: Rows; at: number; w: Rows; wat: number }[] = [];
  /** The charge reaches sword `i` of `fallen` at `t`. */
  burn(i: number, t: number) { const s = this.slots[i]!; this.fallen[i]!.burn = t; s.set.rows[3]!.setX(s.at, t); s.w.rows[3]!.setX(s.wat, t); }
  /** The end: what is hot, when it goes down and how deep. All of them at one stroke, up to the guard; the great one three frames later; an old stump goes in whole. */
  finish(): Down[] {
    const F = this.fallen, spots = this.grave.shown, out: Down[] = []; F.forEach((f, i) => {
      const slot = this.slots[i]!, p = spots[f.spot]!, len = f.len, king = i === 0, t = king ? KINGFALL : PLUNGE, row: [number, number, number, number] = p.kind === 2 ? [HOT.lies, t, 0, 0] : [king ? HOT.king : HOT.grave, t, p.kind ? p.cut - f.deep + .04 : (king ? .70 : .755) - f.deep, .30 / len]; slot.set.ends(slot.at, row, [0, 0, 0, 0]); for (const m of this.seen) if (m.spot === f.spot) { m.set.ends(m.at, row, [0, 0, 0, 0]); m.set.rows[3]!.setX(m.at, f.burn); } this.grave.breaks(f.spot, t);
      if (p.kind !== 2 && p.seen > .6) this.hot.take(slot.set, slot.at); out.push({ t, x: f.x, y: p.y, z: f.z, up: p.up, seen: p.seen, kind: p.kind, great: p.great || king });
    });
    // The other halves of the old broken ones lie there: they get hot like all steel and go under with the blow.
    for (const r of [...this.heldFar, ...this.heldMid]) for (let j = 0; j < r.n; j++) if (r.rows[6]!.getW(j) > 1.5 && r.rows[8]!.getX(j) < .5) { r.ends(j, [HOT.lies, PLUNGE, 0, 0], [0, 0, 0, 0]); r.rows[3]!.setX(j, STRUCK + arrives(Math.hypot(r.rows[1]!.getX(j) - F[0]!.x, r.rows[1]!.getZ(j) - F[0]!.z))); }
    return out;
  }
  /** Draws only what there is to see: once they stand, the middle swords are drawn from their light model (their hilts are a few dots high), and the water they came as is no longer drawn at all. */
  stage(t: number) {
    const stand = t > LAST + .30; if (stand && !this.bare) { this.bare = true; for (const r of [...this.heldFar, ...this.heldMid]) r.prune(); for (const r of this.heldBig) r.n = 0; for (const { g, r } of this.drawn) if (this.heldFar.includes(r) || this.heldMid.includes(r) || this.heldBig.includes(r)) r.done(g); } for (const m of this.near) m.visible = !stand; for (const m of this.plain) m.visible = stand; if (!this.wetOnes.length) this.held.scene.traverse(o => { if (/held-(lens|crown|veil|shed)/.test(o.name)) this.wetOnes.push(o); if (/held-hot/.test(o.name)) this.hardOnes.push(o); if (/held-(skin|wake|glint|glade|mark)/.test(o.name)) this.pastOnes.push(o); });
    for (const o of this.wetOnes) o.visible = t < LAST + .60; for (const o of this.hardOnes) o.visible = t > STRUCK && t < CLOSE + .95; for (const o of this.pastOnes) o.visible = t < STRUCK + .35;
  }
  private bare = false; private readonly wetOnes: THREE.Object3D[] = []; private readonly hardOnes: THREE.Object3D[] = []; private readonly pastOnes: THREE.Object3D[] = [];
  sync() { for (const { g, r } of this.drawn) r.done(g); }
  /** The gust that is on its way: `way` on the picture, `front` how far it has come, `k` how strong; and the thin rain. */
  show(o: { rain: number; way: readonly [number, number]; front: number; k: number }) { this.u.uRain!.value = o.rain; this.wet.visible = o.rain > .01; (this.u.uSweep!.value as THREE.Vector4).set(o.way[0], o.way[1], o.front, o.k); this.gust.visible = o.k > .01; }
}

/** The sword of the held picture: its own hilt, and below the guard a straight, slender, keen blade of the same breadth, two planes and a ridge, a little longer than the model's. Length stays 1, the point at −½. */
function keen(g: THREE.BufferGeometry, guard: number) {
  const LONG = 1.20, k = 1 / LONG, p = g.getAttribute("position"), n = g.getAttribute("normal"), b = g.getAttribute("aBlade"), t = g.getAttribute("aTint"), ix = g.index!, wide: number[] = []; for (let i = 0; i < p.count; i++) { const L = p.getY(i) + .5; if (L > guard * .45 && L < guard * .82) wide.push(Math.abs(p.getZ(i))); } wide.sort((x, y) => x - y); const half = Math.min(.040, wide[Math.floor(wide.length * .93)] ?? .03) * k, G = 1 - (1 - guard) * k;
  const P: number[] = [], N: number[] = [], B: number[] = [], T: number[] = [], I: number[] = [], to = new Map<number, number>(); for (let i = 0; i < ix.count; i += 3) { const c = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (!c.some(j => b.getX(j) > .01)) continue; for (const j of c) { let q = to.get(j); if (q === undefined) { to.set(j, q = P.length / 3); P.push(p.getX(j) * k, .5 - (.5 - p.getY(j)) * k, p.getZ(j) * k); N.push(n.getX(j), n.getY(j), n.getZ(j)); B.push(b.getX(j), 0); T.push(t.getX(j), t.getY(j), t.getZ(j)); } I.push(q); } }
  const ROWS = 30, cols = [-1, -.74, 0, .74, 1]; for (const face of [1, -1]) { const from = P.length / 3; for (let r = 0; r <= ROWS; r++) { const u = (r / ROWS) ** 1.35, L = u * (G + .01), tip = Math.min(1, L / .15), w = half * (.80 + .20 * Math.min(1, L / (G * .9))) * (1 - (1 - tip) ** 2) ** .72; for (const c of cols) { P.push(face * half * .26 * (c === 0 ? 1 : Math.abs(c) < 1 ? .42 : 0) * Math.min(1, w / half + .02), L - .5, c * w); N.push(face, 0, 0); B.push(0, c); T.push(.5, .55, .6); } } for (let r = 0; r < ROWS; r++) for (let c = 0; c < 4; c++) { const q = from + r * 5 + c; I.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } }
  const o = new THREE.BufferGeometry(); o.userData.half = half; o.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); o.setAttribute("aBlade", new THREE.Float32BufferAttribute(B, 2)); o.setAttribute("aTint", new THREE.Float32BufferAttribute(T, 3)); o.setIndex(I); console.info("[storm-swords] keen", "half", half.toFixed(4), "guard", G.toFixed(3), "tri", I.length / 3); return o;
}
/** The painted colour of a sword laid into its corners, how far each lies from the ridge towards the edge, and what is hilt; and the same sword again with a tenth of the corners. */
function paint(flat: THREE.BufferGeometry, index: THREE.BufferAttribute | null, guard: number, profile: THREE.DataTexture, map: THREE.Texture) {
  const S = 256, c = document.createElement("canvas"); c.width = c.height = S; const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(map.image as CanvasImageSource, 0, 0, S, S); const px = ctx.getImageData(0, 0, S, S).data, lin = (v: number) => (v / 255) ** 2.2, rows = profile.image.data as unknown as Uint16Array, clamp = (x: number) => Math.max(0, Math.min(1, x));
  const fp = flat.getAttribute("position"), fn = flat.getAttribute("normal"), fu = flat.getAttribute("uv"); let n = fp.count; const id = index ? index.array : Array.from({ length: n }, (_, i) => i); if (index) { n = 0; for (let i = 0; i < index.count; i++) n = Math.max(n, index.getX(i) + 1); }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), B = new Float32Array(n * 2), T = new Float32Array(n * 3); for (let i = 0; i < id.length; i++) { const j = id[i]!; P.set([fp.getX(i), fp.getY(i), fp.getZ(i)], j * 3); N.set([fn.getX(i), fn.getY(i), fn.getZ(i)], j * 3); const x = Math.min(S - 1, Math.max(0, Math.floor((((fu.getX(i) % 1) + 1) % 1) * S))), y = Math.min(S - 1, Math.max(0, Math.floor((((fu.getY(i) % 1) + 1) % 1) * S))), o = (y * S + x) * 4; T.set([lin(px[o]!), lin(px[o + 1]!), lin(px[o + 2]!)], j * 3); }
  const kind = (x: number, y: number, z: number): [number, number] => { const L = y + .5, half = THREE.DataUtils.fromHalfFloat(rows[Math.max(0, Math.min(rows.length - 1, Math.floor(L * rows.length)))]!); void x; return [clamp((L - guard + .035) / .03), clamp(Math.abs(z) / Math.max(.004, half))]; };
  for (let j = 0; j < n; j++) B.set(kind(P[j * 3]!, P[j * 3 + 1]!, P[j * 3 + 2]!), j * 2); const make = (p: Float32Array, nn: Float32Array, b: Float32Array, t: Float32Array, ix: number[] | ArrayLike<number>) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nn, 3)); g.setAttribute("aBlade", new THREE.BufferAttribute(b, 2)); g.setAttribute("aTint", new THREE.BufferAttribute(t, 3)); g.setIndex(Array.from(ix)); return g; };
  const cell = new Map<string, number>(), to = new Int32Array(n), sum: number[][] = [], many: number[] = []; for (let j = 0; j < n; j++) { const y = P[j * 3 + 1]!, hilt = y + .5 > guard - .04, key = [Math.round(P[j * 3]! / (hilt ? .016 : .011)), Math.round(y / (hilt ? .016 : .034)), Math.round(P[j * 3 + 2]! / (hilt ? .015 : .0095))].join(); let i = cell.get(key); if (i === undefined) { cell.set(key, i = many.length); many.push(0); sum.push(new Array<number>(9).fill(0)); } to[j] = i; many[i]!++; for (let k = 0; k < 3; k++) { sum[i]![k]! += P[j * 3 + k]!; sum[i]![3 + k]! += N[j * 3 + k]!; sum[i]![6 + k]! += T[j * 3 + k]!; } }
  const m = many.length, p2 = new Float32Array(m * 3), n2 = new Float32Array(m * 3), b2 = new Float32Array(m * 2), t2 = new Float32Array(m * 3), out: number[] = []; for (let i = 0; i < m; i++) { const s = sum[i]!, w = 1 / many[i]!; p2.set([s[0]! * w, s[1]! * w, s[2]! * w], i * 3); const l = Math.hypot(s[3]!, s[4]!, s[5]!) || 1; n2.set([s[3]! / l, s[4]! / l, s[5]! / l], i * 3); t2.set([s[6]! * w, s[7]! * w, s[8]! * w], i * 3); b2.set(kind(p2[i * 3]!, p2[i * 3 + 1]!, p2[i * 3 + 2]!), i * 2); }
  const seen = new Set<string>(); for (let i = 0; i < id.length; i += 3) { const a = to[id[i]!]!, b = to[id[i + 1]!]!, d = to[id[i + 2]!]!; if (a === b || b === d || a === d) continue; const key = [a, b, d].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); out.push(a, b, d); } flat.dispose();
  console.info("[storm-swords] light sword", out.length / 3, "triangles"); return { full: make(P, N, B, T, id), lite: make(p2, n2, b2, t2, out) };
}
