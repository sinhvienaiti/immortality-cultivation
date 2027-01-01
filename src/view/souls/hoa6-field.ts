import { Vector3, type Camera, type Scene, type WebGLRenderer } from "three";
import type { Quality } from "../../content/types";
import type { SoulBurst } from "./field";
import { ease, rnd } from "./flight";
import type { GhostSource } from "./ghost";
import type { Element } from "./element";
import { A, FEET, FlameField, FOOT, HOA5, HOVER, LAMP, MOST, mix, P, sat, Homing, type Lamp } from "./hoa5-field";
import { coming, type Flame } from "./hoa5-flame";
import { look } from "./hoa5-layer";
import { Bow, Flame6, gliding, homing6 } from "./hoa6-flame";

/**
 * Round 6 (owner, 28/12): round 5's fire and all its rules, with five faults mended.
 * 1. A word right over its body: the soul curls round the word and pours into its head, a way long enough to see it alive.
 * 2. It leaves a finished word as a flame, out of a burning stroke, its tongue still in the letters; no two of one size.
 * 3. Home without a leap at the end. 4. The lamp rests at the word's head. 5. What it dropped goes in with it.
 */
export const HOA6 = {
  start: .05,
  /** Metres between body and word, on the ground: up to the first its way is a curl, from the second on it is round 5's bend. */
  near: 1.2, far: 3.7,
  /** The curl: as long as this (px at 1080 lines), and no more than so many radians round. */
  long: 270, most: 3.56,
  /** Nearer its goal than this it starts and ends a little further out, or the curl would be tight. */
  room: 153,
  /** From the left the fire stops at the head: the letters are given this long to catch. */
  spread: .12,
  /** Each soul of a word is so much smaller than the one before it. */
  ladder: 1.24,
  /** What hangs in the air is gone this long after the hit. */
  clear: .25,
} as const;
const B = new Vector3();

/** Reward flames land 45 ms apart. The store uses this same clock. */
export function rewardArrival(b: SoulBurst, index: number) {
  return b.hit.hit - (b.gain - 1 - index) * 45;
}

/** Radians of a circle's arc whose ends are this share of its length apart. */
function curl(share: number) { let a = .5, b: number = HOA6.most; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (Math.sin(m / 2) / (m / 2) > share) a = m; else b = m; } return a; }

/** The lamp of a finished word, going down into its fire. */
interface Sunk { flame: Flame | null; x: number; y: number; z: number; size: number; heat: number }
interface Plan { m: number; to: number; touch: number }

export class FlameField6 extends FlameField {
  private readonly plans = new Map<Lamp, Plan>();
  /** Seconds since the word being drawn now was finished; 0 for one still to be typed. */
  private flared = 0;
  private readonly sunk = new Map<Homing, Sunk>();
  constructor(scene: Scene, placeText: (camera: Camera) => void, ghosts?: GhostSource, gl: WebGLRenderer | null = null, quality: Quality = "high", rewardSlots = 0, element: Element = "jade") {
    super(scene, placeText, ghosts, gl, quality, element);
    this.layer.linger = .75;
    // A word, a milestone and a rhythm reward can all leave on the same tick.
    for (let i = 0; i < rewardSlots; i++) {
      this.homes.push(new Homing());
      for (let j = 0; j < MOST; j++) this.flames.push(this.kindle());
    }
    for (const l of this.lamps) { l.arc = new Bow(); this.plans.set(l, { m: 1, to: -1, touch: 0 }); }
    for (const h of this.homes) { this.sunk.set(h, { flame: null, x: 0, y: 0, z: 0, size: 0, heat: 1 }); this.flames.push(this.kindle()); }
  }
  /** Called when a soul goes into the vessel. */
  swallowed: ((power: number) => void) | null = null;
  protected override dusk(b: SoulBurst, s: number, since: number, alpha: number) {
    if (!this.vessel) super.dusk(b, s, since, alpha);
  }
  protected override kindle(): Flame { return new Flame6(); }
  /** Under a struck word its souls leave quietly: the blow is the bright thing, and they come to their full light on the way. */
  protected override flame(f: Flame, x: number, y: number, z: number, size: number, alpha: number, heat = 1, smoke = 1, star = 0, sink = 1, leaves = true) {
    if (this.element !== "jade" && this.flared > 0) { const k = ease(.26, .52, this.flared); heat *= mix(.80, 1, k); star *= mix(.12, .8, k);
      // Ice and current are brighter than fire at the same strength: held below their own blow all the way.
      if (this.element !== "fire") { size *= .78; alpha *= .84; heat *= .80; star *= .40; } }
    super.flame(f, x, y, z, size, alpha, heat, smoke, star, sink, leaves);
  }

