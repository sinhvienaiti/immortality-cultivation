// Source: captures/tu-tien/one-thought/r5-src/one-thought-plan.ts sha256 792e11f687d9 (25/12/2026, adapted to the game stage).
/** Nhat Niem ("one thought", 25/12/2026): the clock, the eight cuts and the pieces of the world. Cuts are straight lines in the picture of the play camera (1920 x 1080); the same lines carry the slashes of
 * light, the hair-lines of the standstill, the edges along which the world slides apart and the clefts in the court. World metres, ticks of a sixtieth. */
import * as THREE from "three";
import { clamp, hash } from "../light-skill-kit";

import { DRAW, HOME, OPEN, BACK, GO, HIT, BURST, EDGE, UP_FROM, MEND, END, CUTS as strokes, MARK as mark } from "../../../../content/data/one-thought-clock";
export { DRAW, HOME, OPEN, BACK, GO, HIT, BURST, EDGE, UP_FROM, MEND, END };
export const RING = UP_FROM - 12, GONE = UP_FROM + 3;
/** r3 (owner 25/12, 15:38: hold the climax): the burst has grown at GREW; then the pieces of the world hang and turn round the blade till it goes; from FALL on they come down. */
export const GREW = BURST + 34, FALL = UP_FROM + 1;
/** r3 (15:42: the hero wields the sword): every blow swings round this place over his shoulder, as if an unseen giant arm held the hilt (Hoa Tu Quyet r5, approved). */
export const PIVOT = new THREE.Vector3(0, 5.6, 5.2);
/** The clock of the light after the burst: it runs, stands nearly still while the climax is held, runs on. */
export const slow = (o: number, from = 13, till = UP_FROM - BURST, rate = 0.07) => (o < from ? o : o < till ? from + (o - from) * rate : from + (till - from) * rate + (o - till) * 0.55);
export const EYE = { y: 43.8316, z: 26.5016, sin: 0.819152, cos: 0.573576, fx: 2.256064, fy: 4.010781 };
export type P2 = readonly [number, number];
/** The place `h` metres over the court seen at (px, py), and back. */
export const fromPicture = (px: number, py: number, h: number, out = new THREE.Vector3()) => { const x = (px / 960 - 1) / EYE.fx, y = (1 - py / 540) / EYE.fy, dy = -EYE.sin + y * EYE.cos, dz = -EYE.cos - y * EYE.sin, t = (h - EYE.y) / dy; return out.set(x * t, h, EYE.z + dz * t); };
export const inPicture = (p: THREE.Vector3): [number, number] => { const y = p.y - EYE.y, z = p.z - EYE.z, far = -y * EYE.sin - z * EYE.cos, up = y * EYE.cos - z * EYE.sin; return [960 * (1 + (EYE.fx * p.x) / far), 540 * (1 - (EYE.fy * up) / far)]; };
/** The thrust: a sword of LONG metres comes down the line MARK + WAY · s. It hangs with its point at HUNG, rears to REARED, and goes in as far as SUNKEN. */
export const LONG = 17.5, HUNG = -5.4, REARED = -5.4, SUNKEN = 4.6, REACH = 5.4, AIM: P2 = [1035, 412], MARK = new THREE.Vector3(mark.x, 0, mark.z), /** From over his right shoulder. */ WAY = MARK.clone().sub(new THREE.Vector3(3.9, 6.4, 11)).normalize();
export const thrustAt = (f: number) => f < BACK ? HUNG - 0.35 * clamp((f - HOME - 14) / (BACK - HOME - 14)) : f < GO ? HUNG - 0.35 + (REARED - HUNG + 0.35) * (1 - (1 - clamp((f - BACK) / 5)) ** 2) : f < HIT ? REARED + (SUNKEN - REARED) * ((f - GO) / (HIT - GO)) ** 1.9 : SUNKEN;
/** The same in the camera's own frame, `d` metres deep. */
export const inEye = (px: number, py: number, d: number, out = new THREE.Vector3()) => out.set(((px / 960 - 1) / EYE.fx) * d, ((1 - py / 540) / EYE.fy) * d, -d);
/** World up in the camera's frame; the height of a point of that frame over the court. */
export const UPWARD = new THREE.Vector3(0, EYE.cos, EYE.sin);
export const heightOf = (p: THREE.Vector3) => EYE.y + p.y * EYE.cos + p.z * EYE.sin;

