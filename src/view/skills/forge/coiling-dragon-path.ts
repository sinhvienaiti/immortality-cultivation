// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon-path.ts sha256 f71c4ee0fabe @24/12/2026
/** The flights of the coiling dragons (Claude, 23/12/2026). A flight is one smooth line, read by distance: the nose runs along it and every
 * part of the body reads the same line further back, so the body always lies in the head's own track. The roll belongs to the line too:
 * in a bend the back turns outwards and the belly to the centre, and that runs down the body by itself. */
import * as THREE from "three";

/** Metres between samples; samples a line can hold; lines in the texture (the great one, two small ones, two shadows of the charge, the second of which is the ghost afterwards). */
export const STEP = .25, CAP = 1024, LINES = 5;

const clamp = (x: number) => Math.max(0, Math.min(1, x));

export class Flight {
  readonly p = new Float32Array(CAP * 3);
  readonly t = new Float32Array(CAP * 3);
  readonly u = new Float32Array(CAP * 3);
  n = 0;
  length = 0;
  /** Distance of the nose at each 1/120 s. */
  private readonly run = new Float32Array(2400);
  private ticks = 0;
  /** Speed at the end, for the body that still pours in. */
  exit = 0;

  /** `raw`: x, y, z triples along the wanted line. `soft`: metres of smoothing. `lean`: how far a bend rolls the back outwards. `back`: where the back points at the start. */
  bake(raw: readonly number[], soft: number, lean: number | ((d: number) => number), back: readonly [number, number, number] = [0, 1, 0]) {
    let line = resample(raw, STEP);
    line = blur(line, soft / STEP);
    line = resample(line, STEP);
    const n = this.n = Math.min(CAP, line.length / 3), { p, t, u } = this;
    for (let i = 0; i < n * 3; i++) p[i] = line[i]!;
    this.length = (n - 1) * STEP;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3;
      const x = p[b]! - p[a]!, y = p[b + 1]! - p[a + 1]!, z = p[b + 2]! - p[a + 2]!, l = Math.hypot(x, y, z) || 1;
      t[i * 3] = x / l; t[i * 3 + 1] = y / l; t[i * 3 + 2] = z / l;
    }
    // Bend of the line, as a smooth vector: which way and how hard it turns.
    const bend: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), d = (b - a) * STEP || 1;
      for (let c = 0; c < 3; c++) bend.push((t[b * 3 + c]! - t[a * 3 + c]!) / d);
    }
    const soft2 = blur(bend, 2.2 / STEP);
    // The back: up in the straight, outwards in a bend; it follows with a lag along the line, so it never flips.
    let [ux, uy, uz] = back;
    for (let i = 0; i < n; i++) {
      const tx = t[i * 3]!, ty = t[i * 3 + 1]!, tz = t[i * 3 + 2]!;
      const roll = typeof lean === "number" ? lean : lean(i * STEP); let gx = -soft2[i * 3]! * roll, gy = 1 - soft2[i * 3 + 1]! * roll * .35, gz = -soft2[i * 3 + 2]! * roll;
      const g = gx * tx + gy * ty + gz * tz; gx -= tx * g; gy -= ty * g; gz -= tz * g;
      const size = Math.hypot(gx, gy, gz), k = (1 - Math.exp(-STEP / 1.5)) * clamp(size * 1.4), c = ux * tx + uy * ty + uz * tz;
      ux -= tx * c; uy -= ty * c; uz -= tz * c;
      let l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      if (size > 1e-4) { ux += (gx / size - ux) * k; uy += (gy / size - uy) * k; uz += (gz / size - uz) * k; }
      l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      u[i * 3] = ux; u[i * 3 + 1] = uy; u[i * 3 + 2] = uz;
    }
    const smooth = blur(Array.from(u.subarray(0, n * 3)), 1.4 / STEP);
    for (let i = 0; i < n; i++) {
      const a = i * 3; let x = smooth[a]!, y = smooth[a + 1]!, z = smooth[a + 2]!; const c = x * t[a]! + y * t[a + 1]! + z * t[a + 2]!;
      x -= t[a]! * c; y -= t[a + 1]! * c; z -= t[a + 2]! * c; const l = Math.hypot(x, y, z) || 1; u[a] = x / l; u[a + 1] = y / l; u[a + 2] = z / l;
    }
  }

  /** The clock: `speed(d)` metres a second at distance d, scaled so that the nose needs exactly `seconds` from `from` to the end. */
  time(speed: (d: number) => number, from: number, seconds: number) {
    let need = 0; const dd = .05;
    for (let d = from; d < this.length; d += dd) need += dd / speed(d + dd * .5);
    const k = need / seconds; let d = from; this.ticks = Math.min(this.run.length, Math.round(seconds * 120) + 1);
    for (let i = 0; i < this.ticks; i++) {
      this.run[i] = Math.min(this.length, d);
      const v = speed(Math.min(d, this.length)) * k, w = speed(Math.min(this.length, d + v / 240)) * k; d += w / 120; // midpoint
    }
    this.run[this.ticks - 1] = this.length; this.exit = speed(this.length) * k;
    return k;
  }
  /** Distance of the nose `s` seconds after the start; past the end it keeps the speed it had. */
  at(s: number) {
    const x = s * 120, last = this.ticks - 1; if (x <= 0) return this.run[0]! + s * (this.run[1]! - this.run[0]!) * 120; if (x >= last) return this.length + (s - last / 120) * this.exit;
    const i = Math.floor(x), f = x - i; return this.run[i]! + (this.run[i + 1]! - this.run[i]!) * f;
  }
  speed(s: number) { return (this.at(s + 1 / 120) - this.at(s - 1 / 120)) * 60; }

  point(d: number, out: THREE.Vector3) { return this.read(this.p, d, out, true); }
  way(d: number, out: THREE.Vector3) { return this.read(this.t, d, out, false); }
  back(d: number, out: THREE.Vector3) { return this.read(this.u, d, out, false); }
  private read(a: Float32Array, d: number, out: THREE.Vector3, place: boolean) {
    const x = Math.max(0, Math.min(this.n - 1.001, d / STEP)), i = Math.floor(x), f = x - i, j = i * 3;
    out.set(a[j]! + (a[j + 3]! - a[j]!) * f, a[j + 1]! + (a[j + 4]! - a[j + 1]!) * f, a[j + 2]! + (a[j + 5]! - a[j + 2]!) * f);
    if (place) { const past = d - x * STEP; if (Math.abs(past) > 1e-3) { const k = i * 3; out.x += this.t[k]! * past; out.y += this.t[k + 1]! * past; out.z += this.t[k + 2]! * past; } }
    return out;
  }
}

