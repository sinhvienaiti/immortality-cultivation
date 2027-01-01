import { backstage } from "../../backstage";
// Source: captures/tu-tien/kunpeng-water/r3-steady-src/kunpeng-sea.ts sha256 d53b2476ffd7 @24/12/2026
import { gameImages } from "../../game-assets";
/** Cá voi bay / Sky Whale (owner, 23/12/2026) · lab only, ?beast=kunpeng, ?fins=b for feathered rays. The flight is that of xa154d (kunpeng-flight), the
 * animals are drawn anew (sky-whale-form / skin / spine); the water round them is that of the two seas. Seconds from the last letter:
 * 0-2.3 a whirlpool beside the hero, three shapes circling in it · 2.3 they break the surface · to 7.0 flight at one steady speed, water
 * running off them · 7.6 the great one strikes (the small ones 0.3-0.7 s later) · a hollow crown and a wave that rolls out 14 m · flood, rain, drops of light until 14.2. */
import * as T from "three";
import type { ForgePage } from "./view";

import { ElementAir } from "./whale-element-air";
import { CLIMB, createFlights } from "./kunpeng-flight";
import { END, FALL, GONE, PLUNGE as DIVE, REACH, RELEASE as BREACH, SHIFT, SMALL_REACH } from "../../../content/data/sky-whale-clock";
import { Deep, Shallows } from "./kunpeng-deep";
import { Crown, Roller, Streams, Whirl } from "./kunpeng-tide";
import { beat, bindTone, clamp, ease, fade, framePass, hash, tone, warmUp, TAU, UP, Wakes } from "./light-skill-kit";
import { FORGE as LAB_ASSETS } from "./light-skill-kit";
import { createWhale } from "./sky-whale-spine";
import { whaleMarks } from "./sky-whale-skin";
import { buildNoise, Flares, Inflow, ShockFront, Sparks } from "./sword-guard-v17-kit";
import { Undertow } from "./water-tide-field";

// Audio is scheduled from forge-cast by audio/forge.ts. Hits and shoves belong to sim/forge.ts.
type Host = Pick<ForgePage, "caster" | "hand" | "camera" | "dim" | "mountPass" | "low"> & {
  targets: ForgePage["targets"] & {
    setElementLook(...args: unknown[]): void; shove(...args: number[]): void; launch(...args: number[]): void;
    silhouette(i: number): void; status(i: number, kind: "wet", seconds: number, colour: number): void;
    hit(...args: number[]): boolean;
  };
  act(...args: number[]): void; release(...args: number[]): void; glow(rgb: number, k: number): void;
  sound(id: string, at: T.Vector3, gain: number, rate: number, duration?: number): void;
  upload(t: T.Texture): void;
};
/** All moments and reaches come from sky-whale-clock.ts. */
const OUT = SHIFT + BREACH, HIT = SHIFT + DIVE, POOL = 6.9;
const pulseAt = (t: number) => beat(t, .5, .11) + beat(t, 1.15, .11) + 1.2 * beat(t, 1.85, .13);
const { sin, cos, PI } = Math;