  protected override aim(s: Lamp, em: number) {
    const { qi } = this, plan = this.plans.get(s)!, arc = s.arc as Bow, px = this.projection.H / 1080 / this.ppmAt(s.at);
    arc.plain(); B.copy(s.from); super.aim(s, em); s.from.copy(B);   // its hours stay: the word is never later than in round 5
    const m = plan.m = s.sky ? 1 : ease(HOA6.near, HOA6.far, Math.hypot(s.at.x - s.foot.x, s.at.z - s.foot.z));
    const to = plan.to = A.subVectors(s.from, s.at).dot(qi.right) < (s.first - .8) * em ? 1 : -1;
    let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
    // It gathers at the body's far flank, low and in front, and runs up the whole of it. Twice: the second time with what room is missing.
    for (let n = 0, more = 0, low = 1; n < 2; n++) {
      s.x = s.first - (to > 0 ? .66 : mix(.80 + .16 * more, .66, m)); s.y = mix(.42 + .50 * more * low, .02, m);
      s.from.copy(B);
      if (!s.sky) { s.from.addScaledVector(qi.right, -to * mix(Math.min(1, s.r * .9) + .12 * more, Math.min(.75, s.r * .7), m)); s.from.y = mix(low > 0 ? .32 - .12 * more : B.y, B.y, m); s.from.z += low * (1 - m) * (s.r * .45 + .42 * more); }
      const d = A.subVectors(s.from, s.at); x0 = d.dot(qi.right); y0 = d.dot(qi.up); x1 = s.x * em; y1 = s.y * em;
      s.deep.copy(d).addScaledVector(qi.right, -x0).addScaledVector(qi.up, -y0);
      if (!n) low = y1 - y0 < .25 ? -1 : 1;   // a word that hangs lower on the page than its body: out of the body's back
      more = Math.min(1.3, Math.max(0, HOA6.room * px - Math.hypot(x1 - x0, y1 - y0)) / (27 * px));
    }
    const steep = Math.atan2(y1 - y0, Math.max(.05, (x1 - x0) * to)), up = steep < -.21 ? -1 : 1, lean = Math.abs(steep), come = lean < .21 ? .24 : Math.min(lean, .62), leave = Math.min(1.12 - come, .56 + lean * .3);
    arc.curl(x0, y0, x1, y1, -up * to * curl(Math.hypot(x1 - x0, y1 - y0) / (HOA6.long * px)), m).lay(x0, y0, x1, y1, leave * up * to, come * up * to, .32, .52);
    s.land = to > 0 ? mix(s.formed - HOA6.spread, Math.min(s.formed - HOA6.spread, HOA5.start + Math.max(HOA5.least, .48 + HOA5.each * arc.length)), m) : mix(s.formed, s.land, m);
    // Where it first comes to the letters: there they catch.
    const right = (s.last + .86) * em, left = (s.first - .86) * em; let i = 0;
    for (; i < 48; i++) { arc.at(i / 48); if (Math.abs(arc.y) < .62 * em && arc.x < right && arc.x > left) break; }
    plan.touch = Math.max(0, i / 48 - .09);   // the heat goes before it
    if (to > 0) { s.entry = s.first - .3; s.on = s.last + .3 - s.entry; s.back = .2; }
    else { s.entry = Math.min(s.last + .3, Math.max(s.first, arc.x / em)); s.on = s.first - .3 - s.entry; s.back = Math.max(.2, s.last + .3 - s.entry); }
    return to;
  }
  protected override into(t: number) { return ease(.07, .46, t); }
  /** It gathers further from the middle of the body than in round 5, so it comes up more slowly. */
  protected override appear(t: number, sky: boolean) { return sky ? super.appear(t, sky) : ease(.02, .25, t); }
  protected override reached(s: Lamp, at: Vector3, em: number, t: number, out: Vector3) {
    const { m, to, touch } = this.plans.get(s)!, begin = mix(HOA6.start, HOA5.start, m), k = (t - begin) / (s.land - begin);
    if (t < s.land) {
      const share = mix(gliding(k), coming(k), m);
      s.arc.at(share);
      this.aside(out, s.at, s.arc.x, s.arc.y).addScaledVector(s.deep, 1 - share);
      out.x += (at.x - s.at.x) * share; out.y += (at.y - s.at.y) * share; out.z += (at.z - s.at.z) * share;
      // Over the letters they catch under it, from the last to the first.
      if (to < 0) return 1 - (1 - sat((share - touch) / Math.max(.05, .97 - touch))) ** 1.6;
    } else {
      // Then it sinks, too slowly to be a second flight, to its place by the first letter.
      const k = (1 - Math.exp(-this.dt * 3)) * ease(s.land - .05, s.land + .40, t);
      s.x += (Math.max(s.x, s.first - .80) - s.x) * k; s.y += (Math.min(s.y, .36) - s.y) * k;
      s.flame!.quick = 3;   // from letter to letter it only leans
      if (to < 0) return 1;
    }
    // It has poured into the head: from there they catch by themselves, one after another.
    return ease(s.formed - .34, s.formed - .02, t);
  }

