import { backstage } from "../../../backstage";
/** The cracks of the wearing bell, round 15b (Claude, 26/12/2026; docs/work/tasks/chuong-r15b-chan-quai.md). Nothing is drawn: they are the very seams its wall is cut along when it
 * bursts (heaven-bell-shards.ts), opened one after another. As in cast bronze a crack starts where it was struck most and runs in few long branches; others leave them and join;
 * last they reach the lip and the crown. One picture of the wall, made once, holds for each place how far the nearest seam is and which of its points that is; a small table holds
 * when each point opens. So a cast costs one table of 16 KB, whatever was struck. Bell metres. */
import * as THREE from "three";
import { TAU } from "../light-skill-kit";
import type { Side } from "./heaven-bell-forms-shape";

/** The breaks between the pieces of the wall: bearing and metres up the side of every point; pairs of neighbours on a break; the two pieces it parts, and whether either is small or carries a great character. */
export interface Seams { readonly A: Float32Array; readonly S: Float32Array; readonly pairs: readonly number[]; readonly between: readonly number[]; readonly weight: readonly number[] }

const W = 1024, H = 512, FAR = .30, TABLE = 64, NEVER = 9, rnd = (n: number) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }, turnTo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Read by the wall's shader (heaven-bell-veil.ts): x how far open 0…1, y metres to the seam, z how long ago it opened. */
export const CRACK_GLSL = /* glsl */ `
  uniform sampler2D uSeam, uWhen; uniform float uRift, uLeak;
  float seamAt(vec2 q) { return texture2D(uSeam, vec2(q.x, q.y / LONG)).r * ${FAR.toFixed(2)}; }
  vec3 riftAt(vec2 q) { ivec2 t = ivec2(fract(q.x) * ${W}., clamp(q.y / LONG, 0., .999) * ${H}.); vec4 m = texelFetch(uSeam, t, 0); int i = int(m.g * 255. + .5) + 256 * int(m.b * 255. + .5); float o = uRift - texelFetch(uWhen, ivec2(i % ${TABLE}, i / ${TABLE}), 0).r; return vec3(smoothstep(0., .16, o), seamAt(q), max(0., o)); }`;

