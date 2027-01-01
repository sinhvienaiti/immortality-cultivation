import { finish } from "./finish";
// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-form.ts sha256 4f6cd7095c22 @24/12/2026
/** The dragon's form, second round (Claude, 23/12/2026). Still one mesh from the nose to the tail in the space of its own spine (across, up,
 * metres behind the nose), no model file. New here: a skull with brow, sockets, cheekbones, nostrils and lips that change with its mood; a real
 * eye under lids; teeth, tongue, jaw plates; antlers of bone; legs with a shoulder, a knee, a paw and claws that swing from the shoulder. */
import * as THREE from "three";

const TAU = Math.PI * 2;
export type P3 = readonly [number, number, number]; // across, up, behind the nose
/** The clay is shaped at this length; the head is then enlarged round its own nose. */
const BASE = 34.8, NECK = 4.7, HEAD = 1.3;
export const LONG = BASE + NECK * (HEAD - 1), SKULL = NECK * HEAD;
/** The hinge of the lower jaw, up and behind the nose, in finished metres. */
export const HINGE: readonly [number, number] = [-.10 * HEAD, 3.15 * HEAD];
/** What a vertex is made of. */
export const SKIN = 0, HAIR = 1, BONE = 2, EYE = 3, JAW = 4, PLATE = 5, WISP = 6, TOOTH = 7, TONGUE = 8, GILT = 9, EMBER = 10, MANE = 11;
/** Whose colours a vertex wears: the body's, or those of a part (coiling-dragon-palette.ts). */
export const BODY = 0, OF_MANE = 1, OF_HORN = 2, OF_FACE = 3, OF_LEG = 4, OF_CLAW = 5;

const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k, sat = (x: number) => Math.max(0, Math.min(1, x)), soft = (x: number) => { x = sat(x); return x * x * (3 - 2 * x); };
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Smooth reading of a table of rows [s, …values]. */
const table = (rows: readonly (readonly number[])[]) => (s: number, c: number) => {
  let i = 0; while (i < rows.length - 2 && s > rows[i + 1]![0]!) i++;
  const a = rows[Math.max(0, i - 1)]!, b = rows[i]!, d = rows[i + 1]!, e = rows[Math.min(rows.length - 1, i + 2)]!, h = d[0]! - b[0]!, t = sat((s - b[0]!) / h), t2 = t * t, t3 = t2 * t;
  const slope = (p: readonly number[], q: readonly number[]) => (q[c]! - p[c]!) / Math.max(1e-4, q[0]! - p[0]!), m0 = i ? slope(a, d) * h : 0, m1 = i < rows.length - 2 ? slope(b, e) * h : (d[c]! - b[c]!);
  return (2 * t3 - 3 * t2 + 1) * b[c]! + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * d[c]! + (t3 - t2) * m1;
};

type Mark = (p: P3, u: number) => readonly [number, number, number, number];
const STILL: Mark = () => [0, 0, 0, 0], HUNG: Mark = () => [0, 0, 0, -1];

