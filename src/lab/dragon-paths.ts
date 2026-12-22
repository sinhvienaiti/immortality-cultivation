/** Dragon head paths for motion demo v3 (DRAGON_MOTION_DESIGN_2026-12-06 + "Sửa sau phản biện"). Pure math, no three.
 * A path is built from circular arcs, spirals, pursuit turns (fixed radius, then straight) and climbs, sampled every
 * 5 cm, smoothed over ~0.5 m so curvature ramps instead of jumping, then resampled by arc length. Each sample carries a
 * target speed and a bank angle (fixed 25° in a turn, carried 0.15 L behind). */
export interface Vec { x: number; y: number; z: number }
const STEP = 0.05;

export class PathBuilder {
  readonly pts: Vec[] = []; readonly spd: number[] = []; readonly marks = new Map<string, number>();
  private x: number; private y: number; private z: number; private h: number; private v = 6;
  /** h: heading in the XZ plane, direction (cos h, sin h). Positive sweeps turn from +x toward +z. */
  constructor(x: number, y: number, z: number, h: number) { this.x = x; this.y = y; this.z = z; this.h = h; this.push(); }
  get pos(): Vec { return { x: this.x, y: this.y, z: this.z }; }
  get heading(): number { return this.h; }
  private push(): void { this.pts.push({ x: this.x, y: this.y, z: this.z }); this.spd.push(this.v); }
  speed(v: number): this { this.v = v; return this; }
  mark(name: string): this { this.marks.set(name, this.pts.length - 1); return this; }
  line(len: number, yTo = this.y): this {
    const n = Math.max(1, Math.round(len / STEP)), y0 = this.y;
    for (let i = 1; i <= n; i++) { this.x += Math.cos(this.h) * len / n; this.z += Math.sin(this.h) * len / n; this.y = y0 + (yTo - y0) * i / n; this.push(); }
    return this;
  }
  arc(r: number, sweep: number, yTo = this.y): this {
    const len = Math.abs(sweep) * r, n = Math.max(1, Math.round(len / STEP)), y0 = this.y, dh = sweep / n;
    for (let i = 1; i <= n; i++) {
      this.h += dh / 2; this.x += Math.cos(this.h) * len / n; this.z += Math.sin(this.h) * len / n; this.h += dh / 2;
      this.y = y0 + (yTo - y0) * i / n; this.push();
    }
    return this;
  }
  /** Pure pursuit: turn at radius r toward target() until it is ahead, then fly straight; stops within 0.2 m. */
  steer(target: () => { x: number; z: number }, r: number, yTo = this.y, aim = false, maxLen = 80): this {
    const t0 = target(), d0 = Math.hypot(t0.x - this.x, t0.z - this.z), y0 = this.y;
    for (let s = 0; s < maxLen; s += STEP) {
      const t = target(), dx = t.x - this.x, dz = t.z - this.z, dist = Math.hypot(dx, dz);
      if (dist < 0.2) break;
      let diff = Math.atan2(dz, dx) - this.h; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (aim && Math.abs(diff) < 0.01) break;
      this.h += Math.max(-STEP / r, Math.min(STEP / r, diff));
      this.x += Math.cos(this.h) * STEP; this.z += Math.sin(this.h) * STEP;
      this.y = y0 + (yTo - y0) * Math.min(1, Math.max(0, 1 - dist / Math.max(d0, 1e-3))); this.push();
    }
    if (!aim) this.y = yTo;
    return this;
  }
  steerTo(tx: number, tz: number, r: number, yTo = this.y): this { return this.steer(() => ({ x: tx, z: tz }), r, yTo); }
  /** Turn at radius r until (tx, tz) is dead ahead; returns the straight distance left to it. */
  aimAt(tx: number, tz: number, r: number, yTo = this.y): number { this.steer(() => ({ x: tx, z: tz }), r, yTo, true); return Math.hypot(tx - this.x, tz - this.z); }
  /** Map every sample (mirror or rotate a path built in local coordinates). */
  /** Uniform scale about (cx, 0, cz): positions, heights and speeds (so durations stay the same). */
  scaleAbout(cx: number, cz: number, k: number): this {
    this.pts.forEach((p, i) => { this.pts[i] = { x: cx + (p.x - cx) * k, y: p.y * k, z: cz + (p.z - cz) * k }; });
    this.spd.forEach((v, i) => { this.spd[i] = v * k; }); return this;
  }
  map(fn: (p: Vec) => Vec): this { this.pts.forEach((p, i) => { this.pts[i] = fn(p); }); return this; }
  /** Enter a circle of radius r0 around (cx, cz) tangentially (pursuit turn radius rt), then spiral to r1 over sweep. */
  orbit(cx: number, cz: number, r0: number, r1: number, sweep: number, rt: number, yEntry: number, yTo: number): this {
    const dir = Math.sign(sweep);
    const tangent = (): { x: number; z: number } => {
      const dx = this.x - cx, dz = this.z - cz, d = Math.max(Math.hypot(dx, dz), r0 + 1e-3), base = Math.atan2(dz, dx), a = Math.acos(r0 / d);
      for (const phi of [base + a, base - a]) {
        const px = cx + r0 * Math.cos(phi), pz = cz + r0 * Math.sin(phi), mx = -Math.sin(phi) * dir, mz = Math.cos(phi) * dir;
        if ((px - this.x) * mx + (pz - this.z) * mz > 0) return { x: px, z: pz };
      }
      return { x: cx + r0 * Math.cos(base), z: cz + r0 * Math.sin(base) };
    };
    if (Math.hypot(this.x - cx, this.z - cz) > r0 + 0.3) this.steer(tangent, rt, yEntry);
    return this.spiral(cx, cz, r1, sweep, yTo);
  }
  /** Spiral around (cx, cz) from the current polar angle and radius to radius r1 over sweep. */
  spiral(cx: number, cz: number, r1: number, sweep: number, yTo = this.y): this {
    const a0 = Math.atan2(this.z - cz, this.x - cx), r0 = Math.hypot(this.x - cx, this.z - cz), y0 = this.y;
    const len = Math.abs(sweep) * (r0 + r1) / 2, n = Math.max(1, Math.round(len / STEP));
    for (let i = 1; i <= n; i++) {
      const k = i / n, a = a0 + sweep * k, r = r0 + (r1 - r0) * (1 - Math.cos(Math.PI * k)) / 2; // radius eased: tangent at both ends
      const nx = cx + r * Math.cos(a), nz = cz + r * Math.sin(a);
      this.h = Math.atan2(nz - this.z, nx - this.x); this.x = nx; this.z = nz; this.y = y0 + (yTo - y0) * k; this.push();
    }
    return this;
  }
  /** Bend from level flight into a vertical climb at radius r, then rise rise metres. */
  climb(r: number, rise: number): this {
    const fx = Math.cos(this.h), fz = Math.sin(this.h), x0 = this.x, z0 = this.z, y0 = this.y, n = Math.round(r * Math.PI / 2 / STEP);
    for (let i = 1; i <= n; i++) { const th = (i / n) * Math.PI / 2; this.x = x0 + fx * r * Math.sin(th); this.z = z0 + fz * r * Math.sin(th); this.y = y0 + r * (1 - Math.cos(th)); this.push(); }
    const y1 = this.y, m = Math.round(rise / STEP);
    for (let i = 1; i <= m; i++) { this.y = y1 + rise * i / m; this.push(); }
    return this;
  }
  build(opts: { lengthM: number; bankDeg?: number }): DragonPath { return new DragonPath(this.pts, this.spd, this.marks, opts.lengthM, opts.bankDeg ?? 25); }
}