export class Cracks {
  readonly ready: Promise<void>;
  readonly seam: THREE.DataTexture; readonly when: THREE.DataTexture; private readonly order: Float32Array<ArrayBuffer>; private readonly n: number; private readonly a: Float32Array; private readonly s: Float32Array; private readonly p: Float32Array; private readonly next: number[][] = []; private readonly cost: number[][] = [];
  /** How often each of 24 bearings of the wall as it was cast was struck. */
  private readonly struck = new Float32Array(24); private planned = false; private grown = 0;
  /** `cast`: a place on the wall (heaven-bell-veil.ts, which reads this file: it is given, not imported). */
  constructor(private readonly side: Side, seams: Seams, cast: (P: Side, a: number, s: number, h: number, out: THREE.Vector3) => THREE.Vector3) {
    const id = new Map<number, number>(), of = (v: number) => { let i = id.get(v); if (i === undefined) { i = id.size; id.set(v, i); this.next.push([]); this.cost.push([]); } return i; }, P = side; for (const v of seams.pairs) of(v);
    const n = this.n = Math.min(id.size, TABLE * TABLE - 1); this.a = new Float32Array(n); this.s = new Float32Array(n); this.p = new Float32Array(n * 3); const v3 = new THREE.Vector3(); for (const [v, i] of id) { if (i >= n) continue; this.a[i] = seams.A[v]!; this.s[i] = seams.S[v]!; cast(P, seams.A[v]!, seams.S[v]!, 0, v3).toArray(this.p, i * 3); }
    const data = new Uint8Array(W * H * 4).fill(255), near = new Float32Array(W * H).fill(9);
    this.ready = backstage.steps(this.paint(seams, of, data, near));
    const seam = this.seam = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); seam.wrapS = THREE.RepeatWrapping; seam.minFilter = seam.magFilter = THREE.LinearFilter; seam.needsUpdate = true;
    this.order = new Float32Array(TABLE * TABLE).fill(NEVER); const when = this.when = new THREE.DataTexture(this.order, TABLE, TABLE, THREE.RedFormat, THREE.FloatType); when.minFilter = when.magFilter = THREE.NearestFilter; when.needsUpdate = true;
  }
  private *paint(seams: Seams, of: (v: number) => number, data: Uint8Array, near: Float32Array) {
    const P = this.side, n = this.n;
    for (let k = 0; k < seams.pairs.length; k += 2) {
      if (k % 32 === 0) yield;
      const i = of(seams.pairs[k]!), j = of(seams.pairs[k + 1]!); if (i >= n || j >= n) continue; const long = this.far(i, j), c = long * (1 + 1.5 * rnd(seams.between[k]! * 131 + seams.between[k + 1]!)) * seams.weight[k / 2]!; this.next[i]!.push(j); this.next[j]!.push(i); this.cost[i]!.push(c); this.cost[j]!.push(c);
      // Into the picture of the wall: the distance to this piece of the seam, laid round the bearing where the picture closes.
      const s0 = this.s[i]!, s1 = this.s[j]!, R = Math.max(.12, P.R((s0 + s1) / 2)) * TAU, x0 = ((this.a[i]! / TAU) % 1 + 1) % 1 * R, dx = turnTo(this.a[j]! - this.a[i]!) / TAU * R, ds = s1 - s0, l2 = dx * dx + ds * ds || 1e-9;
      const y0 = Math.max(0, Math.floor((Math.min(s0, s1) - FAR) / P.long * H)), y1 = Math.min(H - 1, Math.ceil((Math.max(s0, s1) + FAR) / P.long * H)), u0 = Math.floor((Math.min(x0, x0 + dx) - FAR) / R * W), u1 = Math.min(u0 + W - 1, Math.ceil((Math.max(x0, x0 + dx) + FAR) / R * W));
      for (let y = y0; y <= y1; y++) for (let u = u0; u <= u1; u++) { const ax = (u + .5) / W * R - x0, as = (y + .5) / H * P.long - s0, q = Math.max(0, Math.min(1, (ax * dx + as * ds) / l2)), d = Math.hypot(ax - q * dx, as - q * ds), o = y * W + ((u % W) + W) % W; if (d >= near[o]! || d > FAR) continue; near[o] = d; const m = q < .5 ? i : j; data[o * 4] = Math.round(d / FAR * 255); data[o * 4 + 1] = m & 255; data[o * 4 + 2] = m >> 8; }
    }
    for (let o = 0; o < W * H; o++) if (near[o]! > 8) { data[o * 4 + 1] = (TABLE * TABLE - 1) & 255; data[o * 4 + 2] = (TABLE * TABLE - 1) >> 8; }
    this.seam.needsUpdate = true;
  }
  private far(i: number, j: number) { const p = this.p; return Math.hypot(p[i * 3]! - p[j * 3]!, p[i * 3 + 1]! - p[j * 3 + 1]!, p[i * 3 + 2]! - p[j * 3 + 2]!); }
  reset() { this.struck.fill(0); this.planned = false; this.grown = 0; this.order.fill(NEVER); this.when.needsUpdate = true; }
  /** A blow on the wall, at its bearing as it was cast. */
  hit(bearing: number, hard: number) { this.struck[((Math.floor(bearing / TAU * 24) % 24) + 24) % 24]! += hard; }
  /** Shortest ways along the seams from `from`: how far (cost), by which neighbour, from which start. */
  private ways(from: readonly number[]) {
    const n = this.n, d = new Float64Array(n).fill(1e9), by = new Int32Array(n).fill(-1), root = new Int32Array(n).fill(-1), heap: [number, number][] = [];
    const push = (k: number, i: number) => { let c = heap.length; heap.push([k, i]); while (c > 0) { const p = (c - 1) >> 1; if (heap[p]![0] <= heap[c]![0]) break; [heap[p], heap[c]] = [heap[c]!, heap[p]!]; c = p; } };
    const pop = () => { const top = heap[0]!, last = heap.pop()!; if (heap.length) { heap[0] = last; for (let c = 0; ;) { let m = c * 2 + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1]![0] < heap[m]![0]) m++; if (heap[c]![0] <= heap[m]![0]) break; [heap[c], heap[m]] = [heap[m]!, heap[c]!]; c = m; } } return top; };
    for (const i of from) { d[i] = 0; root[i] = i; push(0, i); }
    while (heap.length) { const [k, i] = pop(); if (k > d[i]!) continue; const next = this.next[i]!, cost = this.cost[i]!; for (let x = 0; x < next.length; x++) { const j = next[x]!, e = k + cost[x]!; if (e < d[j]!) { d[j] = e; by[j] = i; root[j] = root[i]!; push(e, j); } } }
    return { d, by, root };
  }
  /** Opens the way that ends at `tip`: from `base` where it leaves what is open to `base` + 1 at the end of the longest. */
  private open(tip: number, w: { d: Float64Array; by: Int32Array }, base: number, longest: number) { for (let i = tip; i >= 0; i = w.by[i]!) this.order[i] = Math.min(this.order[i]!, base + Math.min(.999, w.d[i]! / longest)); }
  /** Where it will crack in this cast: from the places struck most, or from the shoulder if nothing touched it. */
  private plan(seed: number) {
    this.planned = true; const { a, s, n, struck, order } = this, all = Array.from({ length: n }, (_, i) => i).filter(i => this.next[i]!.length > 0), near = (w: number, up: number) => all.reduce((b, i) => { const e = Math.hypot(turnTo(a[i]! - w) * 3, s[i]! - up) + (this.next[i]!.length > 2 ? 0 : .25); return e < b[1] ? [i, e] as [number, number] : b; }, [all[0]!, 1e9] as [number, number])[0];
    const from: number[] = [], bins = [...struck.keys()].sort((i, j) => struck[j]! - struck[i]!), used: number[] = []; for (const b of bins) if (struck[b]! > 0 && used.length < 3 && used.every(u => Math.abs(turnTo((u - b) / 24 * TAU)) > 1.3)) used.push(b);
    const top = this.side.at(4.9); for (let i = 0; i < 3; i++) { const b = used[i]; from.push(b !== undefined ? near((b + .5) / 24 * TAU, this.side.at(1.1 + 1.1 * rnd(seed + i))) : near((used[0] !== undefined ? (used[0] + .5) / 24 * TAU : TAU * rnd(seed * 3.1)) + i * TAU / 3 + .5 * (rnd(seed + i * 7) - .5), top - .9 * rnd(seed + i * 5))); }
    // First: one long branch from each and a second from two of them, on the other side of the wound.
    const w = this.ways(from), long = 4.4, tips: number[] = []; from.forEach((o, i) => { let dir: number[] | null = null; for (let b = 0; b < (i < 2 ? 2 : 1); b++) { let best = -1, bk = -1e9; for (const j of all) if (w.root[j] === o && s[j]! > .5) { const x = turnTo(a[j]! - a[o]!) * 3, y = s[j]! - s[o]!, r = Math.hypot(x, y); if (r < .8 || w.d[j]! > long * 1.7) continue; const k = r + 1.3 * Math.max(y, -.4 * y) - .25 * w.d[j]! - (dir ? 2.2 * (x * dir[0]! + y * dir[1]!) / r : 0); if (k > bk) { bk = k; best = j; } } if (best >= 0) { tips.push(best); const x = turnTo(a[best]! - a[o]!) * 3, y = s[best]! - s[o]!, r = Math.hypot(x, y); dir = [x / r, y / r]; } } });
    const far1 = Math.max(.1, ...tips.map(j => w.d[j]!)); for (const j of tips) this.open(j, w, 0, far1);
    // Then branches leave them, and where two come near each other they join.
    const grow = (many: number, apart: number, least: number, most: number, base: number, ends?: (i: number) => boolean) => { const open = all.filter(i => order[i]! < NEVER), v = this.ways(open), got: number[] = [], pool = all.filter(i => v.d[i]! > least && v.d[i]! < most && (!ends || ends(i))); while (got.length < many && pool.length) { let best = -1, bk = -1; for (const i of pool) { const k = Math.min(3, v.d[i]!, ...got.map(j => this.far(i, j))) + .4 * rnd(seed + i); if (k > bk) { bk = k; best = i; } } if (best < 0 || got.some(j => this.far(best, j) < apart)) break; got.push(best); } const meet: [number, number, number][] = []; if (!ends) for (const i of all) for (const j of this.next[i]!) if (i < j && v.root[i] !== v.root[j] && v.d[i]! > .5 && v.d[j]! > .5 && this.far(v.root[i]!, v.root[j]!) > 1.2) meet.push([v.d[i]! + v.d[j]!, i, j]); meet.sort((x, y) => x[0] - y[0]); const joined: number[] = []; for (const [, i, j] of meet) if (joined.length < 5 && joined.every(m => this.far(m, i) > 1.4)) { joined.push(i); got.push(i, j); } const far = Math.max(.1, ...got.map(j => v.d[j]!)); for (const j of got) this.open(j, v, base, far); };
    grow(12, 1.1, 1.0, 4.2, 1, i => s[i]! > 1.6 || rnd(seed + i * 3) < .25); grow(0, 1, .9, 3, 1);
    grow(10, 1.5, .2, 60, 2, i => s[i]! < .20); grow(4, 1.4, .2, 60, 2, i => s[i]! > this.side.at(5.6) && s[i]! < this.side.at(6.4));
    this.when.needsUpdate = true;
  }
  /** A place on a crack that is open now: bearing as it was cast, metres above the lip. */
  place(chance: number): [number, number] | null { const n = this.n; for (let k = 0, i = Math.floor(chance * n); k < n; k++, i = (i + 1) % n) if (this.order[i]! < this.grown - .15 && this.s[i]! > .6) return [this.a[i]!, this.side.Y(this.s[i]!)]; return null; }
  dispose() { this.seam.dispose(); this.when.dispose(); }
  /** `strain` 0…1 as the rules say; how far the cracks have run now, 0…3 (uRift). They run fast when a stage begins, then creep. */
  update(strain: number, dt: number, seed: number): number {
    if (strain >= .66 && !this.planned) this.plan(seed); if (strain < .70) return this.grown = 0;
    const goal = strain < .85 ? .70 + .42 * (strain - .70) / .15 : strain < .95 ? 1.75 + .45 * (strain - .85) / .10 : 2.80 + .35 * Math.min(1, (strain - .95) / .04); return this.grown += Math.max(0, Math.min(goal - this.grown, dt * (.25 + 3.2 * (goal - this.grown))));
  }
}
