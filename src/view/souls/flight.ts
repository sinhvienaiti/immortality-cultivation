import { Vector3 } from "three";
import type { Qi } from "./qi";
import { QI_CLIPS, type QiClip } from "./qi-book";

/** Where energy flies, as plain functions of time: the same path at any frame rate. Metres, seconds. */
const sat = (t: number) => Math.min(1, Math.max(0, t));
export const ease = (a: number, b: number, t: number) => { const k = sat((t - a) / (b - a)); return k * k * (3 - 2 * k); };
export const rnd = (a: number, b = 0) => { const v = Math.sin(a * 91.345 + b * 47.853 + 11.7) * 47453.545; return v - Math.floor(v); };

/**
 * A soul comes to its word: it leaves the body, flies one decided curve, gathers, and only then runs into the strokes
 * (owner 27/12: the word never shows before its energy).
 */
export const BIRTH = {
  /** The shade lifts off the body; no letter yet. */
  leave: .15,
  /** In flight from `leave`, at rest over the word's place. */
  arrive: .60,
  gather: .50,
  /** Strokes appear from here, the middle first, and are whole and typeable at `formed`. */
  form: .76,
  formed: 1.0,
} as const;
/** A key that comes early hurries everything still to come. */
export const HURRY = 5;

/** Our three simulated flights by the length of their way; each picture bends, lags and folds as its own smoke did. */
const FLIGHTS = [QI_CLIPS.bay1, QI_CLIPS.bay2, QI_CLIPS.bay3] as const;
const SHORTEST = 1.3;

/** How far along its chord a flight is, and the moment it is that far. */
const gone = (t: number) => { const k = sat((t - .14) / .46); return k < 1 ? Math.min(1, k * k * k * (k * (6 * k - 15) + 10) * .72 + (1 - (1 - k) ** 2.2) * .28 * ease(0, 1, k * 3)) : 1; };
const WHEN = Float32Array.from({ length: 65 }, (_, i) => { let a = .14, b = .60; for (let n = 0; n < 24; n++) { const m = (a + b) / 2; if (gone(m) < i / 64) a = m; else b = m; } return (a + b) / 2; });
export function whenAt(progress: number) { const x = sat(progress) * 64, i = Math.min(63, Math.floor(x)); return WHEN[i]! + (WHEN[i + 1]! - WHEN[i]!) * (x - i); }

/** The curve the simulated body flew (soulsim.py head), in the picture's metres from where it starts. */
export function wayAt(clip: QiClip, t: number, out: { x: number; y: number }) {
  const [L, bow, lean, sweep] = clip.way!, s = gone(t), lift = .22 * ease(0, .14, t) * (1 - s);
  if (sweep) {
    const q = sweep * Math.PI / 180, r = L / 2 / Math.sin(q / 2), a = q * (s - .5);
    out.x = L / 2 + r * Math.sin(a); out.y = r * (Math.cos(a) - Math.cos(q / 2)) + lift;
  } else { out.x = L * s; out.y = bow * 4 * s * (1 - s) * (1 + lean * (1 - 2 * s)) + lift; }
  return s;
}

/**
 * One flight laid between two points as the screen sees them. The way is short on the screen when a word rests over its
 * own body, so a soul never starts nearer than SHORTEST: it swings out and comes in, one bend.
 */