  /** What falls from a word's fires belongs to it, and goes in with them. */
  override burst(b: SoulBurst, time: number, hero: { x: number; z: number }, alpha: number, still = false, away?: Vector3) {
    const { layer, chest } = this, since = (time - b.start - b.hit.hit) / 1000, own = this.owner(b);
    layer.owner = own; this.flared = (time - b.start) / 1000 + 1e-6;
    super.burst(b, time, hero, alpha, still, away);
    layer.owner = 0; this.flared = 0;
    // The blow draws the air in after it.
    if (since >= 0 && since < HOA6.clear + .1) layer.pull(own, chest.x, chest.y, chest.z, 4 + 70 * since, HOA6.clear - since, this.dt);
  }
  protected override strike(b: SoulBurst, seed: number, a: number, since: number, struck: boolean, clock: number) {
    this.layer.owner = 0;
    if (this.vessel) {
      // At the mouth of the gourd: a needle flash, and what does not fit in is thrown out over its lip.
      const { layer, qi } = this, { x, y, z } = this.vessel, k = .42;
      layer.spark(1, x, y, z, 2.0 * k, 1.6 * k, seed * 6, 1, 1.1 * a * Math.exp(-since / .05)); layer.spark(2, x, y, z, .12 * k, 3.2 * k, 0, 1, a * Math.exp(-since / .07));
      if (struck) for (let i = 0; i < 16 * this.few; i++) { const g = .5 + 2.1 * layer.roll(), v = .8 + 1.7 * layer.roll(), cx = Math.cos(g) * v, cy = Math.sin(g) * v; layer.ember(x, y, z, qi.right.x * cx + qi.up.x * cy, qi.right.y * cx + qi.up.y * cy, qi.right.z * cx + qi.up.z * cy, .25 + .3 * layer.roll(), .008 + .007 * layer.roll(), .95); }
      return;
    }
    super.strike(b, seed, a, since, struck, clock);
  }

