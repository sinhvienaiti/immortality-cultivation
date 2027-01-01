import { blueNoise, crustSteps } from "./coiling-dragon-sea";
import { dragonSteps } from "./coiling-dragon-form";
import { backstage } from "../../backstage";

export async function dragonBodies() {
  await backstage.steps(crustSteps());
  await backstage.run(blueNoise);
  const main = await backstage.steps(dragonSteps(1));
  const kin = await backstage.steps(dragonSteps(.5));
  return { main, kin };
}
// Source: captures/tu-tien/coiling-dragon/APPROVED-five-r2/coiling-dragon.ts sha256 79b1a09e94de @24/12/2026
import { gameImages } from "../../game-assets";
/** Long Quyen Tran, lab only: ?dragon=coil&he=kim|loi|hoa|thuy|doc|tho, key 4 (Claude, 23/12/2026). A dragon of one of the elements after the flight in the owner's reference clip:
 * it breaks out of the floor beside the hero, sweeps wide over the court, comes down and winds round the herd with two small ones turning
 * against it inside, rises over the ring in one arch and dives into its middle; what is left climbs out of the hole and goes to dust.
 * Phases: docs/games/tu-tien/skills/coiling-dragon-PHASES.md. */
import * as THREE from "three";
import { DragonMesh, LONG, SKULL } from "./coiling-dragon-body";
import { Crown, Shower } from "./coiling-dragon-blast";
import { Whirl } from "./coiling-dragon-air";
import { ElementRing, ElementSwarm, type AuraPose } from "./coiling-dragon-aura";
import { ELEMENTS, type Key } from "./coiling-dragon-elements";
import { GO, TRAVEL, HIT, END, RING, BLAST, COIL, CONTACT, DIVE } from "../../../content/data/dragon-clock";
import { ElementSea } from "./coiling-dragon-sea";
import { ElementVeil } from "./coiling-dragon-veil";
import { ElementAir } from "./dragon-element-air";
import { FlightTexture, ghostFlight, greatFlight, shadowFlight, smallFlight, type Flight } from "./coiling-dragon-path";
import { beat, bindTone, type CardKey, clamp, ease, fade, framePass, groundCards, hash, retone, TAU, tone, UP, Wakes, warmUp } from "./light-skill-kit";
import type { LegionHost } from "./shadow-legion";
import { StarInst } from "./star-ult-cards";
import { BlastWave } from "./sword-array-v5-burst";
import { Bolts, buildNoise, Flares, Inflow, Jets, NOISE, ShockFront, Sparks, Spikes } from "./sword-guard-v17-kit";
import { RadialRocks } from "./sword-guard-v17-rocks";


export type DragonHost = Omit<LegionHost, "body"> & { bodies?: Awaited<ReturnType<typeof dragonBodies>>; aim(out: THREE.Vector3): void; shove(i: number, dx: number, dz: number, metres: number): void };

/** Seconds. The breath held before the burst; the burst; the flight; the blow; the end. */
const BREATH = { hush: .17, fade: .17 * .8 }, SMALL_AT = GO + .5, GHOST_AT = HIT + .62, GHOST = 4.1, BEATS = [.30, .58, .84] as const;
const SIZE = 1.12, SMALL = .385, INNER = 4.9, LEAD = 7.2, OUT = 9.4;
/** Seconds after the burst at which a surge of the element runs down the body: out of the floor, in the turns, and a great one before the dive. */
const SURGES = [[.10, 1.1], [1.55, .65], [2.75, .55], [4.0, .65], [5.15, .60], [TRAVEL - 1.45, 1.25]] as const;
const step = (a: number, b: number, x: number) => ease((x - a) / (b - a));

/** One damped spring in space, on fixed small steps: the mane, the whiskers and the tail lag behind the turn and swing past it. */
class Sway {
  readonly at = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private rest = 0;
  clear() { this.at.set(0, 0, 0); this.v.set(0, 0, 0); this.rest = 0; }
  drive(to: THREE.Vector3, dt: number) {
    this.rest = Math.min(this.rest + dt, .1); const h = 1 / 120, w = 7.5, z = .42;
    while (this.rest >= h - 1e-9) { this.rest -= h; const { at, v } = this; v.x += ((to.x - at.x) * w * w - 2 * z * w * v.x) * h; v.y += ((to.y - at.y) * w * w - 2 * z * w * v.y) * h; v.z += ((to.z - at.z) * w * w - 2 * z * w * v.z) * h; at.addScaledVector(v, h); }
  }
}

export class CoilingDragon {
  readonly group = new THREE.Group();
  /** Everything that is this dragon's own: colours, matter, how it moves. */
  private readonly e;
  private readonly tone;
  private readonly gold;
  private readonly soot;
  private readonly glowHex: number;
  private readonly veil: ElementVeil;
  /** The same silk as a few low streams in the open middle of the ring. */
  private readonly streams: ElementVeil;
  private readonly shower: Shower;
  private readonly crown: Crown;
  private readonly ring: ElementRing;
  private readonly swarm: ElementSwarm;
  private readonly orbit: ElementSwarm;
  private readonly sea: ElementSea;
  private readonly air: ElementAir;
  private readonly wrap: AuraPose = { line: 0, d: 0, scale: 1, seed: 0, from: 0, to: 0, gain: 1, dust: 0, swell: 0 };
  private readonly drape = { line: 0, d: 0, scale: 1, seed: 0, from: 0, to: 0, gain: 1, dust: 0, sway: new THREE.Vector3(), surge: -9, swell: 0, kin: false };
  private readonly path = new FlightTexture();
  private readonly dragon: DragonMesh;
  /** The small ones and the shadows of the charge: the same form with fewer strands. */
  private readonly kin: DragonMesh;
  private readonly frame: ReturnType<typeof framePass>;
  private readonly flares: Flares;
  private readonly heat: Flares;
  private readonly motes: Sparks;
  private readonly embers: Sparks;
  private readonly inflow: Inflow;
  private readonly wakes: Wakes;
  private readonly jets: Jets;
  private readonly spikes: Spikes;
  private readonly whirl: Whirl;
  private readonly bolts: Bolts;
  private readonly rings: ShockFront[];
  private readonly wave: BlastWave;
  private readonly rocks = new RadialRocks();
  private readonly sigil: StarInst;
  private readonly spiral: StarInst;
  private readonly pearl: StarInst;
  private cards: Record<CardKey, StarInst> | null = null;
  private sheets: StarInst[] = [];
  private readonly ages = [0, 0, 0];
  private readonly cools = [0, 0, 0];
  private readonly sways = [0, 1, 2, 3, 4].map(() => new Sway());
  private readonly from = new THREE.Vector3();
  /** Where it breaks out, and the middle of the ring it dives into. */
  protected get places() { return { port: this.port, middle: this.c }; }
  private readonly port = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly hub = new THREE.Vector3();
  private readonly ball = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly u = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly none = new THREE.Vector3();
  private readonly bones = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private readonly pts = [0, 1, 2].map(() => new THREE.Vector3());
  private readonly q = new THREE.Quaternion();
  private readonly look: [number, number] = [0, 0];
  private readonly pose = { line: 0, d: 0, scale: 1, seed: 0, from: 0, to: 0, gain: 1, dust: 0, jaw: 0, sway: this.none, look: this.look as readonly [number, number], hue: 0, mood: 0 };
  private readonly near = new Int32Array(256);
  private readonly struck = new Float32Array(512);
  private readonly seam = [0, 0, 0];
  private readonly rubble = { minClearance: Infinity };
  private readonly foot = new Float32Array(256 * 2);
  private laid = 0; private seed = 0; private serial = 0; private queued: number | null = null; private front = 0; private ticks = 0;
  ready = false; error: string | null = null; active = false; clock = 0;
  readonly audit = { hits: [] as number[][], triangles: 0, draws: 4, focus: [0, 0] };

