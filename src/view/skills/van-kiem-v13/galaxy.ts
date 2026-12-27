// Source: captures/tu-tien/sword-galaxy-v13/APPROVED-r1/src/sword-galaxy-v13.ts sha256 45b60602b55e @22/12/2026 (owner approved: shapes, sizes, times, gains and draw orders unchanged).
/**
 * One cast of Myriad Swords, drawn. Motes round the hero are drawn out into swords and fill a giant upright wheel at his
 * back; volleys leave it for the points the sim names; then every sword left streams into one great sword, a held breath,
 * and it comes down. The world's lamps go down, the effects never do.
 *
 * Against the lab: the sim names every point and tick (`pull`, `aimAt`, `fire`, `strike`, `merge`, `finale`), so nothing here
 * looks for foes; the lamps, the refraction pass and the field's light are the stage's; sparks leave on fixed 1/60 s
 * steps, so 60 and 120 Hz throw the same ones; the look's seed is the approved film's.
 */
import * as THREE from "three";
import { VAN_KIEM } from "../../../content/data/van-kiem";
import type { SkillStage } from "../../skill-stage";
import { LightCards, meltSeams } from "../light-sword/cards";
import { Bolts, createLightKit, Flares, LightBody, Sparks, type LightKit } from "../light-sword/kit";
import { LAMPS, type RefractClient } from "../light-sword/refract";
import { Bells, Sheaths, SwordPool, Trails, WheelVeil, type Course } from "../light-sword/swarm";
import { CARDS, GIANT, type Card, type VanAssets } from "./kit";
import { GalaxyRocks } from "./rocks";

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), DEG = Math.PI / 180;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const smoother = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const fade = (v: number, t: number, d: number) => 1 - ease((v - t) / d);
const bump = (v: number) => Math.sin(Math.PI * clamp(v));
const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const lerp = THREE.MathUtils.lerp;
const V = () => new THREE.Vector3();
const { effect } = VAN_KIEM;

/** The approved film was cast with it: the wheel's cants, the strokes, the cracks and the stones are that film's. */
const LOOK_SEED = 37;
/** Outer rank, middle rank against it, and a dim small crown at the hub. len, tip in wheel radii. */
const RANKS = [
  { n: 32, tip: 1, len: .46, speed: .42, depth: 0, power: 1.12, born: .32 },
  { n: 26, tip: .69, len: .37, speed: -.5, depth: -.55, power: .82, born: .5 },
  { n: 16, tip: .37, len: .21, speed: .8, depth: .3, power: .62, born: .7 },
] as const;
export const SHOTS = effect.swords.length;
/** Seconds. The wheel is full at FULL; the first sword leaves at FIRST; the rest merge from MERGE; QUIET; it falls at DROP and lands at HIT. */
const FULL = 1.3, MERGE = 4.18, QUIET = 4.93, DROP = 5.13, HIT = effect.hitTick / 60;
export const END = effect.endTick / 60;
const PULL = .34, HOLD = .075;
/** A mote becomes a sword in this long. */
const GROW = .42;
/** The camera at the low moment: elevation (deg), distance (m), the height it looks at. */
const LOW = { elev: 34, dist: 35, lookY: 5 } as const;
/** How far the world goes down at full darkness: lamps, bright field props, sky and fog. */
const DARK = { light: .17, props: .061, sky: .04 } as const;

interface Slot { rank: number; offset: number; model: number; len: number; born: number; from: THREE.Vector3; cant: number; shot: number; mergeAt: number; mergeFor: number; course: Course; seat: number; seed: number }
interface Shot { id: number; pull: number; fire: number; flight: number; hit: number; slot: number; land: THREE.Vector3; course: Course; from: THREE.Vector3; fromQ: THREE.Quaternion; quat: THREE.Quaternion; dir: THREE.Vector3; end: THREE.Vector3; len: number; side: number; seed: number;
  /** Its own clock (s after the cast) and the last 1/60 s step its sparks have. */
  clock: number; step: number;
  /** Its contact has been called. */
  planted: boolean }
const course = (): Course => ({ a: V(), b: V(), c: V(), d: V() });

export class GalaxyCast {
  readonly group = new THREE.Group();
  readonly hero = V();
  readonly tune = {
    dark: DARK.light, lit: .62, warp: 1,
    // The wheel in the low view, and later in the play view: radius, centre height, depth from the hero (− is away from the camera), lean.
    r0: 5.45, h0: 7.2, z0: .6, lean0: 8, r1: 3.35, h1: 6, z1: 5.4, lean1: 20,
    veil: 1, form: .42, sheath: .8, trail: 1, giant: 13, bodyGain: .7, bodyWidth: 2, sword: 5.8,
  } as const;
  readonly kit: LightKit;
  private readonly refract: RefractClient;
  private readonly cards = {} as Record<Card, LightCards>;
  /** Full models for the swords in flight; welded ones for the wheel and the stream. */
  private readonly pools: SwordPool[];
  private readonly far: SwordPool[];
  private readonly big: SwordPool;
  private readonly rocks: GalaxyRocks;
  private readonly veils: WheelVeil[];
  private readonly sheaths: Sheaths; private readonly trails: Trails; private readonly bells: Bells;
  private readonly drawn = Array.from({ length: 16 }, course);
  /** The last blow's flash stands behind the giant, so the steel keeps its outline in it. */
  private readonly flash: Flares;
  private readonly flares: Flares; private readonly bolts: Bolts; private readonly sparks: Sparks; private readonly body: LightBody;
  private readonly bulbAt = [V(), V()] as const;
  private readonly bulbPower = [0, 0];
  private readonly lampList = Array.from({ length: 48 }, () => ({ a: V(), b: V(), r: 0, p: 0 }));
  private lampN = 0;
  readonly slots: Slot[] = [];
  readonly shots: Shot[] = [];
  readonly land = V();
  private readonly down = V();          // the giant's way down
  private readonly top = V();
  private readonly tip = V();
  readonly wheel = V();
  private readonly tilt = new THREE.Quaternion();
  private readonly normal = V();
  private radius = 6; private readonly spin = [0, 0, 0];
  private readonly ages: number[] = Array.from({ length: SHOTS + 1 }, () => -1);
  private readonly cools: number[] = Array.from({ length: SHOTS + 1 }, () => 1);
  private readonly p = V(); private readonly q = V(); private readonly a = V(); private readonly b = V(); private readonly d = V(); private readonly w = V(); private readonly s = V();
  private readonly X = V(); private readonly Y = V(); private readonly Z = V();
  private readonly m = new THREE.Matrix4(); private readonly m2 = new THREE.Matrix4(); private readonly S = V();
  private readonly Q = new THREE.Quaternion(); private readonly Q2 = new THREE.Quaternion();
  private readonly seam = [0, 0, 0];
  private seed = LOOK_SEED;
  /** The last 1/60 s step the wheel's sparks have. */
  private step = 0;
  /** The great sword is being made; it has landed. */
  merged = false; landed = false;
  private disposed = false;
  active = false;
  /** Seconds after the cast, as last drawn. */
  clock = 0;
  /** 0 day … 1 the darkest: the stage's light and grade follow it. */
  dark = 0;

  constructor(parent: THREE.Object3D, private readonly camera: THREE.Camera, private readonly stage: SkillStage, private readonly assets: VanAssets, public reduced: boolean) {
    this.group.name = "van-kiem-v13";
    this.group.visible = false;
    parent.add(this.group);
    const g = this.group, kit = this.kit = createLightKit("galaxy", stage.noise), warp = (this.refract = stage.refract.join(kit.tone)).warp;
    for (const key of Object.keys(CARDS) as Card[]) {
      const [, cap, order] = CARDS[key], pool = this.cards[key] = new LightCards(kit, g, "galaxy13-" + key, cap, "normal", [.14, .16, .2], order, .9);
      if (key === "fault" || key === "fault2" || key === "branch") meltSeams(kit, pool, "galaxy");
      pool.attach(assets.cards[key], pool.meta);
    }
    const { blades } = assets, giant = blades[GIANT]!;
    this.pools = blades.map(b => new SwordPool(kit, g, b.geometry, b.map, b.half, b.tones, b.guard, 16));
    this.far = blades.map(b => new SwordPool(kit, g, b.far, b.map, b.half, b.tones, b.guard, 24));
    this.big = new SwordPool(kit, g, giant.geometry, giant.map, giant.half, giant.tones, giant.guard, 1, true);
    this.veils = RANKS.map((_, i) => new WheelVeil(kit, g, 8 + i));
    this.body = new LightBody(kit, g);
    // The giant's own steel is drawn after its light and in front of it.
    this.body.sheet.renderOrder = 11; this.body.strands.renderOrder = 14;
    this.body.sheet.material.depthTest = this.body.strands.material.depthTest = true;
    this.sheaths = new Sheaths(kit, g, 96, 12);
    this.trails = new Trails(kit, g, warp, 96, 10);
    this.bells = new Bells(kit, g, warp, 26, 11);
    this.flares = new Flares(kit, g);
    this.flash = new Flares(kit, g);
    this.flash.mesh.renderOrder = 10;
    this.bolts = new Bolts(kit, g, camera);
    this.bolts.mesh.renderOrder = 16;
    this.bolts.mesh.material.depthTest = true;
    this.sparks = new Sparks(kit, g);
    this.rocks = new GalaxyRocks(SHOTS, g, assets.stones);
  }

