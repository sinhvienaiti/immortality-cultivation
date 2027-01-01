// Source: captures/tu-tien/space-sword/CHU-DU-AN-DUYET-r19-src/element-gather.ts sha256 d7c86dfd4f44 @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).
/** Elemental gathering, lab only (?gather=<element>, key 1; Claude, 23/12/2026). A real sword hangs before the hero, one element feeds it in
 * three swells until it is nine metres long, everything is swallowed, one held breath; then it breaks loose once and decays.
 *
 * THE SWORD (owner, 23/12: as in Hoi Kiem v17, never upright, never hopping): it gathers at the hero's side lying on a diagonal, its point on the foes
 * (BESIDE, HIGH), swells in place, draws back 1.5 m along its own line in the last ten frames, and goes down that line in one straight thrust of eight
 * frames; it plants along the line it flew, and the blast is thrown on along the same line (THROWN). A part that wraps the blade takes its line from
 * m.d (point), m.butt, m.hub, m.tip and `bladeBasis`, never from the vertical.
 *
 * HOW ANOTHER SKILL CALLS IT
 *   const stage = makeStage(group, camera, "water", reduced, base, upload);   // one element's parts, colours, flares, sparks, refraction pass
 *   composer.insertPass(stage.frame.pass, 1); await stage.loaded; group.add(stage.sword);
 *   GATHER ONLY:  const g = new ElementCharge(stage); g.plan(seed, at, hero, foe);  each frame: stage.begin(t); g.drive(t); stage.end();
 *                 at = floor under the sword's middle, foe = where its point looks.
 *                 g.pose = { p, d, length } is where the sword is; t runs 0 … GATHER, the breath is held from HUSH on. Then g.hide().
 *   BURST ONLY:   stage.act.burst(age, stage) with age = seconds since the blow at stage.at.
 *   THE WHOLE SHOW: new ElementGather(parent, host, base, "water", reduced) with cast(seed), update(dt), clear().
 * A new element is one file: a Look (colours, sword, sounds) and an Act (plan, charge, burst, hide); see element-gather-*.ts. */
import * as THREE from "three";
import { beat, bindTone, clamp, ease, fade, framePass, groundCards, hash, layBlade, pickedSwords, type CardKey, type Rgb, type Sword, TAU, tone, type Tone, UP, warmUp } from "../light-skill-kit";
import { makeKit, type Kit } from "./element-gather-kit";
import { ElementAir } from "./element-air";
import { ForgeFrame } from "./element-frame";
import { Jets } from "../sword-guard-v17-kit";
import type { StarInst } from "../star-ult-cards";
import { buildNoise, Flares, NOISE, type RefractPass, ShockFront, Sparks, Streak } from "../sword-guard-v17-kit";
import { RadialRocks } from "../sword-guard-v17-rocks";
import { space } from "./element-space";

export type ElementId = "water" | "fire" | "earth" | "metal" | "wood" | "space" | "time" | "blood" | "poison";
export const GATHER = 2.30, QUIET = 10 / 60, HUSH = GATHER - QUIET, FALL = 8 / 60, HIT = GATHER + FALL;
export const STEPS = [.17, .47, .78].map(k => k * HUSH) as [number, number, number];

/** Everything an act builds is drawn this much larger round the point it strikes (owner: "phạm vi ảnh hưởng cũng cần rộng hơn"). */
export const REACH = 1.34, BRIGHT = 1.28;
/** Owner, 23/12: "chiêu bị biến mất quá nhanh… tăng thời gian hiệu ứng lên x2". The blow keeps its speed for a third of a second; then the great
 * shape itself holds at its height (a quarter of its pace for three and a half seconds) while fire, water and sparks run on the real clock; the
 * embers and pools go at a little over half pace. */
