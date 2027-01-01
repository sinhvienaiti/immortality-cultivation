import { Color, InstancedBufferAttribute, Vector3, type Camera, type InstancedBufferGeometry, type Mesh, type Scene, type ShaderMaterial, type WebGLRenderer } from "three";
import type { Quality } from "../../content/types";
import { type SoulPose, SoulProjection } from "../../ui/soul-layout";
import { SoulGhosts, type GhostSource } from "./ghost";
import { heroAnswer, type HeroAnswer } from "./hero-answer";
import { SOUL_ABSORB_MS, soulAbsorbEndMs, soulHit, type SoulHit } from "./absorb-times";
import { BIRTH, drawComing, dropHome, ease, homeward, HURRY, rnd, Way, whenAt } from "./flight";
import { SoulInk, type SoulWord } from "./ink";
import { instanced, Qi, type QiRow } from "./qi";
import { QI_CLIPS } from "./qi-book";
import { GRAINS, HEADS } from "./qi-shader";

const sat = (t: number) => Math.min(1, Math.max(0, t));
/** Grains drawn of a row's 256: the smoke cards keep the shape on every tier. */
const DRAWN: Record<Quality, number> = { low: 112, medium: 176, high: GRAINS, ultra: GRAINS };
const FLOORS = 40;
export function soulBurst() {
  return { rewardSlot: -1, id: -1, at: new Vector3(), start: -Infinity, gain: 0, w: 0, h: 0, em: .8, drops: 5, hand: 0, power: 1, last: -1, hit: soulHit(0) as SoulHit, ways: [new Way(), new Way()] as const };
}
export type SoulBurst = ReturnType<typeof soulBurst>;

/** One word's energy from the beast (or the sky) to its letters. */
class Coming {
  id = -1;
  seen = false;
  t = 0;
  seed = 0;
  readonly way = new Way();
  readonly from = new Vector3();
  readonly head = new Vector3();
  fresh = true;
}

const FLOOR_VERTEX = /* glsl */ `
in vec4 spot;     // x, z, half width, half depth
in vec2 tint;     // strength, 1 light 0 shadow
out vec2 vUv;
out vec2 vTint;
void main() {
  vUv = position.xy * 2.; vTint = tint;
  gl_Position = projectionMatrix * viewMatrix * vec4(spot.x + vUv.x * spot.z, .05 + .005 * tint.y, spot.y + vUv.y * spot.w, 1.);
}`;
const FLOOR_FRAGMENT = /* glsl */ `
precision highp float;
uniform vec3 tFold;
in vec2 vUv;
in vec2 vTint;
out vec4 ink;
void main() {
  float d = dot(vUv, vUv), a = exp(-2.8 * d) * max(0., 1. - d) * vTint.x;
  ink = linearToOutputTexel(vec4(mix(vec3(.004, .012, .020), tFold, vTint.y), 1.));
  ink = vec4(ink.rgb * a, a * (1. - .55 * vTint.y));
}`;

/**
 * Souls of fallen beasts. Energy always comes first and becomes its word; a finished word turns back into energy and goes
 * into the hero. Everything is allocated here; a birth only writes numbers.
 */
export class SoulField {
  readonly projection = new SoulProjection();