class Clay {
  readonly at: number[] = []; readonly kind: number[] = []; readonly flow: number[] = []; readonly face: number[] = []; readonly index: number[] = [];
  /** How a vertex takes part: w 1 = moves by xyz with the mood; w -1 = hangs on the jaw; w 2…3 = limb, xyz its shoulder, how far down it. */
  mark: Mark = STILL;
  coat = BODY;
  /** Everything made inside wears that part's colours. */
  wear(coat: number, make: () => void) { const was = this.coat; this.coat = coat; make(); this.coat = was; }
  vertex(p: P3, kind: number, u: number, v: number, flex: number, phase: number) { this.at.push(p[0], p[1], p[2]); this.kind.push(kind, u, v); this.flow.push(flex, phase, this.coat); this.face.push(...this.mark(p, u)); return this.at.length / 3 - 1; }
  with(mark: Mark, make: () => void) { const was = this.mark; this.mark = mark; make(); this.mark = was; }
  loft(rings: readonly { s: number; ring: (w: number) => P3; u: (w: number) => number }[], seg: number, kind: number) {
    let last = -1;
    for (const r of rings) {
      const first = this.at.length / 3;
      for (let j = 0; j <= seg; j++) { const w = j / seg * TAU - Math.PI; this.vertex(r.ring(w), kind, r.u(w), w / Math.PI, 0, w); }
      if (last >= 0) for (let j = 0; j < seg; j++) this.index.push(last + j, last + j + 1, first + j, first + j, last + j + 1, first + j + 1);
      last = first;
    }
  }
  /** Round and tapering along points. `ridge`: -1…1 round and along it, how much it stands out by `deep`. */
  tube(pts: readonly P3[], radius: (u: number) => number, seg: number, steps: number, kind: number, flex0 = 0, flex1 = 0, phase = 0, ridge?: (w: number, u: number) => number, deep = 0, flat = 1) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "centripetal"), p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(); let last = -1;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, r = radius(u); c.getPoint(u, p); c.getTangent(u, t); a.addScaledVector(t, -a.dot(t)); if (a.lengthSq() < 1e-5) a.set(1, 0, 0).addScaledVector(t, -t.x); a.normalize(); b.crossVectors(t, a);
      const first = this.at.length / 3;
      for (let j = 0; j < seg; j++) { const w = j / seg * TAU, g = ridge ? ridge(w, u) : 0, q = r * (1 + deep * g), x = Math.cos(w) * q, y = Math.sin(w) * q * flat; this.vertex([p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y], kind, u, ridge ? g : Math.sin(w), mix(flex0, flex1, u ** 1.6), phase); }
      if (last >= 0) for (let j = 0; j < seg; j++) { const k = (j + 1) % seg; this.index.push(last + j, first + j, last + k, last + k, first + j, first + k); }
      last = first;
    }
  }
  /** A lock of hair with a body: broad one way, full the other, grooved along its strands, turning as it runs out to a point. */
  lock(pts: readonly P3[], wide: P3, width: number, deep: number, steps: number, seg: number, flex: number, phase: number, twist = 0, belly = .30, root = .42) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "centripetal"), p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), w0 = new THREE.Vector3(...wide), e = new THREE.Vector3(); let last = -1;
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) ** .92, k = u < belly ? mix(root, 1, soft(u / belly)) : (1 - (u - belly) / (1 - belly)) ** .92 * (1 + .45 * (u - belly)), turn = twist * u * u;
      c.getPoint(u, p); c.getTangent(u, t); a.copy(w0).addScaledVector(t, -w0.dot(t)).normalize(); b.crossVectors(t, a); e.copy(a).multiplyScalar(Math.cos(turn)).addScaledVector(b, Math.sin(turn)); b.crossVectors(t, e);
      const first = this.at.length / 3;
      for (let j = 0; j < seg; j++) { const w = j / seg * TAU, sn = Math.sin(w), x = Math.cos(w) * width * .5 * k, y = sn * Math.abs(sn) ** .35 * deep * .5 * (k * .8 + .2 * (1 - u)) * (1 + .16 * Math.cos(3 * w + phase)); this.vertex([p.x + e.x * x + b.x * y, p.y + e.y * x + b.y * y, p.z + e.z * x + b.z * y], MANE, u, Math.cos(w), flex * u ** 1.3, phase); }
      if (last >= 0) for (let j = 0; j < seg; j++) { const n = (j + 1) % seg; this.index.push(last + j, first + j, last + n, last + n, first + j, first + n); }
      last = first;
    }
  }
  /** A lock that parts towards its end: the body, two lesser ones off its flanks, a few single strands round it. */
  tress(pts: readonly P3[], wide: P3, width: number, deep: number, flex: number, phase: number, full: number, spread: number) {
    const n = pts.length, end = pts[n - 1]!, way = unit(add(end, pts[n - 2]!, -1)), out = unit(cross(way, wide)), up = out[1] * end[1] + out[0] * end[0] >= 0 ? 1 : -1, big = full > .6;
    this.lock(pts, wide, width, deep, big ? 18 : 11, big ? 10 : 8, flex, phase, (hash(phase * 3.1) - .5) * 1.1);
    // Two lesser tongues leave it, one on each flank, one of them above, one below, and end sooner.
    if (full > .3) for (const m of [-1, 1]) { const h = hash(phase * 7.7 + m), far = .62 + .22 * h, lift = up * (m > 0 ? .55 : -.10) * spread, side = m * spread * (.75 + .5 * h), p = (i: number): P3 => { const x = i / (n - 1) * far * (n - 1), j = Math.min(n - 2, Math.floor(x)), f = x - j, a = pts[j]!, b = pts[j + 1]!; return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; }; this.lock(Array.from({ length: n }, (_, i): P3 => { const k = i / (n - 1); return add(add(p(i), wide, side * k ** 1.3), out, lift * k ** 1.6 * 1.6); }), wide, width * (.52 + .16 * h), deep * .66, big ? 14 : 9, 8, flex * 1.1, phase + 2.3 * m + .7, m * .7, .32, .20); }
  }
  /** A lock, a plate, a feather: a leaf with a ridge on each side, bent through its points, `wide` the way it is broad. */
  leaf(pts: readonly P3[], wide: P3, width: number, thick: number, steps: number, kind: number, flex: number, phase: number, belly = .32, root = .55, tip = 1.35) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "centripetal"), p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), w0 = new THREE.Vector3(...wide); let last = -1;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, w = width * (u < belly ? mix(root, 1, soft(u / belly)) : (1 - ((u - belly) / (1 - belly)) ** tip)) * .5, h = thick * .5 * (1 - u) ** .7;
      c.getPoint(u, p); c.getTangent(u, t); a.copy(w0).addScaledVector(t, -w0.dot(t)).normalize(); b.crossVectors(t, a);
      const first = this.at.length / 3, put = (x: number, y: number, v: number) => this.vertex([p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y], kind, u, v, flex * u ** 1.4, phase);
      put(-w, 0, -1); put(0, h, 0); put(w, 0, 1); put(0, -h, 0);
      if (last >= 0) for (let j = 0; j < 4; j++) { const k = (j + 1) % 4; this.index.push(last + j, first + j, last + k, last + k, first + j, first + k); }
      last = first;
    }
  }
}