export const PUNCH = .34, CREST = 1.25, HOLD = .25, TAIL = .60, CRESTED = PUNCH + (CREST - PUNCH) / HOLD;
export const held = (age: number): number => age <= PUNCH ? age : age <= CRESTED ? Math.min(CREST, PUNCH + (age - PUNCH) * HOLD + .10 * (1 - Math.exp(-(age - PUNCH) * 7.5)) * (1 - (age - PUNCH) / (CRESTED - PUNCH))) : CREST + (age - CRESTED) * TAIL;
export const lasts = (last: number): number => CRESTED + (last - CREST) / TAIL;
/** The third sword of the ward: 5.6 m to the hero's right, 1.6 m behind him, 2.7 m up, its point on the foes 7.8 m ahead of him. */
export const BESIDE = [5.6, 1.6] as const, HIGH = 2.7, NEAR = .86, AHEAD = 7.8, BACK = 1.5, LANDED = .86;
/** The blast is thrown on along the thrust: longer that way, leaning that way with height, its heart a little past the point. */
export const THROWN = { on: 1.0, stretch: 1.24, across: .97, tilt: .24 } as const;
export interface Look {
  /** Darkest to hottest, linear HDR; every part of the element burns along it. */
  ramp: readonly Rgb[]; steel: readonly Rgb[]; floor: Rgb; warm: Rgb; hot: Rgb;
  sword: string; length: number; foot: number;
  /** How far the court lamps go down (0…1) and the length of the whole act after the blow. */
  dark: number; last: number;
  /** How much of the sword's own steel shows, and how strongly the element glows inside it. */
  real: number; vein: number; flash: number; rubble: number; motes: number; /** Bits that leave the planted steel while it burns down (default 190). */ embers?: number; /** Seconds after the blow when the dark cards under the stones that lie begin to go (default: they stay). */ stain?: number; stoneTint?: Rgb;
  /** file, seconds from the cast, LUFS, rate */
  sounds: readonly (readonly [string, number, number, number])[];
  foe: number;
}
/** What an act sees of the moment: k 0…1 through the gathering, fill = heat climbed up the blade, pulse = the swell's beat, held = the breath, live = 1 − held. */
export interface Moment { t: number; k: number; swell: number; fill: number; pulse: number; held: number; live: number; p: THREE.Vector3; d: THREE.Vector3; L: number; hub: THREE.Vector3; tip: THREE.Vector3; butt: THREE.Vector3; gain: number }
export interface Act {
  readonly apart?: readonly THREE.Scene[];
  plan(s: Stage): void;
  charge(m: Moment, s: Stage): void;
  burst(age: number, s: Stage): void;
  hide(): void;
  /** The element's own matter round the falling blade: k 0 → 1 over the fall. */
  travel?(m: Moment, k: number, s: Stage): void;
  /** Where the sword goes after the breath: default falls point first. Return its fading 0…1 (1 = gone). */
  blade?(age: number, s: Stage, sword: Sword): number;
  readonly solo?: Solo;
  /** Its sword arrives in its own way: this many seconds before the clock of the gathering, laid by `arrive` (it may change m.p, m.d and m.L). */
  readonly early?: number; /** Where it gathers instead of BESIDE and HIGH (m). */ readonly beside?: readonly [number, number]; readonly high?: number; /** How far ahead of the hero it strikes (default AHEAD). */ readonly ahead?: number; /** Its own thrust, real seconds from the cast: when the breath begins, when it is loosed, how long it flies, how long the whole picture then stands still; `hastens`: seconds since the picture moves again → seconds of the story since the blow. */ readonly thrust?: { hush: number; loosed: number; flight: number; still: number; hastens(q: number): number }; arrive?(t: number, m: Moment): void;
  /** Pictures of its own; the sword waits for them. */
  readonly loaded?: Promise<unknown>; /** Before the first cast, with everything visible: draw once into whatever pictures it takes later. */ warm?(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, eye: THREE.PerspectiveCamera): void;
  /** Once, when the stage's sword is there and before anything is compiled: an act may give the steel its own matter. */
  dress?(s: Stage): void;
}
/** An act that stages its own blow (space, blood): real clock, its own foes, lamps and air. */
export interface Solo {
  /** Seconds from the blow to the end. */
  last: number;
  /** It opens in its own way: the stage lights no star and no long line, neither while the sword gathers nor when it is loosed. */
  plain?: true;
  /** The blow is only a thrust: the stage lights no ball of light and throws no stones where it lands. */
  quiet?: true;
  /** Strength of the kick at the release (default .4). */
  kick?: number;
  /** At the cast: the strike point and the hero on the court, in world metres. */
  start(s: Stage, h: GatherHost, foe: THREE.Vector3, hero: THREE.Vector3): void;
  /** Every step, before anything is drawn; age < 0 before the blow. */
  step(t: number, age: number, s: Stage, h: GatherHost): void;
  /** Lamps of the court 0…1 and the air: thickness, light, front 0…1, its strength. */
  dim(t: number, age: number): number; air(t: number, age: number): readonly [number, number, number, number];
}
export interface Element { look: Look; build(s: Stage): Act }
/** In the game only the sword of space has been passed; the others stay in the lab. */
const ELEMENTS: Partial<Record<ElementId, Element>> = { space };

