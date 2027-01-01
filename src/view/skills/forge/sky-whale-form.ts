// Source: captures/tu-tien/kunpeng-water/r3-steady-src/sky-whale-form.ts sha256 973bb426dc8c @24/12/2026
/** The Sky Whale's form (Claude, 23/12/2026; owner: "vẽ lại cho nó đẹp hơn, chi tiết hơn, nhìn cho giống thần thú hơn"). One mesh shaped in code, no model file,
 * in the space of its own spine: across, up, metres behind the nose (14.6 to the tail). A great whale first: a broad flat rostrum, a deep jaw with throat
 * grooves, a strong back, a narrow stem, wide flukes. Then the sacred part: elder's brows, a jewel in a gold diadem, a coral crown, a crest down the spine,
 * barbels, sail fins in layers and soft veils behind the tail. */
import * as THREE from "three";

const TAU = Math.PI * 2;
export type P3 = readonly [number, number, number];
export const LONG = 14.6;
/** The hinge of the lower jaw: up, behind the nose. */
export const HINGE: readonly [number, number] = [-.30, 4.5];
/** What a vertex is made of. */
export const HIDE = 0, JAW = 1, FIN = 2, ARM = 3, CORAL = 4, JEWEL = 5, EYE = 6, PLATE = 7, VEIL = 8, GILT = 9, LID = 10, BALEEN = 11;
/** How a vertex moves (aFin.w): 0 with the spine, -1 on the jaw, -2 loose, 1… a fin of that set. */
export const MAIN = 1, UNDER = 2, SECOND = 3, THIRD = 4, FLUKE = 5;

