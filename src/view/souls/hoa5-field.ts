import { Color, Vector3, type Camera, type Scene, type WebGLRenderer } from "three";
import type { Quality } from "../../content/types";
import type { SoulPose } from "../../ui/soul-layout";
import { soulAbsorbEndMs } from "./absorb-times";
import { SoulField, type SoulBurst } from "./field";
import { ease, HURRY, rnd } from "./flight";
import type { GhostSource } from "./ghost";
import { FIRE, type FireName } from "./hoa-book";
import { Arc, coming, Flame, homing } from "./hoa5-flame";
import { FlameLayer, look, type Tail } from "./hoa5-layer";
import { INK_COOL, type SoulWord } from "./ink";
import type { QiRow } from "./qi";

/**
 * Round 5 (owner, 27/12): round 4's spirit fire, moving as one living thing. One flame leaves the body, flies one bend, runs along
 * the letters and lights them, and stays by them as their lamp; a finished word sends it and its small fires home.
 * Seconds from the death.
 */
export const HOA5 = {
  /** The fire in the body begins to move. A short way is flown sooner than a long one: seconds a metre, and the least and the most. */
  start: .10, each: .10, least: .68, most: 1.00,
  /** After it has come to rest at the word's far end: the last letter is ivory and the page has the word; its light has sunk. */
  formed: .09, cool: .36,
  /** The word is never later than this. */
  latest: 1.20,
} as const;

export const sat = (t: number) => Math.min(1, Math.max(0, t));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const HOVER = ["tho1", "tho2", "tho3"] as const satisfies readonly FireName[], FLY = ["bay1", "bay2"] as const satisfies readonly FireName[], BLAZE = ["bung1", "bung2"] as const satisfies readonly FireName[];
export const A = new Vector3(), P = new Vector3(), Q = new Vector3(), GLOW = new Color();
/** Metres of the pictures behind their hearts, at size 1. */
const TALL = FIRE.tho1.size[1] * (1 - FIRE.tho1.head[1]), LONG = FIRE.bay1.size[0] * FIRE.bay1.head[0];
/** Smoke and all, design px; the lamp and the letters' own fires as shares of a flying soul. */
export const UPRIGHT = 100, LAMP = .62, FOOT = .32, FEET = 8, MOST = 5;
/** From the heart of the flying fire to the middle of its smoke, metres. */
const SMOKE = 1.1;

/** One word's fire while it can be seen. */
export class Lamp {
  id = -1;
  seen = false;
  t = 0;
  /** Its own hours: at rest by the word, the word whole, all calm. */
  land: number = HOA5.start + HOA5.most;
  formed: number = HOA5.latest;
  cool: number = HOA5.latest + .3;
  /** How fast its clock runs: an early key hurries it, softly. */
  pace = 1;
  seed = 0;
  sky = false;
  /** Size of the body it left. */
  r = .7;
  h = 1.2;
  count = 0;
  /** 1 on a right key, then gone; `swell` follows it softly. */
  puff = 0;
  swell = 0;
  /** Beside the word, ems from its middle, and how fast it slides there. */
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** First and last letter, ems; where its fire came to the word, how far it runs on (signed) and back from there. */
  first = -1;
  last = 1;
  entry = 0;
  on = 1;
  back = 1;
  /** How far the letters have caught, 0 where the fire came to them and 1 at the ends, then on until the last has cooled. */
  front = 0;
  /** Seconds since the fire passed each of the letters' own fires, and the two halves of the smoke behind them. */
  readonly since = new Float32Array(FEET + 2);
  flame: Flame | null = null;
  arc = new Arc();
  readonly from = new Vector3();
  /** Where the body stood. */
  readonly foot = new Vector3();
  /** The word's place when its fire set off, and how much deeper the body lay. */
  readonly at = new Vector3();
  readonly deep = new Vector3();
}
/** A finished word's souls on their way. */
export class Homing {
  id = -1;
  n = 0;
  feet = 0;
  first = -1;
  last = 1;
  count = 0;
  struck = 0;
  /** Which of the letters' fires went along. */
  taken = 0;
  readonly flames: (Flame | null)[] = Array.from({ length: MOST }, () => null);
  readonly arcs = Array.from({ length: MOST }, () => new Arc());
  readonly from = Array.from({ length: MOST }, () => new Vector3());
  readonly deep = Array.from({ length: MOST }, () => new Vector3());
  readonly size = new Float32Array(MOST);
  readonly power = new Float32Array(MOST);
  readonly heat = new Float32Array(MOST);
  readonly smoke = new Float32Array(MOST);
}

