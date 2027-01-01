import type { Vector3 } from "three";
import type { SoulProjection } from "../../ui/soul-layout";

/** How a soul moves (owner, round 5, 27/12: "đơ, khựng, không nhất quán góc chuyển động"). Metres, seconds; no drawing here. */
const sat = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, t: number) => { const k = sat((t - a) / (b - a)); return k * k * (3 - 2 * k); };

/** One bend from a place to a place, in the screen's plane; read by the share of its length already flown. */
const PARTS = 32;
export class Arc {
  protected readonly c = new Float32Array(8);
  protected readonly gone = new Float32Array(PARTS + 1);
  length = 0;
  /**
   * From (x0, y0) to (x3, y3). It leaves `leave` radians to the left of the straight way and comes in `come` radians to the right of
   * its end's: same signs, so it never bends back, and turns `leave + come` in all. `a`, `b`: how long it holds either heading.
   */
  lay(x0: number, y0: number, x3: number, y3: number, leave: number, come: number, a = .36, b = .36) {
    const { c, gone } = this, dx = x3 - x0, dy = y3 - y0, far = Math.max(1e-3, Math.hypot(dx, dy)), way = Math.atan2(dy, dx);
    c[0] = x0; c[1] = y0; c[6] = x3; c[7] = y3;
    c[2] = x0 + Math.cos(way + leave) * far * a; c[3] = y0 + Math.sin(way + leave) * far * a;
    c[4] = x3 - Math.cos(way - come) * far * b; c[5] = y3 - Math.sin(way - come) * far * b;
    let x = x0, y = y0; gone[0] = 0;
    for (let i = 1; i <= PARTS; i++) { this.on(i / PARTS); gone[i] = gone[i - 1]! + Math.hypot(this.x - x, this.y - y); x = this.x; y = this.y; }
    this.length = gone[PARTS]!;
    return this;
  }
  x = 0;
  y = 0;
  protected on(u: number) {
    const { c } = this, n = 1 - u, p = n * n * n, q = 3 * n * n * u, r = 3 * n * u * u, s = u * u * u;
    this.x = c[0]! * p + c[2]! * q + c[4]! * r + c[6]! * s; this.y = c[1]! * p + c[3]! * q + c[5]! * r + c[7]! * s;
  }
  /** Sets x, y to the place `share` (0..1) of the way along. */
  at(share: number) {
    const { gone } = this, want = sat(share) * this.length;
    let i = 1; while (i < PARTS && gone[i]! < want) i++;
    this.on((i - 1 + sat((want - gone[i - 1]!) / Math.max(1e-6, gone[i]! - gone[i - 1]!))) / PARTS);
    return this;
  }
}

/** Share of the way flown at a share of the time, from a speed drawn as one hill. */
export function hill(speed: (k: number) => number) {
  const N = 128, sum = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) sum[i] = sum[i - 1]! + speed((i - .5) / N);
  return (k: number) => { const x = sat(k) * N, i = Math.min(N - 1, Math.floor(x)); return (sum[i]! + (sum[i + 1]! - sum[i]!) * (x - i)) / sum[N]!; };
}
/** To its word: a short wind-up, off, and one long soft stop along the letters. */
export const coming = hill(k => k ** 2.2 * (1 - k) ** 1.75);
/** Home: slowly out of the fire, then faster and faster to the end. */
export const homing = hill(k => Math.exp(2.1 * k) - 1);

/** Points along a tail; the shader draws one smooth line through them. */
export const KNOTS = 8;
const KEEP = 64, GAP = 1 / 90;
let serial = 0;

/**
 * One small fire: a heart, and the gas it has given off. Every bit of gas stays where it was given off and only rises, so the
 * tongues stand up over a fire at rest, lie on the flown way behind one that flies, and swing between the two by themselves.
 */
export class Flame {
  /** New for every life; 0 when free. */
  key = 0;
  seed = 0;
  clip = 0;
  flip = 1;
  /** Its picture runs in real time: frames a second, and where it began. */
  rate = 33;
  phase = 0;
  x = 0;
  y = 0;
  z = 0;
  /** Metres a second, a little late. */
  speed = 0;
  /** 0..1: how much it flies, never quicker than its pictures may come and go (nine frames). */
  fast = 0;
  /** That limit: share a second. */
  quick = 6.4;
  /** Its gas may climb: only over a fire that has come to rest, or its tongues would turn over at every start. */
  airy = false;
  /** Metres flown in the last step. */
  step = 0;
  /** Way flown since the last bit of fire was left behind. */
  left = 0;
  /** How long until the next, a little different each time. */
  next = 1;
  shed = 0;
  /** How far all its gas has risen, and how fast it does now. */
  private risen = 0;
  private lift = 0;
  /** 1: what hung over it before a start has been drawn into its heart; it sets off round, and its tail grows out of the way flown. */
  protected drawn = 0;
  private flown = 0;
  protected round = 1;
  private off = false;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private since = 0;
  /** Way and age of a bit of gas: xyz, risen when it was given off. */
  private readonly gas = new Float32Array(KEEP * 4);
  private readonly old = new Uint8Array(KEEP);
  private top = 0;
  private count = 0;
  private readonly px = new Float32Array(KEEP + 1);
  private readonly py = new Float32Array(KEEP + 1);