/** at, takes: when it is cut, in ticks. wide: the body of the slash (m). high: how far over the court it passes at its two ends. slide: how far the two sides part along it (m). */
export interface Cut { a: P2; b: P2; at: number; takes: number; wide: number; high: number; low: number; slide: number; force: number; side: 1 | -1 }
const layout: Omit<Cut, "at" | "takes">[] = [
  { a: [-90, 918], b: [1740, 102], wide: 4.6, high: 7, low: 1.2, slide: 1.5, force: 1.0, side: 1 },
  { a: [2010, 718], b: [150, 50], wide: 3.6, high: 8, low: 1.0, slide: 1.1, force: 0.8, side: 1 },
  { a: [1228, 1140], b: [1425, -60], wide: 2.8, high: 6, low: 0.6, slide: 0.9, force: 0.6, side: -1 },
  { a: [30, 322], b: [930, 566], wide: 1.9, high: 3, low: 0.5, slide: 0.6, force: 0.35, side: 1 },
  { a: [1130, 602], b: [1990, 330], wide: 1.9, high: 3, low: 0.5, slide: 0.6, force: 0.35, side: 1 },
  { a: [452, -60], b: [706, 1140], wide: 3.0, high: 6, low: 0.6, slide: 0.9, force: 0.6, side: -1 },
  { a: [2000, 985], b: [1010, 560], wide: 2.6, high: 4, low: 0.6, slide: 0.7, force: 0.5, side: 1 },
  { a: [-110, 640], b: [2030, 236], wide: 5.6, high: 9, low: 1.4, slide: 1.5, force: 1.3, side: -1 },
];
// Keep the extra reach outside the picture, but anchor both ends to the
// projected first and last samples from the simulation.
export const CUTS: readonly Cut[] = layout.map((style, i) => {
  const { at, takes, points } = strokes[i]!;
  const project = ([x,z]: readonly number[]) => inPicture(new THREE.Vector3(x, 0, z));
  const a = project(points[0]!), b = project(points.at(-1)!);
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const extend = ([x,y]: P2): P2 => {
    const k = ((x-a[0])*dx + (y-a[1])*dy) / (dx*dx + dy*dy);
    return [a[0]+k*dx, a[1]+k*dy];
  };
  return { ...style, at, takes, a: extend(style.a), b: extend(style.b) };
});
/** Where along cut `i` (0…1) a place of the picture lies, and how far beside it (px). */
export const besideCut = (i: number, px: number, py: number): [k: number, off: number] => { const { a, b } = CUTS[i]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [((px - a[0]) * dx + (py - a[1]) * dy) / l / l, ((px - a[0]) * dy - (py - a[1]) * dx) / l]; };
/** Where along cut `i` it comes nearest to the mark, on the stone. */
export const nearOf = (i: number) => { const a = fromPicture(...CUTS[i]!.a, 0), b = fromPicture(...CUTS[i]!.b, 0).sub(a); return Math.min(0.96, Math.max(0.04, MARK.clone().sub(a).dot(b) / b.lengthSq())); };
/** Point of the edge of the slash, `k` 0…1: always on the line of the picture, out of the air at both ends and low in the middle. */
export const edgeOf = (i: number, k: number, out: THREE.Vector3) => { const c = CUTS[i]!, e = Math.abs(2 * k - 1); return fromPicture(c.a[0] + (c.b[0] - c.a[0]) * k, c.a[1] + (c.b[1] - c.a[1]) * k, c.low + (c.high - c.low) * e ** 2.4, out); };
/** The plane of the blow: from the edge back into its body, square to its way, half up and half to the eye's side. */
const A = new THREE.Vector3(), B = new THREE.Vector3();
export const frameOf = (i: number, k: number, way: THREE.Vector3, inward: THREE.Vector3) => { edgeOf(i, k + 0.004, A); edgeOf(i, k - 0.004, B); way.subVectors(A, B).normalize(); /* r3: its body lies towards him who swings it */ edgeOf(i, k, B); inward.subVectors(PIVOT, B).normalize(); inward.y += 0.4; return inward.addScaledVector(way, -inward.dot(way)).normalize(); };
export const longOf = (i: number) => edgeOf(i, 0, A).distanceTo(edgeOf(i, 1, B));
/** How far (0…1) the edge has come at tick `f`: it bites, runs, and runs out. */
export const cutAt = (i: number, f: number) => { const c = CUTS[i]!, x = clamp((f - c.at) / c.takes); return x * x * (3 - 2 * x) * 0.55 + x * 0.45; };