export class KunpengSea {
  readonly group = new T.Group();
  /** Screen metres in front of the camera, as in xa154: 51 of them are the distance to the court. */
  private readonly sky = new T.Group();
  private readonly bentSky = new T.Group();
  private readonly pools = new T.Group();
  private readonly T = tone([[.001, .007, .04], [.0, .074, .27], [.01, .52, .67], [.46, 1.52, 1.64], [3.9, 4.9, 5]], [], [.08, .70, 1.0], { value: buildNoise() });
  private readonly frame;
  private readonly air;
  private readonly flights = createFlights(null, 1);
  private birds: { whale: ReturnType<typeof createWhale>; flight: ReturnType<typeof createFlights>[number]; glint: T.Color; halo: T.Color; ground: T.Vector3 }[] = [];
  private whirl!: Whirl;
  private crowns: Crown[] = [];
  private rollers: Roller[] = [];
  private streams!: Streams;
  /** Water drawn over the paving into the pool. */
  private channels!: Streams;
  /** The three animals; drawn into `deep` instead of the picture while they are under water. */
  private readonly school = new T.Group();
  private readonly deep = new Deep();
  private shallows!: Shallows;
  private renderer: T.WebGLRenderer | null = null;
  private readonly field;
  private readonly sparks = new Sparks(this.group);
  private readonly flares = new Flares(this.group);
  private readonly wakes = new Wakes(this.group, this.T, 2, 32);
  private readonly pull;
  private readonly fronts;
  private readonly batches: T.InstancedMesh[] = [];
  private stars!: Card; private glow!: Card; private reflect!: Card; private bead!: Card; private mist!: Card;
  private readonly hero = new T.Vector3(); private readonly hand = new T.Vector3(); private readonly pool = new T.Vector3(); private readonly strike = new T.Vector3(); private readonly centre = new T.Vector3();
  private readonly a = new T.Vector3(); private readonly b = new T.Vector3(); private readonly s = new T.Vector3(); private readonly p = new T.Vector2(); private readonly q = new T.Vector2();
  private readonly x = new T.Vector3(1, 0, 0); private readonly z = new T.Vector3(0, 0, 1); private readonly view = new T.Quaternion();
  private readonly points = Array.from({ length: 32 }, () => new T.Vector3()); private readonly point = (j: number) => this.points[j]!;
  private readonly ids = new Int32Array(128); private readonly struck = new Float32Array(128); private readonly tossed = new Uint8Array(128); private readonly skim = new Float32Array(128);
  readonly loaded;
  private preparing: Generator<undefined, void> | null = null;
  private scale = 1; private side = 1; clock = 0; private serial = 0; private seed = 0; private last = -1; private queued: number | null = null;
  ready = false; error = ""; active = false;
  readonly audit = { hits: [] as number[] };
  constructor(parent: T.Object3D, readonly host: Host, base: string, private readonly reduced: boolean) {
    const g = this.group;
    g.name = "kunpeng-sea"; g.visible = false; parent.add(g); g.add(this.pools, this.sky);
    this.frame = framePass(host.camera, this.T);
    const { pass } = this.frame;
    host.mountPass(pass); pass.scene.add(this.bentSky);
    pass.material.uniforms.uCap!.value = 5; pass.material.uniforms.uNoise = this.T.grain;
    const lamps = "c += add * max(0., 1. - peak / 1.2);"; if (!pass.material.fragmentShader.includes(lamps)) throw Error("kunpeng-sea: the pass moved");
    pass.material.fragmentShader = pass.material.fragmentShader.replace(lamps, "c += add * max(0., 1. - peak / 1.2) * clamp(texture2D(tDiffuse, vUv + w).a, .06, 1.);");
    this.air = new ElementAir(pass.material, "water", this.T.grain);
    this.field = new Undertow(this.pools, this.T, host.camera, reduced);
    this.pools.children.forEach((o, i) => { o.renderOrder = [-1, -8, -10][i] ?? o.renderOrder; });
    // Its spray and rain rings only: the court has its own water here (Shallows).
    this.pools.children[1]!.visible = this.pools.children[2]!.visible = false;
    this.fronts = [new ShockFront(g, pass.scene), new ShockFront(g, pass.scene)];
    this.pull = new Inflow(g, pass.scene);
    this.wakes.mesh.material.depthTest = true; this.wakes.mesh.renderOrder = -5; this.sparks.mesh.renderOrder = 4;
    this.loaded = this.load(base).then(() => { this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); console.error("[kunpeng-sea]", e); });
  }
  private async load(base: string) {
    const { group: g, sky, host } = this, loader = gameImages, get = async (path: string) => { const t = await loader.loadAsync(path); host.upload(t); return t; };
    const [star, light, soft, drop, wave, burst, vortex, ribbon] = await Promise.all([
      get(LAB_ASSETS + "tex/star_04.png"), get(LAB_ASSETS + "tex/star_05.png"), get(LAB_ASSETS + "tex/smoke_07.png"),
      get(LAB_ASSETS + "tex/circle_05.png"),
      get(base + "water/water-wave.atlas.png"), get(base + "water/water-big-burst.atlas.png"), get(base + "water/water-vortex-loop.atlas.png"), get(base + "water/water-ribbon-loop.atlas.png"), this.field.load(base, host.upload),
    ]);
    this.whirl = new Whirl(g, this.T, { value: vortex }, this.deep.map); this.shallows = new Shallows(this.pools, this.T, { value: vortex }, { value: ribbon }, this.deep.map);
    this.crowns = [1150, 420, 420].map(n => new Crown(g, this.T, burst, this.reduced ? n * .4 : n));
    this.rollers = [0].map(() => new Roller(g, this.T, wave));
    sky.add(this.school);
    // One drawing of stars and signs for all three. ?fins=b: feathered rays instead of sails.
    const marks = { value: whaleMarks() as T.Texture }, fins = 0; host.upload(marks.value);
    for (const flight of this.flights) {
      await backstage.turn();
      const animal = new T.Group(); this.school.add(animal);
      const whale = createWhale(animal, this.reduced, flight, this.T.grain, marks, fins, true);
      await backstage.steps(whale.baking());
      this.birds.push({ whale, flight, glint: new T.Color(.74, .95, 1).multiply(flight.tint), halo: new T.Color(.06, .33, 1).multiply(flight.tint), ground: new T.Vector3() });
    }
    this.streams = new Streams(sky, this.bentSky, this.T, 12, 28); this.channels = new Streams(g, this.frame.pass.scene, this.T, 10, 26); this.channels.mesh.renderOrder = -7;
    this.stars = this.cards(star, 700, 12); this.glow = this.cards(light, 16, 3); this.bead = this.cards(drop, 760, 4.6); this.mist = this.cards(soft, 150, 4);
    this.reflect = this.cards(light, 6, -9, true);
    bindTone(this.T, [g, this.frame.pass.scene]);
  }
  /** Instanced picture cards: flat to the camera in the sky, or lying on the floor. The instance colour carries the gain. */
  private cards(map: T.Texture, max: number, order: number, ground = false, geo: T.BufferGeometry = new T.PlaneGeometry()): Card {
    const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false });
    if (!ground && order >= 9) mat.depthTest = false;
    const mesh = new T.InstancedMesh(geo, mat, max), matrix = new T.Matrix4(), turn = new T.Quaternion(), spin = new T.Quaternion(), at = new T.Vector3(), size = new T.Vector3(), tint = new T.Color(), axis = new T.Vector3(0, 0, 1);
    const floor = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, 0, 0));
    mesh.setColorAt(0, tint); mesh.count = 0; mesh.frustumCulled = false; mesh.renderOrder = order; (ground ? this.pools : this.sky).add(mesh); this.batches.push(mesh);
    return (x, y, w, h, angle, colour, power) => {
      if (power < .003 || mesh.count >= max) return;
      turn.identity(); if (ground) turn.copy(floor); turn.multiply(spin.setFromAxisAngle(axis, angle));
      if (ground) at.set(x, .12, y); else at.set(x, y, 0);
      mesh.setMatrixAt(mesh.count, matrix.compose(at, turn, size.set(w, h, 1))); mesh.setColorAt(mesh.count++, tint.copy(colour).multiplyScalar(power));
    };
  }
  dispose() { this.deep.dispose(); this.renderer = null; }
  prepareWater(r: T.WebGLRenderer) {
    this.renderer = r;
    this.lookAt();
    this.deep.draw(r, this.school, this.host.camera);
  }
  async prewarm(r: T.WebGLRenderer, scene: T.Scene, target: T.WebGLRenderTarget) {
    await this.loaded; if (this.error) throw Error(this.error); this.renderer = r;
    this.lookAt(); const hidden: T.Object3D[] = [];
    this.group.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } }); for (const b of this.batches) b.count = 1;
    warmUp(this.group, this.frame.pass, r, scene, this.host.camera, target);
    this.deep.draw(r, this.school, this.host.camera);
    for (const o of hidden) o.visible = false; for (const b of this.batches) b.count = 0; this.group.visible = false;
  }
  clear() {
    if (this.active && this.last < HIT + .7) this.host.targets.setElementLook(null, null);
    this.sparks.clear(); this.pull.hide(); this.air.off(); for (const f of this.fronts) f.hide();
    this.active = this.group.visible = this.frame.pass.enabled = false; this.queued = null; this.clock = 0; this.last = -1;
    this.frame.still(); this.host.dim(1); this.host.glow(0xffffff, 0);
  }
  /** Where the play camera looks and from how far: the flight was drawn for 51 m. */
  private lookAt() {
    const cam = this.host.camera;
    // Freeze the film's reference plane on the cast, so camera zoom and walking cannot move the blows.
    this.centre.copy(this.hero); this.scale = 1; this.view.copy(cam.quaternion).invert();
    for (const g of [this.sky, this.bentSky]) { g.quaternion.copy(cam.quaternion); g.position.copy(this.centre).lerp(cam.position, 11 / 51); g.scale.setScalar(this.scale * 40 / 51); g.updateMatrixWorld(true); }
  }
  /** World point to the sky group's plane (its x, y). */
  private toSky(v: T.Vector3) { v.sub(this.centre).applyQuaternion(this.view).multiplyScalar(1 / this.scale); return v.multiplyScalar(51 / Math.max(.001, 51 - v.z)); }
  /** A point of the sky to the floor under it. */
  private under(p: T.Vector2, out: T.Vector3) { return out.set(this.centre.x + p.x * this.scale, .1, this.centre.z - p.y * this.scale / .82); }
  cast(seed = ++this.serial) {
    if (!this.ready) { this.queued = seed; return; }
    this.clear(); this.seed = seed; this.audit.hits.length = 0; this.struck.fill(-100); this.tossed.fill(0); this.skim.fill(-100);
    this.host.caster(this.hero); this.lookAt();
    this.side = this.flights[0]!.sideOf(seed);
    this.pool.set(this.hero.x + this.side * 7.4, .04, this.hero.z - 1.6);
    this.toSky(this.s.copy(this.pool));
    for (const f of this.flights) f.swim = null;
    for (const f of this.flights) f.from.set(this.s.x * this.side, this.s.y + 7.6);
    this.preparing = this.prepare(seed);
    this.pull.plan(10, -.08, OUT - .35, 3.6, seed, 3, .7);
    this.strike.set(this.centre.x, .1, this.centre.z - 2.1 * this.scale);
    this.active = this.group.visible = this.frame.pass.enabled = true; this.update(0);
  }
  /** New paths for this cast, worked out in short steps while the animals are still under water. */
  private *prepare(seed: number): Generator<undefined, void> {
    for (const { flight, whale } of this.birds) { flight.reset(seed); yield; yield* whale.baking(); yield; }
  }
  update(dt: number) {
    if (!this.active) return;
    this.clock += dt; const t = this.clock + 1e-6; if (t >= END) { this.clear(); return; }
    const { host, frame } = this; this.T.time.value = t; this.lookAt();
    if (this.preparing && (this.preparing.next().done || t > OUT - .3)) { while (!this.preparing.next().done) { /* a long frame skipped steps */ } this.preparing = null; }
    if (t < OUT) host.act(clamp(t / (OUT - .1)), this.strike.x, this.strike.z); host.hand(this.hand);
    frame.still();
    const grow = ease(t / 1.9), pulse = t < OUT ? pulseAt(t) : 0, age = t - HIT, dim = 1 - (.30 * ease(t / .5) + .22 * grow + .12 * ease((age + .72) / .4) * fade(age, 0, .4)) * fade(t, END - 2.3, 2.1);
    host.dim(dim); frame.pass.material.uniforms.uDim!.value = dim;
    for (const b of this.batches) b.count = 0;
    this.events(t); this.charge(t, grow, pulse);
    const flying = !this.preparing && t > OUT - .1; if (flying) this.fly(t); else this.streams.show(false);
    this.below(t, age, flying); this.dive(t, age); this.light(t, grow, pulse, age); this.react(t, age);
    for (const b of this.batches) { b.visible = b.count > 0; if (b.visible) { b.instanceMatrix.needsUpdate = true; b.instanceColor!.needsUpdate = true; } }
    this.sparks.flush(); this.last = t;
  }
  private events(t: number) {
    const { host, hero, pool, strike, seed, sparks } = this, cross = (at: number) => this.last < at && t >= at;
    if (cross(0)) { host.sound("draw", pool, 1, 1.0); host.sound("ult-preverb-swell", hero, .9, .92, 2.0); }
    for (let i = 0; i < 3; i++) if (cross([.38, 1.03, 1.72][i]!)) host.sound("suck", pool, .5 + i * .2, 1.4 - i * .1);
    if (cross(1.35)) host.sound("twin-roar-rumble", pool, .55, .62);
    if (cross(OUT)) { host.release(strike.x, strike.z); host.sound("break", pool, .92, 1.04); host.sound("spray", pool, .9, 1.15); host.sound("boss-entrance-roar", pool, .42, .58); }
    if (cross(OUT + .55)) host.sound("rush", strike, .62, .82);
    if (cross(OUT + 1.7)) host.sound("rush", strike, .55, .95);
    if (cross(OUT + 2.6)) host.sound("rush", strike, .62, .74);
    if (cross(SHIFT + CLIMB - .5)) host.sound("rush", strike, .55, .78); if (cross(SHIFT + GONE - .06)) host.sound("ult-preverb-swell", strike, .85, 1.35, .55); if (cross(HIT - .27)) host.sound("rush", strike, 1.1, 1.5);
    if (cross(HIT)) { host.sound("break", strike, 1.15, .82); host.sound("ult-climax-boom", strike, 1.12, .84); }
    if (cross(HIT + .08)) host.sound("spray", strike, 1.05, .96);
    if (cross(HIT + .5)) host.sound("rain", strike, 1, 1); if (cross(HIT + 1.0)) host.sound("sea", strike, .95, .95);
    // The shaft opens and turns, the animals call from below, the water closes over it.
    if (cross(HIT + 1.15)) host.sound("draw", strike, .62, .78); if (cross(HIT + 2.3)) { host.sound("boss-entrance-roar", strike, .24, .46); host.sound("rain", strike, .85, .94); }
    if (cross(HIT + 4.25)) { host.sound("rush", strike, .42, .66); host.sound("rain", strike, .32, 1.05); }
    for (const b of this.birds) if (b.flight.lane && cross(SHIFT + b.flight.hit)) { host.sound("break", b.ground, .62, 1.22); host.sound("spray", b.ground, .6, 1.3); }
    for (let j = Math.floor(this.last * 60) + 1; j <= t * 60; j++) {
      const at = j / 60, less = this.reduced ? .45 : 1, k0 = seed + j * 293;
      if (at < OUT - .15) for (let i = 0; i < 9 * less; i++) {
        // Off the floor round the pool and into its turn.
        const k = k0 + i * 7, a = TAU * hash(k), r = POOL * (.9 + .9 * hash(k + 1)), v = 5 + 5 * hash(k + 2), w = this.side;
        sparks.emit(at, pool.x + r * cos(a), .15 + .5 * hash(k + 3), pool.z + r * sin(a), -v * cos(a) * .8 + w * v * sin(a), 1 + 3.5 * hash(k + 4), -v * sin(a) * .8 - w * v * cos(a), .62, .022 + .05 * hash(k + 5) ** 2, .7, 3, .62 + .4 * hash(k + 6), .9, .3);
      }
      if (at >= OUT && at < OUT + .32) this.burst(at, pool, k0, (at < OUT + .06 ? 90 : 22) * less, 2.6, 13, 19);
      if (at >= HIT && at < HIT + .5) this.burst(at, strike, k0, (at < HIT + .08 ? 90 : 13) * less, 3.2, 23, 26);
      for (const b of this.birds) if (b.flight.lane) { const h = SHIFT + b.flight.hit; if (at >= h && at < h + .25) this.burst(at, b.ground, k0 + 77, (at < h + .05 ? 34 : 6) * less, 1.6, 12, 17); }
      if (at > HIT + .55 && at < END - 1.9) for (let i = 0; i < 8 * less; i++) {
        const k = k0 + i * 7, a = TAU * hash(k), r = 19 * Math.sqrt(hash(k + 2));
        sparks.emit(at, strike.x + r * cos(a), 8 + 6 * hash(k + 3), strike.z + r * sin(a), 1.8, -12 - hash(k + 1) * 6, -.5, .74, .017 + .035 * hash(k + 3), .14, 13, .7 + .4 * hash(k + 1), .1, .42);
      }
    }
  }
  private burst(at: number, o: T.Vector3, key: number, n: number, r: number, speed: number, up: number) {
    for (let i = 0; i < n; i++) {
      const k = key + i * 5, a = TAU * hash(k), u = hash(k + 1), v = .25 + .75 * hash(k + 2), x = cos(a), z = sin(a);
      this.sparks.emit(at, o.x + x * r, .3 + u, o.z + z * r, x * speed * v, 4 + up * u, z * speed * v, .8 + .9 * u, .018 + .085 * hash(k + 3) ** 3, .95, 20, .62 + .5 * hash(k + 4), .82, .137);
    }
  }
  private charge(t: number, grow: number, pulse: number) {
    const { pool, hand, hero, points, wakes, seed, side } = this, out = t - OUT, on = ease(t / .45) * fade(out, .10, .75), live = fade(t, OUT - .16, .2);
    this.whirl.show(pool, POOL * (.42 + .58 * grow) * (1 + .22 * ease(out / .4)), (.35 + 1.75 * grow + .45 * pulse) * (1 - .8 * ease(out / .5)), on, pulse, this.poolFish, side, ease(out / .8));
    if (t < OUT) this.pull.show(hand, this.x, this.z, UP, t, (.7 + .5 * grow + .5 * pulse) * live); else this.pull.hide();
    // Channels drawn over the paving into the pool, and two bands that tie his hand to it.
    if (t < OUT + .1) for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 32; j++) { const u = j / 31; points[j]!.set(hand.x + (pool.x - hand.x) * u, hand.y * (1 - u) + 1.6 * grow * u + 1.5 * sin(PI * u) + .25 * sin(u * 9 - t * 7 + i * 3), hand.z + (pool.z - hand.z) * u + (i ? -.7 : .7) * sin(PI * u) + .3 * cos(u * 8 - t * 6 + i * 2)); }
      wakes.set(i, this.point, this.host.camera.position, .30, live * (.5 * grow + .5 * pulse), hash(seed + i));
    }
    wakes.show(t < OUT + .1, 1);
    // Bodies of water drawn over the paving, faster and thicker the nearer they come, over the rim and into the turn.
    // Again in the still beat, towards the place where the great one will fall.
    const { channels } = this, still = ease((t - HIT + .72) / .2) * fade(t, HIT - .10, .10), first = t < OUT + .1, more = first || still > .01, o = first ? pool : this.strike; channels.show(more);
    if (more) for (let i = 0; i < channels.strips; i++) {
      const h = hash(seed + i * 3.1), w = (t * (.62 + .36 * h) * (first ? 1 : 1.7) + hash(i + 9)) % 1, gain = (first ? live : still) * sin(w * PI) ** .7 * (.45 + .55 * grow), wide = .45 + .65 * h;
      for (let j = 0; j < channels.steps; j++) {
        const u = j / (channels.steps - 1), m = Math.max(0, w * w * .35 + w * .65 - u * (.34 + .22 * w)), r = POOL * (1.72 - 1.02 * m), a = i * .6283 + h - side * (m * 2.6 + .8 * m * m), half = wide * (.06 + 1.15 * sin(PI * u ** .72) ** .8) * (1 + .35 * sin(j * .9 + t * 6 + i));
        channels.put(i, j, o.x + cos(a) * r, .14 + 1.5 * grow * ease((m - .60) / .22) * (first ? 1 : .35), o.z + sin(a) * r * .95, cos(a) * half, .1 * half, gain, h, sin(a) * half);
      }
    }
  }
  /** The animals, and the water that runs off them. */
  private fly(t: number) {
    const { birds, p, q, streams, scale, reduced } = this, n = reduced ? .6 : 1; let flying = false;
    birds.forEach((bird, index) => {
      const { whale, flight, glint, halo } = bird, size = flight.size, now = flight.localTime(t - SHIFT);
      whale.update(now);
      const great = !flight.lane, on = ease((now - BREACH) / .5) * fade(now, flight.end - (great ? -.02 : .12), great ? .22 : .34) * (great && now > GONE + .1 && now < FALL - .06 ? 0 : 1), wet = 1 + 1.25 * fade(now, BREACH + .35, .9), dive = great ? ease((now - FALL + .06) / .05) : ease((now - flight.end + .55) / .4);
      if (on > .002) flying = true;
      const stream = great && now > CLIMB && now < FALL ? on * fade(now, GONE - .15, .25) : on;
      const { shoulder, tip, tips, fluke, jewel } = whale, angle = Math.atan2(tip.y - shoulder.y, tip.x - shoulder.x);
      // Three streams from the tips and the tail, one off the belly: along the way each point has come, sinking as it goes.
      for (let k = 0; k < 4; k++) for (let j = 0; j < streams.steps; j++) {
        const back = j * (k === 2 ? .0165 : k === 3 ? .012 : .0145) * (1 + .3 * dive), u = j / (streams.steps - 1);
        whale.sample(k, now - back, p); whale.sample(k, now - back + .03, q); let dx = q.x - p.x, dy = q.y - p.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const half = size * (k === 2 ? .55 + 1.8 * u : .24 + 1.45 * u) * (.75 + .35 * wet) * (great ? 1 + 1.3 * dive : 1) * (1 + .3 * sin(j * .7 + t * 7 + k)), sway = size * u * .55 * sin(j * .45 - t * 6 + k * 2 + index);
        streams.put(index * 4 + k, j, p.x - dy * sway, p.y + dx * sway - size * 2.3 * u * u, 0, -dy * half, dx * half, stream * (k === 3 ? .55 : .95), hash(index * 5 + k));
      }
      if (on <= .002) return;
      this.glow(shoulder.x, shoulder.y, 27 * size, 16 * size, angle, halo, .26 * on);
      this.under(shoulder, this.a); this.reflect(this.a.x, this.a.z + 4.2 * size * scale, 22 * size * scale, 13 * size * scale, angle, halo, .95 * on);
      this.stars(jewel.x, jewel.y, 2.0 * size, 2.0 * size, .3 * sin(t * .7), ICE, (.55 + .75 * Math.max(0, sin(t * 3.9)) ** 6) * on);
      for (const wing of tips) { this.glow(wing.x, wing.y, 9 * size, 8 * size, 0, halo, .36 * on); this.stars(wing.x, wing.y, 1.9 * size, 1.9 * size, t, glint, 1.7 * on); }
      // Drops and mist shed along the way, left in the air where they came off.
      const salt = (1 + flight.lane) * 387 + this.seed;
      for (let i = 0; i < 260 * size * n; i++) {
        const j = i + salt, u = (t * (.85 + hash(j) * .8) + hash(j + 109)) % 1, slot = i % 4;
        whale.sample(slot, now - u * (slot === 2 ? .62 : .46), p); const alpha = on * sin(PI * u), x = p.x + size * (hash(j + 225) - .5) * (1.4 + 1.6 * u), y = p.y - size * (.3 + (5.5 + 3 * wet) * u * u);
        if (i < 34 && slot !== 3) { const w = (2.4 + 4.2 * u) * size; this.mist(x, y + 1.2 * u, w * 1.6, .62 * w, angle + u, MIST, .26 * alpha); }
        else if (i % 3) { const w = (.12 + .40 * hash(j + 141) ** 3) * size * (.8 + .3 * wet); this.bead(x, y, w, w * (1.2 + u * 2.2), 0, ICE, alpha * 2.5); }
        else { const w = .2 + .95 * hash(j + 90) ** 5; this.stars(x, y, w, w, i, glint, alpha * (1.7 + sin(14 * t + i))); }
      }
    });
    streams.show(flying);
  }
  /** Under water: before the leap they circle in the pool; after the dive they swim under the flooded court and sink away. */
  private below(t: number, age: number, flying: boolean) {
    const { birds, school, shallows, strike, pool, centre, scale, side, reduced } = this;
    const early = !this.preparing && t < OUT - .02, late = age > 1.9 && t < END - .5, gain = early ? ease((t - .55) / .5) * (.75 + .35 * pulseAt(t)) : late ? ease((age - 1.9) / 1.2) * fade(t, END - 2.4, 1.8) : 0;
    if (early) {
      this.toSky(this.s.copy(pool)); const { x, y } = this.s;
      birds.forEach((b, i) => {
        const r = [2.5, 3.9, 4.0][i]! / scale, start = i * 2.2, size = [.36, .30, .27][i]!, w = [1.9, 1.75, 2.05][i]! * -side;
        b.flight.swim = (q, m) => { const a = start + w * q, d = Math.sign(w); m[0] = x + r * cos(a); m[1] = y + .1 + r * .82 * sin(a); m[2] = 0; m[3] = a + d * PI / 2; m[4] = 0; m[5] = d * -.32; m[6] = m[7] = sin(q * 5 + i); m[8] = d * -.32; m[9] = sin(5.4 * q); m[10] = size; m[11] = size * 6.4; };
        b.whale.update(1.7 + (t - .5));
      });
    } else for (const b of birds) b.flight.swim = null;
    if (late) for (const b of birds) b.whale.update(1.93 + (age - 1.9) * .38 + b.flight.lane * .06);
    const mirror = flying && age < .1;
    if ((gain > .003 || mirror) && this.renderer) {
      school.visible = true;
      for (const b of birds) b.whale.mesh.material.blendSrcAlpha = T.OneFactor;
      this.deep.draw(this.renderer, school, this.host.camera);
    }
    // Only the compositor reads alpha as a floor-light mask. The canvas
    // needs coverage here, otherwise readback divides the wings by near-zero alpha.
    const coverage = this.host.low?.() ? T.OneFactor : T.ZeroFactor;
    for (const b of birds) b.whale.mesh.material.blendSrcAlpha = coverage;
    school.visible = !early && !late;
    this.poolFish = early ? gain : 0; this.seaFish = late ? gain : 0;
    birds.forEach((b, i) => { const k = shallows.birds[i]!, on = flying && age < .2 ? ease((b.flight.localTime(t - SHIFT) - BREACH - .1) / .5) * fade(b.flight.localTime(t - SHIFT), i ? b.flight.end - .1 : CLIMB, i ? .3 : .55) : 0; this.under(b.whale.shoulder, this.a); if (late) k.set(this.a.x, this.a.z, 4 * b.flight.size * scale, .5 * gain); else k.set(this.a.x, this.a.z + 4.2 * b.flight.size * scale, 6.2 * b.flight.size * scale, on); });
    const stir = age < .7 || age > 3.4 ? 0 : Math.max(0, sin((age - .7) * 6.4)) ** 3;
    shallows.show(this.b.set(centre.x, 0, centre.z + .4), pool, strike, t - OUT, age, END - t, stir, late ? gain * (reduced ? .7 : 1) : mirror ? .55 * ease((t - OUT - .35) / .5) * fade(age, -.25, .25) : 0, mirror ? .085 : 0);
  }
  private poolFish = 0; private seaFish = 0;
  private dive(t: number, age: number) {
    const { crowns, rollers, strike, pool, birds, seed, field, scale } = this, out = t - OUT;
    // One crown serves the leap and then the great dive; the two others are the small ones'.
    if (t < HIT - .3) crowns[0]!.show(pool, out, seed * .15, 2.5, 7.2, .52); else crowns[0]!.show(strike, age, seed * .15 + 3, 3.1, 14.2, 1.25);
    // Where it went down the sea turns round a shaft, holds, and closes over.
    if (age > -.75 && age < .02) { const k = ease((age + .75) / .7); this.whirl.show(strike, 3.0 + 2.6 * k, .15 + .5 * k, ease((age + .75) / .3), .2 * k, 0, 1, 0); this.whirl.u.over.value = 0; }
    if (age > .9 && age < 5.6) { const open = ease((age - .9) / 1.3), shut = ease((age - 4.1) / 1.4), stir = Math.max(0, sin((age - .9) * 2.6)); this.whirl.show(strike, 4.2 + 3.9 * open, (1.0 + .45 * stir) * open * (1 - .8 * shut), ease((age - .9) / .5) * (1 - ease((age - 5) / .6)), .25 * stir, this.seaFish, 1, shut); this.whirl.u.over.value = 1 - shut; this.whirl.u.born.value = HIT + .9; } else this.whirl.u.born.value = 0;
    for (let i = 1; i < 3; i++) {
      const b = birds[i]!, { landing } = b.flight; b.ground.set(this.centre.x + landing.x * scale, .1, this.centre.z + (landing.y - 2.1) * scale);
      crowns[i]!.show(b.ground, t - SHIFT - b.flight.hit, seed * .15 + i * 5, 1.6, 7.4, .85);
    }
    for (let i = 0; i < 1; i++) {
      const k = (t - (i ? HIT + 1.7 : HIT + .03)) / (i ? 2.1 : 1.42); if (k <= 0 || k >= 1) { rollers[i]!.show(strike, t, 1, 1, 1, 1, 0, 1, 1); continue; }
      const go = 1 - (1 - k) ** 2.1; rollers[i]!.show(strike, t, seed * .17 + i * 2.3, 2.2 + (i ? 11.5 : 12.6) * go, (i ? 1.25 : 4.8) * ease(k / .10) * (1 - .72 * ease((k - .25) / .75)), i ? 1.15 + .5 * go : .62 + .45 * go, ease(k / .06) * fade(k, .66, .34), (i ? .12 : .03) + .8 * ease((k - .5) / .5), .96);
    }
    const f = t * 60, hit = HIT * 60, stir = age < .7 || age > 3.4 ? 0 : Math.max(0, sin((age - .7) * 6.4)) ** 3;
    field.show(strike, strike, strike, f, 0, 1, 0, stir, age < 0 ? 0 : ease((age - .1) / .4) * fade(age, 2.8, 1), seed, hit, END * 60);
    if (age > 0) {
      // Drops of light sink slowly over the flooded court.
      for (let i = 0; i < 66 * (this.reduced ? .5 : 1); i++) {
        const k = i + seed * 3, bird = birds[i % 3 === 0 ? 1 + i % 2 : 0]!, u = (t - SHIFT - bird.flight.hit - .55 - 1.1 * hash(k)) / (3.6 + 2.2 * hash(k + 91)); if (u <= 0 || u >= 1) continue;
        this.toSky(this.s.copy(bird.ground.lengthSq() ? bird.ground : strike)); if (bird === birds[0]) this.toSky(this.s.copy(strike));
        const spread = (1 - Math.exp(-u * 7)) * bird.flight.size, x = this.s.x + (2 * hash(k + 1) - 1) * 17 * spread + 1.8 * sin(i + u * 7), y = this.s.y + (hash(k + 9) * 10 - 2) * spread + 6.5 * sin(PI * Math.min(1, u * 1.25)) * bird.flight.size - 7 * u, w = .85 + hash(k + 71) * 1.7, life = ease((u - .035) / .09) * fade(u, .62, .38) * fade(t, END - 1.9, 1.2);
        if (i % 3) this.bead(x, y, .30 * w * (.6 + .5 * Math.abs(cos(i + u * 9))), .30 * w, 0, bird.glint, 1.9 * life);
        this.stars(x + .3, y, w * .8, w * .8, u, ICE, life * (.7 + .6 * sin(t * 6 + i)));
      }
    }
  }
  private light(t: number, grow: number, pulse: number, age: number) {
    const { frame, flares, hand, pool, strike, fronts, seed, host, a, birds } = this, out = t - OUT, tick = t * 60;
    const flash = out < 0 ? 0 : fade(out, .015, .12), hot = age < 0 ? 0 : fade(age, .017, .075), swell = age < 0 ? 0 : fade(age, .1, .6), stand = age < 0 ? 0 : fade(age, 2.8, 1.5);
    host.glow(0x4ce0fb, (grow * .5 + pulse * .55) * fade(out, 0, .25) + flash + .3 * stand);
    a.copy(pool).setY(1.6); frame.lamp(0, a, a, 6.4, (2.2 * grow + 2 * pulse) * fade(out, .1, .6) + 7 * flash);
    const beat0 = ease((age + .72) / .68) * fade(age, -.02, .02);
    a.copy(strike).setY(2.5); frame.lamp(1, a, a, 11, 5 * beat0 + 7 * swell + 2.6 * stand + 1.1 * fade(t, END - 3.6, 3) * ease(age / .3));
    birds.forEach((b, i) => { const now = b.flight.localTime(t - SHIFT), on = ease((now - BREACH) / .5) * fade(now, i ? b.flight.end - .1 : CLIMB, i ? .3 : .55), dt = t - SHIFT - b.flight.hit; if (on > 0) { this.under(b.whale.shoulder, a).setY(2.2); frame.lamp(2 + i, a, a, 6.5 * b.flight.size, 3.6 * b.flight.size * on); } else if (i && dt > 0) { a.copy(b.ground).setY(1.8); frame.lamp(2 + i, a, a, 5, 5 * fade(dt, .05, .5) + 1.4 * fade(dt, .8, 1.6)); } });
    flares.begin();
    flares.add(0, hand, 2.4 + grow, .2 * grow * fade(out, 0, .2) + .7 * pulse + flash); flares.add(1, hand, 1.9, .6 * pulse + flash); flares.add(2, hand, 7, .35 * pulse + .8 * flash, .045);
    if (out >= 0) { a.copy(pool).setY(1.8); flares.add(4, a, 7, 1.1 * fade(out, .017, .07), .8, PI / 2); flares.add(0, a, 10, .45 * fade(out, .03, .3)); flares.add(2, a, 18, fade(out, .017, .1), .03); }
    if (beat0 > 0) { a.copy(strike).setY(.8); flares.add(1, a, 1.0 + 3.4 * beat0, .85 * beat0); flares.add(0, a, 3 + 6 * beat0, .34 * beat0); flares.add(2, a, 4 + 9 * beat0, .6 * beat0, .04); }
    if (age >= 0) { a.copy(strike).setY(2.6); flares.add(4, a, 11.5, 1.25 * hot, .85, PI / 2); flares.add(0, a, 15, .42 * fade(age, .03, .25) + .05 * stand); flares.add(2, a, 32, 1.6 * hot, .032); flares.add(3, a, 22, fade(age, .04, .13), 1, seed); }
    for (let i = 1; i < 3; i++) { const b = birds[i]!, dt = t - SHIFT - b.flight.hit; if (dt < 0 || dt > .4) continue; a.copy(b.ground).setY(1.6); flares.add(4, a, 6, .9 * fade(dt, .017, .08), .8, PI / 2); flares.add(0, a, 8, .35 * fade(dt, .03, .25)); }
    if (age > 1.1) for (let j = 0; j < 12; j++) {
      const k = hash(j * 3 + seed), run = t * (.55 + .4 * k) + k * 7, wink = sin((run % 1) * PI) ** 5 * fade(t, END - 2.8, 2), r = 2 + 12 * Math.sqrt(hash(Math.floor(run) * 7 + j)), w = hash(Math.floor(run) * 3 + j) * TAU;
      a.set(strike.x + r * cos(w), .5 + (r < 5 ? 7 * k * stand : .3), strike.z + r * sin(w)); flares.add(1, a, .4 + .5 * k, 1.4 * wink, 1, j); flares.add(2, a, 1.5 + 2 * k, .8 * wink, .05);
    }
    flares.end();
    for (let i = 0; i < 2; i++) {
      const leap = t < HIT - .2, dt = (leap ? out : age) - i * .066, u = dt / (i ? .76 : .55), front = fronts[i]!; if (u < 0 || u >= 1) { front.hide(); continue; }
      front.set(leap ? pool : strike, UP, { r: 1 + (leap ? 7.5 : i ? 13 : 14.5) * (1 - (1 - u) ** 3), l: -(i ? 3.4 : 2.0) * fade(u, .17, .78), bow: .72, tear: ease((u - .13) / .8), heat: i ? .57 : .76, gain: (i ? .55 : 1.1) * fade(u, .32, .68), shell: 2.9, bend: this.reduced ? 0 : i ? .007 : .011, seed: seed + i * 1.67, wild: 2.4, lobe: .14 });
    }
    if (!this.reduced) { frame.jolt(tick / 60, pulse * 2 + 7 * flash + 5 * fade(out, .1, .5) * (out > 0 ? 1 : 0) + 20 * swell); if (hot > 0) frame.blur(a.copy(strike), .08 * hot); else if (flash > 0) frame.blur(a.copy(pool), .035 * flash); }
    const late = fade(age, 3.6, END - HIT - 4.2), thick = age < 0 ? .30 * grow + .20 * flash : (.42 + .58 * ease(age / .3)) * (.72 + .28 * fade(age, .6, 1.6)) * late;
    this.air.set(t, thick * (this.reduced ? .5 : 1), age < 0 ? .35 * grow + .4 * pulse + .6 * flash : 1.2 * Math.exp(-age * 1.9) + .62 * late, a.copy(age < -.4 ? pool : strike).setY(2.5), host.camera, age < 0 ? 0 : 1.2 * (1 - Math.exp(-age * 2.4)), age < 0 ? 0 : fade(age, .25, 1.2) * ease((age - .10) / .22), seed);
  }
  private react(t: number, age: number) {
    const { targets } = this.host, { strike, ids, birds, a } = this; if (t < OUT || this.last > HIT + 1.7) return;
    if (this.last < HIT - .1 && t >= HIT - .1) targets.setElementLook([.001, .008, .019], null); if (this.last < HIT + .7 && t >= HIT + .7) targets.setElementLook(null, null);
    if (age < 0) {
      // The gust under a wing: foes lean away from the shadow, no blow yet.
      if (this.preparing) return;
      for (const b of birds) { if (b.flight.localTime(t - SHIFT) < BREACH + .3) continue; this.under(b.whale.shoulder, a); const n = targets.inCircle(a.x, a.z, 4.2 * b.flight.size, ids); for (let j = 0; j < n; j++) { const i = ids[j]!; if (t - this.skim[i]! < .5) continue; this.skim[i] = t; const dx = targets.x(i) - a.x, dz = targets.z(i) - a.z, r = Math.hypot(dx, dz) || 1; targets.shove(i, dx / r, dz / r, .8); } }
      return;
    }
    const n = targets.inCircle(strike.x, strike.z, REACH, ids), front = 1.5 + REACH * (1 - Math.max(0, 1 - age / .55) ** 2.6);
    for (let j = 0; j < n; j++) {
      const i = ids[j]!, dx = targets.x(i) - strike.x, dz = targets.z(i) - strike.z, r = Math.max(.01, Math.hypot(dx, dz)); if (this.tossed[i] || r > front || age > .8) continue;
      this.tossed[i] = 1; this.struck[i] = t; this.audit.hits.push(i); targets.hit(i, dx / r, dz / r, .9, 0x136683, .14); targets.status(i, "wet", 1.33, 0x167e8d);
      if (!this.reduced && targets.tier(i) < 2) { const v = 3.8 + 1.7 * hash(i + this.seed); targets.launch(i, v * dx / r, v * dz / r); } else targets.shove(i, dx / r, dz / r, 2.4);
    }
    if (age < .8) for (const i of this.audit.hits) if (t - this.struck[i]! < .22) targets.silhouette(i);
    for (let k = 1; k < 3; k++) { const b = birds[k]!, h = SHIFT + b.flight.hit; if (this.last < h && t >= h) { const m = targets.inCircle(b.ground.x, b.ground.z, SMALL_REACH, ids); for (let j = 0; j < m; j++) { const i = ids[j]!, dx = targets.x(i) - b.ground.x, dz = targets.z(i) - b.ground.z, r = Math.hypot(dx, dz) || 1; targets.shove(i, dx / r, dz / r, 1.6); } } }
  }
}
type Card = (x: number, y: number, w: number, h: number, angle: number, colour: T.Color, power: number) => void;
const ICE = new T.Color(.23, .82, 1), MIST = new T.Color(.16, .42, .62);