  /** (bx, by, bz): which way its first tongues point, and how fast they were flown: the way it seems to come from. */
  light(seed: number, x: number, y: number, z: number, bx = 0, by = 1, bz = 0) {
    this.key = ++serial; this.seed = seed; this.clip = Math.floor(seed * 61) % 3; this.flip = seed * 7 % 1 < .5 ? 1 : -1; this.rate = 33; this.phase = seed * 131;
    this.x = x; this.y = y; this.z = z; this.speed = this.fast = this.step = this.left = this.shed = this.risen = this.since = this.flown = 0; this.drawn = by > .9 ? 0 : 1; this.off = !(by > .9);
    this.next = 1; this.quick = 6.4; this.round = .42; this.airy = by > .9; this.lift = this.airy ? RISE : 0;
    this.top = this.count = 0;
    for (let i = 24; i > 0; i--) {
      if (this.off) this.give(x + bx * i * .08, y + by * i * .08, z + bz * i * .08);
      else { this.give(x, y, z); this.gas[this.top * 4 + 3] = -i * .14; }
    }
    return this;
  }
  private give(x: number, y: number, z: number) {
    this.top = (this.top + 1) % KEEP; this.count = Math.min(KEEP, this.count + 1); this.since = 0;
    const j = this.top * 4; this.gas[j] = x; this.gas[j + 1] = y; this.gas[j + 2] = z; this.gas[j + 3] = this.risen; this.old[this.top] = 0;
  }
  /** Before a new start: what hangs over it now will be drawn into its heart. */
  gather() { this.round = ROUND; this.old.fill(1); this.ox = this.x; this.oy = this.y; this.oz = this.z; this.drawn = this.flown = 0; this.off = true; this.airy = false; this.lift = 0; }
  go(x: number, y: number, z: number, dt: number) {
    if (dt <= 0) return;
    const step = this.step = Math.hypot(x - this.x, y - this.y, z - this.z), now = step / dt;
    this.since += dt;
    if (this.since >= GAP) this.give(this.x, this.y, this.z);
    this.x = x; this.y = y; this.z = z;
    this.speed += (now - this.speed) * (1 - Math.exp(-dt / .035));
    // Hot gas climbs only out of a fire that is almost still; in flight it is mixed into the air at once.
    this.lift += ((this.airy ? RISE * (1 - smooth(.4, 2.6, this.speed)) : 0) - this.lift) * (1 - Math.exp(-dt / .09));
    this.risen += this.lift * dt; if (this.off) this.drawn = Math.min(1, this.drawn + dt / .10); this.left += step; this.flown += step;
    const want = smooth(1.2, 8.5, this.speed) - this.fast, most = dt * this.quick;
    this.fast += Math.max(-most, Math.min(most, want));
  }
  /**
   * Writes KNOTS points, evenly spaced over up to `length` metres of its gas, right of and above the heart as the screen sees them,
   * and returns how long that is: a fire that has only just set off has a short tail. `sway`: how much the tail swings by itself.
   */
  lay(out: Float32Array, o: number, length: number, c: SoulProjection, clock: number, sway: number) {
    const { px, py, gas } = this, m = c.vp.elements, w = m[3]! * this.x + m[7]! * this.y + m[11]! * this.z + m[15]!;
    const hx = (m[0]! * this.x + m[4]! * this.y + m[8]! * this.z + m[12]!) / w, hy = (m[1]! * this.x + m[5]! * this.y + m[9]! * this.z + m[13]!) / w, k = w / c.focal, sx = c.W * .5 * k, sy = c.H * .5 * k;
    const fade = 1 - smooth(0, 1, this.drawn);
    let n = 0, far = 0;
    px[0] = py[0] = 0;
    for (let i = 0; i < this.count && far < length; i++) {
      const at = (this.top - i + KEEP) % KEEP, j = at * 4, g = this.old[at] ? fade : 1, x = this.ox + (gas[j]! - this.ox) * g, y = this.oy + (gas[j + 1]! + this.risen - gas[j + 3]! - this.oy) * g, z = this.oz + (gas[j + 2]! - this.oz) * g, v = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      const qx = ((m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / v - hx) * sx, qy = ((m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / v - hy) * sy, d = Math.hypot(qx - px[n]!, qy - py[n]!);
      if (d < .012) continue;
      n++; px[n] = qx; py[n] = qy; far += d;
    }
    const own = Math.min(length, length * (1 - (1 - this.round) * smooth(0, 1, this.drawn)) + this.flown), step = own / KNOTS, s = this.seed * 40;
    let i = 0, gone = 0, dx = 0, dy = 1, d = 0;
    for (let q = 1; q <= KNOTS; q++) {
      const want = q * step;
      while (i < n && gone + d < want) { gone += d; i++; dx = px[i]! - px[i - 1]!; dy = py[i]! - py[i - 1]!; d = Math.hypot(dx, dy); dx /= d; dy /= d; }
      const f = want - gone, u = q / KNOTS, a = sway * own * u ** 1.5 * (.62 * Math.sin(clock * 6.1 - u * 4.6 + s) + .38 * Math.sin(clock * 13.7 - u * 8.5 + s * 1.7));
      const bx = n ? px[Math.max(0, i - 1)]! : 0, by = n ? py[Math.max(0, i - 1)]! : 0;
      out[o + q * 2 - 2] = bx + dx * f + dy * a; out[o + q * 2 - 1] = by + dy * f - dx * a;
    }
    return own;
  }
}
/** How long a fire that is about to set off still is. */
const ROUND = .26;
/** Metres a second straight up: just over half of it shows from the play camera. */
const RISE = 5.2;