const area = (p: P2[]) => { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]!; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s) / 2; };
const mid = (p: P2[]): P2 => [p.reduce((s, a) => s + a[0], 0) / p.length, p.reduce((s, a) => s + a[1], 0) / p.length];
/** Splits a polygon along the line through q with normal n. `open` tells of each side whether it is one of the cuts. */
interface Poly { p: P2[]; open: boolean[] }
function split(c: Poly, q: P2, n: P2, open: boolean): [Poly, Poly] | null {
  const s = c.p.map((a) => (a[0] - q[0]) * n[0] + (a[1] - q[1]) * n[1]), out: [Poly, Poly] = [{ p: [], open: [] }, { p: [], open: [] }];
  c.p.forEach((a, i) => { const j = (i + 1) % c.p.length, b = c.p[j]!, sa = s[i]!, sb = s[j]!, o = out[sa >= 0 ? 0 : 1], r = out[sa >= 0 ? 1 : 0]; o.p.push(a); o.open.push(c.open[i]!);
    if (sa >= 0 !== sb >= 0) { const k = sa / (sa - sb), m: P2 = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; o.open.push(open); o.p.push(m); r.p.push(m); r.open.push(c.open[i]!); } });
  return out[0].p.length > 2 && out[1].p.length > 2 ? out : null;
}
export interface Shard { p: P2[]; open: boolean[]; c: P2; cell: number; size: number }
export interface Cell { c: P2; shift: P2; lift: number; hero: boolean; turn: P2 }
/** The great pieces: every cut parts the pieces it goes through; each piece is moved along every cut that made it. Then each is broken into heavy shards. */
export function pieces(hero: P2): { cells: Cell[]; shards: Shard[] } {
  let cells: { poly: Poly; x: number; y: number }[] = [{ poly: { p: [[-240, -180], [2160, -180], [2160, 1260], [-240, 1260]], open: [false, false, false, false] }, x: 0, y: 0 }];
  CUTS.forEach((c, i) => {
    const l = Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]), d: P2 = [(c.b[0] - c.a[0]) / l, (c.b[1] - c.a[1]) / l], n: P2 = [d[1], -d[0]];
    cells = cells.flatMap((e) => {
      const two = split(e.poly, c.a, n, true); if (!two) return [e];
      const on = two[0].p.filter((v) => Math.abs((v[0] - c.a[0]) * n[0] + (v[1] - c.a[1]) * n[1]) < 0.01).map((v) => ((v[0] - c.a[0]) * d[0] + (v[1] - c.a[1]) * d[1]) / l).sort((x, y) => x - y), lo = on[0]!, hi = on[on.length - 1]!, share = (Math.min(1, hi) - Math.max(0, lo)) / (hi - lo);
      if (share < 0.6 || Math.min(area(two[0].p), area(two[1].p)) < 7000) return [e];
      return two.map((poly, s) => { const k = s ? -1 : 1, m = k * c.slide * 27; return { poly, x: e.x + d[0] * m + n[0] * k * 6, y: e.y + d[1] * m + n[1] * k * 6 }; });
    });
  });
  const shards: Shard[] = [], out: Cell[] = [], has = (p: P2[], q: P2) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i]!, b = p[(i + 1) % p.length]!; s += Math.sign((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])); } return Math.abs(s) === p.length; };
  cells.forEach((e, n) => {
    const own = has(e.poly.p, hero); out.push({ c: mid(e.poly.p), shift: own ? [0, 0] : [e.x, e.y], lift: own ? 0 : 0.3 + 2.6 * hash(n * 3.7 + 1), hero: own, turn: own ? [0, 0] : [hash(n * 5.1) - 0.5, hash(n * 2.3 + 9) - 0.5] });
    const parts: Poly[] = [e.poly]; let g = n * 17.3;
    for (let k = 0; k < parts.length && !own; k++) { const p = parts[k]!, a = area(p.p); g += 1.37; if (a < 21000 + 52000 * hash(g) ** 1.6) continue;
      const c = mid(p.p); let best: P2 = [1, 0], far = 0; p.p.forEach((v) => { for (const w of p.p) { const m = Math.hypot(v[0] - w[0], v[1] - w[1]); if (m > far) { far = m; best = [(v[0] - w[0]) / m, (v[1] - w[1]) / m]; } } });
      const w = 1.3 * (hash(g + 0.4) - 0.5), t: P2 = [best[0] * Math.cos(w) - best[1] * Math.sin(w), best[0] * Math.sin(w) + best[1] * Math.cos(w)], q: P2 = [c[0] + best[0] * far * 0.22 * (hash(g + 0.7) - 0.5), c[1] + best[1] * far * 0.22 * (hash(g + 0.7) - 0.5)], two = split(p, q, t, false); if (two) { parts.splice(k, 1, ...two); k--; } }
    if (!own) for (const p of parts) shards.push({ p: p.p, open: p.open, c: mid(p.p), cell: n, size: Math.sqrt(area(p.p)) }); else shards.push({ p: e.poly.p, open: e.poly.open.map(() => false), c: mid(e.poly.p), cell: n, size: 0 });
  });
  return { cells: out, shards };
}