export class FlameField extends SoulField {
  readonly layer: FlameLayer;
  /** Trial: how the tail is made. "a" small fires left in the air; "b" the fire itself lies along its way; "c" b, and a few left behind. */
  tail: Tail = "c";
  protected readonly lamps = Array.from({ length: 10 }, () => new Lamp());
  protected readonly homes = Array.from({ length: 8 }, () => new Homing());
  protected readonly flames = Array.from({ length: 10 + 8 * MOST }, () => this.kindle());
  protected readonly few: number;
  /** 1: the simulated fire as it is; less: that much narrower and as much longer. */
  protected slim = 1;
  /** Jade on the hero's edge after the last soul, dying away slowly. */
  private lit = 0;
  constructor(scene: Scene, placeText: (camera: Camera) => void, ghosts?: GhostSource, gl: WebGLRenderer | null = null, quality: Quality = "high", element: import("./element").Element = "jade") {
    super(scene, placeText, ghosts, gl, quality, element);
    this.layer = new FlameLayer(scene, gl, element);
    this.few = quality === "low" ? .45 : 1;
    this.layer.fire.mesh.onBeforeRender = (_gl, _scene, camera) => { this.qi.face(camera); placeText(camera); };
  }
  protected kindle() { return new Flame(); }
  override begin(dt = 1 / 60) {
    super.begin(dt); this.layer.begin(); this.layer.hang(dt);
    for (const l of this.lamps) l.seen = false;
  }
  /** Souls keep one size on the page, near or far. */
  protected unit(ppm: number) { return UPRIGHT * this.projection.H / 1080 / (FIRE.tho1.size[1] * Math.max(.01, ppm)); }
  protected ppmAt(p: Vector3) { const m = this.projection.vp.elements; return this.projection.focal / (m[3]! * p.x + m[7]! * p.y + m[11]! * p.z + m[15]!); }
  protected get now() { return this.qi.uniforms.time!.value as number; }
  protected spare() { for (const f of this.flames) if (!f.key) return f; return this.flames[0]!; }
  protected lampOf(id: number) { for (const l of this.lamps) if (l.id === id) return l; return undefined; }
  /** A point beside the word, ems from its middle. */
  protected beside(out: Vector3, at: Vector3, em: number, x: number, y: number) { return this.aside(out, at, x * em, y * em); }
  protected aside(out: Vector3, at: Vector3, x: number, y: number) {
    const { right: r, up: u } = this.qi;
    return out.set(at.x + r.x * x + u.x * y, at.y + r.y * x + u.y * y, at.z + r.z * x + u.z * y);
  }

  /** One fire, wherever it is in its life: heart, tongues, the braid of its flight, star, light on the stones, and what it sheds. */
  protected flame(f: Flame, x: number, y: number, z: number, size: number, alpha: number, heat = 1, smoke = 1, star = 0, sink = 1, leaves = true) {
    const { layer, projection, dt } = this, clock = this.now, bx = f.x, by = f.y, bz = f.z;
    f.go(x, y, z, dt);
    if (alpha <= .004) return;
    // Everything follows one smooth speed, so nothing comes or goes by itself.
    const v = f.speed, fast = f.fast, pace = sat(v / 15), frame = clock * f.rate + f.phase, bent = this.tail !== "a";
    const own = TALL * size * (1 + .30 * pace) * sink, braid = LONG * size * (.92 + .50 * pace) * sink;
    const long = layer.line(f, bent ? Math.max(own / this.slim, braid * fast) : own * (1 - .45 * fast), projection, clock, .085 * (1 - .55 * fast));
    // Drawn in, it swells: the same fire in a rounder shape.
    const wide = 1 + .45 * sat(1 - long / own) * sink;
    if (bent) layer.lie(FLY[Math.floor(f.seed * 97) % 2]!, f, size * .92, size * .9, braid, clock * 34 + f.seed * 170, alpha * fast, look(heat * .94, smoke, .5, .07, 0, f.flip), .55);
    layer.lie(HOVER[f.clip]!, f, size * (1 - .17 * pace) * wide * this.slim, size * (1 + .10 * pace) * wide / this.slim, own / this.slim, frame, alpha, look(heat, smoke * (1 - .45 * fast), .55, 0, 0, f.flip), .30 * fast);
    const lit = star + .22 * fast;
    if (lit > .02) {
      const q = .82 + .18 * Math.sin(clock * 31 + f.seed * 60);
      layer.spark(2, x, y, z, (.16 + .30 * star) * size, size * (.70 + 2.6 * star) * q, 0, 1, Math.min(1.6, lit * 1.5) * alpha);
      layer.spark(1, x, y, z, size * .50 * q, size * .50 * q, f.seed * 9 + clock * 2, .92, lit * alpha * .55);
    }
    // Left behind where it has been: rags of smoke, and small fires that burn out in the air.
    // The faster it goes the fewer: they are single fires, never a dotted line.
    const gap = this.tail === "a" ? .20 : this.tail === "c" ? (.55 + .055 * v) * f.next / this.few : 1e9;
    if (leaves && v > 2.5 && size > .2) while (f.left > gap) {
      f.left -= gap;
      const k = 1 - Math.min(1, f.left / Math.max(1e-4, f.step)), px = mix(bx, x, k), py = mix(by, y, k), pz = mix(bz, z, k), w = v * (.10 + .10 * pace), dx = (x - bx) / Math.max(1e-4, f.step), dy = (y - by) / Math.max(1e-4, f.step), dz = (z - bz) / Math.max(1e-4, f.step), roll = this.qi.angle(-dx, -dy, -dz) - Math.PI / 2;
      if (this.tail === "a") layer.leave(0, px, py, pz, dx * w, dy * w, dz * w, .30 + .12 * layer.roll(), size * (.52 + .16 * layer.roll()), roll);
      else {
        const off = (layer.roll() - .5) * .26, big = layer.roll();
        f.next = .55 + 1.1 * layer.roll();
        layer.leave(layer.roll() < .55 ? 0 : 1, px + off, py + off, pz, dx * w, dy * w, dz * w, .34 + .28 * big, size * (.24 + .34 * big), roll * .35);
        break;
      }
    } else f.left = Math.min(f.left, gap);
    const r = this.dt > 0 ? -.13 / this.dt : 0;
    this.shed(f, x, y, z, (2.5 + 7 * Math.min(12, v)) * Math.min(1, alpha * 1.5) * (size > .25 ? 1 : .4), (x - bx) * r, (y - by) * r + .5, (z - bz) * r, .9 + .10 * Math.min(10, v), .46);
  }
  /** Sparks shaken off at a point; the speed is what it was doing. */
  protected shed(o: { shed: number }, x: number, y: number, z: number, rate: number, vx: number, vy: number, vz: number, spread: number, life: number) {
    const l = this.layer;
    for (o.shed += rate * this.few * this.dt; o.shed >= 1; o.shed--) l.ember(x + (l.roll() - .5) * .3, y + (l.roll() - .3) * .3, z + (l.roll() - .5) * .2, vx + (l.roll() - .5) * spread, vy + (l.roll() - .2) * spread, vz + (l.roll() - .5) * spread, life * (.5 + l.roll()), .016 + .016 * l.roll(), .72 + .25 * l.roll());
  }