/** One element's workshop: the parts every act shares. */
export class Stage {
  readonly look: Look; readonly tone: Tone; readonly kit: Kit; readonly frame: ReturnType<typeof framePass>; readonly warp: THREE.Group;
  readonly flares: Flares; readonly motes: Sparks; readonly sparks: Sparks; readonly shed: Sparks; readonly fronts: ShockFront[]; readonly bell: ShockFront; readonly kick: Jets; readonly sheath: Streak; readonly wake: Streak; readonly rocks = new RadialRocks();
  readonly act: Act; readonly loaded: Promise<void>;
  sword!: Sword; cards!: Record<CardKey, StarInst>;
  /** The ground point under the sword, and the hero. */
  readonly at = new THREE.Vector3(); readonly hero = new THREE.Vector3(); readonly rubble = { minClearance: Infinity };
  /** Seconds since the blow on the real clock (acts are handed the held one). */
  real = 0;
  seed = 1; gain = 1; private readonly a = new THREE.Vector3();
  readonly world = new THREE.Vector3(); readonly air: ElementAir; readonly place: ForgeFrame; private readonly bent: ForgeFrame;
  /** The same place without the throw: the sword, its wake and the bits it sheds stay straight in it. */
  readonly steel: ForgeFrame; readonly steelBent: ForgeFrame;
  /** The way of the thrust over the court, and the point of the blade in the frame. */
  readonly way = new THREE.Vector3(0, 0, -1); readonly aim = new THREE.Vector3(0, -.25, -1).normalize();
  readonly camera: THREE.PerspectiveCamera; readonly g: THREE.Group;
  constructor(parent: THREE.Group, readonly eye: THREE.PerspectiveCamera, readonly id: ElementId, readonly reduced: boolean, readonly base: string, readonly upload?: (t: THREE.Texture) => void, readonly page?: GatherHost) {
    const e = ELEMENTS[id]!, L = this.look = { ...e.look, ramp: e.look.ramp.map((c, i) => c.map(v => v * (i > 1 ? BRIGHT : 1 + .5 * (BRIGHT - 1))) as unknown as Rgb), dark: e.look.dark * .74 }; this.gain = reduced ? .62 : 1;
    this.tone = tone(L.ramp, L.steel, L.floor, { value: NOISE.value ?? buildNoise() }); this.kit = makeKit(this.tone);
    this.place = new ForgeFrame(parent, "gather-place"); this.camera = this.place.camera; const g = this.g = this.place.root;
    this.frame = this.widen(framePass(eye, this.tone)); this.frame.pass.material.uniforms.uCap!.value = 5; this.bent = new ForgeFrame(this.frame.pass.scene, "gather-bent"); this.warp = this.bent.root; this.steel = new ForgeFrame(parent, "gather-steel"); this.steelBent = new ForgeFrame(this.frame.pass.scene, "gather-steel-bent"); const st = this.steel.root, sb = this.steelBent.root; this.air = new ElementAir(this.frame.pass.material, id, this.tone.grain);
    this.flares = new Flares(g); this.motes = new Sparks(g); this.sparks = new Sparks(g); this.shed = new Sparks(st); this.fronts = [0, 1].map(() => new ShockFront(g, this.warp)); this.bell = new ShockFront(st, sb); this.kick = new Jets(st); this.sheath = new Streak(st, null, "sheath", 9); this.wake = new Streak(st, sb, "wake", 8);
    this.act = e.build(this);
    const sword = pickedSwords([L.sword], upload).then(({ swords }) => { this.sword = swords[0]!; st.add(this.sword); });
    const cards = groundCards(g, base, "gather-" + id, L.warm, L.hot, upload).then(c => { this.cards = c; });
    this.loaded = Promise.all([sword, cards, this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), upload), this.act.loaded]).then(() => { bindTone(this.tone, [g, this.warp, st, sb]); this.act.dress?.(this); this.put(0, 0); });
  }
  /** Lamps and blur are asked for in the act's own metres. */
  private widen(f: ReturnType<typeof framePass>): ReturnType<typeof framePass> {
    const a1 = new THREE.Vector3(), b1 = new THREE.Vector3(), { lamp, blur } = f;
    return { ...f, lamp: (i, a, b, width, power) => lamp(i, this.place.toWorld(a1.copy(a)), this.place.toWorld(b1.copy(b)), width * REACH, power * 1.22), blur: (p, k) => blur(this.place.toWorld(a1.copy(p)), k) };
  }
  /** Stands the whole workshop on the court point it strikes. */
  put(x: number, z: number, size = REACH) { this.world.set(x, 0, z); for (const f of this.frames) f.place(x, z, 0, -1, size); this.look1(); for (const f of this.frames) f.adopt(); }
  private get frames() { return this.all ??= [this.place, this.bent, this.steel, this.steelBent]; }
  private all?: ForgeFrame[];
  look1() { for (const f of this.frames) f.look(this.eye); }
  /** Undoes `throwOn`. */
  throwBack() { this.put(this.world.x, this.world.z); }
  /** From the blow on, everything but the steel is thrown on along the thrust. */
  throwOn() { const { x, z } = this.way, T = THROWN, at = this.world; for (const f of [this.place, this.bent]) { f.place(at.x + x * T.on, at.z + z * T.on, 0, -1, REACH); f.lean(x, z, T.stretch, T.tilt, T.across); f.look(this.eye); } }
  n(k: number) { return this.reduced ? k >> 1 : k; }
  begin(t: number) { this.look1(); this.keepHero(); this.tone.time.value = t; this.frame.pass.enabled = true; this.frame.still(); this.flares.begin(); for (const c of Object.values(this.cards)) c.begin(); for (const f of this.fronts) f.hide(); this.bell.hide(); this.kick.mesh.visible = false; this.sheath.hide(); this.wake.hide(); this.act.hide(); }
  /** The hero keeps his drawing in the blur and the light. */
  private keepHero() { const v = this.a.copy(this.hero).setY(1.3); this.place.toWorld(v).project(this.eye); (this.frame.pass.material.uniforms.uHero!.value as THREE.Vector3).set(.5 + v.x * .5, .5 + v.y * .5, .045); }
  end() { for (const f of [this.bent, this.steelBent]) f.root.visible = f.root.children.some(o => o.visible); this.motes.flush(); this.sparks.flush(); this.shed.flush(); this.flares.end(); for (const c of Object.values(this.cards)) { c.end(); c.mesh.visible = c.count > 0; } }
  clear() { this.air.off(); this.frame.pass.enabled = false; this.frame.still(); this.motes.clear(); this.sparks.clear(); this.shed.clear(); this.rocks.clear(); }
  /** When the sword is loosed; the gathering's own clock at a real moment, and the real moment of that clock. */
  get loosed() { return this.act.thrust?.loosed ?? GATHER; }
  get hit() { const h = this.act.thrust; return h ? h.loosed + h.flight : HIT; }
  gathered(t: number) { const h = this.act.thrust; return !h || t <= QUICKENS ? t : t < h.hush ? QUICKENS + (t - QUICKENS) * (HUSH - QUICKENS) / (h.hush - QUICKENS) : t < h.loosed ? HUSH + (t - h.hush) * QUIET / (h.loosed - h.hush) : GATHER + t - h.loosed; }
  realAt(g: number) { const h = this.act.thrust; return !h || g <= QUICKENS ? g : g < HUSH ? QUICKENS + (g - QUICKENS) * (h.hush - QUICKENS) / (HUSH - QUICKENS) : h.hush + (g - HUSH) * (h.loosed - h.hush) / QUIET; }
  /** From the blow on the clock of the story is not the real one: it stands still, then runs ahead for a moment. `struck` seconds since the blow, `since` seconds since the picture moves again (real; below 0 before). */
  struck = -1; since = -1;
  story(real: number) { const h = this.act.thrust; if (!h || real < this.hit - 1e-9) return real; return this.hit + Math.max(0, h.hastens(Math.max(0, real - this.hit - h.still))); }
  /** The real moment of a moment of the story. */
  told(t: number) { const h = this.act.thrust; if (!h || t <= this.hit) return t; let a = 0, b = t - this.hit; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (h.hastens(m) < t - this.hit) a = m; else b = m; } return this.hit + h.still + b; }
  /** The acts plan their throws round a blow at 2.08 s; this moves them to where the blow really is. */
  private get late() { return this.hit - 2.08; }
  /** Bits of the element thrown from the blow. */
  spray(birth: number, n: number, o: { v: readonly [number, number]; up: readonly [number, number]; life: readonly [number, number]; size: readonly [number, number]; heat: readonly [number, number]; g: number; drag: number; curl?: number; stretch?: number; r?: number; y?: number; seed?: number }) {
    for (let j = 0; j < this.n(n); j++) { const k = (this.seed + (o.seed ?? 0)) * 29 + j * 1.3, w = TAU * hash(k), h = hash(k + 1), m = (r: readonly [number, number], q: number) => r[0] + (r[1] - r[0]) * q, v = m(o.v, hash(k + 2) ** 1.3) * (1 + .55 * (Math.cos(w) * this.way.x + Math.sin(w) * this.way.z)), r = (o.r ?? .8) * Math.sqrt(hash(k + 7));
      this.sparks.emit(birth + this.late + .05 * hash(k + 5), this.at.x + r * Math.cos(w), (o.y ?? .3) + h * .5, this.at.z + r * Math.sin(w), v * Math.cos(w), m(o.up, h * h), v * Math.sin(w), m(o.life, hash(k + 3)), m(o.size, hash(k + 4) ** 2), o.drag, o.g, m(o.heat, hash(k + 6)), o.curl ?? 1, o.stretch ?? .45); }
  }
  /** Bits that wait over the court after the blow and drift. */
  linger(birth: number, span: number, n: number, o: { r: number; y: number; rise: readonly [number, number]; life: readonly [number, number]; size: readonly [number, number]; heat: readonly [number, number]; curl?: number; g?: number; seed?: number }) {
    for (let j = 0; j < this.n(n); j++) { const k = (this.seed + (o.seed ?? 5)) * 91 + j * 1.9, w = TAU * hash(k), r = 1 + o.r * Math.sqrt(hash(k + 1)), m = (q: readonly [number, number], h: number) => q[0] + (q[1] - q[0]) * h;
      this.motes.emit(birth + this.late + span * hash(k + 2), this.at.x + r * Math.cos(w), .2 + o.y * hash(k + 7), this.at.z + r * Math.sin(w), .5 * (hash(k + 3) - .5), m(o.rise, hash(k + 4)), .5 * (hash(k + 5) - .5), m(o.life, hash(k + 6)), m(o.size, hash(k + 8) ** 2), .5, o.g ?? -.3, m(o.heat, hash(k + 9)), o.curl ?? 1.4, .3); }
  }
  /** Rolling smoke, dust or mist cards for soft edges between the big shapes. */
  smoke(age: number, n: number, o: { from: number; r: number; size: number; alpha: number; life: number; tint: readonly number[]; tint2?: readonly number[]; high?: number }) {
    if (age < 0 || age > o.life + .3) return; for (let j = 0; j < this.n(n); j++) { const k = hash(this.seed + j * 3.1), t = age - .16 * hash(j + 5); if (t <= 0 || t > o.life) continue; const w = j * 2.4 + this.seed, r = o.from + (.35 + .65 * k) * o.r * (1 - Math.exp(-t * 3.0)); const x = this.at.x + r * Math.cos(w), z = this.at.z + r * Math.sin(w); if (Math.hypot(x - this.hero.x, z - this.hero.z) < 2.2) continue;
      this.cards.smoke.billboard(this.camera, this.a.set(x, .5 + (o.high ?? 1.6) * k * ease(t / 1.1), z), o.size * (.7 + .8 * k + .6 * t), o.alpha * this.gain * ease(t / .1) * fade(t, o.life * .25, o.life * .75), 0, w + t * .4, j % 3 || !o.tint2 ? o.tint : o.tint2); }
  }
  crack(age: number, size: number, hotFor: number, keep: number) { const s = this.cards, cool = fade(age, keep, 1.0); if (age < 0 || cool <= 0) return; s.fault.ground(this.a.copy(this.at).setY(.05), size, cool, 0, this.seed, [.56 * ease(age / .26), .08 + 1.4 * fade(age, .2, hotFor), 0]); s.branch.ground(this.a.setY(.055), size * .74, .9 * cool, 0, this.seed * 2.3 + 1.7, [.56 * ease(age / .34), .06 + 1.0 * fade(age, .2, hotFor * .8), 0]); s.scar.ground(this.a.setY(.04), size * .66, .92 * cool, 0, this.seed, [.03, .026, .024]); }
}
/** From here on the gathering of an act with a longer flight runs faster (s). */
const QUICKENS = 1.0;
export const makeStage = (g: THREE.Group, camera: THREE.PerspectiveCamera, id: ElementId, reduced: boolean, base: string, upload?: (t: THREE.Texture) => void) => new Stage(g, camera, id, reduced, base, upload);