  /** Off the screen at once, and nothing asked of the stage any more. */
  clear() {
    this.active = this.group.visible = this.merged = this.landed = false;
    this.clock = this.dark = 0;
    this.rocks.clear();
    this.refract.shown = false; this.refract.begin();
    this.stage.lamps.drop(this); this.stage.dim.drop(this);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    this.refract.leave();
    this.rocks.dispose(); this.kit.dispose();
    this.group.removeFromParent();
  }

  /** A cast from the hero at (x, z), metres. */
  begin(x: number, z: number) {
    this.clear();
    this.group.visible = this.active = true;
    this.step = 0;
    this.sparks.clear();
    this.hero.set(x, 0, z);
    const seed = this.seed;
    this.plan();
    // Strokes of light drawn in to the hub: each a third of a turn at most, so they never close into hoops.
    this.frame(FULL - .2);
    this.drawn.forEach((c, i) => {
      const th = i * 2.399 + seed, turn = i % 4 === 3 ? -1 : 1, R = 8 + 3 * hash(i + seed), deep = 5 * (hash(i + 3) - .35);
      const at = (v: THREE.Vector3, a: number, r: number, z: number) => v.set(Math.cos(a) * r, Math.sin(a) * r, z).applyQuaternion(this.tilt).add(this.wheel);
      at(c.a, th, R, deep); at(c.b, th + .55 * turn, R * .8, deep * .7); at(c.c, th + 1.25 * turn, R * .42, deep * .3); at(c.d, th + 1.5 * turn, .4, 0);
      for (const v of [c.a, c.b, c.c]) v.y = Math.max(.6, v.y);
    });
    this.draw(0);
  }

  private plan() {
    const { slots, shots, seed } = this;
    slots.length = shots.length = 0;
    RANKS.forEach((r, rank) => {
      for (let i = 0; i < r.n; i++) {
        const offset = i * TAU / r.n + rank * .3, id = slots.length, h = hash(id + seed);
        slots.push({ rank, offset, model: (i * 2 + rank) % this.assets.blades.length, len: r.len * (1 + .05 * Math.sin(i * 2.4)), born: 0, from: V(), cant: (h - .5) * .5, shot: -1, mergeAt: 0, mergeFor: 0, course: course(), seat: 0, seed: h });
      }
    });
    this.frame(FULL);
    for (const s of slots) {
      // Filled from the foot of the wheel to its crown, both sides at once.
      const at = s.offset + this.turnOf(s.rank, .8), up = .5 + .5 * Math.sin(at), a = hash(s.seed * 91) * TAU, r = 1.6 + 3.6 * Math.sqrt(hash(s.seed * 37));
      s.born = RANKS[s.rank]!.born - .2 + .52 * up;
      s.from.set(this.hero.x + Math.cos(a) * r, .25 + .9 * hash(s.seed * 13), this.hero.z + Math.sin(a) * r * .8);
    }
    // One alone, then pairs, then a rain: the sim's table, which is the film's.
    effect.swords.forEach(([draw, fire, hit, side], i) => shots.push({ id: i, pull: draw / 60, fire: fire / 60, flight: (hit - fire) / 60, hit: hit / 60, slot: -1, land: V(), course: course(), from: V(), fromQ: new THREE.Quaternion(), quat: new THREE.Quaternion(), dir: V(), end: V(), len: 0, side, seed: hash(i + seed) * 9, clock: 0, step: 0, planted: false }));
  }

  // ── Wheel ──
  private turnOf(rank: number, t: number) { return RANKS[rank]!.speed * (this.reduced ? .4 : 1) * (t - .45 * (1 - Math.exp(-t / .45))) + rank * 1.3; }
  /** Where the wheel stands now: upright at his back for the low view, then higher and smaller for the rest. */
  private frame(t: number) {
    const k = this.tune, u = this.reduced ? 1 : smoother((t - 1.5) / .95), breathe = .06 * Math.sin(t * 2.1), swell = 1 + .035 * bump((t - FULL + .06) / .4);
    this.radius = lerp(k.r0, k.r1, u) * swell;
    this.wheel.set(this.hero.x, lerp(k.h0, k.h1, u) + breathe, this.hero.z + lerp(k.z0, k.z1, u));
    this.tilt.setFromAxisAngle(this.X.set(1, 0, 0), -lerp(k.lean0, k.lean1, u) * DEG);
    this.normal.set(0, 0, 1).applyQuaternion(this.tilt);
    for (let i = 0; i < 3; i++) this.spin[i] = this.turnOf(i, t);
  }
  /** Centre, outward direction and length of a sword standing in the wheel. */
  private seatOf(s: Slot, p: THREE.Vector3, d: THREE.Vector3) {
    const r = RANKS[s.rank]!, a = s.offset + this.spin[s.rank]!, R = this.radius, len = s.len * R;
    d.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(this.tilt);
    p.copy(this.wheel).addScaledVector(d, r.tip * R - len * .5).addScaledVector(this.normal, r.depth * R / 6);
    return len;
  }
  /** Tip along d; the thin axis along `flat` as near as it can be. */
  private facing(d: THREE.Vector3, flat: THREE.Vector3, q: THREE.Quaternion, roll = 0) {
    this.Y.copy(d).negate();
    this.Z.crossVectors(flat, this.Y);
    if (this.Z.lengthSq() < 1e-4) this.Z.setFromMatrixColumn(this.camera.matrixWorld, 0);
    this.Z.normalize();
    this.X.crossVectors(this.Y, this.Z).normalize();
    q.setFromRotationMatrix(this.m2.makeBasis(this.X, this.Y, this.Z));
    if (roll) q.multiply(this.Q2.setFromAxisAngle(UP, roll));
    return q;
  }
  private static path(c: Course, u: number, out: THREE.Vector3) {
    const v = 1 - u;
    return out.set(0, 0, 0).addScaledVector(c.a, v * v * v).addScaledVector(c.b, 3 * v * v * u).addScaledVector(c.c, 3 * v * u * u).addScaledVector(c.d, u * u * u);
  }
  private static along(c: Course, u: number, out: THREE.Vector3) {
    const v = 1 - u;
    return out.set(0, 0, 0).addScaledVector(c.a, -v * v).addScaledVector(c.b, v * v - 2 * v * u).addScaledVector(c.c, 2 * v * u - u * u).addScaledVector(c.d, u * u).normalize();
  }
  private view(p: THREE.Vector3, out: THREE.Vector3) { return out.subVectors(this.camera.position, p).normalize(); }

