// Source: games/.wt-ic-lab-all/src/lab/flying-sword-v4.ts sha256 51134b1a4686 @23/12/2026 (approved films of 23/12; only paths and URL switches changed).
/** Flying Sword v4 (Claude, 23/12/2026), ?fly=v4. The owner's approved xa152b stays the base: one great sword goes up out of sight, comes
 * down about two seconds later, and only then the small swords burst out of the strike, hunt, and plunge. New: the charge, the sky and the
 * ground drawing together while the sword is away, the burst, and a last accord when all nineteen stand in the ground. */
import * as THREE from "three";
import type { FlyingSwordV3Host } from "./host";
import { beat, bindTone, clamp, ease, fade, framePass, groundCards, hash, layBlade, pickedSwords, SwordCharge, retone, TAU, TICK, tone, UP, Wakes, warmUp, type CardKey, type Sword } from "./light-skill-kit";
import type { StarInst } from "./star-ult-cards";
import { BlastWave, Geysers } from "./sword-array-v5-burst";
import { buildNoise, Flares, Jets, LightBody, NOISE, RefractPass, ShockFront, Sparks, Spikes, Streak } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";
import { SwordSwarm } from "./sword-swarm";

type Host = FlyingSwordV3Host & { dim(k: number): void; mountPass(pass: RefractPass): void };
const GO = 60 * TICK, RISE = .30, SLAM = 190 * TICK, STILL = 180 * TICK, FALL = .20, OUT = SLAM + .10, PLUNGE = 384 * TICK, END = 10.2;
/** The charge takes as long as it needs; everything after the launch keeps its own clock. */
const GATHER = 1.80, LEAD = GATHER - GO;
const CHARGED = 10, GREAT = 13, REACH = 11, ACCORD = 546 * TICK - LEAD;
const ink = [.030, .034, .040] as const, ash = [.24, .28, .31] as const;

export class FlyingSwordV4 {
  readonly group = new THREE.Group();
  private readonly tone = tone([[.008, .013, .020], [.085, .165, .215], [.40, .72, .82], [1.45, 1.92, 2.0], [4.3, 4.7, 4.8]],
    [[.010, .013, .018], [.065, .085, .10], [.25, .31, .34], [.70, .80, .84], [1.4, 1.5, 1.52]], [.84, .96, 1], { value: NOISE.value ?? buildNoise() });
  private readonly frame: ReturnType<typeof framePass>;
  private cards!: Record<CardKey, StarInst>;
  private sword!: Sword;
  private readonly swarm: SwordSwarm;
  private readonly wakes: Wakes;
  private readonly gathering: SwordCharge;
  private readonly sheath: Streak;
  private readonly wake: Streak;
  private readonly heart: LightBody;
  private readonly fronts: ShockFront[];
  private readonly waves: BlastWave[];
  private readonly geysers: Geysers;
  private readonly crown: Spikes;
  private readonly jets: Jets;
  private readonly flares: Flares;
  private readonly sparks: Sparks;
  private readonly motes: Sparks;
  private readonly rocks = new RadialRocks();
  private readonly rubble = { minClearance: Infinity };
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly seam = [0, 0, 0];
  private readonly hits = new Int32Array(256);
  private readonly lands: { x: number; z: number; at: number; k: number }[] = [];
  private readonly struck: { x: number; z: number; at: number }[] = [];
  readonly audit = { hits: [] as number[][], accord: 0, clearance: 0 };
  readonly loaded: Promise<void>;
  private accord = Infinity;
  private turn = 0;
  private burst = false;
  private queued: number | null = null;
  private serial = 0;
  ready = false; error: string | null = null; active = false; clock = 0;