  /**
   * A word is done. Its lamp goes down into the burning letters, and its souls come out of the strokes as flames: each is seen first
   * with its tongue behind it, across the letter it leaves. The last one is the largest.
   */
  protected override depart(home: Homing, b: SoulBurst, seed: number, unit: number) {
    const { qi, chest, layer } = this, lamp = this.lampOf(b.id), n = b.rewardSlot >= 0 ? b.gain : Math.min(MOST, Math.max(3, b.drops - 2)), sunk = this.sunk.get(home)!, { right: r, up: u } = qi;
    layer.release(this.owner(b));
    if (sunk.flame) { sunk.flame.key = 0; sunk.flame = null; }
    for (let i = 0; i < MOST; i++) { const f = home.flames[i]; if (f) f.key = 0; home.flames[i] = null; }
    home.id = b.id; home.n = n; home.struck = home.taken = 0;
    home.first = lamp?.first ?? -.35 * b.w / b.em; home.last = lamp?.last ?? .35 * b.w / b.em;
    home.feet = Math.min(FEET, Math.max(3, Math.round((home.last - home.first) * 1.7)));
    if (lamp?.flame) { const f = sunk.flame = lamp.flame; lamp.flame = null; sunk.x = f.x; sunk.y = f.y; sunk.z = f.z; sunk.size = LAMP * unit * (1 + .34 * lamp.swell); sunk.heat = 1.04 + .14 * lamp.swell; }
    const { first, last } = home, away = b.at.x > chest.x ? 1 : -1, turn = Math.floor(seed * (n - 1));
    for (let i = 0; i < n; i++) {
      // The nearest to the hero goes first, so none crosses another; out of the strokes, one high, one low.
      const from = home.from[i]!, share = (i + .5) / n, f = home.flames[i] = this.spare() as Flame6;
      this.beside(from, b.at, b.em, first + (last - first) * (away > 0 ? share : 1 - share), (i & 1 ? .20 : -.16) + .10 * rnd(i, seed));
      const d = A.subVectors(from, chest), x = d.dot(r), y = d.dot(u), way = Math.atan2(-y, -x);
      home.deep[i]!.copy(d).addScaledVector(r, -x).addScaledVector(u, -y);
      // Spread like the fingers of a hand; past a word being typed all take the free side.
      const side = b.hand ? b.hand * (chest.x > b.at.x ? -1 : 1) : (i & 1) === (seed < .5 ? 1 : 0) ? 1 : -1, leave = side * (.22 + .092 * i), bx = -Math.cos(way + leave), by = -Math.sin(way + leave);
      if (this.vessel) {
        // Out like the fingers of a hand, then all of them down into one mouth: every way ends straight above it.
        const down = Math.atan2(Math.sin(way + Math.PI / 2), Math.cos(way + Math.PI / 2)), s_ = down < 0 ? -1 : 1, out = s_ * (.30 + .13 * i + Math.abs(down) * .55);
        home.arcs[i]!.lay(x, y, 0, 0, out, down, .36, .42);
      } else home.arcs[i]!.lay(x, y, 0, 0, leave, leave * .55, .34, .40);
      f.light(sat(rnd(i, seed + .11)), from.x, from.y, from.z, r.x * bx + u.x * by, r.y * bx + u.y * by, r.z * bx + u.z * by); f.whole(); f.rate = 31 + 7 * rnd(i, seed);
      // No two alike: each rank is a quarter smaller than the last.
      home.size[i] = unit * 1.02 / HOA6.ladder ** (i === n - 1 ? 0 : 1 + (i + turn) % (n - 1));
    }
  }
  /** While the word flares its small fires sink into it and are gone with it: only its souls are left in the air. */
  protected override foot(...a: Parameters<FlameField["foot"]>) {
    if (this.flared <= 0) { super.foot(...a); return; }
    // They cool as they go, white to jade to black: a white fire made only thinner turns to grey rags.
    const [at, em, unit, seed, i, feet, first, last, , alpha] = a, own = rnd(i * 3.1, seed), clock = this.now, v = .5 + .5 * Math.sin(clock * (2.1 + 1.7 * own) + own * 40), k = ease(.03, .20, this.flared), z = FOOT * unit * (.75 + .55 * v) * (1 - .45 * k);
    this.beside(P, at, em, first + (last - first) * (i + .5) / feet + (own - .5) * .25, -.60 + .30 * k);
    this.layer.card(HOVER[(i + Math.floor(seed * 30)) % 3]!, P.x, P.y, P.z, 0, z * 1.25, z, clock * (31 + 7 * own) + own * 48, alpha * (.35 + .65 * v) * (1 - ease(.07, .23, this.flared)), look(.82 * (1 - .72 * k), .25, .35 * (1 - k), .2 * k, own - .5 + .55 * Math.sin(clock * (1.7 + own) + own * 30), i & 1 ? 1 : -1));
  }
  private owner(b: SoulBurst) { return b.rewardSlot >= 0 ? 9 + b.rewardSlot : ((b.id % 8) + 8) % 8 + 1; }
  protected override homecoming(home: Homing, b: SoulBurst, s: number, hit: number, seed: number, a: number, unit: number) {
    const { layer, chest } = this, n = home.n, gap = Math.min(.045, (hit - .27) / Math.max(1, n - 1));
    // Every soul is under way from the first frame; the first to arrive has the least time.
    const sunk = this.sunk.get(home)!, gone = s / .16;
    if (sunk.flame && gone >= 1) { sunk.flame.key = 0; sunk.flame = null; }
    if (sunk.flame) {
      // Its light sinks into the letter under it while the word flares.
      const k = .35 * gone * gone, u = this.qi.up;
      this.flame(sunk.flame, sunk.x - u.x * k, sunk.y - u.y * k, sunk.z - u.z * k, sunk.size, a * (1 - ease(0, 1, gone)), sunk.heat * (1 - .75 * ease(.1, .9, gone)), .85, 0, 1, false);
    }
    let near = 0;
    this.slim = .84;
    for (let i = 0; i < n; i++) {
      const lands = b.rewardSlot >= 0 ? rewardArrival(b, i) / 1000 : hit - (n - 1 - i) * gap;
      const f = home.flames[i], k = sat(s / lands), after = s - lands;
      const way = homing6(k, home.arcs[i]!.length), arc = home.arcs[i]!.at(way);
      this.aside(P, chest, arc.x, arc.y).addScaledVector(home.deep[i]!, 1 - way);
      near = Math.max(near, after >= 0 ? 1 : k);
      if (after >= 0) {
        // Each one that lands is a flash at the chest; what trails behind it is drawn in after it.
        if (i < n - 1 && after < .12) { layer.spark(1, chest.x, chest.y, chest.z, this.vessel ? .30 : .85, this.vessel ? .30 : .85, i * 1.3 + seed * 6, 1, a * .8 * Math.exp(-after / .035)); layer.spark(2, chest.x, chest.y, chest.z, this.vessel ? .04 : .10, this.vessel ? .5 : 1.1, 0, 1, a * .7 * Math.exp(-after / .03)); }
        if (home.struck <= i) { home.struck = i + 1; this.swallowed?.(i < n - 1 ? .45 : .9); if (i < n - 1 && !this.vessel) this.rim = Math.max(this.rim, .40); }
      }
      if (!f) continue;
      if (after > .13) { f.key = 0; home.flames[i] = null; continue; }
      const full = home.size[i]!, grown = ease(-.02, .20, s), spent = ease(-.02, .13, after), size = full * mix(.62, 1, grown) * (1 - .55 * spent), seen = a * ease(-.045, .10, s) * (1 - spent);   // all out of the same flare: the light never leaps from one to another
      this.flame(f, P.x, P.y, P.z, size, seen, mix(1.0, 1.10, grown), mix(.7, .95, grown), .28 * grown + .30 * k * k, 1 - .7 * spent, k < .72);
      layer.pool(P.x, P.z, 1.5, 1.2, seen * .55 * grown * Math.min(1.2, full / unit * 1.1));
    }
    this.slim = 1;
    return near;
  }
}