export class Way {
  clip: QiClip = FLIGHTS[1];
  roll = 0;
  sx = 1;
  sy = 1;
  mirror = 1;
  private far = 1;
  private lean = 0;
  private readonly from = new Vector3();
  private readonly across = new Vector3();
  private readonly over = new Vector3();
  private readonly deep = new Vector3();
  private readonly mid = new Vector3();
  private readonly tip = new Vector3();
  private readonly step = { x: 0, y: 0 };
  /** `side` (-1, 1) settles which way a steep flight bends; a level one always bows upwards. */
  lay(from: Vector3, to: Vector3, right: Vector3, up: Vector3, side: number, fresh = false, forced = false) {
    const d = this.deep.subVectors(to, from);
    let x = d.dot(right), y = d.dot(up), far = Math.hypot(x, y);
    d.addScaledVector(right, -x).addScaledVector(up, -y);
    if (far < SHORTEST) { if (far < .05) { x = 0; y = 1; far = 1; } x *= SHORTEST / far; y *= SHORTEST / far; far = SHORTEST; }
    if (fresh) {
      this.clip = far < 2.1 ? FLIGHTS[0] : far < 4.3 ? FLIGHTS[1] : FLIGHTS[2];
      this.mirror = !forced && Math.abs(x) > .45 * far ? Math.sign(x) : side;
    }
    this.roll = Math.atan2(y, x); this.sx = far / this.clip.way![0]; this.sy = Math.min(1.35, Math.max(.88, this.sx * 1.02));
    this.across.copy(right).multiplyScalar(x / far).addScaledVector(up, y / far);
    this.over.copy(right).multiplyScalar(-y / far).addScaledVector(up, x / far).multiplyScalar(this.mirror);
    this.from.copy(to).addScaledVector(this.across, -far).sub(d);
    // How much nearer it comes: the card leans with it, or its far end would hang behind the place it flies to.
    this.far = far; this.lean = (d.x * (right.y * up.z - right.z * up.y) + d.y * (right.z * up.x - right.x * up.z) + d.z * (right.x * up.y - right.y * up.x)) / far;
    return this;
  }
  /** Where the head is. */
  at(out: Vector3, t: number) {
    const s = wayAt(this.clip, t, this.step);
    return out.copy(this.from).addScaledVector(this.across, this.step.x * this.sx).addScaledVector(this.over, this.step.y * this.sy).addScaledVector(this.deep, s);
  }
  /** The whole flight as one card. `tight` below 1 draws the smoke, tail and all, in upon its head. */
  draw(qi: Qi, t: number, alpha: number, heat: number, tight = 1) {
    const { clip: c, sx, sy } = this, w = c.size[0] * sx, h = c.size[1] * sy, a = (.5 - c.head[0]) * w, b = (.5 - c.head[1]) * h, f = this.from, x = this.across, y = this.over, d = this.deep, k = a / this.far;
    const m = this.mid.set(f.x + x.x * a + y.x * b + d.x * k, f.y + x.y * a + y.y * b + d.y * k, f.z + x.z * a + y.z * b + d.z * k);
    if (tight < 1) m.sub(this.at(this.tip, t)).multiplyScalar(tight).add(this.tip);
    qi.card(c, m.x, m.y, m.z, this.roll, w / 2 * tight, h / 2 * tight, t * c.fps, alpha, heat, this.mirror, 0, this.lean);
  }
}

/** A soul's whole coming, smoke and light: the flight, then everything drawn in upon one point, brightest there. */
export function drawComing(qi: Qi, way: Way, head: Vector3, t: number, seed: number, alpha: number, start: number, wide = 1) {
  const peak = ease(BIRTH.gather + .04, BIRTH.form, t);
  way.draw(qi, t, alpha * ease(0, start, t) * (1 - ease(.72, .84, t)), .35 + .95 * peak, 1 - .60 * ease(.57, .80, t));
  drawGather(qi, head, t, seed, alpha * .85, wide);
}
/** The energy stops and is drawn into itself: thrown smoke, played backwards, tighter and brighter. */
export function drawGather(qi: Qi, at: Vector3, t: number, seed: number, alpha: number, wide = 1) {
  const g = seed < .5 ? QI_CLIPS.tu1 : QI_CLIPS.tu2, u = ease(BIRTH.gather, .84, t), size = .70 - .26 * u;
  qi.card(g, at.x, at.y, at.z, seed * 6.3 + t * (seed < .5 ? 2 : -2), g.size[0] * size * wide / 2, g.size[1] * size / 2, 2.6 + (1 - sat((t - .48) / .34)) * 9.5, alpha * ease(.50, .64, t), .55 + .65 * ease(.54, .74, t));
}

/** Seconds the letters take to come apart before they are pulled. */
const LET_GO = .070;
/** How far a home flight has come at `s`: a slow start, then faster and faster, and everything in and held `quiet` before the hit. */
export const homeward = (s: number, hit: number, quiet: number, late = 0) => sat((s - LET_GO - late) / (hit - quiet - LET_GO - late)) ** 2.15;
/**
 * Drop `i` of a finished word. Two flights bow out to either hand and join at the hero; every drop rides one of them a
 * little later than the last, so they come as two streams that run together. Returns how far it is, 0..1.
 */
export function dropHome(out: Vector3, ways: readonly Way[], halfW: number, right: Vector3, seed: number, i: number, n: number, s: number, hit: number, quiet: number) {
  const f = homeward(s, hit, quiet, n > 1 ? .062 * i / (n - 1) : 0), q = (1 - f) ** 2, a = rnd(i * 7.3 + 1.1, seed), b = rnd(i * 3.7 + 5.3, seed);
  const spot = n < 2 ? 0 : (((i * 5 + Math.floor(seed * 9)) % n) + .5) / n * 2 - 1, push = 1 - Math.exp(-Math.max(0, s) * 24);
  ways[i % ways.length]!.at(out, whenAt(f));
  out.addScaledVector(right, spot * halfW * .8 * q + (a - .5) * .55 * push * q).y += (.10 + .55 * b) * push * q;
  return f;
}