const sat = (x: number) => Math.max(0, Math.min(1, x)), soft = (x: number) => { x = sat(x); return x * x * (3 - 2 * x); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const hash = (x: number) => { const v = Math.sin(311.7 + x * 127.1) * 43758.5453; return v - Math.floor(v); };
const unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const table = (rows: readonly (readonly number[])[]) => (s: number, c: number) => {
  let i = 0; while (i < rows.length - 2 && s > rows[i + 1]![0]!) i++;
  const a = rows[Math.max(0, i - 1)]!, b = rows[i]!, d = rows[i + 1]!, e = rows[Math.min(rows.length - 1, i + 2)]!, h = d[0]! - b[0]!, t = sat((s - b[0]!) / h), t2 = t * t, t3 = t2 * t;
  const slope = (p: readonly number[], q: readonly number[]) => (q[c]! - p[c]!) / Math.max(1e-4, q[0]! - p[0]!), m0 = i ? slope(a, d) * h : (d[c]! - b[c]!), m1 = i < rows.length - 2 ? slope(b, e) * h : (d[c]! - b[c]!);
  return (2 * t3 - 3 * t2 + 1) * b[c]! + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * d[c]! + (t3 - t2) * m1;
};
const band = (v: number, v0: number, dv: number) => Math.exp(-(((v - v0) / dv) ** 2)), spot = (s: number, v: number, s0: number, ds: number, v0: number, dv: number) => Math.exp(-(((s - s0) / ds) ** 2) - ((v - v0) / dv) ** 2), span = (s: number, a: number, b: number, e = .3) => soft((s - a) / e + .5) * soft((b - s) / e + .5);

// Half width, top, bottom behind the nose.
const SHAPE = table([
  [0, .015, .0, .03], [.03, .24, .14, .08], [.08, .42, .23, .10], [.22, .66, .33, .12], [.5, .92, .44, .13], [.95, 1.14, .57, .15], [1.6, 1.34, .74, .17], [2.3, 1.51, .95, .22], [3.0, 1.66, 1.15, .40], [3.7, 1.79, 1.30, .74], [4.4, 1.88, 1.40, 1.14],
  [5.4, 1.96, 1.47, 1.46], [6.6, 1.92, 1.46, 1.56], [8, 1.70, 1.33, 1.42], [9.5, 1.31, 1.10, 1.13], [11, .89, .84, .83], [12.2, .51, .59, .56], [13.2, .32, .45, .42], [14, .22, .31, .28], [14.6, .17, .18, .16],
]);
/** The mouth line: up from the tip, a long gentle bow, then down behind the eye (an old smile). */
const MOUTH = table([[0, -.03], [.6, .02], [1.6, .06], [2.6, .02], [3.3, -.12], [3.9, -.36], [4.5, -.62], [5.4, -.50], [7, 0], [LONG, 0]]);

class Clay {
  readonly at: number[] = []; readonly nor: number[] = []; readonly kind: number[] = []; readonly fin: number[] = []; readonly index: number[] = [];
  vertex(p: P3, kind: number, u: number, v: number, aux: number, f0 = 0, f1 = 0, f2 = 0, set = 0, n: P3 = [0, 0, 0]) { this.at.push(...p); this.nor.push(...n); this.kind.push(kind, u, v, aux); this.fin.push(f0, f1, f2, set); return this.at.length / 3 - 1; }
  grid(cols: number, first: number, last: number, close = false) { for (let j = 0; j < cols - (close ? 0 : 1); j++) { const k = (j + 1) % cols; this.index.push(last + j, last + k, first + j, first + j, last + k, first + k); } }
  tube(pts: readonly P3[], radius: (u: number) => number, seg: number, steps: number, kind: number, aux: number, flex = 0, phase = 0, set = 0, flat = 1, knob?: (w: number, u: number) => number) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "centripetal"), p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(0, 1, 0), b = new THREE.Vector3(); let last = -1;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, r = radius(u); c.getPoint(u, p); c.getTangent(u, t); a.addScaledVector(t, -a.dot(t)); if (a.lengthSq() < 1e-5) a.set(1, 0, 0).addScaledVector(t, -t.x); a.normalize(); b.crossVectors(t, a); const first = this.at.length / 3;
      for (let j = 0; j < seg; j++) { const w = j / seg * TAU, g = knob ? knob(w, u) : 0, x = Math.cos(w) * r * (1 + g) * flat, y = Math.sin(w) * r * (1 + g); this.vertex([p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y], kind, u, knob ? g : Math.sin(w), aux, set === -1 ? 1 : flex * u ** 1.4, phase, 0, set); }
      if (last >= 0) this.grid(seg, first, last, true); last = first;
    }
  }
  /** A plate or a veil: a leaf with a ridge on each side, bent through its points. */
  leaf(pts: readonly P3[], wide: P3, width: number, thick: number, steps: number, kind: number, aux: number, flex = 0, phase = 0, set = 0, belly = .34, root = .5, tip = 1.4) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "centripetal"), p = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), w0 = new THREE.Vector3(...wide); let last = -1;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, w = width * (u < belly ? mix(root, 1, soft(u / belly)) : 1 - ((u - belly) / (1 - belly)) ** tip) * .5, h = thick * .5 * (1 - u) ** .7;
      c.getPoint(u, p); c.getTangent(u, t); a.copy(w0).addScaledVector(t, -w0.dot(t)).normalize(); b.crossVectors(t, a); const first = this.at.length / 3, put = (x: number, y: number, v: number) => this.vertex([p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y], kind, u, v, aux, flex * u ** 1.4, phase, 0, set);
      put(-w, 0, -1); put(-w * .45, -h * .8, -.45); put(0, -h, 0); put(w * .45, -h * .8, .45); put(w, 0, 1); put(0, h * .5, 0); if (last >= 0) this.grid(6, first, last, true); last = first;
    }
  }
  /** A drop of glass or shell on a surface: middle, outward, along, sizes. */
  dome(p: P3, n: P3, t: P3, rx: number, ry: number, high: number, kind: number, aux: number, rings = 4, seg = 10, set = 0, jaw = 0) {
    const s = unit(cross(n, t)), q = unit(cross(s, n)); let last = -1;
    for (let i = 0; i <= rings; i++) { const a = i / rings * Math.PI * .5, first = this.at.length / 3; for (let j = 0; j <= seg; j++) { const w = j / seg * TAU, x = Math.sin(a) * Math.cos(w), y = Math.sin(a) * Math.sin(w), o = add(add(add(p, q, x * rx), s, y * ry), n, Math.cos(a) * high); this.vertex(o, kind, x, y, aux, jaw, 0, 0, set); } if (last >= 0) this.grid(seg + 1, first, last); last = first; }
  }
}