/** Points at even distance along a polyline. */
function resample(raw: readonly number[], step: number): number[] {
  const out = [raw[0]!, raw[1]!, raw[2]!]; let left = step;
  for (let i = 3; i < raw.length; i += 3) {
    let ax = raw[i - 3]!, ay = raw[i - 2]!, az = raw[i - 1]!; const bx = raw[i]!, by = raw[i + 1]!, bz = raw[i + 2]!;
    let d = Math.hypot(bx - ax, by - ay, bz - az);
    while (d >= left) { const k = left / d; ax += (bx - ax) * k; ay += (by - ay) * k; az += (bz - az) * k; out.push(ax, ay, az); d -= left; left = step; }
    left -= d;
  }
  return out;
}

/** Gaussian along the line; the ends run on straight, so they stay where they are. */
function blur(line: readonly number[], sigma: number): number[] {
  const n = line.length / 3, r = Math.ceil(sigma * 3), w: number[] = [], out = new Array<number>(line.length); let sum = 0;
  for (let j = -r; j <= r; j++) { const v = Math.exp(-.5 * (j / sigma) ** 2); w.push(v); sum += v; }
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let j = -r; j <= r; j++) {
      const k = i + j;
      v += w[j + r]! * (k < 0 ? 2 * line[c]! - line[Math.min(n - 1, -k) * 3 + c]! : k >= n ? 2 * line[(n - 1) * 3 + c]! - line[Math.max(0, 2 * (n - 1) - k) * 3 + c]! : line[k * 3 + c]!);
    }
    out[i * 3 + c] = v / sum;
  }
  return out;
}

/** All lines in one texture: a row each for place, way and back. */
export class FlightTexture {
  readonly flights = Array.from({ length: LINES }, () => new Flight());
  readonly data = new Float32Array(CAP * LINES * 3 * 4);
  readonly texture = new THREE.DataTexture(this.data, CAP, LINES * 3, THREE.RGBAFormat, THREE.FloatType);
  upload() {
    this.flights.forEach((f, l) => [f.p, f.t, f.u].forEach((a, r) => {
      const at = (l * 3 + r) * CAP * 4;
      for (let i = 0; i < CAP; i++) { const j = Math.min(Math.max(0, f.n - 1), i) * 3; this.data[at + i * 4] = a[j]!; this.data[at + i * 4 + 1] = a[j + 1]!; this.data[at + i * 4 + 2] = a[j + 2]!; this.data[at + i * 4 + 3] = f.n; }
    }));
    this.texture.needsUpdate = true;
  }
}

const soft = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };

const spline = (raw: number[], pts: readonly (readonly [number, number, number])[]) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q)), false, "centripetal"), n = pts.length * 24, v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { curve.getPoint(i / n, v); raw.push(v.x, v.y, v.z); }
};

/** The great dragon: out of the floor by the hero, up and wide past the camera and the west side, down into the coil round `c` (seen from
 * above it runs west, north, east, south), then up over the ring in one arch and down into its middle. */