  constructor(parent: THREE.Object3D, private readonly host: Host, base: string, private readonly reduced: boolean) {
    const g = this.group, T = this.tone; g.name = "flying-sword-v4"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass);
    const warp = this.frame.pass.scene;
    this.gathering = new SwordCharge(g, warp, T, host.camera, GATHER, .17);
    this.sheath = new Streak(g, null, "sheath", 9); this.wake = new Streak(g, warp, "wake", 8);
    this.heart = new LightBody(g);
    this.fronts = [0, 1, 2].map(() => new ShockFront(g, warp));
    this.waves = [1.7].map(k => new BlastWave(g, T.grain, T.time, k));
    this.geysers = new Geysers(g, T.grain, T.time); retone(T, this.geysers, this.waves);
    this.crown = new Spikes(g); this.jets = new Jets(g); this.flares = new Flares(g); this.sparks = new Sparks(g); this.motes = new Sparks(g);
    this.wakes = new Wakes(g, T, 18, 16);
    this.swarm = new SwordSwarm(g, { targets: host.targets, blow: (i, dx, dz, k) => { this.audit.hits.push([Math.round(this.clock * 60), i]); return host.blow(i, dx, dz, k) as unknown as boolean; },
      struck: at => this.nick(at), landed: (i, at) => this.landed(i, at) }, true);
    const swords = pickedSwords(["c009"], host.upload, true).then(({ swords, plain: [plain] }) => {
      this.sword = swords[0]!; g.add(this.sword);
      const holder = new THREE.Group(); holder.add(plain!);
      const mat = this.swarm.build(holder, 1);
      if (mat) { mat.emissive.setRGB(.80, .95, 1); mat.emissiveMap = mat.map; mat.emissiveIntensity = 1.5; mat.color.setScalar(.75); mat.metalness = .55; }
    });
    const cards = groundCards(g, base, "fly4", [.62, 1.12, 1.30], [1.7, 2.1, 2.2], host.upload).then(c => { this.cards = c; });
    this.loaded = Promise.all([swords, cards, this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload)]).then(() => {
      bindTone(T, [g, warp]); this.ready = true;
      if (this.queued !== null) this.cast(this.queued);
    }).catch(e => { this.error = String(e); console.error("[fly-v4]", e); });
  }

  async prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    await this.loaded; if (this.error) throw new Error(this.error);
    warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch);
  }

  clear() {
    this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.host.dim(1); this.frame.still();
    this.sparks.clear(); this.motes.clear(); this.geysers.clear(); this.rocks.clear(); this.swarm.hide(); this.clock = 0;
  }

  cast(seed = ++this.serial) {
    this.clear();
    if (!this.ready) { this.queued = seed; return; }
    const h = this.host, f = h.targets; h.caster(this.from); this.to.copy(this.from); this.to.z -= 13;
    let best = -Infinity;
    for (let i = 0; i < f.size; i++) {
      if (!f.alive(i)) continue;
      const depth = this.from.z - f.z(i), side = f.x(i) - this.from.x;
      if (depth < 11 || depth > 14.5 || Math.abs(side) > 4) continue;
      const score = f.inCircle(f.x(i), f.z(i), 6, this.hits) - .55 * Math.abs(depth - 12.8) - .45 * Math.abs(side);
      if (score > best) { best = score; this.to.set(f.x(i), 0, f.z(i)); }
    }
    h.aim?.(this.to);
    this.turn = TAU * hash(seed); this.accord = Infinity; this.burst = false; this.lands.length = this.struck.length = this.audit.hits.length = 0; this.rubble.minClearance = Infinity;
    this.swarm.reset(this.to, seed); this.swarm.hide();
    this.gathering.plan(seed, CHARGED);
    this.plan(seed); this.gathering.scatter(this.motes, this.a.copy(this.from).setZ(this.from.z - 2), 4.6, 9, seed, this.reduced ? 200 : 520, -LEAD);
    this.rocks.gather(this.a.copy(this.from).setZ(this.from.z - 2), seed);
    this.active = this.group.visible = true; h.sound?.("ult-preverb-swell", this.from); this.update(0);
  }

  private plan(seed: number) {
    const { to, from, a, turn } = this, n = (k: number) => this.reduced ? k >> 1 : k;
    this.crown.plan(); this.jets.plan();
    for (let j = 0; j < 24; j++) { const h = hash(seed + j * 7.1), k = hash(seed + j * 3.3), w = turn + j * 2.4, r = .4 + 2.4 * h; this.crown.add(a.set(.6 * Math.cos(w) * (.3 + h), 1, .6 * Math.sin(w) * (.3 + h)).normalize(), 5 + 9 * k * k, r * Math.cos(w), r * Math.sin(w), .22 + .26 * k, .012 * (j % 5)); }
    for (let j = 0; j < 12; j++) { const w = turn + j * TAU / 12, h = hash(j * 5 + seed); this.jets.add(a.set(Math.cos(w), 0, Math.sin(w)), 6 + 6 * h, 2.4 + 4 * hash(j + 9), 1.2 + .8 * h, .01 * (j % 4), h); }
    // While the sword is away: dust and light off the ground go up after it, and rush in to the bearing before the silence.
    for (let j = 0; j < n(520); j++) {
      const k = seed * 13 + j, w = TAU * hash(k), r = 9 * Math.sqrt(hash(k + 1)), life = .9 + .7 * hash(k + 2), birth = GO + .25 + 1.15 * hash(k + 3), pull = .55 + .3 * hash(k + 4);
      this.motes.emit(birth, to.x + r * Math.cos(w), .15, to.z + r * Math.sin(w), -r * pull * Math.cos(w) / life, (5 + 11 * hash(k + 5)) / life, -r * pull * Math.sin(w) / life, life, .020 + .032 * hash(k + 6), .1, -1.5, .55 + .4 * hash(k + 7), 1.4, .5);
    }
    for (let j = 0; j < n(460); j++) {
      const k = seed * 53 + j * 1.7, w = TAU * hash(k), r = 5 + 12 * hash(k + 1), life = .44 - .12 * hash(k + 2), birth = Math.min(SLAM - .95 + .6 * hash(k + 3) ** .7, STILL - life), y = .2 + 2 * hash(k + 4) ** 2, v = (r - .5) / life;
      if (Math.hypot(to.x + r * Math.cos(w) - from.x, to.z + r * Math.sin(w) - from.z) < 3) continue;
      this.motes.emit(birth, to.x + r * Math.cos(w), y, to.z + r * Math.sin(w), -v * Math.cos(w), (1.2 - y) / life, -v * Math.sin(w), life, .022 + .03 * hash(k + 5), .01, 0, .7 + .3 * hash(k + 6), .05, 1.05);
    }
    for (let j = 0; j < n(620); j++) {
      const k = seed * 29 + j, w = TAU * hash(k), h = hash(k + 1), v = 6 + 26 * hash(k + 2) ** 1.4;
      this.sparks.emit(SLAM + .04 * hash(k + 5), to.x + .7 * Math.cos(w), .3, to.z + .7 * Math.sin(w), v * Math.cos(w), 5 + 20 * h * h, v * Math.sin(w), .4 + .6 * hash(k + 3), .028 + .05 * hash(k + 4), 2.4, 16, .76 + .24 * h, 1.2, .5);
    }
    const bearing = Math.atan2(to.z - from.z, to.x - from.x);
    this.rocks.reset(0, to, from, seed, 1.45, this.rubble, bearing, 14); this.geysers.clear();
  }

  private throwUp(x: number, z: number, at: number, n: number, force: number, seed: number) {
    for (let j = 0; j < (this.reduced ? n >> 1 : n); j++) { const k = seed * 7 + j * 1.9, w = TAU * hash(k), h = hash(k + 1), v = (2 + 9 * hash(k + 2)) * force; this.sparks.emit(at + .02 * h, x, .3, z, v * Math.cos(w), (4 + 13 * h) * force, v * Math.sin(w), .28 + .4 * hash(k + 3), .022 + .034 * hash(k + 4), 2.5, 17, .74 + .26 * h, 1, .5); }
  }
  private nick(at: THREE.Vector3) {
    this.struck.push({ x: at.x, z: at.z, at: this.clock - LEAD }); if (this.struck.length > 14) this.struck.shift();
    this.throwUp(at.x, at.z, this.clock - LEAD, 9, .7, this.clock * 31 + at.x);
  }
  private landed(i: number, at: THREE.Vector3) {
    const k = this.lands.length, h = this.host; this.lands.push({ x: at.x, z: at.z, at: this.clock - LEAD, k });
    this.scatter(at, 2.8, .7, 1.6); this.throwUp(at.x, at.z, this.clock - LEAD, 26, .95, i * 13 + 5);
    this.geysers.add(at.x, at.z, this.clock - LEAD, .36, 4.6 + 2 * hash(i), .85, hash(i + 3) * 9, .8);
    h.sound?.("fs-stake-" + [1, 2, 4][k % 3], at, { rate: .92 + .16 * k / 18, gain: .62 });
    if (k % 4 === 1) h.jolt(1);
    if (this.lands.length === this.swarm.count) this.accord = Math.max(Math.ceil((this.clock - LEAD + .42) * 60) / 60, ACCORD); // game: the blow is the sim's (content/data/forge.ts, tick 546)
  }
  /** Its turn in the round, 0…17 by bearing. */
  private place(l: { x: number; z: number }) { const w = (v: { x: number; z: number }) => (Math.atan2(v.z - this.to.z, v.x - this.to.x) + TAU) % TAU, me = w(l); return this.lands.filter(o => w(o) < me).length; }
  private scatter(at: THREE.Vector3, radius: number, power: number, shove: number) {
    const h = this.host, f = h.targets, n = f.inCircle(at.x, at.z, radius, this.hits);
    for (let j = 0; j < n; j++) { const i = this.hits[j]!, dx = f.x(i) - at.x, dz = f.z(i) - at.z, r = Math.hypot(dx, dz), k = 1 - .5 * r / radius; h.blow(i, r ? dx / r : 0, r ? dz / r : -1, power * k); h.knock(i, r ? dx / r : 0, r ? dz / r : -1, shove * k); this.audit.hits.push([Math.round(this.clock * 60), i]); }
  }

  private great(t: number, gain: number) {
    const { p, d, sword, a, b } = this, u = sword.material.uniforms, feed = 1, age = t - SLAM, last = t - this.accord;
    let L = CHARGED;
    if (t < GO + RISE + .02) {
      const c = this.clock, k = clamp((t - GO) / RISE), sw = this.gathering.swell(c), draw = ease((c - this.gathering.hush) / this.gathering.quiet), shiver = this.reduced ? 0 : .012 + .035 * ease(c / GATHER) ** 2 + .03 * draw;
      L = CHARGED * (.26 + .74 * sw); d.set(.10 + .04 * Math.sin(c * 1.7), 1, -.22).normalize();
      p.copy(this.from); p.z -= 2.2; p.y = .9 + .5 * L + .25 * Math.sin(c * 2.1) * (1 - draw) - 1.1 * draw;
      if (t < GO) { p.x += shiver * Math.sin(c * 71); p.y += shiver * Math.sin(c * 89 + 1); }
      p.addScaledVector(d, 36 * k * (.06 + .94 * k));
    } else {
      L = GREAT; const k = clamp(1 - (SLAM - t) / FALL); d.set(.05, -1, .10).normalize();
      if (age > 0 && !this.reduced) d.x += .02 * Math.exp(-age * 8) * Math.sin(age * 92);
      p.copy(this.to).addScaledVector(d, -.5 * L + L * .17 * (age < 0 ? 0 : ease(age / .05)) - 34 * (1 - k) * (1 + .5 * k));
    }
    const gone = ease((last - .70) / 1.3), call = age > .5 ? .5 + .5 * Math.sin((t - SLAM) * 5.2) : 0, swell = this.accord < Infinity ? ease((t - this.accord + .42) / .36) * fade(last, .1, .5) : 0;
    layBlade(sword, p, d, L, this.host.camera.position);
    u.uBody!.value = L; u.uLen!.value = 1.8; u.uSeed!.value = 1.3; u.uWide!.value = .5; u.uFill!.value = age >= 0 ? .35 + .65 * fade(age, .3, 1.4) + .5 * swell : 1; u.uVein!.value = 1.2 * feed; u.uHot!.value = .10 * feed + .16 * swell;
    u.uMelt!.value = age >= 0 ? Math.max(.62 * fade(age, .12, .7), .06 + .05 * call + .40 * swell) : .70;
    u.uCool!.value = age >= 0 ? .35 * ease((age - 1) / 1.2) * (1 - swell) : 0; u.uErode!.value = gone; u.uGripCool!.value = 0; u.uGlow!.value = (.6 + .4 * feed) * (1 - .5 * ease(gone * 2));
    u.uReal!.value = age >= 0 ? .9 : .75;
    sword.visible = gone < 1 && t > .02 && !(t > GO + RISE && t < SLAM - FALL);
    if (t >= GO && t < GO + RISE + .14) {
      const k = clamp((t - GO) / RISE), run = 36 * k * (.06 + .94 * k); a.copy(p).addScaledVector(d, .36 * L); b.copy(a).addScaledVector(d, -Math.min(run + 3, 20));
      this.sheath.set(a, b, 2.1, 1.15 * gain * fade(t - GO, RISE - .04, .18), .08, .2, 2); this.wake.set(b, a.copy(this.from).setY(.8), 2.4, .5 * gain * fade(t - GO, .16, .3), .25 + .5 * ease((t - GO) / .4), .5, 4, this.reduced ? 0 : 1.6);
    } else if (age > -FALL && age < .16) {
      const k = clamp(1 + age / FALL), after = Math.max(0, age); a.copy(p).addScaledVector(d, .36 * L); b.copy(a).addScaledVector(d, -28 * (.35 + .65 * k) * (1 - .3 * ease(after / .16)));
      this.sheath.set(a, b, 3.3, 1.35 * gain * fade(after, .01, .14), .06 + .7 * ease(after / .16), .16, 7); this.wake.set(b, a.addScaledVector(d, -L), 3.6, .5 * gain * fade(after, 0, .15), .2 + .7 * ease(after / .16), .5, 11, this.reduced ? 0 : 1.8);
    }
  }

  private charge(c: number, gain: number) {
    const { a, gathering, frame } = this;
    gathering.drive(this.sword, { p: this.p, d: this.d, length: this.sword.scale.y }, c, gain, this.flares, frame.lamp, this.rocks, c, this.turn, this.reduced);
    // Each swell pushes a ring of dust off the floor.
    for (let i = 0; i < 3; i++) { const e = c - gathering.hush * [.30, .58, .84][i]!; if (e > 0 && e < .42) this.fronts[i]!.set(a.copy(this.from).setY(.12), UP, { r: 1 + (4.2 + 1.7 * i) * (1 - (1 - e / .42) ** 2.6), l: 1.1 + .4 * i, bow: .7, tear: .10 + .86 * ease(e / .42), gain: (.55 + .18 * i) * gain * fade(e, .10, .32), heat: .56 + .08 * i, shell: 2.5, bend: this.reduced ? 0 : .005, seed: this.turn + i, wild: 2.3 }); }
  }

  /** Two seconds with no sword in sight: the light keeps coming, from both sides, faster and faster, then stops. */
  private away(t: number, gain: number) {
    const { a, b, flares, to } = this, k = ease((t - GO - .35) / (STILL - GO - .35)), stop = fade(t, STILL - .02, .07), left = SLAM - t;
    const throb = .72 + .28 * Math.sin(20 * k * k * k + 9 * k);
    // The place it will come from glows through the top of the frame, and leans its light on the ground.
    a.copy(to).setY(25); a.z -= 2.5;
    // Smooth light only: the filament body frays into scraps at this size.
    b.copy(to).setY(.1);
    for (let i = 0; i < 6; i++) flares.add(0, a.set(to.x, 2 + 4.4 * i, to.z - .5 * i), 6.5 - 2.6 * k + .5 * i, (.10 + .30 * k * throb) * gain * stop, 1.7);
    this.frame.lamp(1, b.copy(to).setY(1), b, 11 - 7.6 * k, (.7 + 3.6 * k * throb) * gain * (.25 + .75 * stop));
    flares.add(0, a.copy(to).setY(1), 2 + 4.2 * k, .50 * k * throb * gain * stop); flares.add(1, a, .8 + 1.9 * k, 1.1 * k * k * throb * gain * (.35 + .65 * stop), 1, this.turn + t); flares.add(2, a, 5 + 12 * k, .55 * k * k * gain * stop, .014);
    if (left < FALL) { this.frame.lamp(2, b.copy(to).setY(2), b, 9, 4 * (1 - left / FALL) * gain); flares.add(0, b.copy(this.p), 11, .5 * (1 - left / FALL) * gain); }
    // Rings of pressure close on the bearing, three times.
    for (let i = 0; i < 3; i++) { const u = clamp((t - (SLAM - 1.30 + .34 * i)) / .42); if (u > 0 && u < 1) this.fronts[i]!.set(b.copy(to).setY(.08), UP, { r: 9.5 - 8.4 * u * u, l: 1.5 * Math.sin(Math.PI * u), bow: .7, tear: .34 - .2 * u, gain: .62 * Math.sin(Math.PI * u) * gain, heat: .55 + .25 * u, shell: 2.4, bend: this.reduced ? 0 : .005, seed: this.turn + i * 2.3, wild: 2 }); }
  }

  private strike(age: number, gain: number, at: THREE.Vector3, k: number, wave: BlastWave | null) {
    const { a, b, flares, frame } = this, hot = 1 - ease((age - .03) / .17), peak = age < 2 * TICK - 1e-6 ? 1 : .22 * hot;
    if (!this.reduced && age < .17) frame.blur(a.copy(at).setY(1.2), .15 * k * fade(age, .02, .14));
    a.copy(at).setY(1.3);
    flares.add(2, a, 80 * k, (1.9 * peak + .7 * hot) * gain, .011); flares.add(3, a, 26 * k, (1.25 * peak + .45 * hot) * gain, .88, this.turn); flares.add(1, a, 7 * k, (.85 * peak + .14 * hot + .08 * fade(age, .5, .9)) * gain, .9, this.turn); flares.add(0, b.copy(at).setY(4), 18 * k, .24 * gain * fade(age, .3, 1.2));
    frame.lamp(6, a, a, 5.5, (3.6 * hot + 1.1) * gain * fade(age, .6, 1.4)); frame.lamp(7, b.copy(at).setY(5), b, 13 + 5 * ease(age / .3), (2.2 * hot + 1.1 * fade(age, .4, 1.5)) * gain);
    if (wave && age < .95) wave.set(b.copy(at), this.from, 1.5 + (21 * k - 1.5) * (1 - (1 - Math.min(1, age / .70)) ** 2.2), 4.4 * (.6 + .4 * Math.sin(Math.PI * Math.min(1, age / .7))), 2.3, .95 * gain * fade(age, .36, .56), .12 + .84 * ease((age - .07) / .62));
    if (wave) for (let i = 0; i < 3; i++) {
      const dt = age - [0, .06, .17][i]!, span = [.46, .66, .8][i]!, u = dt / span;
      if (dt < 0 || dt > span) continue;
      this.fronts[i]!.set(b.copy(at).setY(.1), UP, { r: 1.2 + ([15, 12.5, 18][i]! * k - 1.2) * (1 - (1 - u) ** 3), l: [6, 4, 2.6][i]! * fade(u, .3, .7), bow: .72, tear: ease((u - .12) / .84), gain: [1.15, .7, .5][i]! * gain * fade(u, .4, .6), heat: [.80, .64, .5][i]!, shell: 3.3, bend: this.reduced ? 0 : [.010, .007, .010][i]!, seed: this.turn + i * 1.9, wild: 2.3 + i });
    }
    if (!this.reduced && age < .9) frame.jolt(age, 20 * k * Math.exp(-age * 5.2));
  }

  private smoke(age: number, gain: number, n: number, reach: number) {
    if (age > 2.6) return;
    for (let j = 0; j < (this.reduced ? n >> 1 : n); j++) {
      const h = hash(this.turn + j * 3.1), w = j * 2.4 + this.turn, dt = age - .02 - .16 * hash(j + 5); if (dt <= 0) continue;
      const out = 1 - Math.exp(-dt * 3.4), r = 1.5 + (reach * .35 + reach * h) * out, x = this.to.x + r * Math.cos(w), z = this.to.z + r * Math.sin(w);
      if (Math.hypot(x - this.from.x, z - this.from.z) < 3) continue;
      this.cards.smoke.billboard(this.host.camera, this.a.set(x, .5 + 2.4 * hash(j + 8) * ease(dt / 1.1), z), 4 + 4 * h + 2.4 * dt, .42 * gain * ease(dt / .09) * fade(dt, .35, 1.7), 0, w + dt * .4 * (j % 2 ? 1 : -1), ash);
    }
  }

  private flock(t: number, dt: number, gain: number) {
    const { swarm, flares, a, b, to } = this, age = t - OUT, last = t - this.accord;
    if (age < 0) { swarm.hide(); this.wakes.show(false, 0); return; }
    if (!this.burst) { this.burst = true; swarm.scatter(to); this.host.sound?.("cutin-sword-swarm", to, { gain: .85 }); }
    if (t >= PLUNGE) for (let i = 0; i < swarm.count; i++) if (t >= PLUNGE + swarm.plungeDelay(i) * 1.15) swarm.plunge(i, to, i);
    const alpha = ease(age / .10) * fade(last, .45, .5);
    swarm.update(dt, to, t < PLUNGE, alpha, 3, 6.5, age > .42);
    const eye = this.host.camera.position;
    for (let i = 0; i < swarm.count; i++) {
      const s = swarm.speed(i), k = clamp(s / 14) * alpha * (swarm.planted(i) ? 0 : 1);
      this.wakes.set(i, j => swarm.past(i, j), eye, swarm.diving(i) ? 1.0 : .86, k * (age < .5 ? 2.2 : 1.6), hash(i));
      if (i % 3 === 0 && k > .1) flares.add(0, swarm.at(i), 1.5, .26 * k * gain);
      if (i < 5 && last < 0) this.frame.lamp(i + 1, a.copy(swarm.at(i * 3)).setY(.8), a, 2.2, 1.0 * k * gain);
    }
    this.wakes.show(alpha > .01, 1.1 * gain);
    for (const s of this.struck) { const e = t - s.at; if (e < .2) { a.set(s.x, .9, s.z); flares.add(1, a, 1.5, .9 * fade(e, .02, .16) * gain, 1, s.x); flares.add(2, a, 5, .7 * fade(e, .01, .1) * gain, .03); } }
    const c = this.cards, cool = fade(last, 1.1, 1.2), swell = this.accord < Infinity ? ease((t - this.accord + .42) / .36) : 0;
    for (const l of this.lands) {
      const e = t - l.at, hot = fade(e, .01, .14); a.set(l.x, .7, l.z);
      if (e < .2) { flares.add(1, a, 2.4, hot * gain, 1, l.k); flares.add(2, a, 9, .8 * hot * gain, .018); }
      this.seam[0] = .55 * ease(e / .22); this.seam[1] = .10 + .9 * fade(e, .1, .9) + 1.0 * swell * fade(last, .3, 1.1);
      c.fault.ground(b.set(l.x, .19, l.z), 5.2 + 1.4 * hash(l.k), .9 * cool, 0, l.k * 1.7, this.seam); c.scar.ground(b.setY(.036), 3.2, .7 * cool, 0, l.k, ink);
      if (swell > 0 && last < .12) flares.add(0, a.setY(1.4), 1.8 + swell, .34 * swell * gain);
    }
  }

  update(dt: number) {
    if (!this.active) return;
    const prev = this.clock, next = prev + dt, at = Math.round(next * 60) / 60, now = this.clock = Math.abs(next - at) < 1e-9 ? at : next, warp = (c: number) => c < GATHER ? GO * c / GATHER : c - LEAD, t = warp(now), was = warp(prev);
    if (t >= END) { this.clear(); return; }
    const h = this.host, gain = this.reduced ? .62 : 1, age = t - SLAM, passed = (s: number) => was < s && t >= s, { a, b, to, flares, frame } = this, c = this.cards;
    this.tone.time.value = now - LEAD; frame.pass.enabled = true; frame.still();
    for (const pool of Object.values(c)) pool.begin();
    flares.begin();
    for (const o of [this.gathering, this.sheath, this.wake, this.heart, ...this.fronts, ...this.waves, this.crown, this.jets]) o.hide();
    this.great(t, gain);
    if (t < GO) { h.anticipate(t / GO); this.charge(now, gain); }
    if (passed(GO)) { this.rocks.hold(0, 0, a.copy(to), now); h.release(to); h.jolt(1); h.sound?.("ult-release-instant", this.from, { gain: .7 }); h.sound?.("fs-launch", this.from); h.sound?.("fs-whoosh-4", this.from); }
    if (t >= GO && t < GO + .5) {
      const e = t - GO, hot = fade(e, .02, .18); h.hand(this.hand);
      flares.add(1, this.hand, 4, hot * gain, 1, this.turn); flares.add(2, this.hand, 30, 1.1 * hot * gain, .013); flares.add(3, this.hand, 10, .8 * hot * gain, 1, this.turn); frame.lamp(0, this.hand, a.copy(this.hand).setY(3), 5.5, 6 * hot * gain);
      this.fronts[0]!.set(a.copy(this.from).setY(.2), UP, { r: .8 + 8 * (1 - (1 - Math.min(1, e / .45)) ** 3), l: 2.4, bow: .7, tear: ease((e - .08) / .36), gain: 1.1 * gain * fade(e, .14, .3), heat: .72, shell: 2.6, bend: this.reduced ? 0 : .006, seed: this.turn, wild: 2.2 });
    }
    if (t >= GO + .3 && t < SLAM) this.away(t, gain);
    if (passed(SLAM - 1.25)) h.sound?.("ult-preverb-swell", to, { gain: .9, rate: 1.05 });
    if (passed(SLAM - FALL)) h.sound?.("fs-whoosh-2", to, { gain: 1, rate: .8 });
    if (passed(SLAM)) { this.scatter(to, REACH - 1, 1, 4.4); h.jolt(2); h.light(a.copy(to).setY(1.8), 19 * gain); h.sound?.("fs-stake-1", to, { gain: .9, rate: .84 }); h.sound?.("ult-climax-boom", to); h.sound?.("boss-phase-shockwave", to, { gain: .8 }); }
    if (age >= 0) {
      if (age < 2) {
        this.strike(age, gain, to, 1, this.waves[0]!); this.crown.show(b.copy(to).setY(.05), age, .34, .62 * gain); this.jets.show(b.copy(to).setY(.35), age, .8, .85 * gain);
        const hot = 1 - ease((age - .03) / .17); this.heart.set(b.copy(to).setY(-.3), a.copy(to).setY(26), 1, 2.2 + 1.5 * hot, (.55 + .42 * hot) * gain * fade(age, .6, .7), .02 + .9 * ease((age - .10) / 1.1), .06 + .4 * ease((age - .4) / 1), .6 * hot);
        this.smoke(age, gain, 54, 9);
      }
      const last = t - this.accord, cool = fade(last, 1.2, 1.3), swell = this.accord < Infinity ? ease((t - this.accord + .42) / .36) * fade(last, .3, 1.3) : 0;
      this.seam[0] = .56 * ease(age / .3); this.seam[1] = .05 + 1.4 * fade(age, .25, 1.6) + .22 * (.5 + .5 * Math.sin(age * 5.2)) * fade(last, -.4, .3) + 1.3 * swell;
      c.fault.ground(a.copy(to).setY(.205), 25, cool, 0, this.turn, this.seam); c.fault.ground(a.setY(.2), 17, .9 * cool, 0, this.turn + 2.1, this.seam); c.scar.ground(a.setY(.04), 12, .95 * cool, 0, this.turn, ink);
      if (age > .6 && last < 0) { flares.add(0, a.copy(to).setY(3), 5, .22 * gain); frame.lamp(6, a.setY(1.5), a, 5, (1.2 + 3 * swell) * gain); }
    }
    this.flock(t, dt, gain);
    // The accord: nineteen swords answer one another.
    if (this.accord < Infinity) {
      const last = t - this.accord;
      if (passed(this.accord - .40)) h.sound?.("ult-preverb-swell", to, { gain: .9, rate: 1.9 });
      if (last < 0) { const k = ease((last + .42) / .32) * fade(last, -.07, .05); a.copy(to).setY(1.5); flares.add(1, a, 1.2 + 2.6 * k, 1.1 * k * gain, 1, t); flares.add(2, a, 16 * k, .6 * k * gain, .014); }
      if (passed(this.accord)) {
        this.audit.accord = this.accord; this.scatter(to, REACH, 1, 5.2); h.jolt(2); h.light(a.copy(to).setY(2), 20 * gain); h.sound?.("ult-climax-boom", to, { rate: .92 }); h.sound?.("boss-phase-shockwave", to, { gain: .9, rate: .9 }); h.sound?.("ult-close-tail", to);
        for (const l of this.lands) { this.geysers.add(l.x, l.z, t + .03 * this.place(l), .60 + .2 * hash(l.k), 11 + 6 * hash(l.k + 2), 1.25 + .5 * hash(l.k + 5), hash(l.k) * 9, .95); this.throwUp(l.x, l.z, t + .03 * this.place(l), 20, 1.25, l.k * 3 + 40); }
        this.geysers.add(to.x, to.z, t, .5, 16, 2.4, 4.4, .9); this.geysers.add(to.x, to.z, t + .60, 1.0, 26, 3.6, 7.7, 1.25);
        for (let j = 0; j < (this.reduced ? 260 : 620); j++) { const k = this.turn * 17 + j * 1.3, w = TAU * hash(k), r = 10 * hash(k + 1) ** .6, q = hash(k + 2); this.motes.emit(t + .25 + 1.3 * hash(k + 3), to.x + r * Math.cos(w), .2 + 6 * q * q * (1 - r / 11), to.z + r * Math.sin(w), .5 * Math.cos(w * 3), 1.4 + 3 * hash(k + 4), .5 * Math.sin(w * 5), .9 + 1.1 * hash(k + 5), .024 + .045 * hash(k + 6), .5, -.4, .58 + .34 * hash(k + 7), 1.7, .22); }
      }
      if (passed(this.accord + .60)) { h.jolt(2); h.light(a.copy(to).setY(2), 16 * gain); h.sound?.("fs-stake-1", to, { gain: .9, rate: .8 }); this.scatter(to, 6, .8, 3.6); }
      if (last >= .60 && last < 1.0) { const k = fade(last, .62, .24); a.copy(to).setY(1.4); flares.add(1, a, 6, k * gain, .9, this.turn); flares.add(2, a, 60, 1.2 * k * gain, .011); flares.add(3, a, 18, .8 * k * gain, .9, this.turn); }
      if (last >= 0 && last < 2) { this.strike(last, gain, to, .8, null); this.smoke(last, gain, 40, 10); }
    }
    this.geysers.show(age >= 0, .76 * gain);
    this.rocks.update([age, -1, -1], [fade(age, 2.2, 1.2), 1, 1], this.reduced, c.smoke, h.camera); this.audit.clearance = this.rubble.minClearance;
    const end = this.accord < Infinity ? fade(t - this.accord, .5, 1.9) : 1;
    h.dim(1 - (.70 * ease(now / 1.1) + .16 * ease((t - SLAM + 1.2) / .8) * fade(age, .4, .8)) * end);
    this.sparks.mesh.visible = age >= 0; this.motes.mesh.visible = true; this.sparks.flush(); this.motes.flush(); flares.end();
    for (const pool of Object.values(c)) { pool.end(); pool.mesh.visible = pool.count > 0; }
  }
}