// ── The skin ────────────────────────────────────────────────────────────────────────────────────────────────────────
// Half width, top, bottom behind the nose: a full nose, a long saddle of a muzzle, a step up to the brow, the skull, neck, trunk, tail.
const SHAPE = table([
  [0, .10, .04, -.06], [.07, .27, .16, -.12], [.18, .38, .29, -.16], [.36, .44, .41, -.18], [.60, .43, .42, -.18], [.95, .39, .34, -.18], [1.40, .42, .35, -.20], [1.85, .55, .53, -.22], [2.30, .75, .84, -.26],
  [2.8, .91, 1.00, -.34], [3.3, .93, 1.02, -.52], [3.9, .86, .93, -.72], [4.7, .79, .85, -.82], [6.0, .85, .91, -.86], [8.0, .99, 1.03, -.95], [11, 1.09, 1.13, -1.03], [17.5, 1.07, 1.11, -1.0],
  [22.2, .93, .97, -.89], [26.5, .67, .71, -.65], [29.9, .39, .43, -.39], [32.8, .20, .22, -.20], [34.8, .05, .06, -.05],
]);
const SQUARE = table([[0, 2], [.5, 2.25], [1.6, 2.7], [2.6, 2.6], [3.6, 2.2], [5, 2], [BASE, 2]]);
const smooth = (s: number, w: number): P3 => { // w: 0 back, ±π belly
  const n = 2 / SQUARE(s, 1), c = Math.cos(w), d = Math.sin(w);
  return [Math.sign(d) * Math.abs(d) ** n * SHAPE(s, 1), Math.abs(c) ** n * (c > 0 ? SHAPE(s, 2) : -SHAPE(s, 3)) * Math.sign(c), s];
};
const spot = (s: number, v: number, s0: number, ds: number, v0: number, dv: number) => Math.exp(-(((s - s0) / ds) ** 2) - ((v - v0) / dv) ** 2);
const band = (v: number, v0: number, dv: number) => Math.exp(-(((v - v0) / dv) ** 2)), span = (s: number, a: number, b: number, e = .3) => soft((s - a) / e) * soft((b - s) / e);
/** Where the eye sits: metres behind the nose, how far round from the crown (0…1). */
const EYE_S = 2.02, EYE_V = .292;
/** What stands out of the skull and what sinks into it. `mood` 0 calm, 1 fury. */
const relief = (s: number, v: number, mood: number) => {
  if (s > 4.6) return 0;
  const brow = .155 + .030 * (s - 1.8) + mood * .026 * span(s, 1.3, 2.5, .5), nose = .30 + .16 * soft((s - .5) / 1.5);
  return (.17 + .06 * mood) * band(v, brow, .040) * span(s, 1.35, 3.2, .45)
    - .13 * spot(s, v, EYE_S, .36, EYE_V + .010, .060)
    + (.13 + .06 * mood) * band(v, .465 + .02 * Math.sin(s * 1.9), .046) * span(s, 1.60, 3.8, .5)
    // The nostril: a flared wing, open at the side, its edge running back along the muzzle as a fold.
    + (.17 + .07 * mood) * spot(s, v, .50, .20, .275, .070) - (.20 + .05 * mood) * spot(s, v, .33, .105, .345, .042) + .07 * spot(s, v, .22, .09, .27, .07)
    + .075 * band(v, nose, .030) * span(s, .45, 2.2, .3) - .055 * band(v, nose + .060, .026) * span(s, .55, 2.0, .3)
    + .06 * band(v, 0, .050) * span(s, .35, 2.3) * (.7 + .3 * Math.sin(s * 11)) - .07 * spot(s, v, 3.0, .36, .385, .05)
    // The lip: full, in waves, lifted over each fang.
    + .085 * band(v, .580, .040) * span(s, .04, 3.1, .12) * (1 + .45 * Math.sin(s * 5.6 + .4)) - .050 * band(v, .505, .030) * span(s, .5, 2.7)
    + (.018 + .040 * mood) * Math.sin(s * 15 - v * 8) * span(v, .08, .42, .1) * span(s, .65, 1.8, .3);
};
const skin = (s: number, w: number, mood = 0): P3 => {
  const q = smooth(s, w); if (s > 4.6) return q; const v = Math.abs(w) / Math.PI, h = relief(s, v, mood), l = Math.hypot(q[0], q[1] - .1) || 1;
  // In a rage the lip draws up off the fangs.
  const lift = mood * .10 * band(v, .60, .075) * span(s, .10, 1.9, .25);
  return [q[0] * (1 + h / l), q[1] + (q[1] - .1) * h / l + lift, s];
};
const moody: (w: number, s: number) => Mark = (w, s) => () => { const a = skin(s, w, 0), b = skin(s, w, 1); return [b[0] - a[0], b[1] - a[1], b[2] - a[2], 1]; };
/** A thing that sits on the face goes with the skin under it. */
const riding = (s: number, w: number, k = 1): Mark => { const a = skin(s, w, 0), b = skin(s, w, 1); return () => [(b[0] - a[0]) * k, (b[1] - a[1]) * k, (b[2] - a[2]) * k, 1]; };