  /**
   * The bend to the word. It runs along the letters to their far end, so it leaves the body towards the side with more of the word; from
   * right under a word it goes to the left, where reading begins. Never more than 65 degrees of turn.
   */
  protected aim(s: Lamp, em: number) {
    const { qi } = this, left = (s.first - .66) * em, right = (s.last + .66) * em, to = A.subVectors(s.from, s.at).dot(qi.right) < -.20 * (right - left) ? 1 : -1, x1 = to > 0 ? right : left, y1 = .02 * em;
    // It gathers at the body's far flank and runs up the whole of it.
    if (!s.sky) s.from.addScaledVector(qi.right, -to * Math.min(.75, s.r * .7));
    const d = A.subVectors(s.from, s.at), x0 = d.dot(qi.right), y0 = d.dot(qi.up);
    s.deep.copy(d).addScaledVector(qi.right, -x0).addScaledVector(qi.up, -y0);
    // It leaps out of the body and bends over to run along the letters; below them, or level, it comes down on them instead.
    const steep = Math.atan2(y1 - y0, Math.max(.05, (x1 - x0) * to)), up = steep < -.21 ? -1 : 1, lean = Math.abs(steep), come = lean < .21 ? .24 : Math.min(lean, .62), leave = Math.min(1.12 - come, .56 + lean * .3);
    s.arc.lay(x0, y0, x1, y1, leave * up * to, come * up * to, .32, .52);
    s.land = HOA5.start + Math.min(HOA5.most, Math.max(HOA5.least, .48 + HOA5.each * s.arc.length)); s.formed = Math.min(HOA5.latest, s.land + HOA5.formed); s.cool = s.land + HOA5.cool;
    // Where it reaches the letters.
    let x = x0;
    for (let i = 0; i <= 32; i++) { s.arc.at(i / 32); x = s.arc.x; if (Math.abs(s.arc.y - y1) < .62 * em && (x - (to > 0 ? left : right)) * to > -.2 * em) break; }
    s.entry = Math.min(s.last + .3, Math.max(s.first - .3, x / em));
    s.on = to > 0 ? s.last + .3 - s.entry : s.first - .3 - s.entry;
    s.back = Math.max(.2, to > 0 ? s.entry - s.first + .3 : s.last + .3 - s.entry);
    s.x = to > 0 ? s.last + .66 : s.first - .66; s.y = .02;
  }
  /** How far the body's own fire has been drawn over to where the flame gathers, 0..1. */
  protected into(t: number) { return ease(.06, .44, t); }
  protected appear(t: number, sky: boolean) { return ease(sky ? 0 : .04, sky ? .14 : .17, t); }
  /** Sets its place while it is on its way; how far the letters have been reached. */
  protected reached(s: Lamp, at: Vector3, em: number, t: number, out: Vector3) { return t < s.land ? this.onWay(s, at, em, t, out) : 1; }
  /** Where on its way the fire is, and how far it has run along the letters (0 where it came to them, 1 at the end). */
  protected onWay(s: Lamp, at: Vector3, em: number, t: number, out: Vector3) {
    const share = coming((t - HOA5.start) / (s.land - HOA5.start));
    s.arc.at(share);
    this.aside(out, s.at, s.arc.x, s.arc.y).addScaledVector(s.deep, 1 - share);
    // The word may drift while its fire is on the way.
    out.x += (at.x - s.at.x) * share; out.y += (at.y - s.at.y) * share; out.z += (at.z - s.at.z) * share;
    return sat((s.arc.x / em - s.entry) / s.on);
  }
  /** One of the letters' own small fires: it catches when the fire passes, burns tall, and sinks to a low tongue. `past`: seconds since. */
  protected foot(at: Vector3, em: number, unit: number, seed: number, i: number, feet: number, first: number, last: number, past: number, alpha: number, flare = 0, gone = 0) {
    if (past <= 0) return;
    const own = rnd(i * 3.1, seed), clock = this.now, v = .5 + .5 * Math.sin(clock * (2.1 + 1.7 * own) + own * 40), low = ease(.16, .66, past), low1 = 1 - low, z = FOOT * unit * mix(1.75 * ease(-.05, .20, past), .75 + .55 * v, low) * (1 + 1.1 * flare);
    this.beside(P, at, em, first + (last - first) * (i + .5) / feet + (own - .5) * .25, mix(-.42, -.60, low));
    this.layer.card(HOVER[(i + Math.floor(seed * 30)) % 3]!, P.x, P.y, P.z, 0, z * mix(1.05, 1.25, low), z, clock * (31 + 7 * own) + own * 48, alpha * ease(0, .17, past) * mix(1, .35 + .65 * v, low) * (1 - ease(.35, 1, gone)), look(.82 + .14 * low1 + .14 * flare, .25 + .35 * low1, .35 + .15 * low1, .8 * gone, own - .5 + .55 * Math.sin(clock * (1.7 + own) + own * 30), i & 1 ? 1 : -1));
  }