  // ── Volleys ──
  /** Sword k leaves the wheel for (x, z): which sword goes, from the point's own side of the crown, the front ranks first. */
  pull(k: number, x: number, z: number) {
    const s = this.shots[k], o = this.hero;
    if (!this.active || !s || s.slot >= 0) return;
    this.frame(s.pull);
    s.land.set(x, 0, z);
    // In the film every point lay ahead of him. For one beside or behind him the sword also needs room to fly.
    const near = z > o.z - 3;
    // Where it waits: low on a flank, so its whole length crosses the frame (a sword flying down the camera's own line is a dot).
    let far = -Infinity;
    for (let j = 0; j < 14; j++) {
      const x = (j % 2 ? 1 : -1) * (2.6 + 4.6 * hash(j + s.id * 11)), y = 2.7 + 1.5 * hash(j * 3 + s.id), z = 1.2 + 3 * hash(j * 5 + s.id);
      this.a.set(o.x + x, y, o.z + z);
      const way = this.b.subVectors(s.land, this.a).normalize(), look = this.view(this.p.copy(this.a).lerp(s.land, .5), this.w);
      // Not over his head: the crossing point stays off the middle.
      const nx = o.x - this.a.x, nz = o.z - this.a.z, over = Math.abs(nx * way.z - nz * way.x) / (Math.hypot(way.x, way.z) || 1);
      const room = near ? 2 * fade(this.a.distanceTo(s.land), 5, 4) : 0;
      let score = this.q.crossVectors(way, look).length() - room + .1 * hash(j + s.id * 3) - .3 * fade(over, 1.4, 1.6);
      for (let k = 1; k < 4; k++) { const last = this.shots[s.id - k]; if (last && last.slot >= 0) score -= .34 * fade(last.end.distanceTo(this.a), 1.6, 2.6) / k; }
      if (score > far) { far = score; s.end.copy(this.a); }
    }
    let slot = -1, best = -Infinity;
    for (let i = 0; i < this.slots.length; i++) {
      const w = this.slots[i]!;
      if (w.shot >= 0 || w.rank === 2) continue;
      const a = w.offset + this.spin[w.rank]!, score = Math.cos(a) * Math.sign(s.end.x - o.x) + .3 * Math.sin(a) - .22 * w.rank + .12 * hash(i + s.id);
      if (score > best) { best = score; slot = i; }
    }
    if (slot < 0) return;
    const w = this.slots[slot]!;
    w.shot = s.id;
    s.slot = slot;
    s.len = this.tune.sword * (.95 + .12 * hash(s.id + 20));
    this.seatOf(w, s.from, this.d);
    this.facing(this.d, this.normal, s.fromQ, w.cant);
    s.clock = s.pull; s.step = Math.round(s.fire * 60) - 1;
    this.aim(s);
  }
  /** Until it is shot it turns with the sim's aim. */
  aimAt(k: number, x: number, z: number) {
    const s = this.shots[k];
    if (!this.active || !s || s.slot < 0 || s.clock >= s.fire || (s.land.x === x && s.land.z === z)) return;
    s.land.set(x, 0, z);
    this.aim(s);
  }
  /** Sword k is shot at (x, z), now fixed. */
  fire(k: number, x: number, z: number) {
    const s = this.shots[k];
    if (!this.active || !s || s.slot < 0) return;
    s.land.set(x, 0, z);
    this.aim(s);
    this.fireSparks(s);
  }
  private aim(s: Shot) {
    const c = s.course, side = s.side || (s.id % 2 ? 1 : -1);
    const way = this.a.copy(s.land).sub(s.end), L = way.length();
    way.normalize();
    const across = this.b.crossVectors(way, UP).normalize();
    // One soft bow, the same way all along: out to its own side, then home, steeper at the end.
    c.d.copy(s.land);
    const bow = side * L * (.05 + .05 * hash(s.id + 2));
    this.q.copy(way).addScaledVector(across, bow / L * 2.4).addScaledVector(UP, .06).normalize();
    c.a.copy(s.end).addScaledVector(this.q, s.len * .5);
    c.b.copy(c.a).addScaledVector(this.q, L * .3);
    c.c.copy(c.d).addScaledVector(this.w.copy(way).addScaledVector(across, -bow / L * 1.6).addScaledVector(UP, -.06).normalize(), -L * .3);
    GalaxyCast.along(c, 0, s.dir);
    this.facing(s.dir, this.view(s.end, this.w), s.quat, .25);
  }

  /** Sword k's contact. */
  strike(k: number) {
    const s = this.shots[k], g = s?.land;
    if (!this.active || !s || !g || s.slot < 0 || s.planted) return;
    s.planted = true;
    GalaxyCast.along(s.course, 1, s.dir);
    this.d.copy(s.dir).setY(0).normalize();
    if (Math.hypot(g.x - this.hero.x, g.z - this.hero.z) > 2.6) this.rocks.reset(s.id, g, this.hero, this.seed * 13 + s.id, .62, Math.atan2(this.d.z, this.d.x));
    this.hitSparks(s);
  }

  /** The great sword is made over (x, z) and will land there. */
  merge(x: number, z: number) {
    if (!this.active) return;
    this.land.set(x, 0, z);
    this.down.set(x > this.hero.x ? -.44 : .44, -.86, .27).normalize();
    this.frame(effect.mergeTick / 60);
    this.gatherIn();
    this.merged = true;
  }

  /** Every sword still in the wheel streams, one after another, round the point where the giant is being made. */
  private gatherIn() {
    const L = this.tune.giant, tip = this.a.copy(this.land).addScaledVector(this.down, -1.1);
    this.tip.copy(tip); this.top.copy(tip).addScaledVector(this.down, -L * .5);
    this.basis(this.down);
    const left = this.slots.filter(s => s.shot < 0);
    left.forEach((s, i) => {
      const c = s.course, len = this.seatOf(s, this.p, this.d), order = (i * 7) % left.length / left.length;
      s.mergeAt = MERGE + .26 * order; s.mergeFor = .44 + .08 * hash(s.seed * 9);
      s.seat = hash(s.seed * 17);
      const a = s.offset + this.spin[s.rank]!, out = 3.2 + 2.4 * hash(s.seed * 23), th = a * 1 + 2.2;
      c.a.copy(this.p).addScaledVector(this.d, len * .5);
      c.b.copy(c.a).addScaledVector(this.d, 3.4).addScaledVector(UP, 1.4).addScaledVector(this.normal, 1);
      c.d.copy(tip).addScaledVector(this.down, -L * (.08 + .8 * s.seat));
      c.c.copy(c.d).addScaledVector(this.X, Math.cos(th) * out).addScaledVector(this.Y, Math.sin(th) * out).addScaledVector(this.down, -1.4 + 2 * hash(s.seed * 5));
    });
  }

  /** The great sword's contact. */
  finale() {
    if (!this.active || !this.merged || this.landed) return;
    this.landed = true;
    const g = this.land;
    this.rocks.reset(SHOTS, g, this.hero, this.seed * 13 + 71, 1.2);
    const s = this.sparks, t = HIT, few = this.reduced ? .3 : 1;
    for (let j = 0; j < 520 * few; j++) {
      const h1 = hash(j + 13), h2 = hash(j * 2.3 + 4), a = j * 2.399, out = (2.5 + 16 * h1) * (.7 + .6 * hash(Math.floor(a * 1.4) % 9)), up = 3 + 14 * h2 * (1 - .4 * h1);
      s.emit(t + .02 * h2, g.x + Math.cos(a) * .4, .25, g.z + Math.sin(a) * .4, Math.cos(a) * out, up, Math.sin(a) * out, .55 + 1.15 * h1, .024 + .05 * h2 * h2, 1.4, 9, 1, .6, .5);
    }
    // Embers over the wound; then, all the way through the aftermath, off the burning steel (from the pommel down).
    for (let j = 0; j < 170 * few; j++) {
      const h1 = hash(j * 3.1), a = j * 2.399, r = 6.5 * Math.sqrt(hash(j + 40));
      s.emit(t + .12 + 1.7 * h1, g.x + Math.cos(a) * r, .1, g.z + Math.sin(a) * r, 0, .5 + 1.4 * hash(j + 2), 0, 1 + 1.3 * h1, .017 + .022 * hash(j + 7), .6, -.25, .66, 1.1, .25);
    }
    this.basis(this.down);
    const L = this.tune.giant;
    for (let j = 0; j < 620 * few; j++) {
      const h1 = hash(j + 700), h2 = hash(j * 1.3 + 90), a = h2 * TAU, late = j % 4 !== 0, u = late ? 1 - hash(j * 5.7 + 3) : hash(j * 5.7 + 3), r = .25 + .7 * h1, at = late ? .85 + 1.35 * (1 - u) + .2 * h1 : 0;
      const ox = this.X.x * Math.cos(a) + this.Y.x * Math.sin(a), oy = this.X.y * Math.cos(a) + this.Y.y * Math.sin(a), oz = this.X.z * Math.cos(a) + this.Y.z * Math.sin(a), v = late ? .5 + 1.6 * h1 : 3 + 8 * h1, y = -L * u * .93;
      s.emit(t + at, g.x + this.down.x * y + ox * r, g.y + this.down.y * y + oy * r, g.z + this.down.z * y + oz * r, ox * v, oy * v + (late ? .7 : 1.4), oz * v, .7 + 1.3 * h2, .02 + .036 * h1, 1.5, late ? -.35 : 2.4, late ? .8 : 1, 1.5, .5);
    }
  }