/** The gathering alone. */
export class ElementCharge {
  readonly pose = { p: new THREE.Vector3(), d: new THREE.Vector3(), length: 1 };
  private readonly m: Moment = { t: 0, k: 0, swell: 0, fill: 0, pulse: 0, held: 0, live: 1, p: this.pose.p, d: this.pose.d, L: 1, hub: new THREE.Vector3(), tip: new THREE.Vector3(), butt: new THREE.Vector3(), gain: 1 };
  private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3();
  constructor(readonly s: Stage) {}
  /** 0 → 1 in three steps with a little overshoot. */
  static swell(t: number) { let k = .10 * ease(t / .2); for (const at of STEPS) { const e = t - at; if (e > 0) k += [.36, .28, .26][STEPS.indexOf(at)]! * (1 - Math.exp(-e * 9) * Math.cos(e * 17)); } return k; }
  static fill(t: number) { let k = .08 * ease(t / .3); STEPS.forEach((at, i) => { k += [.30, .30, .32][i]! * ease((t - at + .04) / .20); }); return k; }
  static pulse(t: number) { return beat(t, STEPS[0] + .02, .07) + beat(t, STEPS[1] + .02, .075) + 1.25 * beat(t, STEPS[2] + .02, .08); }
  plan(seed: number, at: THREE.Vector3, hero: THREE.Vector3, foe = this.b.set(at.x - 5.6, 0, at.z - 10)) {
    const s = this.s, L = s.look; s.seed = seed; s.at.copy(at).setY(0); s.hero.copy(hero); s.rocks.gather(s.at, seed);
    s.aim.set(foe.x - at.x, foe.y - (this.s.act.high ?? HIGH) / NEAR, foe.z - at.z).normalize(); s.way.copy(s.aim).setY(0).normalize(); s.kit.aim.value.copy(s.way); const d = s.aim;
    // Small bits of the element from the whole court, low and turning, then up into the steel, each to its own place on the blade.
    for (let j = 0; j < s.n(L.motes); j++) { const k = seed * 37 + j * 1.3, w = TAU * hash(k), r = 5 + 10 * hash(k + 1), life = .85 - .35 * hash(k + 2), birth = Math.min((HUSH - life) * hash(k + 3) ** .7, HUSH - life), on = L.length * (.55 * hash(k + 9) - .42) * (.45 + .55 * birth / HUSH), y0 = .15 + 1.4 * hash(k + 4) ** 2, y1 = (this.s.act.high ?? HIGH) / NEAR + d.y * on, x0 = r * Math.cos(w), z0 = r * Math.sin(w);
      const b0 = s.realAt(birth), l0 = s.realAt(birth + life) - b0; s.motes.emit(b0, at.x + x0, y0, at.z + z0, (d.x * on - x0) / l0, (y1 - y0) / l0 * .4, (d.z * on - z0) / l0, l0, .026 + .045 * hash(k + 5) ** 2, .01, -1.2 * (y1 - y0) / (l0 * l0), .52 + .42 * hash(k + 6), .7, .5); }
    s.act.plan(s);
  }
  moment(t: number): Moment {
    const m = this.m, L = this.s.look; m.t = t; m.k = clamp(t / HUSH); m.swell = ElementCharge.swell(t); m.fill = ElementCharge.fill(t); m.pulse = ElementCharge.pulse(t); m.held = ease((t - HUSH + .04) / .10); m.live = 1 - m.held; m.gain = this.s.gain;
    const len = 3.6 + (L.length - 3.6) * m.swell, shiver = this.s.reduced ? 0 : .012 + .05 * m.k * m.k; this.pose.length = m.L = len; m.d.copy(this.s.aim);
    // Lies on its line with the point on the foes, swells in place, and in the held beat draws back along that same line.
    const out = 1 - ease(t / .34), back = clamp((t - HUSH) / QUIET); m.p.copy(this.s.at).setY((this.s.act.high ?? HIGH) / NEAR).addScaledVector(m.d, -BACK / NEAR * back * back * back * (back * (back * 6 - 15) + 10));
    m.p.lerp(this.a.copy(this.s.hero).setY(1.6), .55 * out); m.p.x += shiver * Math.sin(t * 71); m.p.y += shiver * Math.sin(t * 89) + .07 * Math.sin(t * 5) * m.live;
    if (this.s.act.arrive) { if (out > 0) m.p.copy(this.s.at).setY((this.s.act.high ?? HIGH) / NEAR); this.s.act.arrive(t, m); }
    const guard = (this.s.sword.userData.guard as number | undefined) ?? .72, long = this.pose.length = m.L; m.hub.copy(m.p).addScaledVector(m.d, -(guard - .5) * long); m.tip.copy(m.p).addScaledVector(m.d, .5 * long); m.butt.copy(m.p).addScaledVector(m.d, -.5 * long); return m;
  }
  drive(t: number) {
    const s = this.s, m = this.moment(t), { a, b } = this, { k, pulse, held, live, L } = m, G = m.gain, u = s.sword.material.uniforms, w = L / 7; const own = !!s.act.arrive; layBlade(s.sword, m.p, m.d, own ? L : L * (.35 + .65 * ease(t / .3)), s.steel.camera.position); s.sword.visible = own || t > .01;
    u.uBody!.value = Math.min(L, 6); u.uFill!.value = Math.max(.001, m.fill); u.uVein!.value = (.25 + .7 * m.fill + .6 * held) * s.look.vein; u.uHot!.value = (.02 * m.fill + .10 * pulse * live + .05 * held) * s.look.vein; u.uMelt!.value = (.05 * m.fill * m.fill + .06 * held) * s.look.vein; u.uGlow!.value = .85 + .12 * m.fill + .24 * pulse; u.uReal!.value = s.look.real; u.uWide!.value = 0; u.uCool!.value = 0; u.uErode!.value = own ? 0 : .9 * (1 - ease(t / .26)); u.uGripCool!.value = 0; u.uSeed!.value = 1.7;
    s.flares.add(0, m.hub, (1.8 + 1.4 * k + 1.1 * pulse) * w, (.10 + .20 * k + .22 * pulse) * (own ? .16 : 1) * G * (.4 + .6 * live)); if (!s.act.solo?.plain) { s.flares.add(1, m.hub, (.30 + .40 * k + .8 * pulse) * w, (.35 * k + .7 * pulse) * G, 1, t); s.flares.add(2, m.hub, (4 + 8 * pulse) * w, (.12 * k + .7 * pulse) * G, .020); }
    s.frame.lamp(0, a.copy(m.p).addScaledVector(m.d, -.42 * L), b.copy(m.p).addScaledVector(m.d, .46 * L), 3.6 + 2.4 * k + 1.5 * pulse, (1.4 + 4.2 * k + 4.2 * pulse) * G * (1 - .6 * held));
    if (!s.reduced && pulse > .05) s.frame.jolt(t, 5 * pulse);
    s.act.charge(m, s); s.rocks.hold(clamp((t - STEPS[0]) / (HUSH * .55)) * Math.min(1, s.look.rubble), ease((t - HUSH + .16) / .18), m.hub, t);
  }
  hide() { this.s.sword.visible = false; this.s.act.hide(); }
}