  override orb(p: SoulPose, sky: boolean, alpha: number, still: boolean, rim = 1, id = p.phase, word?: SoulWord, typed = false, count = typed ? 1 : 0) {
    const { qi, dt, layer } = this, ppm = Math.max(.01, p.ppm), em = p.em / ppm, unit = this.unit(ppm);
    let s = this.lampOf(id), row = this.rowOf(id);
    const n = word?.text.length ?? 4;
    if (!s) {
      s = this.lampOf(-1) ?? this.lamps.reduce((a, b) => a.t > b.t ? a : b);
      if (s.flame) s.flame.key = 0;
      s.id = id; s.seed = ((id * .61803399 + .137) % 1 + 1) % 1; s.sky = sky; s.count = count; s.puff = s.swell = s.vx = s.vy = 0; s.r = .7; s.h = 1.2; s.pace = 1;
      s.t = p.elapsed > .35 ? 2 : 0; s.since.fill(s.t && 9); s.front = 0;
      s.first = word?.offsets[0] ?? -1; s.last = word?.offsets[n - 1] ?? 1;
      s.at.copy(p.centre); s.from.set(p.source.x, .62, p.source.z); s.foot.copy(s.from);
      if (sky) s.from.copy(p.rest).addScaledVector(qi.up, 5.0).addScaledVector(qi.right, (s.seed < .5 ? -1 : 1) * 4.6);
      else if (!still && p.elapsed <= .35) for (const b of this.deaths) if (b.serial >= 0 && Math.hypot(b.x - p.source.x, b.z - p.source.z) < .02) {
        s.r = b.r; s.h = b.h; s.from.y = Math.min(.95, b.h * .45);
        this.ghosts.raise(b.serial, s.from); b.serial = -1;
        break;
      }
      this.aim(s, em);
      s.flame = null;
      if (!still) {
        // It seems to come up from below along the same bend, never from above.
        s.flame = this.spare();
        if (s.t) { this.beside(P, p.centre, em, s.x, s.y); s.flame.light(s.seed, P.x, P.y, P.z); }
        else {
          s.arc.at(0); const x = s.arc.x, y = s.arc.y; s.arc.at(.04); const dx = x - s.arc.x, dy = y - s.arc.y, d = Math.max(1e-4, Math.hypot(dx, dy)), { right: r, up: u } = qi;
          s.flame.light(s.seed, s.from.x, s.from.y, s.from.z, (r.x * dx + u.x * dy) / d, (r.y * dx + u.y * dy) / d, (r.z * dx + u.z * dy) / d);
        }
      }
    }
    // Motion may be re-enabled while a word born in reduced motion is still live.
    if (!still && !s.flame) {
      s.flame = this.spare();
      this.beside(P, p.centre, em, s.x, s.y);
      s.flame.light(s.seed, P.x, P.y, P.z);
    }
    if (!row) { row = qi.take(id); row.seed = s.seed; row.home = false; }
    s.seen = row.seen = true;
    s.pace += ((typed && s.t < s.formed ? HURRY : 1) - s.pace) * (1 - Math.exp(-dt / .035));
    s.t += dt * s.pace;
    const t = s.t, a = alpha * p.fade, seed = s.seed, dimmed = .55 + .45 * rim, clock = this.now, at = p.centre, first = s.first, last = s.last, half = (last - first) * .5 * em + .36 * em;
    row.at.copy(at); row.halfW = half; row.halfH = p.h / ppm * .5; row.em = em; row.clock = t; row.alpha = a * dimmed;
    if (word) this.ink.spell(row, word);
    this.any = true;
    if (still) {
      row.form = sat((t - .40) / .24); this.run(row, s, row.form * (1 + INK_COOL));
      this.beside(P, at, em, first - .66, .02);
      layer.card("tho1", P.x, P.y, P.z, 0, .34, .34, 12, a * ease(.1, .4, t) * dimmed, look(1, .8));
      layer.pool(at.x, at.z, half + .8, 1.2, .16 * a * ease(0, .3, t));
      return;
    }
    // Out of the body: its own fire climbs it as one mass and is drawn up into the flame.
    if (!sky && t < .56) {
      const climb = ease(.02, .30, t), gone = ease(.22, .54, t), foot = s.foot, r = qi.right, flank = A.subVectors(s.from, foot).dot(r), into = this.into(t), wide = (s.r * 2 + .30) / 2.8 * (1 - .58 * into), lean = flank * .8 * into;
      layer.card("chay1", foot.x + r.x * lean, .10 + .16 * climb, foot.z + r.z * lean + s.r * .30, 0, wide, .78 + .62 * climb, clock * 30 + seed * 90, a * ease(0, .11, t) * (1 - ease(.34, .56, t)), look(1, 1, .6 * (1 - gone), .80 * gone, Math.sign(flank) * .55 * into));
      layer.pool(foot.x, foot.z, 1.5 + s.r, 1.2 + s.r * .7, a * .95 * ease(0, .16, t) * (1 - gone));
      this.shed(s.flame!, foot.x, .3 + s.h * climb, foot.z, 40 * (1 - gone), 0, 1.6, 0, 1.6, .38);
    }

    // The one flame: along its bend, along the letters, and then beside them.
    const f = s.flame!, run = this.reached(s, at, em, t, P);
    if (count !== s.count) { if (count > s.count) s.puff = 1; s.count = count; }
    s.puff *= Math.exp(-dt / .11); s.swell += (s.puff - s.swell) * (1 - Math.exp(-dt / .035));
    if (t > s.land - .30) f.airy = true;
    if (t >= s.land) {
      // It rests where it stopped; from the first letter typed it goes with the next one, on a soft spring.
      const k = Math.min(count, n - 1), tx = count ? word?.offsets[k] ?? 0 : s.x, ty = count ? .74 : .02, W = 13, steps = Math.max(1, Math.ceil(dt * 90)), h = dt / steps;
      if (count) for (let i = 0; i < steps; i++) { s.vx += ((tx - s.x) * W * W - 2 * W * s.vx) * h; s.vy += ((ty - s.y) * W * W - 2 * W * s.vy) * h; s.x += s.vx * h; s.y += s.vy * h; }
      this.beside(P, at, em, s.x, s.y);
    }
    const settle = ease(.55, 1, run) * ease(s.land - .36, s.land, t), born = ease(.04, .30, t), size = unit * (sky ? 1.15 : mix(.34, 1.15, born)) * mix(1, LAMP, settle) * (1 + .34 * s.swell);
    const seen = a * this.appear(t, sky) * mix(1, .65 + .35 * rim, settle);
    this.flame(f, P.x, P.y, P.z, size, seen, 1.0 + .04 * settle + .14 * s.swell, mix(1, .85, settle), .30 * ease(.12, .30, t) * (1 - ease(.34, .56, t)) + .26 * ease(.02, .35, run) * (1 - ease(s.land - .14, s.cool, t)), 1, t < s.land);
    layer.pool(P.x, P.z, mix(2.1, 1.5, settle), mix(1.7, 1.3, settle), seen * mix(.60, .16, ease(s.land - .1, s.cool, t)) * (1 + .12 * Math.sin(clock * 21 + seed * 9)) / (1 + Math.max(0, P.y - 1) * .22));

    // Each letter catches as the fire passes it, burns white, and cools behind it.
    // Fire takes its time from stroke to stroke, however fast the flame comes; the last letter is cool when the word is whole.
    const cooled = 1 + INK_COOL;
    if (run > 0) s.front = Math.max(Math.min(cooled, s.front + Math.min(5 * dt * s.pace, Math.max(0, run + INK_COOL * ease(.90, 1, run) - s.front))), cooled * sat((t - s.formed + .30) / .28));
    const front = s.front;
    row.form = t >= s.formed ? 1 : run > 0 ? Math.min(.78, .02 + .76 * front / cooled) + .22 * sat((t - s.formed + .17) / .17) : 0;
    this.run(row, s, front);
    if (run > 0) {
      const feet = Math.min(FEET, Math.max(3, Math.round((last - first) * 1.7))), hot = 1 - ease(s.land - .1, s.cool, t);
      for (let i = 0; i < feet; i++) { if (front > this.reach(s, first + (last - first) * (i + .5) / feet)) s.since[i] = s.since[i]! + dt * s.pace; this.foot(at, em, unit, seed, i, feet, first, last, s.since[i]!, a * dimmed); }
      for (let i = 0; i < 2; i++) if (front > this.reach(s, (i - .5) * (last - first) * .5)) s.since[FEET + i] = s.since[FEET + i]! + dt * s.pace;
      this.plate(s, at, em, half, seed, a * dimmed);
      this.specks(at, em, unit, half, seed, a * (.65 + .35 * rim) * ease(s.formed, s.formed + .5, t));
      const breath = .5 + .5 * Math.sin(clock * 1.35 + seed * 9);
      layer.pool(at.x, at.z, half + 1.5, 1.7, a * dimmed * sat(front * 1.4) * (.20 + .34 * hot + .07 * breath + .12 * s.swell));
    }
  }
  /** One or two specks of fire go round the word, their tongues blown back. */
  protected specks(at: Vector3, em: number, unit: number, half: number, seed: number, alpha: number, flung = 0) {
    if (alpha > 0) for (let i = 0; i < 2; i++) {
      const way = i ? -1 : 1, w = this.now * (1.35 + .3 * i) * way + seed * 40 + i * 2.6, back = Math.sin(w);
      this.beside(Q, at, em, Math.cos(w) * (half / em + .42) * (1 + .3 * flung), back * .62 + .05);
      this.layer.card(HOVER[i + 1]!, Q.x, Q.y, Q.z, 0, .19 * unit, .19 * unit, this.now * 36 + i * 21 + seed * 77, alpha * (.65 + .30 * back), look(1, .5, .7, 0, back * way * 1.4));
    }
  }
  /** Smoke of black jade behind the letters, so ivory reads on any stone. */
  protected plate(s: Lamp | null, at: Vector3, em: number, half: number, seed: number, alpha: number) {
    const slide = Math.sin(this.now * .7 + seed * 20) * .10;
    for (let i = -1; i < 2; i += 2) {
      const mine = s ? ease(0, .30, s.since[FEET + (i + 1) / 2]!) : 1;
      this.beside(P, at, em, 0, i * .08 - .10).addScaledVector(this.qi.right, i * (half * .22 + slide + SMOKE));
      this.layer.card(FLY[i < 0 ? 0 : 1], P.x, P.y, P.z, i < 0 ? Math.PI : 0, Math.max(.60, half * .70), .80, this.now * 13 + seed * 60 + i * 9, alpha * .85 * mine, look(1, 1, 0, 2));
    }
  }
  /** How far along its run the fire is when it passes this place on the word, 0..1. */
  protected reach(s: Lamp, x: number) { const d = x - s.entry; return Math.abs(d) / Math.max(.2, d * s.on > 0 ? Math.abs(s.on) : s.back); }
  protected run(row: QiRow, s: Lamp, front: number) { row.hero.set(s.entry, s.on, s.back); row.core = front; }