  // ── Sparks ──
  private basis(d: THREE.Vector3) { this.X.crossVectors(d, Math.abs(d.y) > .97 ? this.Z.set(0, 0, 1) : UP).normalize(); this.Y.crossVectors(this.X, d).normalize(); }
  private crownSparks(t: number) {
    for (let j = 0; j < (this.reduced ? 40 : 200); j++) {
      const a = j * 2.399, h1 = hash(j), R = this.radius * (.35 + .7 * h1);
      this.d.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(this.tilt);
      this.p.copy(this.wheel).addScaledVector(this.d, R);
      const v = 1.5 + 6 * hash(j + 5);
      this.sparks.emit(t + .03 * h1, this.p.x, this.p.y, this.p.z, this.d.x * v, this.d.y * v, this.d.z * v + 1.5 * (hash(j + 2) - .3), .5 + .9 * h1, .02 + .026 * hash(j + 9), 2.2, .7, .95, 1.2, .5);
    }
  }
  private fireSparks(s: Shot) {
    const n = this.reduced ? 8 : s.id < 3 ? 46 : 24;
    this.basis(s.dir);
    this.hiltOf(s, this.q);
    for (let j = 0; j < n; j++) {
      const h1 = hash(j + s.id * 31), h2 = hash(j * 1.7 + 9), a = j * 2.399, back = -(1.5 + 7 * h1 * h1), r = .8 + 4 * h2;
      this.sparks.emit(s.fire + .012 * h2, this.q.x, this.q.y, this.q.z, s.dir.x * back + (this.X.x * Math.cos(a) + this.Y.x * Math.sin(a)) * r, s.dir.y * back + (this.X.y * Math.cos(a) + this.Y.y * Math.sin(a)) * r, s.dir.z * back + (this.X.z * Math.cos(a) + this.Y.z * Math.sin(a)) * r, .3 + .6 * h1, .018 + .024 * h2, 2.6, 1.6, .98, 1, .8);
    }
  }
  private flightSparks(s: Shot, t: number) {
    const n = this.reduced ? 1 : 4, dt = 1 / 60, u1 = this.travel((t - s.fire) / s.flight), u0 = this.travel((t - dt - s.fire) / s.flight);
    for (let j = 0; j < n; j++) {
      const id = Math.round(t * 60) * 7 + j + s.id * 191, h1 = hash(id), h2 = hash(id + .5), u = lerp(u0, u1, (j + h1) / n);
      GalaxyCast.path(s.course, Math.max(0, u), this.p); GalaxyCast.along(s.course, Math.max(0, u), this.d);
      this.basis(this.d);
      const a = h2 * TAU, r = .1 + .4 * h1, ox = this.X.x * Math.cos(a) + this.Y.x * Math.sin(a), oy = this.X.y * Math.cos(a) + this.Y.y * Math.sin(a), oz = this.X.z * Math.cos(a) + this.Y.z * Math.sin(a), push = 2 + 7 * hash(id + .25);
      this.p.addScaledVector(this.d, -s.len * (.75 + .3 * h2));
      this.sparks.emit(t, this.p.x + ox * r, this.p.y + oy * r, this.p.z + oz * r, this.d.x * push + ox * .9, this.d.y * push + oy * .9 + .3, this.d.z * push + oz * .9, .4 + .8 * h1, .018 + .026 * h2, 2.6, .5, .95, 1.5, .5);
    }
  }
  /** The wheel's own sparks of one 1/60 s step. */
  private wheelSparks(frame: number) {
    const t = frame / 60;
    this.frame(t);
    if (frame === effect.fullTick) this.crownSparks(t);
    if (this.reduced) return;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!, age = t - s.born;
      if (s.shot >= 0 || age <= 0 || (this.merged && t >= s.mergeAt)) continue;
      if (age < GROW ? i % 2 !== frame % 2 : s.rank > 1 || (frame + i * 5) % 41 !== 0) continue;
      this.standing(s, t);
      if (age < GROW) this.sparks.emit(t, this.p.x, this.p.y, this.p.z, (hash(i + frame) - .5) * 1.4, -.4 + hash(i), (hash(i * 3 + frame) - .5) * 1.4, .4 + .5 * hash(i + 7), .02, 1.5, .4, .95, 1, .4);
      else this.sparks.emit(t, this.p.x, this.p.y, this.p.z, -this.d.y * 1.1, .1, 0, .7 + .6 * hash(i + frame), .016 + .012 * hash(i), 1, -.12, .82, .8, .3);
    }
    // Motes round him answer first.
    if (t < 1.1) for (let j = 0; j < 5; j++) {
      const h1 = hash(frame * 3.7 + j), h2 = hash(frame * 1.3 + j * 7), a = h1 * TAU, R = 1.2 + 4.6 * h2;
      this.sparks.emit(t, this.hero.x + Math.cos(a) * R, .15, this.hero.z + Math.sin(a) * R, -Math.sin(a) * 1.2, 1.4 + 3 * h2, Math.cos(a) * 1.2, .5 + .6 * h1, .018 + .02 * h1, .8, -1.4, .92, .9, .4);
    }
  }
  private hitSparks(s: Shot) {
    const g = s.land, d = this.d, n = this.reduced ? 16 : 64, w = this.sparks;
    for (let j = 0; j < n; j++) {
      const h1 = hash(j + 13 * s.id), h2 = hash(j * 2.3 + 4), a = Math.atan2(d.z, d.x) + (h1 + hash(j + 50) - 1) * 2.1, out = 2 + 9 * hash(j + 77), up = 1.6 + 7.5 * h2;
      w.emit(s.hit + .02 * h2, g.x, .2, g.z, Math.cos(a) * out, up, Math.sin(a) * out, .35 + .75 * h1, .02 + .034 * h2 * h2, 1.6, 9, 1, .6, .55);
    }
    for (let j = 0; j < (this.reduced ? 4 : 14); j++) {
      const h1 = hash(j * 3.1 + s.id), a = j * 2.399, r = 2 * Math.sqrt(hash(j + 40));
      w.emit(s.hit + .1 + .8 * h1, g.x + Math.cos(a) * r, .1, g.z + Math.sin(a) * r, 0, .5 + 1.2 * hash(j + 2), 0, .8 + 1 * h1, .016 + .018 * hash(j + 7), .6, -.25, .66, 1.1, .25);
    }
  }

  // ── Camera ──
  /** 0 the play view, 1 the low view that sees the wheel round. Never past the first volley. */
  static lowAt(t: number) { return smoother((t - .06) / .84) * (1 - smoother((t - 1.42) / 1.02)); }
  /** Brings a camera standing in the play view `u` of the way down to the low one. */
  lower(cam: THREE.PerspectiveCamera, u: number) {
    if (u <= 0) return;
    const o = this.hero, k = LOW, v = this.d.subVectors(cam.position, o), flat = Math.hypot(v.x, v.z), r0 = v.length(), e0 = Math.atan2(v.y, flat), y0 = Math.atan2(v.x, v.z);
    const r = lerp(r0, k.dist, u), e = lerp(e0, k.elev * DEG, u), yaw = y0 * (1 - u);
    const to = this.p.set(o.x, k.dist * Math.sin(k.elev * DEG), o.z + k.dist * Math.cos(k.elev * DEG));
    this.Q.setFromRotationMatrix(this.m2.lookAt(to, this.q.set(o.x, k.lookY, o.z), UP));
    cam.position.set(o.x + r * Math.cos(e) * Math.sin(yaw), r * Math.sin(e), o.z + r * Math.cos(e) * Math.cos(yaw));
    cam.quaternion.slerp(this.Q, u);
    cam.updateMatrixWorld();
  }

  // ── Drawing ──
  private travel(x: number) { x = clamp(x); return .34 * x + .66 * x * x; }
  private lamp(a: THREE.Vector3, b: THREE.Vector3, r: number, p: number) {
    if (p <= .05 || this.lampN >= this.lampList.length) return;
    const l = this.lampList[this.lampN++]!;
    l.a.copy(a); l.b.copy(b); l.r = r; l.p = p;
  }
  private bulb(i: 0 | 1, at: THREE.Vector3, up: number, power: number) {
    if (power <= this.bulbPower[i]!) return;
    this.bulbPower[i] = power;
    this.bulbAt[i]!.copy(at).setY(Math.max(.9, at.y + up));
  }
  private hiltOf(s: Shot, out: THREE.Vector3) {
    const w = this.slots[s.slot]!;
    return GalaxyCast.path(s.course, 0, out).addScaledVector(s.dir, -s.len * (this.assets.blades[w.model]!.guard + .03));
  }
  private put(model: number, p: THREE.Vector3, q: THREE.Quaternion, len: number, wide: number, erode: number, hot: number, glow: number, seed: number, cool = 0, form = this.tune.form, pool = this.pools) {
    pool[model]!.push(this.m.compose(p, q, this.S.set(len, len, len * wide)), erode, hot, glow, seed, cool, 1, form);
  }

  /** Sword k's own clock (s after the cast): never past a contact the sim has not made. */
  tick(k: number, t: number) { const s = this.shots[k]; if (s && s.slot >= 0) s.clock = t; }

  /** The cast as it stands `t` seconds after its tick; the caller holds t back before the merge and the last blow. */
  draw(t: number) {
    if (!this.active) return;
    this.clock = t;
    while (this.step < Math.floor(t * 60 + 1e-3)) this.wheelSparks(++this.step);
    for (const s of this.shots) if (s.slot >= 0) while (s.step < Math.min(Math.floor(s.clock * 60 + 1e-3), Math.round(s.hit * 60) - 1)) this.flightSparks(s, ++s.step / 60);
    const c = this.cards, F = this.flares, frame = Math.round(t * 60);
    this.kit.time.value = t;
    for (const key in c) c[key as Card].begin();
    for (const x of [...this.pools, ...this.far, this.big, this.sheaths, this.trails, this.bells, F, this.flash, this.bolts]) x.begin();
    this.body.hide();
    this.lampN = 0; this.bulbPower[0] = this.bulbPower[1] = 0;
    this.refract.shown = true; this.refract.begin();
    this.frame(t);
    let dark = ease(t / .5) * (1 - .12 * ease((t - 1.9) / .6) * fade(t, MERGE - .1, .4));
    dark *= 1 - ease((t - HIT - 1.25) / (END - HIT - 1.4));
    this.dark = dark;
    this.stage.dim.ask(this, { light: lerp(1, this.tune.dark, dark), props: lerp(1, DARK.props, dark), sky: lerp(1, DARK.sky, dark), grade: dark });

    this.drawWheel(t);
    for (const s of this.shots) if (s.slot >= 0) this.drawShot(s, s.clock, frame);
    if (this.merged) this.drawGiant(t, frame);
    if (this.landed) this.drawBlast(t - HIT, frame);
    for (const s of this.shots) { this.ages[s.id] = s.clock - s.hit; this.cools[s.id] = s.planted ? fade(s.clock - s.hit, 1.5, .8) : 1; }
    this.ages[SHOTS] = t - HIT; this.cools[SHOTS] = fade(t - HIT, 1.9, .7);
    this.rocks.update(this.ages, this.cools, this.reduced, c.smoke, this.camera);

    for (const x of [...this.pools, ...this.far, this.big, this.sheaths, this.trails, this.bells, F, this.flash, this.bolts]) x.end();
    this.sparks.flush();
    for (const key in c) { const pool = c[key as Card]; pool.end(); pool.mesh.visible = pool.count > 0; }
    // The eight strongest lights reach the paving; the ninth's share is taken off each, so none pops when the order changes.
    const list = this.lampList.slice(0, this.lampN).sort((a, b) => b.p - a.p), spare = list[LAMPS]?.p ?? 0;
    for (const l of list.slice(0, LAMPS)) this.refract.lamp(l.a, l.b, l.r, Math.max(0, l.p - spare) * this.tune.lit);
    for (let i = 0; i < 2; i++) this.stage.lamps.set(this, i, this.bulbAt[i]!, this.kit.tone.light, this.bulbPower[i]!, i ? 19 : 16);
    // Reduced motion: no bent air. The light on the paving stays.
    if (this.reduced) for (const mesh of this.refract.warp.children) mesh.visible = false;
  }

  /** A sword of the wheel at t: its centre in p, its outward direction in d. A mote leaves the ground by him, climbs to its place and is drawn out into a sword on the way. Returns its length. */
  private standing(s: Slot, t: number) {
    const len = this.seatOf(s, this.p, this.d), grow = (t - s.born) / GROW;
    if (grow >= 1) return len;
    const u = smoother(grow), v = 1 - u;
    this.q.copy(s.from).addScaledVector(this.a.subVectors(this.wheel, s.from).setY(0), .12).setY(s.from.y + .55 * (this.p.y - s.from.y)).addScaledVector(this.d, 1.4);
    const home = this.b.copy(this.p);
    this.p.set(0, 0, 0).addScaledVector(s.from, v * v).addScaledVector(this.q, 2 * v * u).addScaledVector(home, u * u);
    return len * (.08 + .92 * ease((grow - .3) / .7));
  }

  private drawWheel(t: number) {
    const F = this.flares, merging = this.merged, k = this.tune;
    let standing = 0;
    const left = [0, 0, 0];
    for (const v of this.veils) v.live.fill(0);
    let place = 0, rank = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!, r = RANKS[s.rank]!;
      if (s.rank !== rank) { rank = s.rank; place = 0; }
      const seat = place++;
      if (s.shot >= 0) { this.veils[rank]!.live[seat] = fade(t, this.shots[s.shot]!.pull, .3); continue; }
      if (merging && t >= s.mergeAt) { this.veils[rank]!.live[seat] = fade(t, s.mergeAt, .15); this.drawStream(s, t); continue; }
      const age = t - s.born;
      if (age <= 0) continue;
      left[s.rank]!++; standing++;
      this.veils[rank]!.live[seat] = ease((age - .3) / .3);
      const len = this.standing(s, t), grow = clamp(age / GROW);
      this.facing(this.d, this.normal, this.Q, s.cant + .1 * Math.sin(t * 1.7 + i));
      if (grow < 1) {
        this.put(s.model, this.p, this.Q, len, lerp(2.2, 1, ease(grow / .8)), .5 * fade(grow, .35, .6), .85 * (1 - ease((grow - .35) / .65)), r.power * 1.1, s.seed, 0, this.tune.form, this.far);
        this.a.copy(this.p).addScaledVector(this.d, len * .62); this.b.copy(this.p).addScaledVector(this.d, -len * .55 - .7 * bump(grow));
        this.sheaths.add(this.a, this.b, .1 + .24 * bump(grow), .85 * bump(grow * .96 + .04) * r.power, 0, s.seed * 7, 1.02, 0);
        if (i % 5 === 0) this.lamp(this.a.copy(this.p).setY(.4), this.b.copy(this.p), 1.8, 3.6 * bump(grow));
        continue;
      }
      const shine = bump(((t * .5 - (s.offset + this.spin[s.rank]!) / TAU * 1.0 + 9) % 1) / .16);   // light runs round the wheel
      this.put(s.model, this.p, this.Q, len, 1, 0, (s.rank ? .06 : .13) + .1 * fade(age, .42, .4) + .16 * shine, r.power * (1 + .15 * shine), s.seed, 0, this.tune.form, this.far);
    }
    // Light left in the air behind the blades.
    const fill = ease((t - .25) / 1.05), going = merging ? fade(t, MERGE, .4) : 1;
    RANKS.forEach((r, i) => {
      const u = this.veils[i]!.u, mesh = this.veils[i]!.mesh, share = left[i]! / r.n;
      (u.uR!.value as THREE.Vector2).set((r.tip - r.len * .72) * this.radius, r.tip * this.radius * 1.0);
      u.uN!.value = r.n; u.uAng!.value = i * .3 + this.spin[i]!; u.uDir!.value = Math.sign(r.speed); u.uDeep!.value = r.depth * this.radius / 6;
      u.uGain!.value = [.62, .4, .3][i]! * k.veil * going * (.35 + .65 * share) * (this.reduced ? .6 : 1);
      mesh.matrix.compose(this.wheel, this.tilt, this.S.setScalar(1)); mesh.matrixWorldNeedsUpdate = true;
      mesh.visible = fill > .01 && going > .01;
    });
    // Its light on the paving and on his back; a hub that breathes.
    const on = Math.min(1, standing / 60) * going, open = t >= FULL ? fade(t, FULL + .03, .3) : 0, near = 1 - ease((t - 1.5) / .9);
    this.a.copy(this.wheel).setY(1.6); this.a.x -= this.radius * .55; this.b.copy(this.a); this.b.x += this.radius * 1.1;
    this.lamp(this.a, this.b, 4.2, (5.5 + 9 * open) * on);
    this.bulb(0, this.p.copy(this.wheel).setY(3.4).addScaledVector(this.normal, 1.6), 0, (15 + 24 * open) * on * (.5 + .5 * near));
    F.add(0, this.wheel, this.radius * .8, .2 * on + .35 * open);
    F.add(1, this.wheel, .5 + .7 * open, (.45 * near + .22) * on + .5 * open, 1, 3);
    if (open > .01) { F.add(2, this.wheel, 11, 1 * open, .02, 1); F.add(3, this.wheel, this.radius * 1.15, .5 * open, 1, 6); }
    if (t < 1.7) this.drawn.forEach((c, i) => {
      const x = (t - .08 - .04 * i) / (.72 + .14 * hash(i)), u = clamp(x) ** 1.5, tail = Math.max(0, u - .8 * bump(clamp(x) * .75 + .2));
      if (x > 0 && x < 1.35) this.trails.add(c, u, x > 1 ? lerp(tail, 1, (x - 1) / .35) : tail, .24, .62 * ease(x / .15) * fade(x, 1, .35), .02 + .5 * clamp(x - .9), .06, i * 1.7 + 2, i % 3 === 2 ? 1 : 0);
    });
    if (t < 1.2) this.lamp(this.a.copy(this.hero).setY(.8), this.b.copy(this.hero).setY(1.6), 2.6, 10 * ease(t / .2) * fade(t, .5, .7));
  }

  /** A sword on its way into the giant. */
  private drawStream(s: Slot, t: number) {
    const x = (t - s.mergeAt) / s.mergeFor, u = clamp(x) ** 1.7, after = t - s.mergeAt - s.mergeFor;
    const len = lerp(s.len * this.radius, 2.9, ease(x));
    if (after < 0) {
      GalaxyCast.path(s.course, u, this.p); GalaxyCast.along(s.course, u, this.d);
      this.d.lerp(this.down, ease((x - .62) / .38) * .9).normalize();
      this.seatOf(s, this.q, this.a);
      this.d.lerp(this.a, fade(x, 0, .3)).normalize();
      this.p.addScaledVector(this.d, -len * .5);
      this.facing(this.d, this.view(this.p, this.w), this.Q, .2);
      this.put(s.model, this.p, this.Q, len, 1, .35 * ease((x - .85) / .15), .12 + .5 * ease((x - .5) / .5), 1.05, s.seed, 0, this.tune.form, this.far);
    }
    if (after < .3) this.trails.add(s.course, u, Math.max(0, u - .42 * bump(clamp(x) * .8 + .15)), .22, .4 * fade(after, -.05, .3) * ease(x / .2), .1 + .7 * clamp(after / .3), .12, s.seed * 9, s.model % 2 ? 1 : 0);
    if (after > -.05 && after < .1) this.flares.add(0, s.course.d, 1.5, .4 * bump((after + .05) / .15));
  }

  private drawShot(s: Shot, t: number, frame: number) {
    const slot = this.slots[s.slot]!, F = this.flares, k = this.tune, wide = 1.12, seed = s.seed;
    if (t < s.pull) return;
    if (t < s.fire) {
      const v = smoother((t - s.pull) / PULL), hold = clamp((t - s.fire + HOLD) / HOLD), from = slot.len * this.radius;
      const len = lerp(from, s.len, ease((t - s.pull) / PULL));
      this.p.copy(s.from).lerp(s.end, v).addScaledVector(s.dir, -.5 * ease(hold));
      this.Q.copy(s.fromQ).slerp(s.quat, v);
      this.put(slot.model, this.p, this.Q, len, lerp(1, wide, v), 0, .1 + .22 * v, 1.05, slot.seed);
      this.lamp(this.a.copy(this.p).setY(Math.max(1, this.p.y - 2)), this.b.copy(this.p), 2, 4 * v);
      return;
    }
    const x = (t - s.fire) / s.flight, age = t - s.fire, im = t - s.hit;
    if (age < .5) {
      // It leaves with a thin line of light and a small torn bell behind it.
      const hub = this.hiltOf(s, this.s), first = s.id < 3 ? 1.35 : 1, open = 1 - (1 - clamp(age / .24)) ** 2.4;
      F.add(2, hub, 4.6 * first, 1.15 * fade(age, .03, .16), .026, s.id);
      F.add(1, hub, .85 * first, .85 * fade(age, .015, .1), 1, seed); F.add(0, hub, 2 * first, .5 * fade(age, .02, .16));
      if (age < .4) this.bells.add(hub, s.dir, this.w.copy(UP), { r: (.35 + 1.25 * open) * first, l: (.5 + 1.3 * open) * first, bow: .62, tear: .36 + .68 * ease((age - .03) / .34), gain: 1.15, heat: 1.1 - .4 * ease(age / .3), shell: 2.4, bend: .011 * k.warp * fade(age, .12, .22), seed, jag: .5 });
    }
    const c = s.course;
    if (im < 0) {
      const u = this.travel(x);
      GalaxyCast.path(c, u, this.a); GalaxyCast.along(c, u, this.d);
      this.p.copy(this.a).addScaledVector(this.d, -s.len * .5);
      this.facing(this.d, this.view(this.p, this.w), this.Q, .25);
      this.put(slot.model, this.p, this.Q, s.len, wide, 0, .3, 1.05, slot.seed);
      // The wedge: from the point to well behind the pommel, never brighter than the steel.
      const g = this.assets.blades[slot.model]!, L = s.len * (1.35 + .75 * ease(x / .4)), born = ease(x / .12);
      this.q.copy(this.a).addScaledVector(this.d, .1); this.b.copy(this.q).addScaledVector(this.d, -L);
      this.sheaths.add(this.q, this.b, .5 * s.len / 5.8 * (.7 + .5 * x), .95 * k.sheath * born, 0, seed, 1, g.guard * s.len / L);
      const back = 1.02 * s.len / this.a.distanceTo(this.w.copy(c.a).addScaledVector(s.dir, -s.len)) * (1);
      this.wake(s, Math.max(0, u - .55 * Math.min(1, back)), t, 1);
      this.lamp(this.a, this.b.copy(this.p).addScaledVector(this.d, -s.len * .6), 2.1, 11 * born);
      return;
    }
    // Planted along the very line it flew; it burns out quickly, so the field never becomes a forest of swords.
    const gone = clamp((im - .22) / .95);
    if (gone < 1) {
      this.d.copy(s.dir);
      this.p.copy(c.d).addScaledVector(this.d, -s.len * .5 + .17 * s.len * (1 - (1 - clamp(im / .07)) ** 2));
      this.facing(this.d, this.view(this.p, this.w), this.Q, .25);
      const m = this.m.compose(this.p, this.Q, this.S.set(s.len, s.len, s.len * wide));
      this.pools[slot.model]!.push(m, gone, .34 * fade(im, 0, .4), 1, slot.seed, .8 * ease((im - .15) / 1), 1, k.form, 1);
      this.lamp(this.a.copy(s.land).setY(.4), this.b.copy(this.p), 1.7, 3.6 * (1 - gone));
    }
    if (im < .75) this.wake(s, 1, t, fade(im, .3, .45));
    if (im < 2.4) this.drawHit(s, im, frame);
  }

  /** The torn wake and two wisps along the path already flown. */
  private wake(s: Shot, head: number, t: number, gain: number) {
    const age = t - s.fire, k = this.tune.trail, late = Math.max(0, t - s.hit);
    if (head <= .01) return;
    const tail = Math.max(0, head - .85), erode = .06 + .16 * ease((age - .1) / .3) + .8 * ease(late / .6), curl = .16 * ease((age - .12) / .4) + .5 * ease(late / .7);
    this.trails.add(s.course, head, tail, .42, .8 * k * gain, erode, curl, s.seed, 0);
    if (this.reduced) return;
    this.trails.add(s.course, head, Math.max(0, head - .55), .36, .62 * k * gain, erode * .8, curl * 1.3, s.seed + .5, 1);
    this.trails.add(s.course, head, Math.max(0, head - .45), .3, .5 * k * gain, erode * .8, curl * 1.3, s.seed + 1, 1);
  }

  private crack(pool: LightCards, x: number, z: number, y: number, size: number, angle: number, age: number, alpha: number, hold: number) {
    this.seam[0] = .4 * (1 - (1 - clamp(age / .22)) ** 2.4);
    this.seam[1] = .28 * fade(age, .5 * hold, 2.2 * hold) + .72 * Math.exp(-Math.max(0, age - .1) * 1.7 / hold);
    this.seam[2] = x * .31 + angle;
    pool.ground(this.w.set(x, y, z), size, alpha, 0, angle, this.seam);
  }

  /** One stab: everything goes on along the flight. No ball, no ring. */
  private drawHit(s: Shot, age: number, frame: number) {
    const F = this.flares, g = s.land, c = this.cards, light = this.kit.tone.light, cool = fade(age, 1.4, .9), seed = s.seed, d = this.d.copy(s.dir).setY(0).normalize(), few = this.reduced ? .6 : 1, big = s.id < 3 ? 1.2 : 1;
    const bearing = Math.atan2(d.z, d.x), hero = Math.hypot(g.x - this.hero.x, g.z - this.hero.z);
    this.p.copy(g).setY(.35);
    if (age < .3) {
      F.add(1, this.p, .7 * big, .9 * few * fade(age, .01, .06), 1, seed); F.add(0, this.p, 1.5 * big, .16 * few * fade(age, .02, .2)); F.add(2, this.p, 4.4 * big, .75 * few * fade(age, .015, .12), .026, 2);
    }
    // Tongues of light flung forward and up, long in the middle of the fan.
    if (age < .42) for (let j = 0; j < 8; j++) {
      const h1 = hash(j + s.id * 9), h2 = hash(j * 3 + s.id), off = (j - 3.5) / 3.5, a = bearing + off * 1.45 + (h1 - .5) * .3, up = .35 + .75 * h2 + .35 * (1 - Math.abs(off)), L = (1.3 + 2.5 * (1 - .6 * Math.abs(off)) * (.55 + .7 * h1)) * big;
      const out = 1 - (1 - clamp((age + .035) / .15)) ** 2.2;
      this.a.set(Math.cos(a), up, Math.sin(a)).normalize();
      this.q.copy(g).setY(.08).addScaledVector(this.a, L * out + .3); this.b.copy(g).setY(.05).addScaledVector(this.a, L * .8 * ease((age - .08) / .3));
      // Head is the far point: the strip is full near the wound.
      this.sheaths.add(this.b, this.q, (.24 + .16 * h2) * big, 1.05 * few * fade(age, .2, .22), .02 + .85 * ease((age - .05) / .34), seed + j, 1.05 - .3 * ease(age / .35), 0, 0, off * .22 + (h2 - .5) * .15);
    }
    const run = 1 - (1 - clamp(age / .4)) ** 2.4;
    if (age < .5) this.bells.add(this.p.copy(g).setY(.12 + .5 * run), UP, d, { r: (.5 + 2.9 * run) * big, l: .1 + .6 * run, bow: 1, tear: .24 + .82 * ease((age - .05) / .4), gain: 1.15 * few * (.25 + .75 * ease((age + .02) / .08)), heat: 1.02 - .4 * ease(age / .4), shell: 2.3, wild: 1.7, freq: 2, bend: .012 * this.tune.warp * fade(age, .15, .28), seed, lean: .52, jag: .75 });
    const at = 1.1;
    c.scar.ground(this.p.set(g.x + d.x * at * .5, .036 + .0004 * s.id, g.z + d.z * at * .5), 4.6 * big, .7 * cool * ease(age / .05), 0, seed, [.018, .021, .03]);
    this.crack(s.id % 2 ? c.fault2 : c.fault, g.x + d.x * at * .35, g.z + d.z * at * .35, .05 + .0006 * s.id, (5.4 + 1.4 * hash(s.id)) * big, hash(seed) * TAU, age, .95 * cool, .72);
    if (age < .32 && !this.reduced) for (let j = 0; j < 2; j++) {
      const id = 900 + s.id * 57 + j * 19 + Math.floor((frame + j * 2) / 5) * 13, a = bearing + (hash(id) - .5) * 2.6, R = 1.6 + 1.8 * hash(id + 1);
      this.bolts.arc(this.a.copy(g).setY(.2), this.b.set(g.x + Math.cos(a) * R, .12, g.z + Math.sin(a) * R), UP, .35 + .3 * hash(id + 2), .32, .07, fade(age, .06, .24) * .9, .9, id, frame, 1);
    }
    if (hero > 3) for (let j = 0; j < 5; j++) {
      const h1 = hash(j + 13 * s.id), local = age - .02 - .012 * j;
      if (local <= 0 || local > 1.2) continue;
      const a = bearing + (h1 - .5) * 2.4, dist = .4 + (1.2 + 2.2 * hash(j * 3 + s.id)) * (1 - Math.exp(-local * 3.4)), glow = fade(local, .04, .4);
      c.smoke.billboard(this.camera, this.p.set(g.x + Math.cos(a) * dist, .3 + .6 * ease(local / .7) + .2 * h1, g.z + Math.sin(a) * dist), 1.3 + 1.9 * ease(local / .9), .36 * ease(local / .07) * fade(local, .22, .95), 0, j * 1.3 + s.id, [.07 + .3 * glow * light.r, .08 + .34 * glow * light.g, .11 + .4 * glow * light.b]);
    }
    this.lamp(this.a.copy(g).setY(.5), this.b.copy(g).addScaledVector(d, 3).setY(.7), 1.7 * big, 8 * fade(age, .03, .32) + 2.6 * fade(age, .4, 1.4));
    this.bulb(1, this.p.copy(g).addScaledVector(d, .5), 2.2, 22 * fade(age, .03, .36));
  }

  // ── The great sword ──
  private drawGiant(t: number, frame: number) {
    const F = this.flares, k = this.tune, L = k.giant, im = t - HIT, few = this.reduced ? .6 : 1, D = this.down;
    const made = clamp((t - MERGE - .28) / .5), quiet = ease((t - QUIET) / .1), fall = clamp((t - DROP) / (HIT - DROP));
    // Drawn up through the still beat, then down in seven frames; buried an eighth of its length.
    const back = 1 * smoother((t - QUIET + .04) / (DROP - QUIET)), way = this.tip.distanceTo(this.land), go = t < DROP ? 0 : im < 0 ? .3 * fall + .7 * fall * fall : 1;
    const tip = this.a.copy(this.tip).addScaledVector(D, -back).addScaledVector(D, (way + back) * go + (im > 0 ? L * .12 * (1 - (1 - clamp(im / .06)) ** 2) : 0));
    const mid = this.b.copy(tip).addScaledVector(D, -L * .5), pommel = this.s.copy(tip).addScaledVector(D, -L * .97);
    const gone = clamp((im - .85) / 1.5), cool = im < 0 ? 0 : Math.max(.24 * fade(im, .2, .3), .8 * ease((im - .75) / 1.4));   // darker than the blast behind it
    this.facing(D, this.view(mid, this.w), this.Q, .22);
    const hot = made < 1 ? .75 * (1 - ease(made)) : im < 0 ? .12 : .1 + .1 * ease((im - .25) / .3) - .2 * ease((im - .8) / .8);
    if (made > 0 && gone < 1) this.big.push(this.m.compose(mid, this.Q, this.S.set(L, L, L * 1.25)), im > 0 ? gone : 1 - ease(made), hot, 1, .3, cool, 2.4, 1, im > 0 ? 1 : 0);
    const hub = this.q.copy(mid).addScaledVector(D, -(this.assets.blades[GIANT]!.guard + .03 - .5) * L);
    if (im < 0) {
      const calm = 1 - quiet;
      F.add(0, mid, L * .42, .32 * ease(made) * (.4 + .6 * calm) * fade(t, DROP, .05));
      F.add(1, hub, 1.1, .75 * bump((t - MERGE - .1) / .85) * calm, 1, 4);
      F.add(2, hub, 8.5, (.55 * bump((made - .35) / .65) + .5 * bump((t - QUIET + .02) / .16)) * (t < DROP ? 1 : 0), .02, 2);
      // A light slides from the guard to the point in the still beat.
      if (quiet > 0 && t < DROP) F.add(2, this.p.copy(hub).addScaledVector(D, L * .72 * ease((t - QUIET) / (DROP - QUIET))), 4, .8 * bump((t - QUIET) / (DROP - QUIET)), .022, 3);
      if (made > .1 && calm > .1 && !this.reduced) for (let j = 0; j < 4; j++) {
        const id = Math.floor(frame / 5) + j * 13;
        if (hash(id) > .7) continue;
        this.basis(D);
        const u0 = .75 * hash(id + 3), a = this.p.copy(hub).addScaledVector(D, L * (u0 - .08)).clone(), e = a.clone().addScaledVector(D, L * (.12 + .14 * hash(id + 5)));
        this.bolts.arc(a, e, this.w.copy(this.X).multiplyScalar(j % 2 ? 1 : -1).addScaledVector(this.Y, .4).normalize(), .45 + .5 * hash(id + 1), .4, .085, made * calm * .85, .9, id, frame, 1);
      }
      this.lamp(this.p.copy(this.land).setY(2.5), this.w.copy(this.land).setY(6), 4.5, 11 * ease(made) * (1 - .45 * quiet) + 14 * fall);
      this.bulb(1, this.p.copy(this.land).setY(3.6), 0, 20 * ease(made) * (1 - .5 * quiet));
      if (fall > 0) {
        this.p.copy(tip).addScaledVector(D, .3); this.w.copy(this.p).addScaledVector(D, -L * 1.75);
        this.sheaths.add(this.p, this.w, 1.5, 1.05, 0, 3, 1, this.assets.blades[GIANT]!.guard / 1.75);
      }
    }
    if (t < DROP) return;
    // The body of light stands on the wound, wound about with lightning; the steel is drawn over it.
    const s = t - DROP, erode = ease((im - .4) / 1.6), chill = ease((im - .28) / 1.5), white = fade(im, .02, .07);
    if (im < 2.2) this.body.set(this.p.copy(pommel).addScaledVector(D, -1.2), this.w.copy(this.land).setY(.2), Math.max(.2, im < 0 ? go : 1), k.bodyWidth * (1 - .18 * ease(im / .5)), (.35 + .45 * ease((im + .05) / .12)) * k.bodyGain * few * (.38 + .62 * fade(im, .18, .36)) * fade(im, 1.5, .7), erode, chill, white * .55, 1);
    const power = fade(im, .42, .6) * ease(s / .1);
    if (power > .02) {
      this.basis(D);
      const X = this.X.clone(), Y = this.Y.clone(), foot = this.land.clone().setY(.2), head = pommel.clone(), n = this.reduced ? 4 : 9, H = head.distanceTo(foot);
      for (let j = 0; j < n; j++) {
        const id = j * 17 + Math.floor((frame + j * 3) / 9) * 31, a0 = hash(id) * TAU, u0 = .04 + .5 * hash(id + 1), u1 = Math.min(1, u0 + .32 + .4 * hash(id + 2)), out = this.w.copy(X).multiplyScalar(Math.cos(a0)).addScaledVector(Y, Math.sin(a0)).normalize();
        this.bolts.arc(this.p.copy(head).addScaledVector(D, H * u0), this.q.copy(head).addScaledVector(D, H * u1), out, (1.2 + 1.8 * hash(id + 3)) * (.8 + .2 * power), .8, (j < 3 ? .17 : .09) * (.35 + .65 * power), power * (hash(Math.floor(frame / 2) + j * 9) > .16 ? 1 : .35), .95, id, frame, j % 2 ? 2 : 1);
      }
    }
    if (im >= 0) {
      const at = this.p.copy(mid).addScaledVector(D, -(this.assets.blades[GIANT]!.guard + .03 - .5) * L);
      F.add(0, at, 4.6, .34 * fade(im, .2, .9)); F.add(2, at, 9, .7 * fade(im, .08, .5), .024, 1);
      this.lamp(this.a.copy(this.land).setY(1), this.b.copy(this.land).setY(5), 5, 12 * fade(im, .05, .6) + 8 * fade(im, .6, 1.4));
    }
  }

  private drawBlast(age: number, frame: number) {
    const F = this.flash, c = this.cards, g = this.land, few = this.reduced ? .6 : 1, light = this.kit.tone.light, cool = this.cools[SHOTS]!, seed = this.seed * .37 + 2, cam = this.camera;
    const at = this.q.copy(g).setY(.8);
    if (age < .6) {
      const white = age < .03 ? 1 : .4 * fade(age, .03, .06);
      F.add(1, at, 3.9, 1.05 * few * white, 1, seed); F.add(3, at, 11, .85 * few * fade(age, .03, .2), 1, seed + 2); F.add(0, at, 8, .3 * few * fade(age, .03, .4)); F.add(2, at, 17, 1.35 * few * fade(age, .04, .24), .022, 1);
      if (!this.reduced) {
        const v = this.p.copy(at).project(cam);
        this.refract.blur(.2 * fade(age, .02, .17), v.x * .5 + .5, v.y * .5 + .5);
      }
    }
    // Tongues all round, very uneven, each its own length and hour.
    if (age < .75) for (let j = 0; j < 22; j++) {
      const h1 = hash(j * 1.9 + 3), h2 = hash(j * 3.3 + 8), a = j * TAU / 22 + (h1 - .5) * .5, late = age - .012 - .05 * h2, L = 3 + 6.4 * h1 * h1 + 1.6 * h2, up = .3 + 1.1 * h2;
      if (late <= 0) continue;
      const out = 1 - (1 - clamp(late / .2)) ** 2.2;
      this.a.set(Math.cos(a), up, Math.sin(a)).normalize();
      this.p.copy(g).setY(.1).addScaledVector(this.a, L * out + .5); this.b.copy(g).setY(.05).addScaledVector(this.a, .5 + L * .78 * ease((late - .12) / .42));
      this.sheaths.add(this.b, this.p, .42 + .42 * h2, .62 * few * fade(late, .32, .34), .02 + .85 * ease((late - .08) / .55), seed + j, 1.04 - .34 * ease(late / .5), 0, 0, (h2 - .5) * .5);
    }
    // Two waves over the paving, lopsided and torn, past eleven metres; a crown thrown up round the blade.
    const run = 1 - (1 - clamp(age / .62)) ** 2.5, run2 = 1 - (1 - clamp((age - .1) / .7)) ** 2.2;
    this.d.set(-this.down.x, 0, -.8).normalize();
    if (age < .8) this.bells.add(this.p.copy(g).setY(.15 + 1.3 * run), UP, this.d, { r: 1.2 + 11.4 * run, l: .1 + 1.5 * run, bow: 1, tear: .2 + .86 * ease((age - .1) / .6), gain: 1.05 * few * (.15 + .85 * ease((age - .02) / .09)), heat: 1.04 - .46 * ease(age / .6), shell: 3.4, wild: 1.9, freq: 3, bend: .017 * this.tune.warp * fade(age, .3, .4), seed, lean: .16, jag: .6 });
    if (age > .1 && age < .95) this.bells.add(this.p.copy(g).setY(.1 + .5 * run2), UP, this.w.copy(this.d).negate(), { r: 1 + 7 * run2, l: .1 + .7 * run2, bow: 1, tear: .34 + .72 * ease((age - .2) / .6), gain: .8 * few, heat: .82 - .4 * ease(age / .8), shell: 2.6, wild: 2.4, freq: 3, bend: .012 * this.tune.warp * fade(age, .4, .3), seed: seed + 5, lean: .3, jag: .9 });
    if (age < .6) this.bells.add(this.p.copy(g).setY(.1), this.w.set(0, -1, 0), this.d, { r: 1.2 + 4.2 * run, l: 1.2 + 4.4 * run, bow: .62, tear: .28 + .82 * ease((age - .02) / .44), gain: .7 * few * (.25 + .75 * ease(age / .06)), heat: 1 - .5 * ease(age / .45), shell: 3.2, bend: .01 * this.tune.warp * fade(age, .2, .3), seed: seed + 3, lean: .25, jag: .9 });
    c.scar.ground(this.p.copy(g).setY(.052), 13, .85 * cool * ease(age / .05), 0, seed, [.018, .021, .03]);
    this.crack(c.fault, g.x, g.z, .072, 14.5, hash(seed) * TAU, age, .95 * cool, 1.05);
    this.crack(c.fault2, g.x, g.z, .076, 17, hash(seed + 2) * TAU, age - .02, .9 * cool, 1);
    for (let j = 0; j < 3; j++) { const a = seed + j * 2.1; this.crack(c.branch, g.x + Math.cos(a) * 4.4, g.z + Math.sin(a) * 4.4, .08 + .002 * j, 9.5, -a, age - .05, .8 * cool, .9); }
    if (age < .6 && !this.reduced) for (let j = 0; j < 9; j++) {
      const id = 900 + j * 19 + Math.floor((frame + j * 2) / 6) * 13, a = j * 2.399 + hash(id), R = 3.4 + 4.6 * hash(id + 1);
      this.bolts.arc(this.a.copy(g).setY(.25), this.b.set(g.x + Math.cos(a) * R, .12, g.z + Math.sin(a) * R), UP, .6 + .7 * hash(id + 2), .6, .13, fade(age, .1, .46) * .9, .92, id, frame, 1);
    }
    for (let j = 0; j < (this.reduced ? 8 : 20); j++) {
      const h1 = hash(j + 13), local = age - .04 - .008 * j;
      if (local <= 0 || local > 2.1) continue;
      const a = j * 2.399 + seed, dist = 1.2 + (4 + 4.4 * hash(j * 3)) * (1 - Math.exp(-local * 2.8)), glow = fade(local, .05, .55);
      this.p.set(g.x + Math.cos(a) * dist, .4 + 1.1 * ease(local / .9) + .4 * h1, g.z + Math.sin(a) * dist);
      if (Math.hypot(this.p.x - this.hero.x, this.p.z - this.hero.z) < 2.8) continue;
      c.smoke.billboard(cam, this.p, 2.4 + 3.6 * ease(local / 1.2) + h1, .4 * ease(local / .08) * fade(local, .35, 1.6), 0, j * 1.3, [.07 + .34 * glow * light.r, .08 + .4 * glow * light.g, .11 + .46 * glow * light.b]);
    }
    this.lamp(this.a.copy(g).setY(.8), this.b.copy(g).setY(1.4), 5, 15 * fade(age, .04, .5) + 5 * fade(age, .5, 1.9));
    this.bulb(1, g, 3.4, 55 * fade(age, .03, .6) + 9 * fade(age, .6, 1.4));
  }
}