/** `full` 1: every strand of the great dragon; .5: the small ones, with fewer. */
export function dragonGeometry(full = 1) { return finish(dragonSteps(full)); }
export function* dragonSteps(full = 1) {
  const g = new Clay(), SEG = full > .6 ? 48 : 32;
  const rings: Parameters<Clay["loft"]>[0][number][] = [];
  for (let s = 0; s <= BASE + .001;) { const at = Math.min(BASE, s); rings.push({ s: at, ring: w => skin(at, w), u: at < 4.6 ? w => relief(at, Math.abs(w) / Math.PI, 0) * 8 : () => at / BASE }); s += s < .3 ? .04 : s < 3.4 ? .065 : s < NECK ? .13 : .30; }
  { // the head's rings carry their own change of mood
    let last = -1; for (const r of rings) { const first = g.at.length / 3; for (let j = 0; j <= SEG; j++) { const w = j / SEG * TAU - Math.PI; if (r.s < 4.6) g.with(moody(w, r.s), () => g.vertex(r.ring(w), SKIN, r.u(w), w / Math.PI, 0, 0)); else g.vertex(r.ring(w), SKIN, r.u(w), w / Math.PI, 0, 0); } if (last >= 0) for (let j = 0; j < SEG; j++) g.index.push(last + j, last + j + 1, first + j, first + j, last + j + 1, first + j + 1); last = first; }
  }

  yield;
  // ── The lower jaw and what hangs on it. ──
  const JAWS = table([[0, .12, -.05, -.12], [.12, .31, -.01, -.30], [.35, .37, -.01, -.33], [.8, .37, -.03, -.29], [1.4, .41, -.03, -.31], [2.0, .53, -.02, -.40], [2.6, .68, .03, -.55], [3.2, .62, .10, -.62]]);
  g.coat = OF_FACE;
  g.with(HUNG, () => {
    const jaw: Parameters<Clay["loft"]>[0][number][] = []; for (let i = 0; i <= 28; i++) { const s = 3.2 * i / 28, lip = .035 * (1 + .5 * Math.sin(s * 6 + 1)); jaw.push({ s, u: () => i / 28, ring: w => { const c = Math.cos(w), d = Math.sin(w), n = .72, v = Math.abs(w) / Math.PI, x = 1 + lip / JAWS(s, 1) * band(v, .42, .07); return [Math.sign(d) * Math.abs(d) ** n * JAWS(s, 1) * x, -.20 + (c > 0 ? Math.abs(c) ** n * (JAWS(s, 2) + .03) : (Math.abs(c) ** n) * JAWS(s, 3)) + .05 * band(v, .40, .05), s + .28]; } }); }
    g.loft(jaw, 28, JAW);
    // The tongue: a live ember, its tip turned up.
    g.leaf([[0, -.30, 3.0], [0, -.17, 2.3], [0, -.14, 1.6], [0, -.06, 1.05], [0, .10, .66]], [1, 0, 0], .56, .20, 12, TONGUE, .16, 77, .40, .8, 2.4);
    // Beard: a full point under the chin and shorter locks along the jaw.
    g.wear(OF_MANE, () => { for (let i = 0; i < 9; i++) { const k = i / 8, x = (hash(i + 40) - .5) * .5, l = i < 5 ? 1.75 : 1.15; g.lock([[x, -.44 - .06 * k, .50 + 1.7 * k], [x * 1.5, -.95 - .10 * k, .90 + 1.8 * k], [x * 2.0, -1.38 * (l / 1.75) - .1 * hash(i), 1.70 + 1.9 * k], [x * 2.2, -1.40 * (l / 1.75), 2.0 + l * .85 + 1.9 * k]], [1, .1, 0], .34, .24, 8, 6, .55, 11 + i, .6); } });
    // A comb of small horn plates along the edge of the jaw.
    for (const m of [-1, 1]) for (let i = 0; i < 6; i++) { const s = 1.15 + i * .36, x = JAWS(s, 1) * .92, h = .30 + .05 * i; g.leaf([[x * m, -.40 - .02 * i, s + .22], [(x + .10) * m, -.52 - .03 * i, s + .42], [(x + .20) * m, -.60 - .03 * i, s + .42 + h]], [.1, .8, .5], .34, .15, 4, PLATE, 0, i, .15, .9); }
  });

  for (const m of [-1, 1]) {
    yield;
    // ── Teeth: ivory, the fangs curved back. ──
    const tooth = (x: number, y: number, s: number, h: number, r: number, hang: boolean) => g.with(hang ? HUNG : riding(s, .60 * Math.PI, .5), () => g.tube([[x * m, y + .05 * Math.sign(h), s], [x * m * 1.05, y - h * .45, s - .02], [x * m * 1.02, y - h * .8, s + .05 * Math.abs(h) * 2], [x * m * .97, y - h, s + .14 * Math.abs(h) * 2]], u => r * (1 - u) ** .75 + .004, 7, 6, TOOTH));
    const wide = (s: number) => SHAPE(s, 1) * .84;
    tooth(.09, -.10, .09, .17, .045, false); tooth(.22, -.11, .13, .19, .048, false); tooth(.33, -.12, .22, .24, .055, false); tooth(wide(.46), -.12, .46, .58, .105, false);
    for (let i = 0; i < 7; i++) { const s = .74 + i * .19; tooth(wide(s) + .02, -.14, s, i === 2 ? .36 : .23 - .015 * i, i === 2 ? .072 : .052, false); }
    tooth(.10, -.20, .40, -.16, .042, true); tooth(.22, -.20, .46, -.20, .048, true); tooth(.30, -.20, .60, -.50, .092, true); for (let i = 0; i < 6; i++) { const s = .86 + i * .22; tooth(JAWS(s - .28, 1) * .84, -.21, s, i === 2 ? -.28 : -.18, .048, true); }

    yield;
    // ── Nose: two curls of flame that rise behind each nostril. ──
    for (let i = 0; i < 2; i++) { const q = skin(.56 + .20 * i, (.235 + .045 * i) * Math.PI), l = .62 + .16 * i; g.with(riding(.55, .25 * Math.PI), () => g.leaf([[q[0] * .92 * m, q[1] * .92, .50 + .2 * i], [(q[0] + .10) * m, q[1] + .13, .50 + .2 * i + l * .35], [(q[0] + .13) * m, q[1] + .24, .50 + .2 * i + l * .75], [(q[0] + .05) * m, q[1] + .40, .50 + .2 * i + l]], [.7 * m, -.5, .1], .24, .14, 7, PLATE, 0, i, .34, .7)); }

    yield;
    // ── The eye: a ball in its socket, a heavy upper lid, a fine lower one, a flame of light from the outer corner. ──
    const w0 = EYE_V * Math.PI, o = skin(EYE_S, w0), up = unit(add(skin(EYE_S, w0 - .09), skin(EYE_S, w0 + .09), -1)), along = unit(add(smooth(EYE_S + .1, w0), smooth(EYE_S - .1, w0), -1)); let out = unit(cross(along, up)); if (out[0] < 0) out = [-out[0], -out[1], -out[2]];
    const tilt = .30, A = unit(add([along[0] * Math.cos(tilt), along[1] * Math.cos(tilt), along[2] * Math.cos(tilt)], up, Math.sin(tilt))), B = unit(add([up[0] * Math.cos(tilt), up[1] * Math.cos(tilt), up[2] * Math.cos(tilt)], along, -Math.sin(tilt)));
    const RA = .365, RB = .242, on = (a: number, b: number, h: number): P3 => { const p = add(add(add(o, A, a * RA), B, b * RB), out, h); return [p[0] * m, p[1], p[2]]; };
    g.with(riding(EYE_S, w0, .5), () => {
      const first = g.at.length / 3, N = 22; g.vertex(on(0, 0, .25), EYE, 0, 0, 0, m);
      for (let i = 1; i <= 7; i++) for (let j = 0; j < N; j++) { const r = i / 7, q = j / N * TAU, a = r * Math.cos(q), b = r * Math.sin(q); g.vertex(on(a, b, .03 + .22 * Math.sqrt(1 - r * r * .985)), EYE, a, b, 0, m); }
      for (let j = 0; j < N; j++) { const k = (j + 1) % N; g.index.push(first, first + 1 + j, first + 1 + k); for (let i = 0; i < 6; i++) { const x = first + 1 + i * N; g.index.push(x + j, x + N + j, x + k, x + k, x + N + j, x + N + k); } }
    });
    g.with((p, u) => { const r = riding(EYE_S, w0, .5)(p, u), k = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (1 - .8 * u); return [r[0], r[1] - .105 * k, r[2] - .03 * k, 1]; }, () => g.tube([on(-1.22, -.22, .04), on(-.80, .56, .13), on(-.10, .96, .16), on(.62, .82, .14), on(1.16, .34, .08), on(1.62, .48, .05), on(2.05, .82, .0)], u => .030 + .036 * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - .7 * u), 7, 22, GILT));
    g.with(riding(EYE_S, w0, .5), () => g.tube([on(-1.20, -.20, .02), on(-.70, -.78, .08), on(.10, -.98, .10), on(.80, -.62, .07), on(1.18, .30, .04)], u => .020 + .012 * Math.sin(Math.PI * u), 6, 16, GILT));
    for (let i = 0; i < 2; i++) g.leaf([on(1.02 + .1 * i, .10 - .35 * i, .06), on(1.9, .10 - .55 * i, .16), on(2.9 - .3 * i, .20 - .75 * i, .24), on(4.1 - .8 * i, .55 - .80 * i, .32)], [B[0] * m, B[1], B[2]], .15 - .04 * i, .03, 9, EMBER, .16, 60 + i + m, .22, .5);

    yield;
    // ── Brow: heavy tufts of flame rooted in the ridge; they come down with the mood. ──
    g.wear(OF_MANE, () => { for (let i = 0; i < 6; i++) { const back = i > 1, s = back ? 2.18 + (i - 2) * .26 : 1.30 + i * .30, w = (back ? .150 + .022 * (i - 2) : .105 + .010 * i) * Math.PI, q = skin(s, w), l = back ? 1.45 + .36 * (i - 2) : .85 + .12 * i; g.with(() => [-.04 * m, back ? -.13 : -.08, -.08, 1], () => g.lock([[q[0] * .78 * m, q[1] * .84, s - .22], [(q[0] + (back ? .20 : .05)) * m, q[1] + .20, s + l * .30], [(q[0] + (back ? .42 + .06 * i : .10)) * m, q[1] + .34 + .04 * i, s + l * .66], [(q[0] + (back ? .58 + .08 * i : .12)) * m, q[1] + .74 + .09 * i, s + l]], [.95 * m, back ? -.35 : .1, .1], back ? .40 + .03 * (i - 2) : .24, back ? .30 : .18, 10, 7, .16, 3 + m + i * .4, .5 * m, .34, .30)); } });

    yield;
    // ── Cheek and jaw: hard overlapping plates, then the soft frill behind. ──
    for (let i = 0; i < 4; i++) { const k = i / 3, w = mix(.42, .70, k) * Math.PI, s = 2.72 + .16 * k, q = skin(s, w), l = 1.15 + .25 * Math.sin(Math.PI * k); g.with(() => [.05 * m, .02, .02, 1], () => g.leaf([[q[0] * .76 * m, q[1] * .80, s - .30], [(q[0] + .17) * m, q[1] - .03 - .06 * k, s + l * .35], [(q[0] + .40 - .10 * k) * m, q[1] - .06 - .22 * k, s + l * .72], [(q[0] + .58 - .20 * k) * m, q[1] - .02 - .34 * k, s + l]], [.25 * m, 1, 0], .62, .26, 8, PLATE, .02, i, .40, .30)); }
    for (let i = 0; i < 3; i++) { const k = i / 2, w = mix(.46, .64, k) * Math.PI, s = 3.25 + .1 * k, q = skin(s, w); g.leaf([[q[0] * .78 * m, q[1] * .82, s - .25], [(q[0] + .30) * m, q[1] - .05, s + .5], [(q[0] + .62) * m, q[1] - .05 - .2 * k, s + 1.15], [(q[0] + .80) * m, q[1] + .04 - .3 * k, s + 1.75]], [.25 * m, 1, 0], .60, .24, 8, PLATE, .06, i + 5, .40, .30); }
    for (let i = 0; i < 5; i++) { const k = i / 4, w = mix(.40, .62, k) * Math.PI, s = 2.42 + .10 * Math.sin(Math.PI * k), q = skin(s, w); g.with(() => [.05 * m, .03, .01, 1], () => g.leaf([[q[0] * .84 * m, q[1] * .88, s - .18], [(q[0] + .09) * m, q[1] - .02, s + .16], [(q[0] + .20) * m, q[1] - .03 - .05 * k, s + .46], [(q[0] + .26) * m, q[1] - .02 - .09 * k, s + .74]], [.25 * m, 1, 0], .36, .18, 6, PLATE, 0, i + 9, .40, .35)); }
    // Behind the plates the mane begins: long full tresses off the cheeks, thrown out and back.
    g.wear(OF_MANE, () => { for (let i = 0; i < 7; i++) { const k = i / 6, y = mix(.36, -.84, k), x = mix(.80, .30, k), l = (5.0 - 1.9 * k) * (.82 + .36 * hash(i + 3)), o = (1 - .30 * k) * (.80 + .4 * hash(i + 13)), dip = i % 2 ? .10 : -.06; g.tress([[x * .84 * m, y * .9, 3.62 + .14 * k], [(x + .06 * o) * m, y - .02 - .08 * k, 4.35 + .15 * k], [(x + .60 * o) * m, y - .06 - .32 * k + dip, 4.1 + l * .36], [(x + .58 * o) * m, y - .02 - .42 * k - dip, 4.1 + l * .66], [(x + 1.20 * o) * m, y + .30 - .76 * k, 4.1 + l]], [.2 * m, 1, 0], .44 - .05 * k, .30, .70, 41 + i * 1.7 + m, full * .9, .24); } });

    yield;
    // ── Antlers: thick at the root, three tines, grooved along and ringed. Nothing about them bends. ──
    g.coat = OF_HORN;
    const grain = (w: number, u: number) => .62 * Math.cos(6 * w + u * 4) * (1 - .6 * u) + .38 * Math.cos(11 * w - 2 * u) - .9 * Math.max(0, Math.sin(u * 40)) ** 10 * (1 - u);
    g.tube([[.36 * m, .78, 2.86], [.58 * m, 1.38, 3.02], [.98 * m, 2.06, 3.50], [1.48 * m, 2.62, 4.32], [1.84 * m, 3.06, 5.35], [1.88 * m, 3.62, 6.25], [1.64 * m, 4.24, 6.85]], u => .295 * (1 - u) ** .62 + .018, 14, 34, BONE, 0, 0, 1, grain, .10);
    g.tube([[.62 * m, 1.48, 3.06], [.86 * m, 1.94, 2.90], [1.06 * m, 2.40, 2.93], [1.10 * m, 2.84, 3.20]], u => .185 * (1 - u) ** .65 + .014, 10, 14, BONE, 0, 0, 1, grain, .10);
    g.tube([[1.30 * m, 2.44, 4.00], [1.52 * m, 2.98, 3.98], [1.68 * m, 3.54, 4.22], [1.64 * m, 4.08, 4.64]], u => .175 * (1 - u) ** .65 + .014, 10, 15, BONE, 0, 0, 1, grain, .10);
    g.tube([[1.80 * m, 2.98, 5.12], [2.22 * m, 3.22, 5.48], [2.54 * m, 3.56, 6.02], [2.62 * m, 3.98, 6.52]], u => .145 * (1 - u) ** .65 + .012, 9, 13, BONE, 0, 0, 1, grain, .10);
    { const pts: P3[] = []; for (let i = 0; i <= 14; i++) { const q = i / 14 * TAU; pts.push([(.42 + .33 * Math.cos(q)) * m, .94 - .13 * Math.cos(q) + .02 * Math.sin(3 * q), 2.92 + .35 * Math.sin(q)]); } g.tube(pts, u => .085 + .022 * Math.sin(u * TAU * 5), 7, 34, BONE, 0, 0, 2, (w, u) => Math.sin(u * TAU * 11 + w), .22); }
    g.coat = OF_FACE;
    // Ear: a broad leaf with a tuft of the mane lying in it.
    g.leaf([[.82 * m, .58, 3.25], [1.36 * m, .80, 3.65], [1.90 * m, .92, 4.35], [2.20 * m, 1.10, 5.0]], [.1, 1, .2], .72, .16, 8, HAIR, .25, 7 + m, .38, .45); g.wear(OF_MANE, () => g.lock([[.88 * m, .62, 3.28], [1.34 * m, .86, 3.62], [1.80 * m, 1.02, 4.25], [2.2 * m, 1.30, 5.1]], [.1, 1, .2], .30, .20, 7, 6, .3, 7 + m));

    yield;
    // ── Whiskers from the lip, long and fine; a shorter pair from the jaw. ──
    g.tube([[.34 * m, .0, .44], [.84 * m, .12, .12], [1.56 * m, .48, .66], [2.18 * m, .96, 2.1], [2.35 * m, 1.05, 4.4], [2.0 * m, .75, 7.0], [2.25 * m, .30, 10.2], [2.0 * m, .0, 12.4]], u => .042 * (1 - u) ** 1.2 + .008, 6, 60, WISP, 0, 1.15, 2 + m * 1.3);
    g.with(HUNG, () => g.tube([[.30 * m, -.34, .80], [.60 * m, -.60, .78], [.85 * m, -1.0, 1.7], [.80 * m, -1.30, 3.3], [.95 * m, -1.40, 5.2]], u => .038 * (1 - u) ** 1.1 + .006, 5, 20, WISP, 0, .9, 4 + m));
  }
  // Plates down the bridge of the nose, the first of them a small horn; a crest between the antlers.
  for (const [s, h, l] of [[.40, .32, .42], [.80, .20, .40], [1.14, .19, .38], [1.48, .22, .42], [1.84, .30, .52], [2.24, .34, .62]] as const) { const y = SHAPE(s, 2) + .03; g.with(riding(s, 0), () => { g.leaf([[0, y - .08, s - .14], [0, y + h * .5, s + .10], [0, y + h, s + l]], [1, 0, 0], .34, .20, 5, PLATE, 0, s, .20, .85); }); }

  for (const [s, v] of [[.20, 0], [.24, .15], [.24, -.15], [.44, .16], [.44, -.16], [.66, .13], [.66, -.13]] as const) { const q = skin(s, v * Math.PI), o = unit([q[0], q[1] - .05, 0]); g.with(riding(s, Math.abs(v) * Math.PI), () => g.leaf([[q[0] * .86, q[1] * .86, s - .12], add([q[0], q[1], s + .08], o, .055), add([q[0], q[1], s + .24], o, .075), add([q[0], q[1], s + .42], o, .15)], [o[1], -o[0], 0], .22, .10, 5, PLATE, 0, s * 9, .40, .35)); }

  yield;
  // ── Mane: a crest that rises between the antlers, eight collars of full tresses in two depths down to the shoulder, and a crest that runs
  // on along the spine to the tail, one long body of hair that the wind goes through. ──
  g.coat = OF_MANE;
  // Five collars, each thinner towards the belly, so the scales of the neck show under them. A tress lies back, dips, and flicks up at its end.
  const rowOf = [[3.40, 7, 4.4, .72, 1.18], [4.95, 8, 5.8, 1.10, 1.62], [6.25, 7, 6.6, 1.60, 1.70], [7.75, 6, 6.2, 1.70, 1.50], [9.20, 4, 5.0, 1.40, 1.10]] as const;
  for (let r = 0; r < rowOf.length; r++) {
    const [s0, many, long, rise, reach] = rowOf[r]!, n = full > .6 ? many : Math.ceil(many * .75);
    for (let j = 0; j < n; j++) {
      const k = hash(r * 17.3 + j * 3.1), w = mix(-reach, reach, (j + (r % 2 ? .5 : .15)) / (n - .35)) + (k - .5) * .12, q = smooth(s0, w), side = Math.abs(w) / reach, low = soft((Math.abs(w) - .75) / .7), l = long * mix(.78 + .44 * k, .72 + .10 * k, low) * (1 - .34 * side), up = mix(rise * (.80 + .42 * hash(j * 5 + r)) * (1 - .30 * side), .46 + .30 * (j % 2) + .05 * r, low), ox = Math.sin(w), oy = Math.cos(w), curl = mix((hash(j + r * 9) - .5) * 1.3, .10, low) + .55 * Math.sin(w) * (1 - .6 * low);
      const at = (h: number, b: number, c: number): P3 => [q[0] + ox * h + oy * c, q[1] + oy * h - ox * c, s0 + b];
      g.tress([at(-.26, -.30, 0), at(up * .20, l * .08, curl * .03), at(up * .74, l * .27, curl * .20), at(up * .92, l * .50, curl * .62), at(up * .84, l * .75, curl * 1.0), at(up * 1.46, l * 1.0, curl * 1.05)], [oy, -ox, 0], (.80 + .26 * hash(j * 3 + r)) * (1 - .20 * side), .44, .85, r * 5.1 + j * 1.3 + 1, full, .46);
    }
  }
  for (let i = 0; i < 7; i++) { const k = i / 6 * 2 - 1, w = k * .42, s = 2.46 + .14 * (i % 2), q = skin(s, w), l = (3.7 - 1.3 * Math.abs(k)) * (.9 + .25 * hash(i + 70)), up = .92 - .30 * Math.abs(k); g.tress([[q[0] * .9, q[1] * .86, s - .1], [q[0] + .06 * k, q[1] + up * .55, s + .18], [q[0] + .16 * k, q[1] + up * 1.0, s + l * .34], [q[0] + .20 * k, q[1] + up * 1.05, s + l * .66], [q[0] + .34 * k, q[1] + up * 1.55, s + l]], [1, 0, 0], .42, .32, .45, 90 + i * 1.9, full * .8, .20); }
  for (let i = 0; i < 36; i++) { const k = i / 35, s = 9.6 + i * .64, m = i % 2 ? 1 : -1, top = SHAPE(s, 2), h = (1.75 - 1.0 * k) * (.85 + .3 * hash(i + 11)), l = (3.7 - 2.0 * k) * (.85 + .35 * hash(i + 23)), c = m * (.22 + .20 * hash(i + 31)); g.tress([[m * .10, top - .20, s - .12], [m * .16, top + h * .50, s + .20], [c, top + h * .84, s + l * .34], [c * 1.5, top + h * .76, s + l * .64], [c * 2.0, top + h * 1.12, s + l * .94]], [1, 0, 0], .66 - .32 * k, .40 - .18 * k, .62, 130 + i * 1.37, full * (k < .5 ? .75 : .5), .22 - .10 * k); }
  g.coat = BODY;
  yield;
  // ── Back: a saw of pointed plates from the mane to the tail, a small row on each side of it. ──
  for (let i = 0; i < 46; i++) { const s = 7.9 + i * .54, k = i / 45, h = (1.10 - .68 * k) * (.92 + .16 * (i % 2)), top = SHAPE(s, 2); g.leaf([[0, top - .16, s], [0, top + h * .42, s + .16 + h * .18], [0, top + h, s + .42 + h * .55]], [0, -.25, 1], .64 - .22 * k, .20, 4, PLATE, .10, i * .7, .10, .92); }
  for (const m of [-1, 1]) for (let i = 0; i < 30; i++) { const s = 8.5 + i * .74, q = smooth(s, .62 * m), h = .46 - .24 * i / 30; g.leaf([[q[0] * .94, q[1] * .94, s], [q[0] + .16 * m, q[1] + h * .55, s + .20], [q[0] + .26 * m, q[1] + h, s + .56]], [0, 0, 1], .36, .13, 3, PLATE, .05, i, .12, .9); }

  yield;
  // ── Legs: shoulder, knee, shin, paw, four toes and a spur, each with a claw. Folded in flight; the whole limb swings at the shoulder. ──
  for (const [s, size] of [[10.2, 1.42], [22.2, 1.26]] as const) for (const m of [-1, 1]) {
    const q = smooth(s, 2.0 * m), at = (x: number, y: number, b: number): P3 => [q[0] * .80 + x * size * m, q[1] * .80 + y * size, s + b * size], ph = (s > 15 ? 2.2 : 0) + (m > 0 ? Math.PI : 0), hip = at(-.05, .10, -.2);
    const limb = (l0: number, l1: number): Mark => (_, u) => [hip[0], hip[1], hip[2], 2 + mix(l0, l1, u)], part = (l0: number, l1: number, make: () => void) => g.with(limb(l0, l1), make);
    g.coat = OF_LEG; const muscle = (w: number, u: number) => .7 * Math.cos(w * 2 + 1.2) * Math.sin(Math.PI * u) + .3 * Math.cos(w * 3 - u * 4);
    part(0, .36, () => g.tube([at(-.26, .30, -.52), at(.12, .06, .02), at(.46, -.28, .72), at(.64, -.56, 1.26), at(.68, -.68, 1.50)], u => size * (u < .3 ? mix(.40, .50, soft(u / .3)) : mix(.50, .225, soft((u - .3) / .7))), 14, 14, SKIN, 0, 0, ph, muscle, .12));
    part(.36, .68, () => g.tube([at(.68, -.60, 1.46), at(.74, -.82, 1.22), at(.80, -1.12, .74), at(.83, -1.34, .38), at(.84, -1.46, .20)], u => size * (.245 - .10 * soft(u * 1.3) + .05 * soft((u - .75) / .25)), 12, 12, SKIN, 0, 0, ph, muscle, .10));
    // The paw: a broad palm, knuckles, toes that spread.
    part(.68, .84, () => g.tube([at(.84, -1.36, .34), at(.85, -1.52, .12), at(.87, -1.66, -.10), at(.88, -1.72, -.24)], u => size * (.17 + .10 * Math.sin(Math.PI * Math.min(1, u * 1.1 + .08))), 12, 8, SKIN, 0, 0, ph, undefined, 0, .72));
    for (let i = 0; i < 5; i++) {
      const f = (i - 1.5) * .30, spur = i === 4, base = spur ? at(.74, -1.44, .34) : at(.86 + f * .55, -1.62, -.06), mid = spur ? at(.62, -1.60, .62) : at(.87 + f * 1.15, -1.70, -.40), end = spur ? at(.58, -1.82, .74) : at(.88 + f * 1.40, -1.94, -.58);
      part(.80, .92, () => g.tube([base, mid, end], u => size * (.145 + .035 * Math.sin(Math.PI * 2 * u + .5) * (1 - u) - .022 * u), 9, 8, SKIN, 0, 0, ph));
      g.wear(OF_CLAW, () => part(.92, 1, () => g.tube(spur ? [end, at(.55, -2.02, .70), at(.57, -2.18, .50)] : [end, at(.89 + f * 1.48, -2.16, -.62), at(.89 + f * 1.50, -2.42, -.46), at(.89 + f * 1.44, -2.56, -.18)], u => size * (.150 * (1 - u) ** .72 + .006), 9, 9, BONE, 0, 0, 3, (w, u) => .5 * Math.cos(2 * w) * (1 - u), .12)));
    }
    // Flames at the elbow, one off the shoulder, a gilded cuff over the paw.
    g.wear(OF_MANE, () => {
      part(.36, .50, () => { for (let i = 0; i < 4; i++) g.tress([at(.66 - .1 * i, -.52 + .12 * i, 1.18), at(.86 - .12 * i, -.52 + .18 * i, 1.75), at(.98 - .12 * i, -.44 + .30 * i, 2.5 - .1 * i), at(1.06 - .12 * i, -.30 + .46 * i, 3.4 - .34 * i)], [.3, 1, 0], .42, .28, .55, ph + i * 2 + 200, full * .6, .16); });
      part(0, .1, () => { g.tress([at(-.1, .34, -.5), at(.40, .52, .3), at(.60, .62, 1.3), at(.66, .92, 2.4)], [.2, 1, 0], .60, .34, .4, ph + 209, full * .7, .22); g.tress([at(.02, .10, -.5), at(.52, .10, .3), at(.76, .06, 1.1), at(.90, .20, 2.0)], [.2, 1, 0], .50, .30, .38, ph + 211, full * .6, .18); });
    });
    part(.62, .70, () => { for (let i = 0; i < 3; i++) g.leaf([at(.74 + .10 * i, -1.26, .52), at(.92 + .08 * i, -1.22 + .10 * i, .86), at(.98 + .08 * i, -1.12 + .14 * i, 1.24)], [.6, .6, 0], .26, .12, 5, PLATE, .1, ph + i, .24, .7); });
  }
  yield;
  // ── Tail: a great leaf of hair, the middle locks longest. ──
  g.coat = OF_MANE;
  for (let i = 0; i < 17; i++) { const k = i / 16 * 2 - 1, up = k * 1.55, l = 6.6 * (1 - .50 * Math.abs(k)) * (.92 + .16 * hash(i + 60)), s = 30.7 + 1.6 * (1 - Math.abs(k)), x = (i % 2 ? .13 : -.13); g.tress([[x * .5, .05 * k, s], [x * 1.8, up * .50, s + l * .22], [x * 2.6, up * .92, s + l * .50], [x * 2.4, up * .92, s + l * .76], [x * 1.4, up * .66, s + l]], [0, 1, 0], .62, .34, .85, 31 + i * 1.1, full, .22); }
  for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const l = 4.0 - .6 * i; g.tress([[.05 * m, .05 * i, 31.0 + i * .3], [.56 * m, .12 * i, 31.8 + i * .3], [.88 * m, .20 * i, 31.0 + l * .7], [.84 * m, .34 * i, 31.2 + l]], [.3, .4, 0], .50, .30, .7, 50 + i + m, full * .7, .18); }

  // The head and its mane larger than the trunk asks for: from the play camera the head is what names the animal.
  const grow = (a: number[], i: number, move: boolean, b: number) => { const k = mix(HEAD, 1, soft((b - 4.4) / 4.6)); a[i]! *= k; a[i + 1]! *= k; if (move) a[i + 2]! *= k; else a[i + 2] = b < NECK ? b * HEAD : b + NECK * (HEAD - 1); };
  for (let i = 0, j = 0; i < g.at.length; i += 3, j += 4) { const b = g.at[i + 2]!, w = g.face[j + 3]!; if (w === 1) grow(g.face, j, true, b); else if (w >= 2) grow(g.face, j, false, g.face[j + 2]!); grow(g.at, i, false, b); }
  yield;
  const geometry = new THREE.InstancedBufferGeometry();
  // Winding is chosen in (across, up, behind); the same three axes stay right-handed when bent.
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(g.at, 3)); geometry.setIndex(g.index); geometry.computeVertexNormals();
  // The skin's seam runs along the belly: give both sides one normal.
  const nm = geometry.getAttribute("normal") as THREE.BufferAttribute; for (let i = 0; i < rings.length; i++) { const a = i * (SEG + 1), b = a + SEG, x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
  geometry.setAttribute("aKind", new THREE.Float32BufferAttribute(g.kind, 3)); geometry.setAttribute("aFlow", new THREE.Float32BufferAttribute(g.flow, 3)); geometry.setAttribute("aFace", new THREE.Float32BufferAttribute(g.face, 4));
  return { geometry, triangles: g.index.length / 3 };
}