import type { LabHost } from "../lab/host";
import type { VoidWorld } from "./void-world";
/** The game's page; `view` as the lab had it, drawn by the true eye (`eye`) while the module works with `camera`, the same eye in its own metres. */
export type GatherHost = Omit<LabHost, "view"> & { floor?: import("./element-space").SpaceFloor; view?: NonNullable<LabHost["view"]> & { eye: THREE.PerspectiveCamera; world: VoidWorld; /** Drawn straight to the canvas, with no post chain (Low). */ direct(): boolean } };
export class ElementGather {
  readonly group = new THREE.Group(); readonly stage: Stage; readonly gathering: ElementCharge; readonly audit = { hits: [] as number[][] };
  ready = false; error: string | null = null; active = false; clock = 0; private serial = 0; private queued: number | null = null; private readonly a = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly struck = new Set<number>(); private readonly home = new THREE.Vector3(); private thrown = false; private readonly start = new THREE.Vector3(); private readonly hub = new THREE.Vector3(); private readonly foe = new THREE.Vector3(); private len0 = 1; private blown = false;
  constructor(parent: THREE.Object3D, readonly host: GatherHost, base: string, readonly element: ElementId, private readonly reduced: boolean) {
    this.group.name = "element-gather"; this.group.visible = false; parent.add(this.group); this.stage = new Stage(this.group, host.camera, element, reduced, base, host.upload, host); host.mountPass(this.stage.frame.pass); this.gathering = new ElementCharge(this.stage);
    this.stage.loaded.then(() => { this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[element-gather]", e); });
  }
  /** What is slow only the first time (ForgeView calls it once the files are in and the frame stands): room for the pictures, the first runs of the two shapes that are worked out on the processor. */
  prepareWater(renderer: THREE.WebGLRenderer) { const s = this.stage, view = this.host.view; s.put(0, 0); this.group.updateMatrixWorld(true); if (view) s.act.warm?.(renderer, view.scene, this.host.camera, view.eye); this.gathering.hide(); }
  dispose() { this.clear(); (this.stage.act as { dispose?(): void }).dispose?.(); }
  clear() { this.queued = null; this.active = this.group.visible = false; this.host.dim(1); this.stage.clear(); if (this.ready) this.gathering.hide(); this.clock = 0; this.stage.act.solo?.step(0, -9, this.stage, this.host); }
  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    const s = this.stage, h = this.host, hero = h.caster(this.d); this.home.copy(hero); this.thrown = this.blown = false; this.struck.clear(); this.audit.hits.length = 0;
    // From beside the hero down one line to the foes. The blow is planned in its own leaning frame, the gathering in the one round the sword.
    const beside = s.act.beside ?? BESIDE, gx = hero.x + beside[0], gz = hero.z + beside[1]; this.foe.set(hero.x, 0, hero.z - (s.act.ahead ?? AHEAD)); s.way.set(this.foe.x - gx, 0, this.foe.z - gz).normalize(); s.put(this.foe.x, this.foe.z); s.throwOn(); s.place.toLocal(hero.setY(0)); s.hero.copy(hero);
    const aim = this.foe.clone().sub(this.a.set(gx, 0, gz)).divideScalar(NEAR); this.a.set(0, 0, 0); this.gathering.plan(seed, this.a, hero, aim);
    s.rubble.minClearance = Infinity; if (s.look.rubble > 0 && !s.act.solo?.quiet) s.rocks.reset(0, s.at, s.hero, seed, .9 * s.look.rubble, s.rubble, Math.atan2(s.way.z, s.way.x), Math.round(8 * s.look.rubble));
    this.shedding(seed); s.throwBack();
    const early = s.act.early ?? 0; for (const row of [...THRUST, ...s.look.sounds]) { const [file, at, lufs, rate] = row; h.sound?.(file, s.world, lufs, Math.max(0, early + (THRUST.includes(row) ? s.act.thrust && row !== THRUST[0] ? s.hit - .22 /* a drive this short: the cut of the air must have risen when it strikes */ : s.loosed : at > 1.9 ? s.told(at + s.hit - 2.08) : s.realAt(at > .4 ? at * HUSH / 1.75 : at))), rate); }
    // The element goes on rising out of the ground for as long as the shapes stand.
    s.linger(2.3, (s.act.solo ? 1 : lasts(s.look.last) - 3.0), s.act.solo ? 0 : 340, { r: 9, y: 1.6, rise: [.3, 1.8], life: [.9, 2.2], size: [.024, .085], heat: [.55, .95], curl: 1.6, seed: 77 });
    this.active = this.group.visible = true; s.act.solo?.start(s, h, this.foe, this.home); s.put(gx, gz, NEAR); s.hero.set(-beside[0] / NEAR, 0, -beside[1] / NEAR); h.act(0, this.home.x, this.home.z - AHEAD); this.clock = -early; this.update(0);
  }
  update(dt: number) {
    if (!this.active) return; const s = this.stage, h = this.host, was0 = this.clock, next = was0 + dt, r60 = Math.round(next * 60) / 60, now = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, was = s.story(was0), t = s.story(now), age = t - s.hit, solo = s.act.solo, slow = solo ? age : held(age), G = s.gain; if (age >= (solo ? solo.last : lasts(s.look.last))) { this.clear(); return; }
    const passed = (v: number) => was < v && t >= v, g = s.gathered(t), loosed = t >= s.loosed; if (loosed && !this.thrown) {
      // Out of his side: the workshop moves to where it will strike; the sword starts from where it lay.
      const m = this.gathering.moment(HUSH + QUIET); this.thrown = true; s.place.toWorld(this.start.copy(m.p)); s.place.toWorld(this.hub.copy(m.hub)); this.len0 = m.L * NEAR / REACH;
      s.put(this.foe.x, this.foe.z); s.place.toLocal(this.start); s.place.toLocal(this.hub); s.place.toLocal(s.hero.set(this.home.x, 0, this.home.z));
    }
    if (age >= 0 && !this.blown) { this.blown = true; s.throwOn(); s.place.toLocal(s.hero.set(this.home.x, 0, this.home.z)); }
    s.struck = now - s.hit > -1e-9 ? Math.max(0, now - s.hit) : -1; s.since = s.struck < 0 ? -1 : s.struck - (s.act.thrust?.still ?? 0); s.real = Math.max(0, age); s.place.toLocal(h.caster(s.hero).setY(0)); s.begin(t); solo?.step(g, age, s, h); const { a } = this;
    if (!loosed) { this.gathering.drive(g); h.act(clamp(g / HUSH), this.home.x, this.home.z - AHEAD); } else { this.fall(age < 0 ? age : slow); this.release(t - s.loosed); }
    if (passed(s.loosed)) h.release(s.world.x, s.world.z);
    if (passed(s.hit)) { h.jolt(14, .42); }
    if (age >= 0) {
      const hot = 1 - ease((age - .03) / .17), peak = age < 1.9 / 60 ? 1 : .2 * hot, F = s.look.flash; a.copy(s.at).setY(1.6);
      if (!solo?.quiet) {
      if (!this.reduced && age < .16) s.frame.blur(a, .08 * fade(age, .02, .13)); s.flares.add(2, a, solo ? 34 : 60, (1.3 * peak + .5 * hot) * G * F, solo ? .014 : .011); s.flares.add(3, a, 20, (.8 * peak + .3 * hot) * G * F, .88, s.seed); s.flares.add(1, a, 5.5, (.7 * peak + .14 * hot) * G * F, .9, s.seed); s.flares.add(0, a.setY(3), 14, .20 * G * fade(age, .25, 1.0));
      s.frame.lamp(6, a.setY(2.5), a, 8, (6 * hot + 2.4 * fade(age, .5, 1.2)) * G); if (!this.reduced && age < .9) s.frame.jolt(age, 20 * Math.exp(-age * 5.2)); }
      s.act.burst(slow, s); if (!solo) this.hits(age);
    }
    if (s.look.rubble > 0 && !s.act.solo?.quiet) s.rocks.update([age, -1, -1], [fade(slow, s.look.last - 1.2, 1), 1, 1], this.reduced, s.cards.smoke, s.camera, s.look.stain === undefined ? 1 : fade(slow, s.look.stain, .8));
    if (solo) { const [thick, light, front, push] = solo.air(g, age); s.air.set(t, thick * (this.reduced ? .5 : 1), light, this.a.copy(s.world).setY(2.5), h.camera, front, push, s.seed); h.dim(solo.dim(g, age)); s.end(); return; }
    // The air: gathers with the swells, is driven out by the blow, hangs and thins.
    const swell = ElementCharge.swell(Math.min(t, HUSH)), pulse = t < HUSH ? ElementCharge.pulse(t) : 0, hang = age < 0 ? 0 : (.35 + .65 * ease(age / .30)) * fade(slow, s.look.last * .40, s.look.last * .56), push = age < 0 ? 0 : fade(age, .18, .95) * ease(age / .04);
    s.air.set(t, (age < 0 ? .52 * swell * (1 - .35 * ease((t - HUSH) / .12)) : hang) * (this.reduced ? .5 : 1), age < 0 ? .35 * swell + .45 * pulse : 1.15 * Math.exp(-age * 1.9) + .55 * fade(slow, .9, 1.6), this.a.copy(s.world).setY(2.5), h.camera, age < 0 ? 0 : 1.15 * (1 - Math.exp(-age * 2.6)), push, s.seed);
    h.dim(1 - s.look.dark * (ease(t / .9) * .86 + .14 * ease((t - HUSH) / .1)) * fade(slow, s.look.last - 1.3, 1.2)); s.end();
  }
  /** How far down the line: gathers way through the eight frames. */
  private static run(x: number) { return .35 * x + .65 * x * x; }
  /** One straight thrust down the line it lay on, point first, no turn on the way; it plants along that line. An act may take the sword over. */
  private fall(age: number) {
    const s = this.stage, flight = s.act.thrust?.flight ?? FALL, sword = s.sword, L = s.look.length, u = sword.material.uniforms, k = clamp(1 + age / flight), after = Math.max(0, age), x = s.act.thrust ? k : ElementGather.run(k), d = this.d.copy(s.aim), len = this.len0 + (L * LANDED - this.len0) * ease(k), m = this.gathering.moment(HUSH + QUIET);
    const tip = a1.copy(this.start).addScaledVector(d, .5 * this.len0).multiplyScalar(1 - x).addScaledVector(d, .15 * len * ease(after / .06)); a0.copy(tip).addScaledVector(d, -.5 * len);
    if (age > 0 && !this.reduced) this.d.x += .014 * Math.exp(-age * 9) * Math.sin(age * 92);
    layBlade(sword, a0, this.d, len, s.steel.camera.position); d.copy(s.aim); sword.visible = true; u.uFill!.value = 1; u.uVein!.value = 1.1 * s.look.vein; u.uHot!.value = (age < 0 ? .16 : .10) * s.look.vein; u.uMelt!.value = age < 0 ? .45 * s.look.vein : Math.max(.55 * fade(after, .10, .6), .06) * s.look.vein; u.uGlow!.value = 1; u.uReal!.value = s.look.real; u.uBody!.value = 6; u.uLen!.value = 1.6;
    // Light drawn out over the steel and back behind the pommel; bent air down the whole track, gone from the launch end first.
    const back = clamp(after / .10); if (back < 1) { b1.copy(tip).addScaledVector(d, .10 * len * (1 - x)); if (b1.y < .05) b1.addScaledVector(d, (b1.y - .05) / Math.max(.05, -d.y)); s.sheath.set(b1, a2.copy(b1).addScaledVector(d, -len * (1.25 + .5 * k)), L * .085, 1.0 * s.gain * (1 - back) ** 1.5, .7 * ease(back), 0, 7, 0, .6); }
    const run = age + flight; if (run < .60) { b1.copy(age < 0 ? tip : s.at); b1.y = Math.max(.1, b1.y); s.wake.set(b1, this.hub, L * .115, 1.25 * s.gain, clamp((run - .15) / .45), .4 * ease((run - .1) / .4), 11, s.reduced ? 0 : L * .13, .5); }
    if (age < .12) s.frame.lamp(3, b1.copy(tip).setY(Math.max(.6, tip.y)), a2.copy(tip).addScaledVector(d, -.8 * len), 4.4, (4 + 5 * k) * s.gain * (1 - clamp(after / .12)));
    if (age < 0) { const guard = (sword.userData.guard as number | undefined) ?? .72; m.p.copy(a0); m.L = len; m.hub.copy(a0).addScaledVector(d, -(guard - .5) * len); m.butt.copy(a0).addScaledVector(d, -.5 * len); m.tip.copy(a0).addScaledVector(d, .5 * len); m.held = 0; m.live = m.pulse = 1; s.act.travel?.(m, k, s); s.flares.add(0, m.hub, 5, .5 * s.gain); }
    const own = s.act.blade?.(age, s, sword), gone = own ?? ease((after - 1.0) / 1.1); u.uErode!.value = clamp(gone); u.uCool!.value = .4 * ease((after - .5) / .8); if (gone >= 1) sword.visible = false;
  }
  /** The kick at the hero's side: a flash whose light lies along the thrust, one thin line over the whole picture, a torn bell of pressed air, tongues thrown back. */
  private release(run: number) {
    if (run > .40) return; const s = this.stage; if (s.act.solo?.quiet) { if (run < .14) s.frame.lamp(4, this.hub, this.a.copy(this.hub).addScaledVector(s.aim, 2), 4, 6 * fade(run, .02, .12) * s.gain); return; }
    const G = s.gain * Math.max(s.act.solo ? s.act.solo.kick ?? .4 : .75, s.look.flash), d = s.aim, hub = this.hub, F = s.flares, white = run < .025 ? 1 : .42 * fade(run, .05, .12), at = this.a.copy(hub).addScaledVector(d, 1.5);
    if (run < .22) { F.add(4, at, 10.5, 1.25 * white * G, .52, this.slant(hub, d)); F.add(0, at, 9, .8 * fade(run, .05, .17) * G); if (!s.act.solo?.plain) { F.add(1, hub, 5.4, white * G, 1, s.seed); F.add(3, hub, 11, .95 * fade(run, .04, .16) * G, 1, s.seed); F.add(2, hub, s.act.solo ? 25 : 44, 1.5 * fade(run, .06, .08) * G, s.act.solo ? .016 : .012, 1); F.add(2, hub, 13, 1.1 * fade(run, .04, .09) * G, .045, 1); } }
    if (!this.reduced && run < FALL) s.frame.blur(hub, .20 * fade(run, .05, .09));
    const u = run / .36; if (u < 1) { const open = 1 - (1 - clamp(run / .30)) ** 2.6; s.bell.set(at.copy(hub).addScaledVector(d, .7), d, { r: 1.0 + 3.0 * open, l: 1.4 + 3.4 * open, bow: .62, tear: .36 + .72 * ease((run - .04) / .30), gain: 2.0 * G * fade(run, .07, .14), heat: 1.0 - .35 * u, shell: 2.6, lobe: .5, bend: this.reduced ? 0 : .022 * fade(run, .2, .16), seed: s.seed }); s.kick.show(hub, run, .36, .8 * G); }
    s.frame.lamp(4, hub, at.copy(hub).addScaledVector(d, 2), 4, 14 * fade(run, .03, .30) * G);
  }
  private readonly c1 = new THREE.Vector3();
  /** Screen angle of the thrust. */
  private slant(p: THREE.Vector3, d: THREE.Vector3) { const s = this.stage, c = this.host.camera, q = s.steel.toWorld(this.c1.copy(p)).project(c), x = q.x, y = q.y, r = s.steel.toWorld(this.c1.copy(p).add(d)).project(c); return Math.atan2(r.y - y, (r.x - x) * c.aspect); }
  /** Bits the sword leaves in its track, pushed on along the thrust; written once at the cast, in the steel's own frame. Also the tongues of the kick. */
  private shedding(seed: number) {
    const s = this.stage, d = s.aim, X = new THREE.Vector3().crossVectors(d, UP).normalize(), Y = new THREE.Vector3().crossVectors(X, d).normalize(), from = new THREE.Vector3(this.home.x + (s.act.beside ?? BESIDE)[0], s.act.high ?? HIGH, this.home.z + (s.act.beside ?? BESIDE)[1]).sub(this.foe).divideScalar(REACH), w = new THREE.Vector3();
    for (let j = 0; j < s.n(300); j++) { const k = seed * 53 + j * 1.7, u = hash(k), a = TAU * hash(k + 1), r = .06 + .55 * hash(k + 2) ** 2, push = 1 + 6 * hash(k + 3), ox = X.x * Math.cos(a) + Y.x * Math.sin(a), oy = X.y * Math.cos(a) + Y.y * Math.sin(a), oz = X.z * Math.cos(a) + Y.z * Math.sin(a);
      s.shed.emit(s.loosed + (s.act.thrust?.flight ?? FALL) * (Math.sqrt(.1225 + 2.6 * u) - .35) / 1.3, from.x * (1 - u) + ox * r, Math.max(.1, from.y * (1 - u) + oy * r), from.z * (1 - u) + oz * r, d.x * push + ox * .8, oy * .8 + .5, d.z * push + oz * .8, .45 + 1.0 * hash(k + 4), .020 + .034 * hash(k + 5) ** 2, 2.2, .6, .6 + .38 * hash(k + 6), 1.5, .5); }
    // Embers leave the steel while it burns down, point first.
    const t0 = s.hit + PUNCH + .5, t1 = s.hit + CRESTED - .3, len = s.look.length * LANDED; for (let j = 0; j < s.n(s.look.embers ?? 190); j++) { const k = seed * 61 + j * 2.3, at = -len * (.02 + .9 * hash(k)); s.shed.emit(t0 + (t1 - t0) * hash(k + 1), d.x * at + .4 * (hash(k + 2) - .5), Math.max(.2, d.y * at + .3), d.z * at + .4 * (hash(k + 3) - .5), d.x * 1.5 + (hash(k + 4) - .5), .8 + 2.2 * hash(k + 5), d.z * 1.5 + (hash(k + 6) - .5), .8 + 1.0 * hash(k + 7), .018 + .032 * hash(k + 8) ** 2, .9, -.3, .6 + .3 * hash(k + 9), 1.6, .4); }
    s.kick.plan(); for (let j = 0; j < 6; j++) { const a = j * TAU / 6 + .5 * hash(j + 60); w.copy(d).multiplyScalar(-.8).addScaledVector(X, .9 * Math.cos(a)).addScaledVector(Y, .5 * Math.sin(a)).normalize(); s.kick.add(w, 2.6 + 3 * hash(j + 71), .5, .34 + .3 * hash(j + 5), .02 * (j % 3), j * .77); }
  }
  /** Foes darken and fly when the front reaches them, nearest first. */
  private hits(age: number) {
    const s = this.stage, f = this.host.targets, R = 10.5 * REACH, front = R * (1 - Math.exp(-age * 6)) * 1.06; if (age > .8) return;
    for (let i = 0; i < f.size; i++) {
      if (this.struck.has(i) || !f.alive(i)) continue; const dx = f.x(i) - s.world.x, dz = f.z(i) - s.world.z, on = dx * s.way.x + dz * s.way.z, off = dx * s.way.z - dz * s.way.x, r = Math.hypot(on / (on > 0 ? 1.32 : 1), off); if (r > R || r > front) continue; this.struck.add(i);
      // Out from the blow and on along the thrust.
      const q = 1 / Math.max(Math.hypot(dx, dz), .4), px = dx * q + .75 * s.way.x, pz = dz * q + .75 * s.way.z, n = 1 / Math.max(Math.hypot(px, pz), .2), power = 1 - .5 * r / R; this.host.blow(i, px * n, pz * n, power, s.look.foe); if (r < R * .62) this.host.launch(i, px * n, pz * n); else this.host.knock(i, px * n, pz * n, 1.6 * power); this.audit.hits.push([i, +age.toFixed(3), +r.toFixed(2)]);
    }
  }
}
const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), b1 = new THREE.Vector3();
/** The release and the steel cutting the air; seconds as in a look's own list (2.08 = the blow). */
const THRUST: Look["sounds"] = [["tt-sfx-ult-release-instant/take2.wav", 2.08 - FALL, -21, 1], ["tt-sfx-metal-flying-sword-launch/take4.wav", 2.08 - FALL, -18, 1], ["tt-sfx-whoosh-heavy/take4.wav", 2.08 - FALL, -18, 1]];
export { UP };