  /** Where souls go instead of into the hero. */
  vessel: Vector3 | null = null;
  /** A finished word's fires come out of its burning letters and go home one after another; the last one brings the blaze. */
  override burst(b: SoulBurst, time: number, hero: { x: number; z: number }, alpha: number, still = false, away?: Vector3) {
    const { qi, chest, layer } = this, ms = time - b.start, s = ms / 1000, hit = b.hit.hit / 1000, since = s - hit;
    if (ms < 0 || ms > soulAbsorbEndMs(b.hit)) return;
    chest.set(hero.x, 1.05, hero.z); if (this.vessel) chest.copy(this.vessel);
    const fresh = b.last < 0, struck = b.last < b.hit.hit && ms >= b.hit.hit;
    if (fresh) b.hand = away ? this.around(b.at, away) : 0;
    b.last = ms; this.any = true;
    const seed = ((b.id * .61803399 + .137) % 1 + 1) % 1, a = alpha * Math.min(1.15, b.power), clock = this.now;
    if (struck && !this.vessel) { this.rim = .9; this.lit = 1; }
    if (since > 0 && !still && !this.vessel) this.lift = Math.max(this.lift, 1.0 * b.power * (1 - ease(.10, .55, since)));
    const reward = b.rewardSlot >= 0;
    if (!reward) {
      let row = this.rowOf(b.id);
      const started = !row?.home;
      row ??= qi.take(b.id);
      if (started) { row.home = true; row.form = 0; row.seed = seed; row.at.copy(b.at); row.halfW = b.w * .5 * .80; row.halfH = b.h * .5; row.em = b.em; }
      row.seen = true; row.clock = s; row.hang = Math.max(0, since); row.alpha = s < .2 ? a : 0;
    }
    if (still) { layer.pool(chest.x, chest.z, 1.8, 1.4, .5 * a * ease(.05, .3, s) * (1 - ease(0, .4, since))); return; }
    const unit = this.unit(this.ppmAt(b.at)), home = this.homes[reward ? 8 + b.rewardSlot : ((b.id % 8) + 8) % 8]!;
    if (fresh || home.id !== b.id) this.depart(home, b, seed, unit);
    const half = (home.last - home.first) * .5 * b.em + .36 * b.em;
    if (!reward) this.dusk(b, s, since, alpha);

    // The letters go up in white fire: every small fire at their feet leaps; some leave as souls, the others burn out.
    if (!reward && s < .34) {
      const leap = ease(0, .12, s);
      this.plate(null, b.at, b.em, half, seed, a * (1 - ease(.04, .28, s)));
      this.specks(b.at, b.em, unit, half, seed, a * (1 - ease(.02, .20, s)), ease(0, .2, s));
      for (let i = 0; i < home.feet; i++) if (!(home.taken & 1 << i)) this.foot(b.at, b.em, unit, seed, i, home.feet, home.first, home.last, 9, a, leap * 1.5, ease(.05, .33, s));
      layer.spark(1, b.at.x, b.at.y, b.at.z, half * .9 + .9, .8, 0, 1, .8 * a * ease(-.02, .03, s) * Math.exp(-s / .06));
      layer.pool(b.at.x, b.at.z, half + 2.0, 2.2, .75 * a * ease(-.04, .05, s) * Math.exp(-s / .13));
      if (fresh) for (let i = 0; i < 16 * this.few; i++) { const x = (layer.roll() - .5) * half * 2; layer.ember(b.at.x + x * qi.right.x, b.at.y, b.at.z + x * qi.right.z, (layer.roll() - .5) * 5, 1 + layer.roll() * 3, (layer.roll() - .5) * 4, .3 + .35 * layer.roll(), .018 + .014 * layer.roll(), .95); }
    }
    const near = this.homecoming(home, b, s, hit, seed, a, unit);
    if (since < 0) { layer.pool(chest.x, chest.z, 1.9, 1.5, .5 * a * ease(.55, 1, near)); return; }
    this.strike(b, seed, a, since, struck, clock);
  }
  /** Its souls on their way; returns how near the nearest is, 0..1. */
  protected homecoming(home: Homing, _b: SoulBurst, s: number, hit: number, seed: number, a: number, unit: number) {
    const { layer, chest } = this;
    const n = home.n, gap = Math.min(.045, (hit - .27) / Math.max(1, n - 1));
    let near = 0;
    for (let i = 0; i < n; i++) {
      const f = home.flames[i];
      const lands = hit - (n - 1 - i) * gap, goes = .05 + i * .025, k = sat((s - goes) / (lands - goes)), way = homing(k), after = s - lands;
      near = Math.max(near, after >= 0 ? 1 : k);
      if (after >= 0) {
        // Each one that lands is a flash at the chest; what trails behind it is drawn in after it.
        if (i < n - 1 && after < .12) { layer.spark(1, chest.x, chest.y, chest.z, .85, .85, i * 1.3 + seed * 6, 1, a * .8 * Math.exp(-after / .035)); layer.spark(2, chest.x, chest.y, chest.z, .10, 1.1, 0, 1, a * .7 * Math.exp(-after / .03)); }
        if (home.struck <= i) { home.struck = i + 1; if (i < n - 1) this.rim = Math.max(this.rim, .40); }
      }
      if (!f) continue;
      if (after > .13) { f.key = 0; home.flames[i] = null; continue; }
      const arc = home.arcs[i]!.at(way), deep = home.deep[i]!;
      this.aside(P, chest, arc.x, arc.y).addScaledVector(deep, 1 - way);
      const grown = ease(-.07, .25, s - (n - 1 - i) * .006), sunk = ease(-.02, .13, after), size = mix(home.size[i]!, unit * (.64 + .34 * rnd(i, seed + .3)), grown) * (1 - .55 * sunk), seen = a * mix(home.power[i]!, 1, ease(0, .15, s)) * (1 - sunk);
      this.flame(f, P.x, P.y, P.z, size, seen, mix(home.heat[i]!, 1.14, grown), mix(home.smoke[i]!, .95, grown), .28 * grown + .35 * k * k, 1 - .7 * sunk);
      layer.pool(P.x, P.z, 1.5, 1.2, seen * .55 * grown);
    }
    return near;
  }
  /** A word is done: its lamp and some of its letters' fires are to go home, each on its own bend, spread like a hand. */
  protected depart(home: Homing, b: SoulBurst, seed: number, unit: number) {
    const { qi, chest } = this, lamp = this.lampOf(b.id), n = Math.min(MOST, Math.max(3, b.drops - 2));
    for (let i = 0; i < MOST; i++) { const f = home.flames[i]; if (f) f.key = 0; home.flames[i] = null; }
    home.id = b.id; home.n = n; home.struck = home.taken = 0;
    home.first = lamp?.first ?? -.35 * b.w / b.em; home.last = lamp?.last ?? .35 * b.w / b.em;
    home.feet = Math.min(FEET, Math.max(3, Math.round((home.last - home.first) * 1.7)));
    const { first, last, feet } = home, away = b.at.x > chest.x ? 1 : -1;
    // The nearest to the hero goes first, so none crosses another.
    for (let i = 0; i < n; i++) {
      const from = home.from[i]!;
      if (i === n - 1 && lamp?.flame) {
        const f = home.flames[i] = lamp.flame; lamp.flame = null;
        f.gather(); from.set(f.x, f.y, f.z); home.size[i] = LAMP * unit * (1 + .34 * lamp.swell); home.power[i] = 1; home.heat[i] = 1.04 + .14 * lamp.swell; home.smoke[i] = .85;
        continue;
      }
      const share = (i + .5) / (n - (lamp ? 1 : 0)), j = Math.min(feet - 1, Math.floor((away > 0 ? share : 1 - share) * feet)), own = rnd(j * 3.1, seed), f = this.spare();
      home.taken |= 1 << j;
      this.beside(from, b.at, b.em, first + (last - first) * (j + .5) / feet + (own - .5) * .25, -.60);
      f.light(sat(rnd(j, seed + .11)), from.x, from.y, from.z); f.clip = (j + Math.floor(seed * 30)) % 3; f.rate = 31 + 7 * own; f.phase = own * 48; f.flip = j & 1 ? 1 : -1; f.gather();
      const v = .5 + .5 * Math.sin(this.now * (2.1 + 1.7 * own) + own * 40);
      home.flames[i] = f; home.size[i] = FOOT * unit * (.75 + .55 * v); home.power[i] = .35 + .65 * v; home.heat[i] = .82; home.smoke[i] = .25;
    }
    for (let i = 0; i < n; i++) {
      const d = A.subVectors(home.from[i]!, chest), x = d.dot(qi.right), y = d.dot(qi.up);
      home.deep[i]!.copy(d).addScaledVector(qi.right, -x).addScaledVector(qi.up, -y);
      // Spread like the fingers of a hand; past a word being typed all take the free side.
      const wide = .22 + .092 * i, side = b.hand ? b.hand * (chest.x > b.at.x ? -1 : 1) : (i & 1) === (seed < .5 ? 1 : 0) ? 1 : -1;
      home.arcs[i]!.lay(x, y, 0, 0, side * wide, side * wide * .55, .34, .40);
    }
  }
  protected dusk(b: SoulBurst, s: number, since: number, alpha: number) {
    const { chest, projection: c } = this, e = c.vp.elements, X = (b.at.x + chest.x) * .5, Y = 1, Z = (b.at.z + chest.z) * .5, w = 1 / (e[3]! * X + e[7]! * Y + e[11]! * Z + e[15]!), across = Math.hypot(b.at.x - chest.x, b.at.z - chest.z) * c.focal * w / c.H;
    this.layer.dim((e[0]! * X + e[4]! * Y + e[8]! * Z + e[12]!) * w, (e[1]! * X + e[5]! * Y + e[9]! * Z + e[13]!) * w, .52 + across * .8, .62 * alpha * ease(0, .14, s) * (1 - ease(.10, .50, since)));
  }
  /** The last one: rays from the chest, a shell of fire round the body, then a lit column over the shoulders (round 4's, unchanged). */
  protected strike(b: SoulBurst, seed: number, a: number, since: number, struck: boolean, clock: number) {
    const { layer, qi, chest } = this, p = b.power, { x, y, z } = chest, blaze = BLAZE[seed < .5 ? 1 : 0];
    layer.spark(1, x, y, z, 2.5 * p * (.7 + .5 * ease(0, .1, since)), 2.1 * p * (.7 + .5 * ease(0, .1, since)), seed * 6, 1, 1.4 * a * Math.exp(-since / .050));
    layer.spark(2, x, y, z, .16, 3.0 * p, 0, 1, 1.3 * a * Math.exp(-since / .060));
    // The body stands before the blaze, dark on white fire; only a low line of it burns in front of the feet.
    const burn = 1 - ease(.46, .62, since), shell = look(.94, 1 - .45 * ease(.20, .50, since), .5, .30 * ease(.20, .52, since), 0, seed * 3 % 1 < .5 ? 1 : -1);
    layer.card(blaze, x, y, z, 0, 1.06 * p, 1.42 * p, 1 + since * FIRE[blaze].fps * .80, a * burn, shell, layer.behind);
    layer.card("chay1", x, .12, z + .25, 0, .40 * p, .70 * p, clock * 33 + seed * 50, a * .85 * ease(0, .03, since) * (1 - ease(.16, .36, since)), look(.9, .4, .4, .3 * ease(.10, .36, since)));
    const rise = ease(.14, .60, since);
    layer.card("tho2", x, y + .1 + .8 * rise, z, 0, .80 * (1 - .30 * rise), .95 + .40 * rise, clock * 34, a * ease(.12, .28, since) * (1 - ease(.28, .62, since)), look(1, 1, 1.5, 2), layer.behind);
    layer.pool(x, z, 4.4 * p, 3.6 * p, a * (1.15 * Math.exp(-since / .10) + .40 * (1 - ease(.15, .62, since))));
    // Dust driven out over the stones.
    const thrown = 1 - Math.exp(-since * 7.5);
    for (let i = 0; i < 9; i++) {
      const g = i * .698 + seed * 6, cx = Math.cos(g), cz = Math.sin(g), r = .7 + (1.9 + .6 * rnd(i, seed)) * thrown, vx = cx * qi.right.x + cz * qi.right.z, vy = cx * qi.up.x + cz * qi.up.z;
      layer.card(FLY[i % 2]!, x + cx * r, .22, z + cz * r, Math.atan2(vy, vx), .34 + .22 * thrown, .34 + .25 * thrown, 6 + i * 5 + since * 22, a * .38 * (1 - ease(.06, .52, since)), look(1, .8, 0, 2, 0, 1, 1));
    }
    if (struck) for (let i = 0; i < 34 * this.few; i++) {
      const g = layer.roll() * 6.283, v = 2.2 + 4.6 * layer.roll();
      layer.ember(x + Math.cos(g) * .3, .5 + layer.roll() * 1.2, z + Math.sin(g) * .3, Math.cos(g) * v, 1.2 + 3.6 * layer.roll(), Math.sin(g) * v, .35 + .5 * layer.roll(), .018 + .018 * layer.roll(), .9);
    }
  }
  override end() {
    for (const l of this.lamps) if (!l.seen && l.id >= 0) { l.id = -1; if (l.flame) l.flame.key = 0; l.flame = null; }
    super.end();
    this.lit *= Math.exp(-this.dt / .30);
    if (this.lit > .01) this.answer.glow.value.add(GLOW.setRGB(.04, .80, .70).multiplyScalar(this.lit));
    this.layer.end(this.dt, this.qi.right, this.qi.up, this.projection.W / Math.max(1, this.projection.H));
  }
  override dispose() { this.layer.dispose(); super.dispose(); }
}