export function greatFlight(f: Flight, from: THREE.Vector3, c: THREE.Vector3, R: number, turns: number) {
  const raw: number[] = [], join = Math.PI * 1.62, leave = Math.PI * 2 * turns + Math.PI * .66, low = 2.7;
  const ring = (a: number, r: number, y: number) => [c.x + r * Math.cos(a) * 1.08, y, c.z + r * Math.sin(a) * .96] as const;
  // It comes out of the floor on a slant, across the shot, so the first thing seen of it is its face from the side.
  for (let i = 0; i <= 10; i++) raw.push(from.x + (10 - i) * .62, -(10 - i) * .66, from.z);
  spline(raw, [[from.x, 0, from.z], [from.x - 2.3, 2.6, from.z], [from.x - 4.9, 5.0, from.z + .1], [from.x - 7.6, 6.5, from.z + .1], [c.x - 12.6, 6.8, c.z + 4.6], [c.x - 14.0, 5.9, c.z + .4], [c.x - 11.2, 4.7, c.z - 5.2], ring(join - .30, R * 1.20, 3.9), ring(join, R * 1.10, low + .7)]);
  const m = 360, turn = leave + Math.PI * 2 - join; // from the join, round to the leaving point `turns` laps on
  for (let i = 1; i <= m; i++) { const k = i / m, a = join + turn * k; raw.push(...ring(a, R * (1.10 - .20 * k), low + .7 * (1 - soft(k * 3)) + 1.1 * soft(k * 1.1) + .4 * Math.sin(a * 2 + .4) * soft(k * 3) * soft((1 - k) * 5))); }
  spline(raw, [ring(leave, R * .90, low + 1.1), ring(leave + .55, R * .98, 5.0), [c.x - R * 1.14, 6.8, c.z + .6], [c.x - R * .90, 8.5, c.z - 1.5], [c.x - R * .42, 8.7, c.z - 1.5], [c.x - .8, 6.8, c.z - .8], [c.x, 4, c.z - .3], [c.x, 0, c.z]]);
  f.bake(raw, 1.8, d => 3 + 14 * soft((d - 20) / 16), [.68, .73, 0]);
}

/** A small one: out of the ground under the coil, round the other way inside it, then up and into the middle with the great one. */
export function smallFlight(f: Flight, c: THREE.Vector3, R: number, turns: number, phase: number) {
  const raw: number[] = [], m = 300, total = turns * Math.PI * 2, at = (a: number, r: number, y: number) => [c.x + r * Math.cos(a) * 1.05, y, c.z + r * Math.sin(a) * .96] as const;
  for (let i = 0; i <= 8; i++) raw.push(...at(phase, R, -5.2 + i * .65));
  spline(raw, [at(phase, R, 0), at(phase - .12, R, 1.2), at(phase - .45, R, 2.0)]);
  for (let i = 1; i <= m; i++) { const k = i / m, a = phase - .45 - total * k; raw.push(...at(a, R * (1 + .10 * Math.sin(a * 1.5 + phase)), 2.0 + .55 * Math.sin(a * 2 + phase) * soft(k * 4) * soft((1 - k) * 5))); }
  const e = phase - .45 - total;
  spline(raw, [at(e, R, 2), at(e - .6, R * 1.02, 3.0), at(e - 1.25, R * .92, 4.7), at(e - 2.0, R * .60, 5.4), at(e - 2.6, R * .22, 4.0), [c.x, 2, c.z], [c.x, 0, c.z]]);
  f.bake(raw, .8, 9);
}

/** What is left of it: out of the hole, a loose rising spiral towards the sky. */
export function ghostFlight(f: Flight, c: THREE.Vector3, eye: THREE.Vector3) {
  const raw: number[] = [];
  for (let i = 0; i <= 12; i++) raw.push(c.x, -9 + i * .9, c.z);
  for (let i = 0; i <= 260; i++) { const k = i / 260, a = -.4 + k * Math.PI * 2.7, r = 6.6 * soft(k * 3.2) * (1 - .10 * k); raw.push(c.x + r * Math.cos(a) * 1.25, 2 + 8.2 * soft(k * 1.15) ** .8, c.z + r * Math.sin(a) * .72 + (eye.z - c.z) * .085 * k); }
  f.bake(raw, 1.7, 13, [0, 0, -1]);
}

/** The two shadows that circle in the breath of the charge and sink into the place it will burst from. */
export function shadowFlight(f: Flight, at: THREE.Vector3, phase: number) {
  const raw: number[] = [], m = 160;
  for (let i = 0; i <= m; i++) { const k = i / m, a = phase + Math.PI * 2.5 * k, r = 5.4 * (1 - .74 * soft(k * .95)); raw.push(at.x + r * Math.cos(a) * 1.05, .7 + 2.5 * soft(k * 1.2), at.z + r * Math.sin(a) * .9); }
  const x = raw[raw.length - 3]!, y = raw[raw.length - 2]!, z = raw[raw.length - 1]!;
  spline(raw, [[x, y, z], [at.x + (x - at.x) * .4, y + .2, at.z + (z - at.z) * .3], [at.x, 1.6, at.z], [at.x, 0, at.z]]);
  f.bake(raw, .7, 7);
}