  constructor(parent: THREE.Object3D, private readonly host: DragonHost, base: string, private readonly reduced: boolean, key: Key, private readonly breath: { /** Seconds held before the burst. */ readonly hush: number; /** Seconds in which the whirl goes out in it. */ readonly fade: number } = BREATH) {
    this.e = ELEMENTS[key];
    this.tone = tone(this.e.spark, this.e.spark2, this.e.floor, { value: NOISE.value ?? buildNoise() });
    this.gold = this.e.spark2.map(c => new THREE.Vector3(...c));
    this.soot = [this.e.matter[1][0] * .35 + .012, this.e.matter[1][1] * .35 + .011, this.e.matter[1][2] * .35 + .011];
    const g = this.group, T = this.tone; g.name = "coiling-dragon-skill"; g.visible = false; parent.add(g);
    this.frame = framePass(host.camera, T); host.mountPass(this.frame.pass); this.frame.pass.material.uniforms.uCap!.value = 5; const warp = this.frame.pass.scene;
    this.flares = new Flares(g); this.heat = new Flares(g); this.motes = new Sparks(g); this.embers = new Sparks(g); this.inflow = new Inflow(g, warp); this.wakes = new Wakes(g, T, 9, 20); this.jets = new Jets(g); this.spikes = new Spikes(g); this.bolts = new Bolts(g, host.camera); this.whirl = new Whirl(g, T);
    this.rings = [0, 1, 2, 3].map(() => new ShockFront(g, warp)); this.wave = new BlastWave(g, T.grain, T.time, 2.3); retone(T, null, [this.wave]); bindTone(T, [g, warp]);
    for (const m of [this.heat.mesh, this.embers.mesh]) (m.material as THREE.ShaderMaterial).uniforms.uRamp = { value: this.gold };
    // The dragons burn in their own colours, after the rest is bound.
    const E = this.e, tex = this.path.texture, m = E.matter; this.glowHex = new THREE.Color(...m[4]).multiplyScalar(1 / Math.max(...m[4])).getHex(); this.dragon = new DragonMesh(g, tex, T.grain, T.time, E, 1, 2, host.bodies?.main); this.kin = new DragonMesh(g, tex, T.grain, T.time, E, .5, 4, host.bodies?.kin);
    // What it carries with it: the volumes, the ring, the swarm, the air over the picture.
    this.veil = new ElementVeil(g, tex, T.grain, T.time, E); this.streams = new ElementVeil(g, tex, T.grain, T.time, E, true); this.shower = new Shower(g, T.time, E, reduced ? .5 : 1); this.crown = new Crown(g, T.grain, T.time, E); this.ring = new ElementRing(g, T.time, E, Math.max(1, E.mist[1])); this.swarm = new ElementSwarm(g, tex, T.time, E, reduced ? .5 : 1); this.orbit = new ElementSwarm(g, tex, T.time, E, reduced ? .5 : 1, true); this.sea = new ElementSea(g, { value: m.map(c => new THREE.Vector3(...c)) }, E.slab); this.air = new ElementAir(this.frame.pass.material, E.air, T.grain); this.audit.triangles = this.dragon.triangles + 2 * this.kin.triangles;
    this.sigil = new StarInst(g, "coil-sigil", 3, "add", [m[5][0] * .34, m[5][1] * .34, m[5][2] * .34], 2, .9); this.spiral = new StarInst(g, "coil-spiral", 3, "add", [m[4][0] * .42, m[4][1] * .42, m[4][2] * .42], 2, 1.0); this.pearl = new StarInst(g, "coil-pearl", 1, "add", [1, .95, .85], 14, 2.2);
    const loader = gameImages, art = ([[this.sigil, "presence-kit/sigil-formation.png", null], [this.spiral, "sigils/light/light-spiral.png", null], [this.pearl, "dragon/dragon-pearl-loop.atlas.png", { cols: 8, rows: 8, frames: 48, fps: 24 }]] as const).map(async ([pool, path, meta]) => { const t = await loader.loadAsync(base + path); t.colorSpace = THREE.SRGBColorSpace; host.upload?.(t); pool.attach(t, meta ?? pool.meta); });
    Promise.all([this.veil.load(base, host.upload).then(() => this.streams.share(this.veil)), groundCards(g, base, "coil", [m[3][0] * 1.2, m[3][1] * 1.2, m[3][2] * 1.2], [...m[5]], host.upload), this.rocks.prepare(g, base.replace(/vfx\/$/, "models/stress-props/"), host.upload), ...art]).then(([, cards]) => { this.cards = cards; this.sheets = [...Object.values(cards), this.sigil, this.spiral, this.pearl]; this.ready = true; if (this.queued !== null) this.cast(this.queued); }).catch(e => { this.error = String(e); });
  }

  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, scratch: THREE.WebGLRenderTarget) {
    for (const [i, f] of this.path.flights.entries()) shadowFlight(f, this.a.set(0, 0, 0), i); this.path.upload(); this.dragon.begin(); this.kin.begin(); this.pose.gain = 1; this.pose.d = 20; this.pose.to = 60; this.dragon.add(this.pose); this.kin.add(this.pose); this.dragon.end(); this.kin.end();
    Object.assign(this.wrap, { line: 0, d: 40, from: 0, to: 90, gain: 1 }); this.veil.begin(); this.veil.add(Object.assign(this.drape, { line: 0, d: 40, from: 0, to: 90, gain: 1 })); this.veil.end(); this.streams.begin(); this.streams.turn(this.hub, 1, 1, 1); this.streams.end(); this.shower.set(this.hub, 1, 1); this.crown.begin(); this.crown.ring(4, 4, .4, .3); this.crown.end(this.hub); this.swarm.set(this.wrap); this.orbit.orbit(this.hub, 8, 1, 4, 1); this.ring.court(this.hub, 8, 1, 1, 1); this.ring.mist(this.hub, 8, 1, 1, 1, 0); this.sea.plan(1); this.sea.erupt(this.hub, this.from, 1, 1); this.sea.charge(this.hub, .5, 0, 1, 1); this.sea.drag(this.hub, RIGHT, 1, 5, 1, 1, 1);
    warmUp(this.group, this.frame.pass, renderer, scene, this.host.camera, scratch); this.dragon.begin(); this.dragon.end(); this.kin.begin(); this.kin.end(); this.still(); this.swarm.set(null); this.orbit.set(null); this.ring.hide(); this.sea.begin();
  }
  /** Nothing of the silk, the shower or the crown on the field. */
  private still() { this.veil.begin(); this.veil.end(); this.streams.begin(); this.streams.end(); this.shower.hide(); this.crown.begin(); this.crown.end(this.hub); }
  /** For the measure of what covers the dragon: 0 all, 1 the dragons without anything round them, 2 the great one alone as a flat mask. */
  only: 0 | 1 | 2 = 0;
  private readonly hidden: THREE.Object3D[] = [];
  clear() {
    this.queued = null; this.active = this.group.visible = this.frame.pass.enabled = false; this.frame.still(); this.host.dim(1); this.host.glow(0xffffff, 0); this.motes.clear(); this.embers.clear(); this.rocks.clear(); this.inflow.hide(); this.whirl.hide(); this.jets.hide(); this.spikes.hide(); this.wave.hide(); this.still(); this.swarm.set(null); this.orbit.set(null); this.ring.hide(); this.sea.begin(); this.air.off(); for (const r of this.rings) r.hide(); for (const s of this.sways) s.clear(); this.clock = 0; this.front = 0; this.laid = 0; this.ticks = 0;
  }

  cast(seed = ++this.serial) {
    this.clear(); if (!this.ready) { this.queued = seed; return; }
    this.seed = seed; this.audit.hits.length = 0; this.struck.fill(-9); const h = this.host, { from, port, c } = this, HUSH = this.breath.hush, n = (k: number) => this.reduced ? k >> 1 : k; h.caster(from);
    // Lock the ring to the simulation’s chosen crowd.
    h.aim(c); this.audit.focus = [+c.x.toFixed(1), +c.z.toFixed(1)];
    port.set(from.x - 3.0, 0, from.z - .2); this.hub.copy(port).setY(2.7); this.ball.copy(this.hub);
    this.sea.plan(seed); this.lay(); // the shadows first; the long lines are laid one a frame while the charge plays
    for (let j = 0; j < n(620); j++) { const k = seed * 31 + j * 1.7, w = TAU * hash(k), r = 2.6 + 9 * hash(k + 1) ** .8, life = .5 + .5 * hash(k + 2), birth = Math.min((GO - HUSH - life) * hash(k + 3) ** .75, GO - HUSH - life), y = .1 + 1.9 * hash(k + 4); (j % 4 ? this.motes : this.embers).emit(birth, port.x + r * Math.cos(w), .1 + .4 * hash(k + 6), port.z + r * Math.sin(w), (-r * Math.cos(w) - .5 * r * Math.sin(w)) / life * .95, y / life, (-r * Math.sin(w) + .5 * r * Math.cos(w)) / life * .95, life, .020 + .030 * hash(k + 5), .01, 0, .60 + .36 * hash(k + 7), .7, .5); }
    this.inflow.plan(12, .02, GO - HUSH - .02, 7.5, seed, 4, .62); this.rocks.gather(port, seed); this.jets.plan(); this.spikes.plan(); this.active = this.group.visible = true;
    h.sound?.("ult-preverb-swell", from, { gain: .8 }); h.sound?.("fs-hum", from, { gain: .5, rate: .9 }); h.sound?.("dragon-el-charge", from); h.sound?.("twin-pearl-shimmer", from, { gain: .6 }); this.update(0);
  }
  private lay() {
    const [great, one, two, sa, sb] = this.path.flights as [Flight, Flight, Flight, Flight, Flight], { port, c } = this;
    switch (this.laid++) {
      case 0: shadowFlight(sa, port, .4); shadowFlight(sb, port, .4 + Math.PI); for (const f of [sa, sb]) f.time(d => 9 + .45 * d, .5, GO - .06); break;
      case 1: greatFlight(great, port, c, RING, 1); great.time(d => 23 - 8 * step(9, 17, d) + 3.4 * step(22, 36, d) - 3.4 * step(great.length - 30, great.length - 15, d) + 31 * step(great.length - 12.5, great.length - 1.5, d), 8, TRAVEL); break;
      case 2: smallFlight(one, c, INNER, 1.30, .3); break;
      case 3: smallFlight(two, c, INNER, 1.30, .3 + Math.PI); for (const f of [one, two]) f.time(d => 8.6 + 9 * step(f.length - 8, f.length, d), 3.6, HIT - SMALL_AT - .04); break;
      default: return;
    }
    this.path.upload();
  }

  /** One dragon for one frame: the line, the lag of its loose parts, the turn of its head. */
  private fly(line: number, d: number, v: number, dt: number, o: { scale: number; seed: number; from: number; to: number; gain: number; dust?: number; jaw: number; hue?: number; mood?: number }) {
    const f = this.path.flights[line]!, { p, w, u, s, a, b, pose, look } = this, S = o.scale, sway = this.sways[line]!;
    f.way(d, w); f.back(d - 3 * S, u); s.crossVectors(w, u); f.way(d + 5 * S, a).sub(w); look[0] = .30 * a.dot(s); look[1] = .24 * a.dot(u) + .03 * Math.sin(this.clock * 1.7 + o.seed);
    // The mane is thrown out of the turn: against the change of way, by the square of the speed.
    f.way(d - 2 * S, a); f.way(d - 5 * S, b); a.sub(b).divideScalar(3 * S).multiplyScalar(-v * v * .017 / Math.max(.4, S)); if (a.length() > 1.5) a.setLength(1.5); sway.drive(a, dt);
    pose.line = line; pose.d = d; pose.scale = S; pose.seed = o.seed; pose.from = o.from; pose.to = o.to; pose.gain = o.gain; pose.dust = o.dust ?? 0; pose.jaw = o.jaw; pose.hue = o.hue ?? 0; pose.mood = o.mood ?? 0; pose.sway = sway.at; (line === 0 || line === 4 ? this.dragon : this.kin).add(pose);
    const x = this.wrap; x.line = line; x.d = d; x.scale = S; x.seed = o.seed % 1; x.from = o.from; x.to = o.to; x.gain = o.gain * (line === 0 ? 1 : line === 4 ? .7 : .85); x.dust = o.dust ?? 0; x.swell = 0; const y = this.drape; y.surge = -9;
    if (line < 3) { const e = this.clock - GO; for (const [at, power] of SURGES) if (e > at) { const k = e - at; y.surge = 4 + k * 23; x.swell = power * ease(k / .12) * fade(k, 1.0, .6); } }
    y.line = line; y.d = d; y.scale = S; y.seed = o.seed % 1; y.from = o.from; y.to = o.to; y.gain = x.gain * (o.hue ? .8 : 1); y.dust = x.dust; y.sway.copy(sway.at); y.swell = x.swell; y.kin = line !== 0 && line !== 4; this.veil.add(y); if (line === 0) this.swarm.set(x); return p;
  }
  /** A place on the skull of the great one (across, up, metres behind the nose), bent and turned as the shader does it. Call it after fly(0). */
  private onHead(D: number, x: number, y: number, z: number, out: THREE.Vector3, hard = .85) {
    const f = this.path.flights[0]!, [n0, n1, n2, n3] = this.bones as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], neck = D - SKULL * SIZE, d = D - z * SIZE, bent = neck + .35 * Math.max(0, d - neck), arm = SKULL + .5 - z;
    f.way(neck, n0); f.way(bent, n1); f.back(bent, n2); n0.add(n1).normalize(); f.point(neck, n3).addScaledVector(n0, d - neck); f.point(d, out).lerp(n3, hard);
    f.way(d, n0).lerp(n1, hard).normalize(); f.back(d, n3).lerp(n2, hard); n3.addScaledVector(n0, -n3.dot(n0)).normalize(); n1.crossVectors(n0, n3); return out.addScaledVector(n1, (x + this.look[0] * arm) * SIZE).addScaledVector(n3, (y + this.look[1] * arm) * SIZE);
  }
  /** Light under a stretch of a body. */
  private under(i: number, f: Flight, d: number, long: number, width: number, power: number) { f.point(d, this.a); f.point(d - long, this.b); const y = Math.min(this.a.y, this.b.y); if (y < -1.5) return; this.a.y = Math.max(.5, this.a.y * .8); this.b.y = Math.max(.5, this.b.y * .8); this.frame.lamp(i, this.a, this.b, width, power); }

  update(dt: number) {
    for (const m of this.hidden) m.visible = true; this.hidden.length = 0; if (!this.active) return;
    const was = this.clock, next = was + dt, r60 = Math.round(next * 60) / 60, t = this.clock = Math.abs(next - r60) < 1e-9 ? r60 : next, passed = (s: number) => was < s && t >= s; if (t >= END) { this.clear(); return; }
    if (dt > 0 && this.laid < 4) this.lay(); this.ticks++;
    const { from, port, c, hub, ball, a, b, p, w, u, s, pts, flares, heat, frame, host: h, seed } = this, gain = this.reduced ? .7 : 1, eye = h.camera.position, f = h.targets, cards = this.cards!, great = this.path.flights[0]!, age = t - HIT, e = t - GO, HUSH = this.breath.hush;
    this.tone.time.value = t; frame.pass.enabled = true; frame.still(); flares.begin(); heat.begin(); this.dragon.begin(); this.kin.begin(); this.veil.begin(); this.streams.begin(); this.crown.begin(); this.shower.hide(); this.swarm.set(null); this.orbit.set(null); this.ring.hide(); this.sea.begin(); for (const k of this.sheets) k.begin(); for (const r of this.rings) r.hide(); this.bolts.begin();
    const g = clamp(t / GO), swell = BEATS.reduce((v, x) => v + beat(t, x * GO, .085), 0), live = fade(t, GO - HUSH, this.breath.fade); h.caster(from);

    // ── Charge: the pearl lights by his hand, breath runs in, two shadows of dragons circle in it. ──
    if (t < GO) {
      this.sea.charge(port, t * .86, swell, seed, .92 * ease(t / .35) * live * gain);
      h.act("k5", g); const k = 1 - .55 * ease((t - GO + HUSH) / HUSH);
      for (let i = 3; i < 5; i++) { const l = this.path.flights[i]!; this.fly(i, l.at(t), l.speed(t), dt, { scale: .27, seed: i * 1.9, from: .4, to: l.length, gain: (.30 + .30 * g) * ease(t / .3) * live * gain, jaw: .15, hue: i - 3 }); }
      this.inflow.show(hub, RIGHT, a.set(0, .35, -1).normalize(), b.set(0, 1, .35).normalize(), t, 1.1 * live * gain);
      flares.add(0, hub, 2.6 + 3.6 * g + 1.6 * swell, (.26 + .34 * g + .2 * swell) * k * gain); heat.add(1, hub, .55 + .75 * g + .5 * swell, (.35 + .55 * g + .5 * swell) * k * gain, 1, t); if (swell > .02) flares.add(2, hub, 9 * swell, .55 * swell * gain, .02);
      frame.lamp(6, a.copy(hub).setY(1.2), a, 3.2 + 3.2 * g + swell, (2.2 + 5 * g + 3.5 * swell) * k * gain);
      this.rocks.hold(clamp((t - .3) / 1.2), ease((t - GO + HUSH + .06) / .16), hub, t);
      for (const x of BEATS) { const v = (t - x * GO) / .34; if (v > -.4 && v < 1) this.rings[1]!.set(b.copy(port).setY(.06), UP, { r: 5.4 - 4.2 * ease((v + .4) / 1.4), l: .7, bow: .7, tear: .3, gain: .6 * Math.sin(Math.PI * (v + .4) / 1.4) * gain, heat: .5, shell: 2.4, bend: 0, seed: seed + x, wild: 2.6 }); if (passed(x * GO)) { h.sound?.("fs-whoosh-1", from, { gain: .25 + .3 * x, rate: 1 + .3 * x }); h.sound?.("twin-glint-shimmer", from, { gain: .16 + .22 * x, rate: 1 + .3 * x }); } }
      if (!this.reduced && g > .25) { const tick = Math.floor(t * 60 + .01); for (let j = 0; j < 4; j++) { const id = Math.floor(tick / 4) + j * 17; if (hash(id) > .75) continue; const q = TAU * hash(id + 3), r = 1.2 + 1.7 * hash(id + 5); a.set(hub.x + Math.cos(q) * r, .1, hub.z + Math.sin(q) * r); this.bolts.arc(hub, a, b.set(Math.sin(q), .4, -Math.cos(q)).normalize(), .4, .34, .055, (.35 + .4 * g) * live * gain, .9, id, tick, 1); } }
    }
    // Bands of breath that wind along the floor into the place it bursts from, then out of it.
    const wound = t < GO ? ease(t / .3) * live : 0; if (t < GO + .05) for (let i = 0; i < 9; i++) this.wakes.set(i, j => { const v = j / 19, q = i * TAU / 9 + t * (2.6 + 3.4 * g) - v * 2.3, r = (6.6 - 4.6 * g) * (.35 + .95 * v) * (.8 + .4 * hash(i)) + .3; return pts[j % 3]!.set(port.x + r * Math.cos(q), .14 + 2.3 * g * (1 - v) * (.4 + .6 * hash(i + 4)), port.z + r * Math.sin(q) * .9); }, eye, .30 + .16 * hash(i + 7), (.55 + .4 * swell) * wound * gain, i * 1.7); this.wakes.show(wound > .01, 1);

    this.weather(t, e, age, gain);

    // ── The seal: small under the burst; the great one under the herd grows brighter with every lap. ──
    const seal = ease(t / .7) * fade(t, GO + .5, 1.0); if (seal > .01) { a.copy(port).setY(.08); this.sigil.ground(a, 6.8 * (.7 + .3 * ease(t / .8)), (.34 + .3 * swell + .5 * beat(t, GO, .1)) * seal * gain, 0, t * .35); this.spiral.ground(a.setY(.10), 5.4 + 1.2 * g, .5 * seal * gain, 0, -t * .9); }
    const laps = clamp((e - 1.0) / (TRAVEL - 1.6)), under = age < 0 ? ease((e - 1.0) / 1.4) * (.45 + .50 * laps) : 1.0 * fade(age, .4, 3.0); if (e > 1 && under > .01) { const wide = 17.5 * (.82 + .18 * ease((e - 1) / 1.6)); a.copy(c).setY(.09); this.sigil.ground(a, wide, under * .26 * gain, 0, -t * .22); this.spiral.ground(a.setY(.11), wide * .74, under * .22 * gain, 0, t * (.45 + .5 * laps)); }

    // ── Burst out of the floor. ──
    if (passed(GO)) {
      h.release("k5"); h.jolt(1); h.light(a.copy(port).setY(2), 12); this.rocks.hold(0, 0, hub, t); this.rocks.reset(0, port, from, seed + 5, .95, this.rubble, 2.4, 9);
      h.sound?.("twin-dragon-roar-a", from, { gain: 1 }); h.sound?.("fs-launch", from, { gain: .8, rate: .85 }); h.sound?.("twin-deep-boom", from, { gain: .55 }); h.sound?.("twin-roar-rumble", from, { gain: .8 });
      for (let j = 0; j < (this.reduced ? 160 : 420); j++) { const k = seed * 17 + j * 1.3, q = TAU * hash(k), v = 3 + 13 * hash(k + 1) ** 1.5; (j % 3 ? this.motes : this.embers).emit(t, port.x + .7 * Math.cos(q), .2, port.z + .7 * Math.sin(q), v * Math.cos(q) * .8, 3 + 15 * hash(k + 2) ** 1.6, v * Math.sin(q) * .8, .5 + 1.0 * hash(k + 3), .024 + .045 * hash(k + 4), 2.2, 7, .62 + .36 * hash(k + 5), 1.2, .7); }
      this.jets.plan(); for (let j = 0; j < 9; j++) { const q = j * TAU / 9 + .4 * hash(j + seed); this.jets.add(b.set(Math.cos(q), 0, Math.sin(q)), 3.4 + 2.2 * hash(j * 3), 2.8 + 2.4 * hash(j + 9), 1.0 + .6 * hash(j + 3), .012 * j, hash(j * 5 + seed)); }
    }
    if (e >= 0 && e < 1.4) {
      const hot = fade(e, .02, .16), v = clamp(e / .62); a.copy(port).setY(1.0); flares.add(2, a, 26, 1.0 * hot * gain, .014); heat.add(1, a, 2.4, .45 * hot * gain, 1, seed); flares.add(0, a, 8, .22 * fade(e, .04, .4) * gain); frame.lamp(6, a, a, 6, (7 * hot + 3 * fade(e, .1, 1.1)) * gain); this.jets.show(b.copy(port).setY(.15), e, .42, .40 * gain);
      this.rings[0]!.set(b.copy(port).setY(.06), UP, { r: .8 + 7.4 * (1 - (1 - v) ** 2.6), l: 1.7, bow: .8, tear: ease((e - .06) / .52), gain: .95 * gain * fade(e, .12, .45), heat: .62, shell: 2.6, bend: this.reduced ? 0 : .006, seed: seed + 9, wild: 2.8 });
      if (!this.reduced && e < .4) frame.jolt(e, 11 * Math.exp(-e * 8));
      for (let i = 0; i < 6; i++) { const d = e - .04 - .03 * i; if (d > 0) { const q = i * 1.05 + seed; cards.smoke.billboard(h.camera, b.set(port.x + Math.cos(q) * (1 + 2.4 * d), .8 + 1.2 * d, port.z + Math.sin(q) * (1 + 1.8 * d)), 2.4 + 3 * d, .26 * gain * ease(d / .1) * fade(d, .2, .9), 0, q + d * .4, this.soot); } }
    }
    if (e >= 0) { const cool = fade(e, 2.6, 2.4); if (cool > .01) { this.q.setFromAxisAngle(UP, .7).multiply(flat); this.seam[0] = .56 * ease(e / .14); this.seam[1] = .1 + 1.0 * fade(e, .1, 1.6); cards.fault.plane(a.copy(port).setY(.2), this.q, 6.4, cool, 0, this.seam); cards.scar.plane(a.setY(.05), this.q, 5.2, .55 * cool, 0, this.soot); } }

    // ── Flight. ──
    const D = great.at(e), v = e > 0 ? great.speed(e) : 0, tailIn = D - LONG * SIZE < great.length, crest = beat(t, HIT - .62, .16);
    if (e >= 0 && tailIn) {
      // Calm majesty in flight, the mouth all but closed; fury when it breaks out and when it comes down.
      const birth = step(.04, .16, e) * fade(e, .62, .55), dive = step(HIT - 1.25, HIT - .75, t), mood = Math.max(birth, dive), jaw = .055 + .025 * Math.sin(t * 2.1) + .46 * birth + dive * (.56 + .035 * Math.sin(t * 31));
      this.fly(0, D, v, dt, { scale: SIZE, seed: seed + 1.3, from: OUT, to: great.length - .1, gain, jaw, mood });
      // Breath from the nostrils: it streams out in slow beats, hard and long in a rage. And light gathers deep in the open throat.
      const puff = clamp(.5 + .8 * Math.sin(t * 3.6)) * (1 - mood) * .55 + mood; for (let i = 0; i < 2; i++) { const m = i ? 1 : -1; this.wakes.set(i, j => { const x = j / 19, k = x * x * .5 + x * .5; return this.onHead(D, m * (.56 + 1.75 * k + .14 * x * Math.sin(x * 9 - t * 8 + i)), .46 + 1.05 * k + .14 * x * Math.sin(x * 7 - t * 6), .42 + (4.4 + 2.6 * mood) * k, pts[j % 3]!); }, eye, .17 + .24 * mood, .55 * puff * gain * ease((D - OUT) / 5), i * 2.7 + seed); } for (let i = 2; i < 9; i++) this.wakes.set(i, () => pts[0]!.copy(port), eye, 0, 0, 0); this.wakes.show(D < great.length, 1);
      if (mood > .02 && D < great.length) { this.onHead(D, 0, -.45, 3.9, p); heat.add(0, p, 2.0, .30 * mood * gain); heat.add(1, p, .55, .34 * mood * gain, 1, t); }
      // In a rage the throat throws out its element.
      if (mood > .12 && D < great.length - 1) { this.onHead(D, 0, -.30, 3.0, a); this.onHead(D, 0, -.62, .2, b); w.subVectors(a, b).normalize(); const long = (1.4 + 3.4 * birth + 2.9 * dive) * mood; this.sea.drag(this.onHead(D, 0, -.50, 1.2, p).addScaledVector(w, -.42 * long), w, SIZE * (.34 + .30 * mood + .26 * dive), long, t, seed, .9 * ease((mood - .12) / .3) * gain); }
      const power = this.e.lamp * gain * (1 - .5 * crest); this.under(0, great, D - 1, 9, 4.6, 5.0 * power); this.under(1, great, D - 12, 11, 3.8, 3.4 * power); this.under(2, great, D - 26, 10, 3.2, 2.4 * power);
      // The points of the antlers catch the light, one after the other.
      for (let j = 0; j < 4; j++) { const k = (t * .62 + j * .25) % 1, q = Math.sin(Math.PI * clamp(k / .42)) ** 3, [x, y, z] = TINES[j]!; if (q < .02 || D - z * SIZE < OUT) continue; this.onHead(D, x, y, z, p, 1); heat.add(2, p, 1.7 * q, .75 * q * gain, .045); heat.add(3, p, 1.05 * q, .75 * q * gain, 1, j); }
      // Glow at the head; stars that run on scales and horns; dust of light that falls off the body.
      great.point(D - 3.2, p); if (p.y > 0) flares.add(0, p, 5.6, .15 * gain);
      for (let j = 0; j < 5; j++) { const id = Math.floor(t * 3.1 + j * .37) * 5 + j, k = (t * 3.1 + j * .37) % 1, d = D - (3 + 33 * hash(id * 1.7)) * SIZE; if (d < OUT || d > great.length) continue; great.point(d, p); great.back(d, u); p.addScaledVector(u, 1.1 * SIZE); const q = Math.sin(Math.PI * k) ** 3; heat.add(2, p, 1.5 * q, .85 * q * gain, .05); heat.add(3, p, 1.0 * q, .7 * q * gain, 1, id); }
      if (dt > 0) for (let j = 0; j < (this.reduced ? 3 : 8); j++) { const k = seed + this.ticks * 7.3 + j * 1.9, d = D - (2 + 41 * hash(k) ** 1.2) * SIZE; if (d < OUT || d > great.length || D - d < 2) continue; great.point(d, p); great.way(d, w); great.back(d, u); s.crossVectors(w, u); const q = TAU * hash(k + 1), r = 1.15 * SIZE; p.addScaledVector(u, r * Math.cos(q)).addScaledVector(s, r * Math.sin(q)); if (p.y < .2) continue; const back = -2.4 * hash(k + 2); (j % 3 === 0 ? this.embers : this.motes).emit(t, p.x, p.y, p.z, w.x * back + (hash(k + 3) - .5) * 2, .6 * hash(k + 4), w.z * back + (hash(k + 5) - .5) * 2, .9 + 1.1 * hash(k + 6), .022 + .040 * hash(k + 7) ** 2, 1.0, .9, .58 + .38 * hash(k + 8), 1.1, .4); }
    }
    for (let i = 1; i < 3; i++) { const l = this.path.flights[i]!, k = t - SMALL_AT; if (k < 0 || this.laid < 4) continue; const d = l.at(k); if (d - LONG * SMALL > l.length) continue; this.fly(i, d, l.speed(k), dt, { scale: SMALL, seed: seed + i * 2.7, from: 5.2, to: l.length - .1, gain: .92 * gain, jaw: .12 + .07 * Math.sin(t * 2 + i) + .4 * step(HIT - 1.1, HIT - .5, t), hue: 1, mood: .15 + .85 * step(HIT - 1.1, HIT - .5, t) }); this.under(2 + i, l, d - .5, 6, 2.2, 1.9 * gain * this.e.lamp); if (passed(SMALL_AT)) { l.point(5.4, p); h.sound?.("fs-whoosh-2", p, { gain: .5, rate: 1.1 }); } if (k < .5) { l.point(5.3, p); flares.add(0, p.setY(.4), 3, .4 * fade(k, .1, .4) * gain); this.rings[1 + i]!.set(p.setY(.06), UP, { r: .4 + 2.6 * ease(k / .45), l: .8, bow: .7, tear: ease(k / .5), gain: .7 * gain * fade(k, .1, .4), heat: .55, shell: 2.4, bend: 0, seed: i, wild: 2.6 }); } }
    // The pearl it hunts, always a head's length in front.
    if (t < HIT) { if (t < GO) ball.copy(hub); else { great.point(D + LEAD, p); ball.lerpVectors(hub, p, ease(e / .35)); } if (ball.y > .1) { const k = t < GO ? ease(t / .5) : 1; this.pearl.billboard(h.camera, ball, (1.5 + .9 * g + .3 * swell) * k, .95 * gain, Math.floor(t * 24) % 48); heat.add(0, ball, 2.4, .34 * k * gain); if (t >= GO) { heat.add(1, ball, .55, .5 * gain, 1, t); frame.lamp(7, a.copy(ball).setY(Math.max(.6, ball.y * .8)), a, 2.6, 2.0 * gain); if (dt > 0 && !this.reduced) for (let j = 0; j < 2; j++) { const k2 = seed + this.ticks * 3.7 + j; this.embers.emit(t, ball.x, ball.y, ball.z, (hash(k2) - .5) * 2, (hash(k2 + 1) - .5) * 2, (hash(k2 + 2) - .5) * 2, .5 + .4 * hash(k2 + 3), .022 + .02 * hash(k2 + 4), 1.5, 1.2, .8, .6, .3); } } } }
    if (passed(GO + .04)) h.sound?.("dragon-el-surge", from); if (passed(GO + 1.5)) { h.sound?.("dragon-el-whirl", c); h.sound?.("dragon-el-surge-2", c, { gain: .6 }); } if (passed(GO + 3.95)) h.sound?.("dragon-el-surge", c, { gain: .6, rate: .92 }); if (passed(HIT - 1.4)) h.sound?.("dragon-el-surge-2", c, { gain: 1.1, rate: 1.06 });
    if (passed(GO + .9)) h.sound?.("fs-flyby-3", from, { gain: .7, rate: .8 }); if (passed(GO + 2.9)) h.sound?.("fs-flyby-2", c, { gain: .75, rate: .8 }); if (passed(GO + 3.4)) h.sound?.("twin-roar-rumble", c, { gain: .9 }); if (passed(GO + 5.3)) h.sound?.("fs-flyby-4", c, { gain: .75, rate: .82 });
    if (passed(HIT - 1.35)) { h.sound?.("twin-dragon-roar-c", c, { gain: 1 }); h.sound?.("ult-preverb-swell", c, { gain: .8, rate: 1.35 }); } if (passed(HIT - .34)) h.sound?.("fs-whoosh-4", c, { gain: 1, rate: .9 });
    if (e > 5.2 && age < 0) h.act("k5", clamp((e - 5.2) / 1.6));

    // ── What the flight does to the herd: the head strikes, the ring drags them round and in. ──
    if (e > 0 && age < 0 && dt > 0) {
      great.point(D - 2, p); if (p.y < 4.6) { great.way(D, w); const n = f.inCircle(p.x, p.z, 2.5, this.near); for (let j = 0; j < n; j++) { const i = this.near[j]!; if (!f.alive(i) || t - this.struck[i]! < CONTACT) continue; this.struck[i] = t; h.blow(i, w.x, w.z, .42); this.audit.hits.push([i, +t.toFixed(3)]); this.heat.add(1, a.set(f.x(i), f.midY(i), f.z(i)), 1.2, .6 * gain, 1, i); for (let q = 0; q < 8; q++) { const k = i * 7 + q + t; this.motes.emit(t, f.x(i), f.midY(i), f.z(i), w.x * 7 + (hash(k) - .5) * 9, 2 + 5 * hash(k + 1), w.z * 7 + (hash(k + 2) - .5) * 9, .35 + .3 * hash(k + 3), .03, 2.5, 7, .85, 1, .8); } } }
      const pull = ease((e - COIL) / .8) * (t < HIT - DIVE ? 1 : 0); if (pull > 0 && this.ticks % 8 === 0) { const n = f.inCircle(c.x, c.z, RING + 1.8, this.near); for (let j = 0; j < n; j++) { const i = this.near[j]!, x = f.x(i) - c.x, z = f.z(i) - c.z, r = Math.hypot(x, z); if (r < 1.6) continue; const q = r > 4 ? .5 : .15; let dx = -z / r - x / r * q, dz = x / r - z / r * q; const l = Math.hypot(dx, dz); dx /= l; dz /= l; h.shove(i, dx, dz, .42 * pull); } }
    }
    if (passed(HIT)) this.strike(t);
    if (age >= 0) this.after(age, dt, gain);

    h.glow(this.glowHex, t < GO ? .2 + .45 * ease(g) + .5 * swell : age < 0 ? .25 * fade(e, .1, .8) + .5 * ease((e - 5.4) / 1.4) : .8 * fade(age, .05, .7));
    const lamps = 1 - .74 * ease(t / .5) * fade(t, HIT + 3.5, 1.9) - .12 * crest; h.dim(lamps); frame.pass.material.uniforms.uDim!.value = Math.max(.3, lamps);
    for (const k of this.sheets) k.end(); this.bolts.end(); this.dragon.end(); this.kin.end(); this.veil.end(); this.streams.end(); this.crown.end(this.a.copy(c).setY(.05)); this.motes.flush(); this.embers.flush(); flares.end(); heat.end();
    this.ages[0] = e; this.ages[1] = age; this.ages[2] = age - .03; this.cools[0] = fade(e, 2.4, 1.2); this.cools[1] = this.cools[2] = fade(age, 3.4, 1.4); this.rocks.update(this.ages, this.cools, this.reduced, cards.smoke, h.camera);
    this.dragon.mesh.material.uniforms.uMask!.value = this.only === 2 ? 1 : 0; if (this.only) for (const m of this.group.children) if (m.visible && m !== this.dragon.mesh && (this.only === 2 || m !== this.kin.mesh)) { m.visible = false; this.hidden.push(m); }
  }

  /** Thunder: thick bundles that leap from coil to coil, from the body to the court and out of the cloud in the ring; each with one mass of light. */
  private storm(t: number, e: number, gain: number) {
    const rate = this.e.bolts; if (!rate || e < .35) return; const great = this.path.flights[0]!, D = great.at(e), { a, b, w, u, p, c, seed } = this, slots = this.reduced ? 2 : 6, frame = Math.floor(t * 60 + .01);
    for (let j = 0; j < slots; j++) {
      const span = slots / rate * (1.1 + .7 * hash(j * 3.1)), x = t / span + hash(j * 7.7), id = Math.floor(x) * 13 + j * 101 + seed, k = (x - Math.floor(x)) * span, live = k < .24 ? (k < .034 ? 1 : fade(k, .10, .14)) * (.72 + .28 * hash(frame + j)) : 0; if (live <= .02) continue;
      const kind = hash(id * 1.3), d = D - (4 + 28 * hash(id * 2.1)) * SIZE; great.point(d, a); great.back(d, u); a.addScaledVector(u, .9 * SIZE);
      if (kind < .45) { const q = d + (hash(id) > .5 ? 1 : -1) * (7 + 8 * hash(id * 3.3)) * SIZE; if (q > D - 3 || q < D - 34 * SIZE) continue; great.point(q, b); great.back(q, p); b.addScaledVector(p, .9 * SIZE); w.addVectors(u, p).add(UP).normalize(); }
      else if (kind < .75) { b.set(a.x + (hash(id * 4.1) - .5) * 7, .08, a.z + (hash(id * 5.3) - .5) * 7); w.set(hash(id * 6.1) - .5, .2, hash(id * 7.1) - .5).normalize(); }
      else { const q = TAU * hash(id * 8.3), r = 6.2 * Math.sqrt(hash(id * 9.1)); b.set(c.x + r * Math.cos(q), .08, c.z + r * Math.sin(q)); a.set(b.x + 2.2 * (hash(id * 2.7) - .5), 6.2, b.z - 1.2); w.set(Math.cos(q), 0, Math.sin(q)); }
      if (a.y < .5 || great.length < d) continue; const far = a.distanceTo(b);
      for (let m = 0; m < 3; m++) this.bolts.arc(a, b, w, far * (.10 + .07 * m) * (m === 1 ? -.4 : 1), .34 + .05 * far, (m ? .13 : .24) * (.8 + .03 * far), live * (m ? .75 : 1.15) * gain, m ? .92 : 1, id + m * 17, frame, m ? 1 : 2);
      this.flares.add(0, p.lerpVectors(a, b, .5), 3.2 + .35 * far, .16 * live * gain); this.heat.add(1, b, 1.5, .75 * live * gain, 1, id); if (b.y < .2) { this.flares.add(0, p.copy(b).setY(.4), 4.6, .34 * live * gain); if (k < .02) for (let q = 0; q < 14; q++) { const z = id * 3.1 + q, s = TAU * hash(z), v = 3 + 6 * hash(z + 1); this.motes.emit(t, b.x, .15, b.z, v * Math.cos(s), 2 + 6 * hash(z + 2), v * Math.sin(s), .3 + .3 * hash(z + 3), .026, 2, 9, .9, 1.2, .8); } }
    }
  }

  /** What the element does to the place: the air inside the ring, the court under it, the air over the whole picture. */
  private weather(t: number, e: number, age: number, gain: number) {
    const { c, port, path, ring, a, air, host: h, seed, e: E } = this, laps = clamp((e - .7) / (TRAVEL - 1.2)), rush = beat(e, TRAVEL - .75, .5);
    if (e > .7 && age < 1.2) {
      // The middle stays open: a few low streams turn in it, sparks rise, the court answers under the body.
      const power = .30 + .55 * laps + .30 * rush, on = ease((e - .9) / 1.2) * fade(age, .02, .3); a.copy(c).setY(.02); ring.court(a, 8.5, power, .85 * ease((e - .8) / 1.6) * fade(age, .25, .8), seed); this.streams.turn(a, 1, (.55 + .45 * laps + .4 * rush) * on * gain, 1 + laps);
      this.orbit.orbit(a, 7.2, (.35 + .65 * laps + .3 * rush) * on, 2.6 + 2.2 * laps + 1.4 * rush, gain);
      const lights = ring.lights(), great = path.flights[0]!, D = great.at(e); for (let i = 0; i < 6; i++) { const l = i < 4 ? great : path.flights[i - 3]!, d = i < 4 ? D - 3 - 10.5 * i : l.at(t - SMALL_AT) - 4; l.point(d, a); if (i === 0) { l.point(D - 1.8, this.b); ring.head.value.copy(this.b).sub(c); } lights[i]!.set(a.x - c.x, Math.max(.4, a.y), a.z - c.z, a.y < .3 || (i > 3 && t < SMALL_AT) ? 0 : (i < 4 ? 1.15 : .6) * gain); }
    }
    if (e > 0 && age < .3) this.storm(t, e, gain);
    // Over the picture: it gathers in the charge, thickens with the laps, is driven out by the blow and hangs on.
    const thick = t < GO ? .30 * ease(t / 1.2) : age < 0 ? .30 + .42 * laps : 1.0 * fade(age, 3.6, 2.2), light = t < GO ? .35 * ease(t) : age < 0 ? .55 + .35 * laps : 1.5 * fade(age, .3, 3.6);
    air.set(t, E.thick * thick * gain, light, a.copy(t < GO ? port : c).setY(1.5), h.camera, age < 0 ? 0 : 1.15 * (1 - Math.exp(-age * 1.9)), age < 0 ? 0 : fade(age, .5, 1.6), seed);
  }

  /** The head goes into the ground in the middle of the ring. */
  private strike(t: number) {
    const { c, from, b, seed } = this, h = this.host; h.release("k5"); h.jolt(2); h.light(this.a.copy(c).setY(3), 24); this.front = 0;
    h.sound?.("ult-climax-boom", c); h.sound?.("dragon-el-burst", c); h.sound?.("dragon-el-tail", c); h.sound?.("twin-deep-boom", c, { gain: 1 }); h.sound?.("boss-phase-shockwave", c, { gain: .9 }); h.sound?.("ult-release-instant", c, { gain: .6 });
    for (let j = 0; j < Math.round((this.reduced ? 420 : 1250) * this.e.burst); j++) { const k = seed * 19 + j * 1.3, q = TAU * hash(k), r = .5 + 3.2 * hash(k + 1), v = 4 + 22 * hash(k + 2) ** 1.5; (j % 3 ? this.motes : this.embers).emit(t + .05 * hash(k + 3), c.x + r * Math.cos(q), .3, c.z + r * Math.sin(q), v * Math.cos(q), 3 + 20 * hash(k + 4) ** 1.8, v * Math.sin(q), .7 + 1.5 * hash(k + 5), .026 + .058 * hash(k + 6) ** 2, 1.9, 6.5, .62 + .38 * hash(k + 7), 1.6, .8); }
    this.jets.plan(); for (let j = 0; j < 12; j++) { const q = j * TAU / 12 + .35 * hash(j + seed); this.jets.add(b.set(Math.cos(q), 0, Math.sin(q)), 9 + 5 * hash(j * 7), 4.4 + 5 * hash(j + 9), 2.3 + 1.4 * hash(j + 3), .012 * (j % 5), hash(j * 5 + seed)); }
    this.spikes.plan(); for (let j = 0; j < 24; j++) { const q = j * 2.399, r = 1 + 6.5 * Math.sqrt(j / 24); this.spikes.add(b.set(.32 * Math.cos(q), 1, .32 * Math.sin(q)).normalize(), 5 + 7 * hash(j * 3 + seed) * (1 - r / 14), r * Math.cos(q) / 1.45, r * Math.sin(q) / 1.45, .6 + .5 * hash(j * 5), .05 * r / 7 + .02 * hash(j)); }
    this.rocks.reset(1, c, from, seed, 1.5, this.rubble, 0, 16); this.rocks.reset(2, c, from, seed + 9, 1.15, this.rubble, 2, 8, .05);
    // The ghost takes over the line of the second shadow.
    ghostFlight(this.path.flights[4]!, c, h.camera.position); const g = this.path.flights[4]!; g.time(d => 11 - 3 * step(12, 40, d), 8, GHOST + 1); this.path.upload(); this.sways[4]!.clear();
    const f = h.targets; for (let i = 0; i < f.size && i < 256; i++) { this.foot[i * 2] = f.x(i); this.foot[i * 2 + 1] = f.z(i); } this.struck.fill(-9);
  }
  /** The blow in the element's own matter: fire that runs over the court, a rain of small swords, strikes from the sky, a crown of water, mist, stone. */
  private blow(age: number, dt: number, gain: number) {
    const { e: E, c, a, b, w, p, seed, sea, flares, heat } = this, kind = E.blow, slow = Math.min(8.6, age + .56 * Math.max(0, age - 1.4)), t = this.clock, [thick, , lasts] = E.mist; a.copy(c).setY(.02);
    if (kind === "fire") sea.erupt(c, this.from, slow, seed, true, .75); else if (E.split > 0) sea.erupt(c, this.from, slow, seed, false, 0, E.split * gain);
    if (thick > 0 && age < lasts) this.ring.mist(a, 3.2 + 10.8 * (1 - Math.exp(-age * 2.7)), 1.25 * ease((age - .04) / .22), thick * gain, seed, ease((age / lasts - .25) / .75) * 1.02);
    if (E.shower[0]) this.shower.set(a, age, gain);
    if (kind === "crown") for (const [late, long, from, to, tall] of [[.02, .92, 1.0, 11.8, 5.6], [.08, .78, .5, 5.6, 8.2], [.30, .80, 5.0, 14.0, 3.0]] as const) { const l = (age - late) / long; this.crown.ring(from + (to - from) * (1 - (1 - clamp(l)) ** 2.1), tall * Math.sin(Math.PI * clamp(l) ** .72) ** .8, l, hash(seed + tall)); }
    if (kind === "storm" && age < 3.4) {
      const frame = Math.floor(t * 60 + .01), up = b;
      // The first is the thickest: five channels down one path; the rest walk outwards over the court.
      for (let j = 0; j < 21; j++) {
        const first = j === 0, at = first ? 0 : .10 + .082 * j, k = age - at, long = first ? .42 : .24; if (k < 0 || k > long) continue; const q = j * 2.399 + seed, r = first ? 0 : 2.6 + 11 * Math.sqrt(j / 21), live = (k < .034 ? 1 : fade(k, long * .35, long * .65)) * (.7 + .3 * hash(frame + j * 3)) * gain;
        p.set(c.x + r * Math.cos(q) * 1.04, .08, c.z + r * Math.sin(q) * .96); up.set(p.x + 3.2 * (hash(j * 3.1 + seed) - .5), 15, p.z - 4.5 + 2 * hash(j)); w.set(Math.cos(q + 1.3), 0, Math.sin(q + 1.3)); const many = first ? 6 : 3;
        for (let m = 0; m < many; m++) this.bolts.arc(up, p, w, (m - (many - 1) / 2) * (first ? .34 : .42), first ? 1.1 : .9, (m === 1 ? .34 : .17) * (first ? 1.7 : 1), live * (m === 1 ? 1.2 : .8), m === 1 ? 1 : .92, j * 31 + m * 17 + seed, frame, m === 1 ? 2 : 1);
        flares.add(0, up.copy(p).setY(1.2), first ? 13 : 6.5, .5 * live); heat.add(1, p.setY(.5), first ? 4.2 : 2.2, .9 * live, 1, j); if (k < 1 / 59) this.host.sound?.("dragon-el-surge", p, { gain: first ? .9 : .28, rate: .9 + .3 * hash(j) });
        if (dt > 0 && k < .05) for (let n = 0; n < 10; n++) { const z = j * 7.7 + n + age * 91, s = TAU * hash(z), v = 4 + 8 * hash(z + 1); this.motes.emit(t, p.x, .2, p.z, v * Math.cos(s), 3 + 8 * hash(z + 2), v * Math.sin(s), .35 + .4 * hash(z + 3), .028, 2, 10, .9, 1.3, .8); }
      }
      // Short arcs that run on over the split stone.
      for (let j = 0; j < 5; j++) { const id = Math.floor(age * 7 + j * .37) * 5 + j, k = (age * 7 + j * .37) % 1, r = 2 + 10 * hash(id * 1.7), q = TAU * hash(id * 2.3); a.set(c.x + r * Math.cos(q), .14, c.z + r * Math.sin(q)); p.set(a.x + 5 * (hash(id * 3.1) - .5), .14, a.z + 5 * (hash(id * 4.3) - .5)); this.bolts.arc(a, p, UP, .5, .45, .09, .7 * fade(age, 2.2, 1.1) * (1 - k) * gain, .95, id, frame, 1); }
    }
  }
  private after(age: number, dt: number, gain: number) {
    const { c, a, b, p, w, u, flares, heat, frame, host: h, seed, soot } = this, cards = this.cards!, f = h.targets, t = this.clock, B = this.e.burst, flash = .45 + .55 * B, hot = fade(age, .03, .20) * flash, peak = age < 1.9 / 60 ? flash : 0;
    this.blow(age, dt, gain);
    a.copy(c).setY(1.5); if (age < .18 && !this.reduced) frame.blur(a, .085 * fade(age, .02, .15)); if (!this.reduced && age < 1.1) frame.jolt(age, 24 * Math.exp(-age * 4.6));
    flares.add(2, a, 40, (.9 * peak + .7 * hot) * gain, .016); heat.add(1, a, 6.6, (.75 * peak + .55 * hot) * gain, 1, seed); flares.add(1, a, 9.5, .62 * hot * gain, 1, seed + 3); flares.add(3, a, 15, .8 * fade(age, .02, .3) * gain, 1, seed); flares.add(0, a, 17, (.18 + .26 * hot) * gain * fade(age, .3, 1.0)); frame.lamp(7, a.setY(2.2), a, 12, (7 * hot + 4.6 * fade(age, .4, 2.6)) * gain);
    // The body goes on pouring in: the middle burns as long as it does.
    const pour = age < .95 ? fade(age, .66, .28) : 0; if (pour > 0) { a.copy(c).setY(.8); heat.add(1, a, 3.4, .5 * pour * gain, 1, t); flares.add(0, a, 7, .4 * pour * gain); }
    this.jets.show(b.copy(c).setY(.15), age, .95, .80 * B * gain); this.spikes.show(b.setY(.1), age, .55, .42 * B * gain);
    const v = clamp(age / 1.15), run = 1 - (1 - v) ** 2.8; b.copy(c).setY(.08);
    if (v < 1) { this.wave.set(b, this.from, 1.5 + (BLAST + 1.5) * run, 4.2 * (1 - .5 * v), 1.9, (.45 + .55 * B) * gain * fade(v, .5, .5), ease((v - .30) / .70) * 1.1); for (let i = 0; i < 2; i++) { const x = clamp((age - .05 * i) / .8); if (x > 0) this.rings[2 + i]!.set(b, UP, { r: 1.5 + (BLAST + 3.5 * i) * (1 - (1 - x) ** 2.8), l: (3.8 - i) * fade(x, .3, .7), bow: .75, tear: ease((x - .12) / .85), gain: (.85 - .3 * i) * gain * fade(x, .35, .65), heat: .62 - .08 * i, shell: 2.6, bend: this.reduced ? 0 : .012 * fade(x, 0, .7), seed: seed + i * 4, wild: 2.8 }); } }
    // Breath rolls up out of the hole in broad turning bands, and light goes on rising off the split floor.
    this.wakes.show(false, 0); this.whirl.set(b.copy(c).setY(.05), 5 + 6.2 * (1 - Math.exp(-age * 1.9)), age, .26 * ease((age - .10) / .35) * fade(age, 1.8, 1.4) * gain, ease((age - .9) / 2.6));
    if (dt > 0 && age < 2.6) for (let j = 0; j < (this.reduced ? 3 : 9); j++) { const k = seed + this.ticks * 4.3 + j * 2.9, q = TAU * hash(k), r = 12.5 * Math.sqrt(hash(k + 1)); (j % 3 ? this.motes : this.embers).emit(t, c.x + r * Math.cos(q), .15, c.z + r * Math.sin(q), (hash(k + 2) - .5) * 1.5, 1.4 + 3.6 * hash(k + 3) ** 2, (hash(k + 4) - .5) * 1.5, .9 + 1.2 * hash(k + 5), .020 + .038 * hash(k + 6) ** 2, .6, -.3, .60 + .36 * hash(k + 7), 1.4, .4); }
    // Every foe goes up as the wave reaches it.
    const reach = 1.5 + BLAST * run; if (dt > 0 && age < .9) { const n = f.inCircle(c.x, c.z, Math.min(BLAST + .5, reach), this.near); for (let j = 0; j < n; j++) { const i = this.near[j]!; if (!f.alive(i) || this.struck[i]! > 0) continue; this.struck[i] = t; const x = f.x(i) - c.x, z = f.z(i) - c.z, r = Math.max(.3, Math.hypot(x, z)); const dead = h.blow(i, x / r, z / r, 1); this.audit.hits.push([i, +t.toFixed(3)]); if (!dead) h.launch(i, x / r, z / r); if (j < 30) heat.add(1, p.set(f.x(i), f.midY(i), f.z(i)), 1.3, .5 * gain, 1, i); } }
    // Ground: the split floor, hot blue in its seams, cooling; smoke that carries the light.
    const cool = fade(age, 3.0, 2.2) * (this.e.blow === "crown" || this.e.blow === "mist" ? 0 : this.e.blow === "fire" ? 1 : .6); if (cool > .01) { for (let i = 0; i < 14; i++) { const far = i > 6, q = i * TAU / 7 + .5 * hash(seed + i), r = far ? 8.6 + 2.6 * hash(i + 3) : i ? 3.6 + 2.4 * hash(i + 3) : 0; this.q.setFromAxisAngle(UP, -q).multiply(flat); const late = far ? .20 : .012 * r; if (age < late) continue; this.seam[0] = .60 * ease((age - late) / .16); this.seam[1] = .12 + (far ? .75 : 1.25) * fade(age, .2 + late, 2.4); (i % 2 && !far ? cards.branch : cards.fault).plane(a.set(c.x + r * Math.cos(q), .2 + .004 * i, c.z + r * Math.sin(q)), this.q, far ? 7.5 + 2.5 * hash(i) : i ? 9.5 + 3 * hash(i) : 12, cool * (far ? .8 : 1), 0, this.seam); } this.q.setFromAxisAngle(UP, 1.1).multiply(flat); cards.scar.plane(a.copy(c).setY(.05), this.q, 20, .66 * cool, 0, soot); }
    for (let i = 0; i < 22; i++) { const d = age - .06 - .02 * i; if (d < 0 || d > 2.2) continue; const q = i * 2.399 + seed, r = 1.5 + (5 + 7.5 * hash(i)) * (1 - Math.exp(-d * 2.2)); cards.smoke.billboard(h.camera, a.set(c.x + r * Math.cos(q), .9 + 1.4 * d * (.5 + hash(i + 5)), c.z + r * Math.sin(q) * .9), 3.4 + 3.4 * d, .17 * gain * ease(d / .12) * fade(d, .4, 1.8), 0, q + d * .3, soot); }

    // ── What is left of it: it winds up out of the hole, lets go of its shape and goes to dust. ──
    const x = t - GHOST_AT, g = this.path.flights[4]!; if (x > 0 && x < GHOST) {
      const d = g.at(x), dust = step(1.5, GHOST, x) ** 1.15; this.fly(4, d, g.speed(x), dt, { scale: .74, seed: seed + 6.1, from: 9.2, to: g.length + 40, gain: (.42 + .3 * fade(x, .5, 1.5)) * ease(x / .4) * gain, dust, jaw: .16 + .3 * fade(x, .3, .9) }); this.under(5, g, d - 2, 9, 3.4, 2.6 * (1 - dust) * gain);
      if (dt > 0) for (let j = 0; j < (this.reduced ? 5 : 22); j++) { const k = seed + this.ticks * 5.9 + j * 2.3, back = 36 * .74 * (1 - hash(k) * (1 - .75 * dust)), q = d - back; if (q < 9.4) continue; g.point(q, p); g.way(q, w); g.back(q, u); const r = .9 * hash(k + 2); p.x += (hash(k + 1) - .5) * 2 * r; p.y += u.y * r; p.z += (hash(k + 3) - .5) * 2 * r; (j % 3 ? this.motes : this.embers).emit(t, p.x, p.y, p.z, w.x * 2.6 + (hash(k + 4) - .5) * 2.4, .8 + 2.4 * hash(k + 5), w.z * 2.6 + (hash(k + 6) - .5) * 2.4, 1.1 + 1.4 * hash(k + 7), .024 + .052 * hash(k + 8) ** 2, .7, -.55, .56 + .4 * hash(k + 9), 1.5, .3); }
    }
    if (dt > 0) { if (t - dt < GHOST_AT + .25 && t >= GHOST_AT + .25) h.sound?.("twin-dragon-roar-b", c, { gain: .5, rate: .88 }); if (t - dt < HIT + .4 && t >= HIT + .4) h.sound?.("twin-mountain-echo", c, { gain: .8 }); if (t - dt < HIT + 2.2 && t >= HIT + 2.2) h.sound?.("twin-sparkle-ticks", c, { gain: .6 }); if (t - dt < HIT + 2.8 && t >= HIT + 2.8) h.sound?.("ult-close-tail", c, { gain: .7 }); }
  }
}
/** Points of the antlers on the finished head: across, up, behind the nose. */
const TINES = [[1.86, 4.82, 8.26], [-1.93, 4.81, 6.0], [-1.86, 4.82, 8.26], [1.93, 4.81, 6.0]] as const;
const RIGHT = new THREE.Vector3(1, 0, 0), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