export interface Build { /** A young one: rounder, larger eyes, a bud of a crown, fewer rays. */ young: boolean; seed: number }

export function whaleGeometry({ young, seed }: Build): THREE.BufferGeometry {
  const g = new Clay(), fat = young ? 1.13 : 1, EZ = young ? 3.42 : 3.62, EV = .335, EYE_R = young ? .42 : .36;
  // ── Skin ──
  const wide = (z: number) => SHAPE(z, 1) * mix(1, fat, soft((z - .3) / 2) * soft((12.5 - z) / 4)), top = (z: number) => SHAPE(z, 2) * mix(1, fat, soft((z - 1) / 2) * soft((12.5 - z) / 4)), low = (z: number) => SHAPE(z, 3) * mix(1, fat, soft((z - 3) / 2) * soft((12.5 - z) / 4));
  const relief = (z: number, v: number) => .11 * band(v, 0, .050) * span(z, .35, 2.7, .7) + .050 * band(v, .19, .030) * span(z, .6, 2.7, .6)
    + .05 * spot(z, v, 3.06, .34, 0, .085) - .075 * spot(z, v, 3.18, .15, .034, .012)
    + .19 * band(v, .245 + .012 * Math.sin(z * 2), .042) * span(z, 3.0, 4.7, .7) - .13 * spot(z, v, EZ, .42, EV + .01, .068) + .10 * spot(z, v, EZ + .55, .42, .455, .055) + .09 * band(v, .425, .030) * span(z, 3.0, 4.3, .4)
    + .080 * band(v, .478, .035) * span(z, .05, 3.7, .3)
    + .030 * Math.sin(z * 13 - v * 16) * spot(z, v, EZ + .62, .34, EV + .02, .10) - .055 * band(z, 4.95 + .5 * v, .09) * soft((.42 - v) / .1) - .035 * band(z, 5.35 + .6 * v, .08) * soft((.36 - v) / .1)
    + .26 * spot(z, v, 5.9, 1.05, .43, .12) - .060 * band(v, .105, .045) * span(z, 5.2, 13, 1) + .070 * band(v, 0, .050) * span(z, 5, 13.6, .8) + .10 * band(v, .48, .06) * span(z, 10.4, 14, 1.2)
    + .035 * Math.cos(v * Math.PI * 21) * soft((v - .60) / .06) * span(z, 5, 8.8, 1.2);
  const flat = (z: number) => 2 / mix(2.55, 2.02, soft((z - 2.2) / 3.4));
  const bare = (z: number, w: number): P3 => { const c = Math.cos(w), d = Math.sin(w), my = MOUTH(z, 1), e = flat(z); return [Math.sign(d) * Math.abs(d) ** e * wide(z), c > 0 ? my + c ** e * (top(z) - my) : my - Math.abs(c) ** e * (low(z) + my), z]; };
  const skin = (z: number, w: number): P3 => { const q = bare(z, w), my = MOUTH(z, 1), h = relief(z, Math.abs(w) / Math.PI), l = Math.hypot(q[0], q[1] - my) || 1; return [q[0] * (1 + h / l), q[1] + (q[1] - my) * h / l, z]; };
  const facing = (z: number, w: number): P3 => { const e = .06, a = add(bare(z + e, w), bare(z - e, w), -1), b = add(bare(z, w + e), bare(z, w - e), -1), n = unit(cross(b, a)), q = bare(z, w); return n[0] * q[0] + n[1] * (q[1] - MOUTH(z, 1)) < 0 ? [-n[0], -n[1], -n[2]] : n; };
  { const SEG = 60; let last = -1; for (let z = 0; z <= LONG + .001;) { const first = g.at.length / 3; for (let j = 0; j <= SEG; j++) { const w = j / SEG * TAU - Math.PI; g.vertex(skin(z, w), HIDE, relief(z, Math.abs(w) / Math.PI) * 6, w / Math.PI, 0); } if (last >= 0) g.grid(SEG + 1, first, last); last = first; if (z >= LONG) break; z = Math.min(LONG, z + (z < .3 ? .04 : z < 4.8 ? .075 : .19)); } }
  // ── Lower jaw: a deep scoop with grooves, wider than the upper one, so the mouth line is seen from above; it sinks into the breast. ──
  { const SEG = 52; let last = -1; const jawW = table([[-.16, .12], [-.06, .48], [.12, .78], [.45, 1.04], [.95, 1.27], [1.6, 1.49], [2.3, 1.66], [3, 1.80], [3.7, 1.88], [4.4, 1.90], [5.4, 1.86], [6.6, 1.74], [7.9, 1.46]]), jawD = table([[-.16, .12], [-.06, .36], [.12, .58], [.45, .82], [.95, 1.06], [1.6, 1.32], [2.3, 1.52], [3, 1.67], [3.7, 1.75], [4.6, 1.77], [5.6, 1.70], [6.8, 1.56], [7.9, 1.28]]);
    for (let i = 0; i <= 78; i++) { const z = -.16 + 8.06 * (i / 78) ** 1.15, my = MOUTH(Math.max(0, z), 1), W = jawW(z, 1) * mix(1, fat, soft((z - .3) / 2)), D = jawD(z, 1) * mix(1, fat, soft(z / 2)), hang = 1 - soft((z - 3.6) / 3.0), first = g.at.length / 3;
      for (let j = 0; j <= SEG; j++) { const w = j / SEG * TAU - Math.PI, c = Math.cos(w), d = Math.sin(w), v = Math.abs(w) / Math.PI; let x: number, y: number, groove = 0;
        if (c <= .10) { const e = 2 / 2.2, k = Math.max(0, -c); x = Math.sign(d) * Math.abs(d) ** e * W; y = my - .02 - k ** e * (D + my); groove = Math.cos(v * Math.PI * 23) * soft((v - .60) / .07) * span(z, .7, 8, 1); const l = Math.hypot(x, y) || 1, lip = .075 * band(v, .515, .035) * span(z, 0, 3.8, .4), h = .042 * groove + lip; x *= 1 + h / l; y += (y - my) * h / l; }
        else { const q = Math.min(1, Math.abs(d) ** (2 / 2.2)); x = Math.sign(d) * q * W * .96; y = my - .05 - .55 * (D + my) * (1 - q * q); }
        g.vertex([x, y, z], JAW, groove, w / Math.PI, 0, hang, 0, 0, -1); }
      if (last >= 0) g.grid(SEG + 1, first, last); last = first; } }
  // ── Face ──
  for (const side of [-1, 1]) {
    const w = side * EV * Math.PI, n0 = facing(EZ, w), n = unit([n0[0], n0[1] + .12, n0[2] - .16]), p = add(skin(EZ, w), n, -.02), back: P3 = unit([0, -.10, 1]), s = unit(add(back, n, -(back[0] * n[0] + back[1] * n[1] + back[2] * n[2]))), upv = unit(cross(n, s)), u2: P3 = upv[1] < 0 ? [-upv[0], -upv[1], -upv[2]] : upv;
    { let last = -1; for (let i = 0; i <= 7; i++) { const a = i / 7, first = g.at.length / 3; for (let j = 0; j <= 22; j++) { const q = j / 22 * TAU, x = a * Math.cos(q), y = a * Math.sin(q), o = add(add(add(p, s, x * EYE_R * 1.14), u2, y * EYE_R * .92), n, EYE_R * .52 * Math.sqrt(1 - a * a * .96)); g.vertex(o, EYE, x, y, side); } if (last >= 0) g.grid(23, first, last); last = first; } }
    // The socket: one soft piece from the rim of the lids out into the cheek. An almond opening, heavy above and falling at the outer corner (old, kind),
    // a fold over the lid, a bag under the eye, laughter lines behind it.
    { let last = -1; const A = 56, N = 13, round = 1.52, open = (q: number): P3 => { const c = Math.cos(q), d = Math.sin(q), x = c * 1.02, y = d > 0 ? d ** .8 * (.47 - .10 * c) : -(Math.abs(d) ** .85) * .50; return [x, y - .13 * c - .05, 0]; };
      for (let i = 0; i <= N; i++) { const k = i / N, first = g.at.length / 3; for (let j = 0; j <= A; j++) { const q = j / A * TAU, [ox, oy] = open(q), c = Math.cos(q), d = Math.sin(q), r2 = Math.min(1, (ox / 1.0) ** 2 + (oy / .95) ** 2), out = 1.95 + .55 * Math.max(0, c), x1 = c * out, y1 = d * (d > 0 ? 1.45 : 1.65) - .13 * c;
        const rim = add(add(add(p, s, ox * EYE_R * 1.14), u2, oy * EYE_R * .92), n, EYE_R * (.55 * Math.sqrt(Math.max(.02, 1 - r2 * .8)) + .10)), e = soft(k) * .55 + k * .45, x = mix(ox, x1, k) * EYE_R * 1.14, y = mix(oy, y1, k) * EYE_R * .92, under = add(skin(EZ + x, w - side * y / round), n, 0);
        const fold = (d > 0 ? .10 * band(k, .10, .07) + .115 * band(k, .33, .10) - .06 * band(k, .20, .05) - .05 * band(k, .50, .06) + .05 * band(k, .64, .08) : .10 * band(k, .10, .07) + .07 * band(k, .40, .11) - .05 * band(k, .22, .06)) * (1 - k * .5) + .045 * Math.sin(q * 11 + 1) * band(k, .62, .22) * soft((c - .35) / .3);
        const o = add([mix(rim[0], under[0], e), mix(rim[1], under[1], e), mix(rim[2], under[2], e)], n, EYE_R * fold * 1.7 - (k > .99 ? .03 : 0)); g.vertex(o, LID, k, d, side); } if (last >= 0) { if (side > 0) g.grid(A + 1, first, last); else g.grid(A + 1, first, last); } last = first; } }
    // Brows of an old immortal: silver locks from the ridge over the eye, thrown back.
    const locks = young ? 3 : 8; for (let i = 0; i < locks; i++) { const z = EZ - .62 + (young ? .34 : .20) * i, a = side * (.262 - .006 * i) * Math.PI, q = skin(z, a), m = facing(z, a), long = (young ? 1.1 : 2.7) - .16 * i + .5 * hash(i + seed); g.leaf([add(q, m, -.05), add(add(q, m, .13 + .03 * (i % 3)), [side * .03, .01, .34]), add(add(q, m, .17 + .05 * (i % 2)), [side * (.12 + .04 * (i % 3)), -.02, .48 * long]), add(add(q, m, .10), [side * (.30 + .08 * (i % 2)), -.08, .80 * long]), add(add(q, m, .20), [side * (.36 + .12 * (i % 3)), .02, long])], [0, -.5 * side, .7], .13 + .05 * hash(i + 2), .08, 16, VEIL, 1 + .1 * i, .42, i * 1.3 + side * 2, -2, .22, .8, 1.05); }
    // Shell jewels along the lip and the brow, large to small, never two alike.
    const beads: [number, number, number][] = young ? [[.8, .43, .055], [1.35, .425, .075], [2.0, .42, .06], [2.7, .415, .05]] : [[.42, .42, .05], [.72, .435, .075], [1.10, .43, .055], [1.45, .425, .095], [1.88, .43, .06], [2.28, .425, .08], [2.72, .42, .055], [3.05, .415, .045], [.85, .30, .045], [1.35, .285, .06], [1.95, .28, .05], [4.55, .40, .07], [4.85, .345, .05]];
    beads.forEach(([z, v, r], i) => { const a = side * v * Math.PI, m = facing(z, a); g.dome(add(skin(z, a), m, -.01), m, [0, 0, 1], r * 1.15, r, r * .85, JEWEL, i % 3 === 1 ? 1 : 0); });
    // Barbels: a long pair from the lip, a short pair from the chin.
    g.tube([[side * 1.02, -.12, .78], [side * 1.45, -.02, 1.02], [side * 2.02, .10, 2.2], [side * 2.40, .12, 4.2], [side * 2.28, .02, 6.6], [side * 2.75, .08, 9.2]], u => .044 * (1 - u) ** .8 + .009, 7, 48, VEIL, 3, 1, side, -2);
    g.tube([[side * .72, -.36, .30], [side * 1.12, -.50, .46], [side * 1.62, -.56, 1.4], [side * 1.98, -.50, 3.0], [side * 1.85, -.52, 4.6]], u => .032 * (1 - u) ** .8 + .007, 6, 28, VEIL, 3, .8, side * 2, -2);
    // The diadem: a gold line from the jewel back over the brow.
    g.tube([2.25, 2.55, 2.85, 3.15, 3.55, 4.0, 4.35].map((z, i) => { const a = side * [.030, .075, .125, .165, .185, .175, .13][i]! * Math.PI; return add(skin(z, a), facing(z, a), .015); }), u => .034 * (.55 + .45 * Math.sin(Math.PI * u)), 6, 34, GILT, 0);
  }
  // Baleen: a pearl fringe inside the upper lip, seen when the mouth falls open.
  for (const side of [-1, 1]) { let last = -1; for (let i = 0; i <= 36; i++) { const z = .35 + 3.7 * i / 36, first = g.at.length / 3, my = MOUTH(z, 1), deep = .52 * Math.sin(Math.PI * Math.min(1, .12 + i / 40)) ** .7; for (let j = 0; j <= 3; j++) g.vertex([side * wide(z) * (.90 - .05 * j), my + .02 - deep * j / 3, z], BALEEN, j / 3, i / 36, side); if (last >= 0) g.grid(4, first, last); last = first; } }
  { const z = 2.12, q = skin(z, 0), m = facing(z, 0), r = young ? .19 : .27; g.dome(add(q, m, .02), m, [0, 0, 1], r * 1.25, r, r * .80, JEWEL, 2, 7, 18); g.tube(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * TAU; return add(add(q, [Math.sin(a) * r * 1.10, 0, Math.cos(a) * r * 1.38]), m, .03); }), () => .045, 6, 40, GILT, 0);
    for (const k of [-1, 1]) g.leaf([add(q, m, .02), add(add(q, m, .05), [k * .10, 0, -.62]), add(add(q, m, -.01), [k * .02, -.02, -1.05])], [1, 0, 0], .10, .05, 6, GILT, 0); }
  // ── Crown: coral and horn behind the blowholes, swept back like flames. ──
  { const n = young ? 1 : 3; for (let j = -n; j <= n; j++) { const m = Math.abs(j), z = 4.02 + .10 * m * m, a = j * .235, q = skin(z, a), long = (young ? .75 : 1.85) - .26 * m, out: P3 = unit([Math.sin(a) * 1.15 + j * .05, .62, .90]), p = add(q, out, -.12);
      const pts = [p, add(p, out, long * .38), add(add(p, out, long * .66), [j * .06, -.03, .24 * long]), add(add(p, out, long * .86), [j * .10, .02, .52 * long])]; g.tube(pts, u => (young ? .085 : .125) * (1 - u) ** .62 + .014, 8, 16, CORAL, 0, 0, 0, 0, 1, (w, u) => .16 * Math.cos(w * 3 + u * 5) + .08 * Math.sin(u * 34));
      if (!young) for (const k of m === 3 ? [Math.sign(j)] : [-1, 1]) { const b = pts[1]!; g.tube([add(b, out, -.05), add(b, [k * .16 + j * .03, .14, .10]), add(b, [k * .24 + j * .05, .24, .42])], u => .062 * (1 - u) ** .7 + .010, 6, 8, CORAL, 0, 0, 0, 0, 1, (w, u) => .14 * Math.cos(w * 3 + u * 4)); } } }
  // ── The crest: overlapping plates down the spine. ──
  for (let i = 0, z = 5.15; z < 13.6; i++) { const h = mix(.42, 1, Math.exp(-(((z - 8.6) / 2.6) ** 2))) * (young ? .62 : 1) * mix(1, .5, soft((z - 11) / 2.6)), y = skin(z, 0)[1]; g.leaf([[0, y - .06, z], [0, y + .17 * h, z + .30 * h], [0, y + .40 * h, z + .95 * h], [0, y + .42 * h, z + 1.45 * h]], [1, 0, 0], .80 * h, .16 * h, 8, PLATE, i, 0, 0, 0, .36, .55, 1.25); z += .62 * h + .10; }
  // ── Fins. A fan of rays from a broad root in the shoulder: (across, back) in lengths of the fin; the arm is a thick bone in front of it. ──
  interface Fan { root: (a: number) => P3; ray: (a: number) => number; turn: (a: number) => number; bend: number; set: number; na: number; nb: number; over: number }
  const fan = (side: number, f: Fan) => { let last = -1; for (let i = 0; i <= f.nb; i++) { const b = i / f.nb * f.over, first = g.at.length / 3; for (let j = 0; j <= f.na; j++) { const a = j / f.na, q = f.root(a), r = f.ray(a); let l = 0, k = 0; const N = 8; for (let m = 0; m < N; m++) { const t = (m + .5) / N * b, w = f.turn(a) + f.bend * t * t; l += Math.cos(w) * r * b / N; k += Math.sin(w) * r * b / N; } g.vertex([side * q[0], q[1], q[2]], FIN, b, a, side * f.set, l, k, 0, f.set); } if (last >= 0) g.grid(f.na + 1, first, last); last = first; } };
  const rays = table([[0, 1], [.12, .99], [.28, .90], [.45, .74], [.62, .58], [.8, .44], [1, .33]]);
  const shoulder = (a: number): P3 => { const z = mix(4.75, 7.35, a), w = mix(.46, .53, a) * Math.PI, q = skin(z, w); return [q[0] * .86, q[1], q[2]]; };
  for (const side of [-1, 1]) {
    const big: Fan = { root: shoulder, ray: a => rays(a, 1), turn: a => mix(-.34, 1.40, a ** .88), bend: 1.02 , set: MAIN, na: 66, nb: 30, over: 1.12 };
    fan(side, { ...big, ray: a => rays(a, 1) * (.74 + .10 * a), turn: a => mix(-.02, 1.58, a ** .86), bend: 1.05, set: UNDER, na: 44, nb: 20 });
    fan(side, big);
    // The arm: broad and thick where it leaves the breast, knobs on its leading side, thin at the tip.
    { let last = -1; const N = 44, SEG = 12; for (let i = 0; i <= N; i++) { const b = i / N * 1.0, first = g.at.length / 3; let l = 0, k = 0; for (let m = 0; m < 8; m++) { const t = (m + .5) / 8 * b, w = big.turn(0) + big.bend * t * t; l += Math.cos(w) * b / 8; k += Math.sin(w) * b / 8; }
        const half = mix(1.22, .15, soft(b / .28)) * (1 - .82 * b), thick = mix(.62, .15, soft(b / .34)) * (1 - .8 * b), q = shoulder(Math.min(1, half * .36));
        for (let j = 0; j <= SEG; j++) { const w = j / SEG * TAU, lead = Math.max(0, -Math.cos(w)), knob = lead * .11 * Math.max(0, Math.sin(b * 58 + .6)) ** 2 * soft((b - .10) / .1) * (1 - b); g.vertex([side * q[0], q[1], q[2]], ARM, b, Math.cos(w), side, l, k, 0, MAIN, [Math.cos(w) * half - knob, Math.sin(w) * thick, half * .80]); } if (last >= 0) g.grid(SEG + 1, first, last); last = first; } }
    const small = (z: number, v: number, size: number, set: number) => fan(side, { root: a => { const q = skin(z + a * size * .30, v * Math.PI); return [q[0] * .92, q[1], q[2]]; }, ray: a => size * rays(a, 1) * (1 - .1 * a), turn: a => mix(.28, 1.40, a), bend: .7, set, na: 30, nb: 16, over: 1.12 });
    small(8.7, .50, young ? 2.6 : 3.3, SECOND); small(11.2, .50, young ? 1.4 : 1.9, THIRD);
    // Flukes: a wide crescent with a notch in the middle.
    { let last = -1; const NB = 26, NA = 22, R = young ? 3.1 : 3.7; for (let i = 0; i <= NB; i++) { const b = i / NB, first = g.at.length / 3; for (let j = 0; j <= NA; j++) { const a = j / NA, lead = .95 * b ** 1.25 + .85 * b ** 4, trail = .95 + .42 * Math.sin(Math.PI * Math.min(1, b * 1.1)) + .86 * b ** 3; g.vertex([0, .02, 13.75], FIN, b * .98, a, side * FLUKE, R * b * (1 - .06 * b * b), R * .52 * mix(lead, trail * (.62 + .38 * soft(b / .12)), a), 0, FLUKE); } if (last >= 0) g.grid(NA + 1, first, last); last = first; } }
  }
  // ── Veils behind the tail, hung on the way the whale has come. ──
  const veils = young ? 5 : 7; for (let i = 0; i < veils; i++) { const k = i / (veils - 1) * 2 - 1, long = 4.4 + 1.6 * hash(i + seed) - 1.0 * Math.abs(k); g.leaf([[k * .12, 0, 14.1], [k * 1.0, .03, 15.2], [k * 1.9, 0, 14.6 + long * .55], [k * 2.2 + .3 * hash(i), 0, 14.6 + long]], [1, 0, 0], .62 + .26 * hash(i + 4), .05, 26, VEIL, 2 + .1 * i, 1, i * 1.7, -2, .30, .4, 1.1); }

  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(g.at, 3)); geometry.setAttribute("aKind", new THREE.Float32BufferAttribute(g.kind, 4)); geometry.setAttribute("aFin", new THREE.Float32BufferAttribute(g.fin, 4)); geometry.setIndex(g.index);
  // Smooth normals, welded over the seams of the lofts. For the arm the slot carries its own section instead.
  geometry.computeVertexNormals(); const nor = geometry.getAttribute("normal"), seam = new Map<string, number[]>();
  for (let i = 0; i < nor.count; i++) { const k = g.kind[i * 4]!; if (k !== HIDE && k !== JAW && k !== EYE && k !== JEWEL && k !== LID) continue; const key = k + "|" + [0, 1, 2].map(c => g.at[i * 3 + c]!.toFixed(4)).join(","); const l = seam.get(key); if (l) l.push(i); else seam.set(key, [i]); }
  for (const l of seam.values()) if (l.length > 1) { let x = 0, y = 0, z = 0; for (const i of l) { x += nor.getX(i); y += nor.getY(i); z += nor.getZ(i); } const m = Math.hypot(x, y, z) || 1; for (const i of l) nor.setXYZ(i, x / m, y / m, z / m); }
  for (let i = 0; i < nor.count; i++) { const k = g.kind[i * 4]!; if (k === ARM) nor.setXYZ(i, g.nor[i * 3]!, g.nor[i * 3 + 1]!, g.nor[i * 3 + 2]!); else if (k === FIN) nor.setXYZ(i, 0, 1, 0); }
  return geometry;
}