export class DragonPath {
  readonly p: Float32Array; readonly s: Float32Array; readonly b: Float32Array; readonly n: number; readonly total: number;
  readonly marks = new Map<string, number>(); readonly bounds: number[];
  constructor(raw: Vec[], speeds: number[], marks: Map<string, number>, lengthM: number, bankDeg: number) {
    // Smooth: four moving-average passes over ±0.25 m; ends held so targets are still hit exactly.
    let xs = raw.map(p => p.x), ys = raw.map(p => p.y), zs = raw.map(p => p.z);
    const w = Math.round(0.25 / STEP);
    const blur = (a: number[]): number[] => a.map((v, i) => {
      if (i < w || i >= a.length - w) return v;
      let sum = 0; for (let j = -w; j <= w; j++) sum += a[i + j]!; return sum / (2 * w + 1);
    });
    for (let pass = 0; pass < 4; pass++) { xs = blur(xs); ys = blur(ys); zs = blur(zs); }
    const cum = [0];
    for (let i = 1; i < xs.length; i++) cum.push(cum[i - 1]! + Math.hypot(xs[i]! - xs[i - 1]!, ys[i]! - ys[i - 1]!, zs[i]! - zs[i - 1]!));
    this.total = cum[cum.length - 1]!; this.n = Math.max(2, Math.ceil(this.total / STEP) + 1);
    this.p = new Float32Array(this.n * 3); this.s = new Float32Array(this.n); this.b = new Float32Array(this.n);
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const d = Math.min(this.total, i * STEP);
      while (j < cum.length - 2 && cum[j + 1]! < d) j++;
      const f = (d - cum[j]!) / Math.max(1e-6, cum[j + 1]! - cum[j]!);
      this.p[i * 3] = xs[j]! + (xs[j + 1]! - xs[j]!) * f; this.p[i * 3 + 1] = ys[j]! + (ys[j + 1]! - ys[j]!) * f; this.p[i * 3 + 2] = zs[j]! + (zs[j + 1]! - zs[j]!) * f;
      this.s[i] = speeds[f < 0.5 ? j : j + 1]!;
    }
    for (const [k, idx] of marks) this.marks.set(k, cum[Math.min(idx, cum.length - 1)]!);
    // Signed XZ curvature (dh/ds) over ±0.5 m → target bank ±bankDeg once the radius is under 8 m.
    const raw2 = new Float32Array(this.n), k = Math.round(0.5 / STEP), max = bankDeg * Math.PI / 180;
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - k), c = Math.min(this.n - 1, i + k);
      const h1 = Math.atan2(this.p[i * 3 + 2]! - this.p[a * 3 + 2]!, this.p[i * 3]! - this.p[a * 3]!);
      const h2 = Math.atan2(this.p[c * 3 + 2]! - this.p[i * 3 + 2]!, this.p[c * 3]! - this.p[i * 3]!);
      const horiz = Math.hypot(this.p[c * 3]! - this.p[a * 3]!, this.p[c * 3 + 2]! - this.p[a * 3 + 2]!);
      const dh = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)), curv = horiz > 0.3 ? dh / (horiz / 2) : 0;
      raw2[i] = Math.max(-1, Math.min(1, curv * 8)) * max;
    }
    // Carry the roll: a causal average over the last 0.15 L of path.
    const lag = Math.max(1, Math.round(0.15 * lengthM / STEP));
    let acc = 0;
    for (let i = 0; i < this.n; i++) { acc += raw2[i]!; if (i >= lag) acc -= raw2[i - lag]!; this.b[i] = acc / Math.min(i + 1, lag); }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < this.n; i++) { minX = Math.min(minX, this.p[i * 3]!); maxX = Math.max(maxX, this.p[i * 3]!); minZ = Math.min(minZ, this.p[i * 3 + 2]!); maxZ = Math.max(maxZ, this.p[i * 3 + 2]!); }
    this.bounds = [minX, maxX, minZ, maxZ];
  }
  private idx(d: number): [number, number] { const f = Math.max(0, Math.min(this.n - 1.0001, d / STEP)); const i = Math.floor(f); return [i, f - i]; }
  /** Point at distance d; beyond either end, straight extrapolation along the end tangent. */
  point(d: number, out: Vec): Vec {
    if (d < 0 || d > this.total) {
      const end = d > this.total, t = this.tangent(end ? this.total : 0, { x: 0, y: 0, z: 0 }), o = end ? d - this.total : d;
      this.point(end ? this.total : 0, out); out.x += t.x * o; out.y += t.y * o; out.z += t.z * o; return out;
    }
    const [i, f] = this.idx(d), a = i * 3, b = a + 3;
    out.x = this.p[a]! + (this.p[b]! - this.p[a]!) * f; out.y = this.p[a + 1]! + (this.p[b + 1]! - this.p[a + 1]!) * f; out.z = this.p[a + 2]! + (this.p[b + 2]! - this.p[a + 2]!) * f;
    return out;
  }
  tangent(d: number, out: Vec): Vec {
    const c = Math.max(0.1, Math.min(this.total - 0.1, d)), a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    this.point(c - 0.1, a); this.point(c + 0.1, b);
    const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) || 1; out.x = (b.x - a.x) / l; out.y = (b.y - a.y) / l; out.z = (b.z - a.z) / l; return out;
  }
  speedAt(d: number): number { return this.s[this.idx(d)[0]]!; }
  bankAt(d: number): number { return d < 0 || d > this.total ? 0 : this.b[this.idx(d)[0]]!; }
  /** Tightest XZ turning radius between distances a and b (metres), for the min-bend check. */
  minRadius(a = 0, b = this.total): number {
    let min = Infinity; const k = Math.round(0.5 / STEP);
    for (let i = Math.max(k, Math.round(a / STEP)); i < Math.min(this.n - k, Math.round(b / STEP)); i++) {
      const ax = this.p[(i - k) * 3]!, az = this.p[(i - k) * 3 + 2]!, bx = this.p[i * 3]!, bz = this.p[i * 3 + 2]!, cx = this.p[(i + k) * 3]!, cz = this.p[(i + k) * 3 + 2]!;
      const area = Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) / 2, la = Math.hypot(bx - ax, bz - az), lb = Math.hypot(cx - bx, cz - bz), lc = Math.hypot(cx - ax, cz - az);
      if (la < 0.3 || lb < 0.3) continue; // vertical stretch
      if (area > 1e-6) min = Math.min(min, la * lb * lc / (4 * area));
    }
    return min;
  }
}