  readonly qi: Qi;
  protected readonly ink: SoulInk;
  protected readonly answer: HeroAnswer;
  private readonly jade = new Color(.42, .86, .76);
  private readonly warm = new Color(1, .82, .56);
  private readonly tint = new Color();
  /** What the hero's body still shows of the hit: a flash on its edge, a warm settling, robe and hair. */
  protected rim = 0;
  protected settle = 0;
  protected lift = 0;
  private readonly coming = Array.from({ length: 8 }, () => new Coming());
  private readonly floor: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly spots = new InstancedBufferAttribute(new Float32Array(FLOORS * 4), 4);
  private readonly tints = new InstancedBufferAttribute(new Float32Array(FLOORS * 2), 2);
  private floors = 0;
  protected readonly ghosts: SoulGhosts;
  protected readonly chest = new Vector3();
  private readonly drop = new Vector3();
  protected readonly deaths = Array.from({ length: 16 }, () => ({ serial: -1, x: 0, z: 0, r: .7, h: 1.2 }));
  private deathAt = 0;
  protected dt = 0;
  protected any = false;
  constructor(scene: Scene, placeText: (camera: Camera) => void, ghosts?: GhostSource, gl: WebGLRenderer | null = null, quality: Quality = "high", protected readonly element: import("./element").Element = "jade") {
    this.answer = heroAnswer(scene);
    this.qi = new Qi(scene, gl, DRAWN[quality], element === "jade" ? "fire" : element === "fire" ? "flame" : element, true);
    this.ink = new SoulInk(scene, this.qi, 3, true);
    const floor = instanced(0);
    floor.setAttribute("spot", this.spots); floor.setAttribute("tint", this.tints);
    this.floor = this.qi.mesh("souls-floor", floor, 3, FLOOR_VERTEX, FLOOR_FRAGMENT);
    scene.add(this.floor);
    this.ghosts = new SoulGhosts(scene, ghosts, true, element);
    this.qi.onDraw(camera => { this.qi.face(camera); placeText(camera); });
  }
  /** Which body a soul leaves: a death is remembered until its word is dealt. */
  fallen(serial: number, x: number, z: number, r: number, h: number) {
    const d = this.deaths[this.deathAt++ % this.deaths.length]!;
    d.serial = serial; d.x = x; d.z = z; d.r = r; d.h = h;
  }
  begin(dt = 1 / 60) {
    const c = this.projection;
    this.dt = dt; this.floors = 0; this.any = false;
    this.qi.begin(dt, c.W, c.H, c.focal);
    for (const s of this.coming) s.seen = false;
  }
  protected rowOf(id: number) { return this.qi.rows.find(r => r.id === id); }
  protected light(x: number, z: number, w: number, d: number, strength: number, lit: 0 | 1) {
    if (strength <= .004 || this.floors >= FLOORS) return;
    const i = this.floors++;
    this.spots.setXYZW(i, x, z, w, d); this.tints.setXY(i, strength, lit);
  }
  /** How much of the page's own letters shows: nothing until its energy has become them. */
  formed(id: number) { const r = this.rowOf(id); return r && !r.home ? ease(.80, 1, r.form) : 0; }
  /** One soul with its word. Call before the page draws the word. */
  orb(p: SoulPose, sky: boolean, alpha: number, still: boolean, rim = 1, id = p.phase, word?: SoulWord, typed = false, _count = 0) {
    const { qi, dt } = this, ppm = Math.max(.01, p.ppm);
    let s = this.coming.find(q => q.id === id);
    if (!s) {
      s = this.coming.find(q => q.id < 0) ?? this.coming.reduce((a, b) => a.t > b.t ? a : b);
      s.id = id; s.seed = ((id * .61803399 + .137) % 1 + 1) % 1; s.fresh = true;
      // A word met again after a pause is already whole.
      s.t = p.elapsed > .35 ? BIRTH.formed + 1 : 0;
      s.from.copy(p.source).setY(.6);
      if (sky) s.from.copy(p.rest).addScaledVector(qi.up, 6.2).addScaledVector(qi.right, (s.seed < .5 ? -1 : 1) * (1.6 + 1.6 * rnd(s.seed, 4)));
      else if (!still) for (const d of this.deaths) if (d.serial >= 0 && Math.hypot(d.x - p.source.x, d.z - p.source.z) < .02) {
        s.from.y = Math.min(1.1, d.h * .5);
        if (s.t < .2) this.ghosts.raise(d.serial, s.from);
        d.serial = -1;
        break;
      }
    }
    s.seen = true;
    let row = this.rowOf(id);
    const started = !row;
    if (!row) { row = qi.take(id); row.seed = s.seed; row.home = false; row.core = .3; row.look = 0; row.size = .42; row.heads = 1; }
    s.t += dt * (typed && s.t < BIRTH.formed ? HURRY : 1);
    const t = s.t, a = alpha * p.fade;
    row.seen = true; row.clock = t; row.at.copy(p.centre); row.halfW = p.w / ppm * .5 * .80; row.halfH = p.h / ppm * .5; row.em = p.em / ppm;
    if (word) this.ink.spell(row, word);
    if (still) {
      // No flight: a soft light at the word's place, then its letters.
      row.form = sat((t - .40) / .24); row.hang = 0; row.alpha = 0; row.move(0, p.centre.x, p.centre.y, p.centre.z, 0, 0, dt, true);
      if (row.form > 0 && row.form < 1) row.alpha = a;
      qi.card(null, p.centre.x, p.centre.y, p.centre.z, 0, row.halfW + .7, 1, 0, a * (.30 * ease(0, .3, t) - .20 * ease(.6, 1, t)), .6);
      this.light(p.centre.x, p.centre.z, row.halfW + .8, 1.2, .14 * a * ease(0, .3, t), 0);
      this.any = true;
      return;
    }
    const side = s.seed < .5 ? -1 : 1, flying = t < BIRTH.formed;
    if (flying) s.way.lay(s.from, p.rest, qi.right, qi.up, side, s.fresh).at(s.head, sky ? t + .10 : t);
    if (!flying || t > BIRTH.arrive) s.head.lerp(p.centre, flying ? ease(BIRTH.arrive, BIRTH.form, t) : 1);
    s.fresh = false;
    const h = s.head, peak = ease(BIRTH.gather + .02, BIRTH.form, t), form = row.form = sat((t - BIRTH.form) / (BIRTH.formed - BIRTH.form)), rest = row.hang = t >= BIRTH.formed ? 1 : 0;
    row.alpha = a * (.55 + .45 * rim);
    row.move(0, h.x, h.y, h.z, t < BIRTH.form + .08 ? 1 : 0, ease(BIRTH.gather, BIRTH.gather + .24, t), dt, started);
    if (flying) {
      const wide = Math.min(1.7, Math.max(1, row.halfW / 1.05)), cool = 1 - ease(.35, 1, form);
      // The light it carries, at its most when all of it is in one place.
      qi.card(null, h.x, h.y, h.z, 0, 1.15 + (row.halfW - .55) * ease(BIRTH.gather, BIRTH.form, t), 1.0 - .15 * peak, 0, a * (.13 + .37 * peak) * ease(0, .1, t) * (.25 + .75 * cool), .3 + .65 * peak);
      drawComing(qi, s.way, h, sky ? t + .10 : t, s.seed, a * (1 - ease(.25, .85, form)), sky ? .24 : .06, wide);
    } else qi.card(null, h.x, h.y, h.z, 0, row.halfW + .55, .80, 0, a * (.050 + .012 * Math.sin(t * 1.35 + s.seed * 9)) * (.6 + .4 * rim), .1);
    const high = 1 / (1 + Math.max(0, h.y - 1) * .12), wide = row.halfW * rest + .75;
    this.light(h.x, h.z, wide * 1.05, .95, .20 * high * a * ease(0, .15, t), 0);
    this.light(h.x, h.z, wide * 1.7, 1.6, (.07 + .22 * peak * (1 - form) + .10 * (1 - rest) * ease(0, .1, t)) * high * a, 1);
    this.any = true;
  }
  /**
   * A finished word goes home, on the sound's own clock (absorb-times.ts): letters burst, are drawn in, are held for one
   * breath, and strike. `away` is the word being typed now: the drops go round it.
   */
  burst(b: SoulBurst, time: number, hero: { x: number; z: number }, alpha: number, still = false, away?: Vector3) {
    const { qi, chest } = this, ms = time - b.start, s = ms / 1000, hit = b.hit.hit / 1000, quiet = b.hit.gap / 1000, since = s - hit;
    if (ms < 0 || ms > soulAbsorbEndMs(b.hit)) return;
    chest.set(hero.x, 1.15, hero.z);
    if (b.last < 0) b.hand = away ? this.around(b.at, away) : 0;
    const struck = b.last < b.hit.hit && ms >= b.hit.hit;
    b.last = ms;
    if (struck) { this.rim = 1; this.settle = Math.max(this.settle, .9 * b.power); if (!still) this.lift = Math.max(this.lift, 1.1 * b.power); }
    if (since > 0 && !still) this.lift = Math.max(this.lift, 1.1 * b.power * (1 - ease(.10, .55, since)));
    this.any = true;
    const seed = ((b.id * .61803399 + .137) % 1 + 1) % 1, side = seed < .5 ? 1 : -1, a = alpha * Math.min(1.15, b.power);
    let row = this.rowOf(b.id);
    const started = !row?.home;
    row ??= qi.take(b.id);
    if (started) { row.reset = true; row.home = true; row.form = 0; row.seed = seed; row.core = 1; row.size = .34; row.at.copy(b.at); row.halfW = b.w * .5 * .80; row.halfH = b.h * .5; row.em = b.em; }
    row.seen = true; row.clock = s; row.hang = since === 0 ? 1e-4 : since; row.hero.copy(chest); row.alpha = still ? s < .2 ? a : 0 : a * (1 - ease(.34, .56, since));
    const n = row.heads = still ? 1 : Math.min(HEADS, b.drops), q = this.drop, both = still ? [b.ways[0]] : b.ways;
    // Two flights, one to either hand; past the word being typed both take the free side.
    both.forEach((w, i) => w.lay(b.at, chest, qi.right, qi.up, b.hand ? b.hand * (chest.x > b.at.x ? -1 : 1) : i ? -side : side, started, true));
    let near = 0;
    for (let i = 0; i < n; i++) {
      const f = dropHome(q, both, row.halfW, qi.right, seed, i, n, Math.min(s, hit), hit, quiet);
      row.move(i, q.x, q.y, q.z, 1, f >= .97 ? 1 : 0, this.dt, started);
      near = Math.max(near, f);
      // A bead of light in the stream here and there, never a head with a tail.
      if (!still && i % 3 === 1) qi.card(null, q.x, q.y, q.z, 0, .26 + .2 * rnd(i, seed), .26, 0, a * .42 * ease(.05, .14, s) * (1 - ease(.86, .97, f)), .9);
    }
    both.forEach((w, i) => {
      const f = homeward(s, hit, quiet, i * .030), t = s < .10 && f <= 0 ? .05 + s : whenAt(f);
      if (still) { qi.card(null, this.drop.x, this.drop.y, this.drop.z, 0, .5, .4, 0, .4 * a * ease(.05, .15, s) * (1 - ease(.9, 1, near)), .7); return; }
      w.draw(qi, Math.max(.05 + .9 * Math.min(s, .10), t), a * (i ? .72 : .96) * ease(.035, .11, s) * (1 - ease(.93, 1, f)), .5 + .4 * f);
    });
    const g = seed < .5 ? QI_CLIPS.tu1 : QI_CLIPS.tu2, o = seed < .5 ? QI_CLIPS.tu2 : QI_CLIPS.tu1;
    if (!still && s < .30) {
      // The letters let go: smoke breaks from both halves of the word, already thinning.
      const u = s / .30, out = ease(0, .16, s);
      for (const i of [-1, 1]) qi.card(i < 0 ? g : o, b.at.x + i * row.halfW * (.42 + .10 * out), b.at.y + .10 * out, b.at.z, seed * 6.3 + i, g.size[0] * (.34 + .30 * out) / 2, g.size[1] * (.36 + .28 * out) / 2, 2 + s * 40, a * .92 * ease(0, .03, s) * (1 - ease(.12, .29, s)), 1.25 - u, i, .22 * u);
      qi.card(null, b.at.x, b.at.y, b.at.z, 0, row.halfW + .7, .95, 0, a * .42 * Math.exp(-s / .05), 1);
    }
    // Drawn in at the chest: brighter and smaller to the last moment, and quite still in the silence before the hit.
    if (since < 0) {
      const full = ease(.55, .95, near), held = ease(-quiet, -quiet * .3, since);
      qi.card(null, chest.x, chest.y, chest.z, 0, .62 - .26 * held, .62 - .26 * held, 0, a * full * (.42 + .38 * held), .5 + .5 * held);
      this.light(chest.x, chest.z, 1.5, 1.2, .16 * a * full, 1);
    } else if (still) {
      qi.card(null, chest.x, chest.y, chest.z, 0, 1.1, 1.1, 0, a * .4 * (1 - ease(0, .35, since)), .8);
    } else {
      // The hit, all on one frame: light, qi thrown out of the body, the floor lit, robe and hair up. Then it folds back in.
      const p = b.power, y = chest.y, z = chest.z, x = chest.x, out = ease(-.03, .20, since);
      qi.card(null, x, y, z, 0, 2.1 * p, 1.85 * p, 0, a * .58 * Math.exp(-since / .070), .8);
      qi.card(null, x, y, z, 0, .55 + .3 * out, .70 + .3 * out, 0, a * (.95 * Math.exp(-since / .070) + .10 * (1 - ease(.2, .6, since))), 1);
      // Two throws of the same breath, the second a frame later and turned the other way.
      for (const i of [0, 1]) {
        const c = (seed < .5) === !i ? QI_CLIPS.no1 : QI_CLIPS.no2, late = Math.max(0, since - i * .018), w = c.size[0] * (.94 + .18 * out) * p, h = c.size[1] * (1.0 + .18 * out) * p, up = (.5 - c.head[1]) * h;
        qi.card(c, x + qi.up.x * up, y + qi.up.y * up, z + qi.up.z * up, (i ? -.35 : .25) * (seed - .3), w / 2, h / 2, .8 + late * c.fps * 1.25, a * (i ? .74 : .97) * (1 - ease(.18, .46, late)), 1.14 - 1.3 * late, i ? -1 : 1, .30 * ease(.08, .42, late));
      }
      const back = ease(.16, .60, since);
      qi.card(o, chest.x, y + .1, chest.z, seed * 9 + since * 2.4, o.size[0] * (.44 - .22 * back) / 2, o.size[1] * (.50 - .24 * back) / 2, 11 * (1 - back) + 2, a * .70 * ease(.16, .30, since) * (1 - ease(.46, .60, since)), 1.15);
      this.light(chest.x, chest.z, 3.1 * p, 2.5 * p, a * (.50 * Math.exp(-since / .12) + .07 * (1 - ease(.2, .6, since))), 1);
    }
  }
  /** Which hand the drops take so that none crosses the word at `away`: 0 when it is not in the way. */
  protected around(from: Vector3, away: Vector3) {
    const x = this.chest.x - from.x, z = this.chest.z - from.z, length = Math.max(.01, Math.hypot(x, z));
    const ax = away.x - from.x, az = away.z - from.z, along = (ax * x + az * z) / length, across = (ax * -z + az * x) / length;
    return along > -1 && along < length + 1 && Math.abs(across) < 3.5 ? across > 0 ? -1 : 1 : 0;
  }
  end() {
    for (const s of this.coming) if (!s.seen) s.id = -1;
    // The hero keeps the light for a moment, then lets it sink in.
    this.rim *= Math.exp(-this.dt / .13); this.settle *= Math.exp(-this.dt / .30); this.lift *= Math.exp(-this.dt / .09);
    const { glow, lift } = this.answer, warm = sat(this.settle);
    glow.value.copy(this.jade).multiplyScalar(this.rim * .95).add(this.tint.copy(this.warm).multiplyScalar(warm * .50));
    lift.value.set(this.lift, this.qi.uniforms.time!.value);
    this.floor.geometry.instanceCount = this.floors;
    this.floor.visible = this.floors > 0;
    if (this.floors) for (const at of [this.spots, this.tints]) { at.clearUpdateRanges(); at.addUpdateRange(0, this.floors * at.itemSize); at.needsUpdate = true; }
    this.qi.end(this.dt);
    this.ink.end(this.any);
    this.ghosts.update(this.dt);
  }
  dispose() {
    this.floor.removeFromParent(); this.floor.geometry.dispose(); this.floor.material.dispose();
    this.ghosts.dispose(); this.ink.dispose(); this.qi.dispose();
    this.answer.glow.value.setScalar(0); this.answer.lift.value.set(0, 0);
  }
}
export { SOUL_ABSORB_MS };
