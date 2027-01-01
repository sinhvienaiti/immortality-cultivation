import { gameModels } from "../game-assets";
// Source: captures/tu-tien/sword-guard-v17/APPROVED-r1/sword-guard-v17.ts sha256 972fc52bc329 @22/12/2026 (owner-approved round 1; every layer, size and timing kept).
/**
 * Sword Ward v17, "Light Sword": three swords of molten gold circle the hero;
 * each in turn gathers light at its guard, holds still, and is loosed in under
 * ten frames; the third arrives as a body of light with a giant sword inside
 * it. The world's lamps go down, the effects never do.
 *
 * The sim (sim/sword-aegis.ts) owns when each sword charges, where it aims and
 * what its blast hits. Its flight is 12 ticks, the lab's 8 frames: the picture
 * runs GUARD_V17_LAG ticks behind it, so both make contact on the same tick.
 * The cast is stepped in whole 1/60 s frames and drawn in between, so every
 * screen rate throws the same sparks.
 */
import * as THREE from "three";
import type { FrameInfo } from "../../app/contracts";
import type { SimEvent, World } from "../../content/types";
import { LightCards, meltSeams } from "./light-sword/cards";
import { Bolts, createLightKit, Flares, Inflow, LightBody, mapTones, moltenMaterial, OrbitVeil, prepareBlade, ShockFront, Sparks, Streak, type BladeGeometry, type LightKit } from "./light-sword/kit";
import type { RefractClient } from "./light-sword/refract";
import type { SkillEvent, SkillFx, SkillViewHost } from "./skill-views";
import { loadRocks, RadialRocks, type RockShapes } from "./sword-guard-v17/rocks";

/** Ticks the picture runs behind the sim: its contact is at 188 frames, the sim's at 192. */
export const GUARD_V17_LAG = 4;
/** Two overlapping casts have their own swords; a third takes the oldest one's. */
export const GUARD_V17_CASTS = 2;

const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
const ORBIT = 3.5, RADIUS = 2.6, YC = 1.95, OMEGA = 1.1, LEAN = 9 * Math.PI / 180;
const ARRIVE = .62, C0 = 1;
const DETACH = .42, CHARGE = 2, QUIET = 10 / 60, FLIGHT = 8 / 60, BURY = .2;
/** Which side of the hero each sword gathers on; it then crosses the frame on a diagonal, so the 55° camera sees its length. */
const SIDE = [1, -1, 1] as const, YAW = [-.42, .46, -.3] as const;
/** How far each draws back in the still beat before it leaves. */
const BACK = [.85, .85, 1.15] as const;
/**
 * Where a sword gathers: the film's place first (its side ×, metres nearer the foes). In the lab every place is in
 * view; in the game the word bar covers the south of the field, so a place whose guard, the heart of the gathering and
 * of the launch flash, falls under it gives way to the next: the other side, then nearer the foes.
 */
const PLACES = [[1, 0], [-1, 0], [-1, 2], [1, 2], [-1, 4], [1, 4], [-1, 6], [1, 6]] as const;
/** Metres about the guard that must show. */
const HEART = 1.6;
const GROWN = [5.6, 5.6, 7.2] as const, FLOWN = [6.8, 6.8, 0] as const;
const RING = [8.5, 8.5, 11] as const, AMP = [.85, .92, 1.15] as const;
/** In frames over 60, so they equal a drawn frame's time exactly. */
const chargeAt = (k: number) => C0 + k * 5;
const releaseAt = (k: number) => chargeAt(k) + CHARGE;
const contactAt = (k: number) => (188 + 300 * k) / 60;
/** Seconds the last blast's wound stays; the whole cast; the fade of a cancelled one. */
const AFTER = 4, CANCEL = .6;
export const GUARD_V17_END = contactAt(2) + AFTER;
/** The lab's review knobs at their approved values: world lamps at the darkest, floor light, body width, refraction. */
const DARK = .19, LIT = .72, BODY_WIDTH = 1.25, WARP_GAIN = 1;
/** A hit stop holds the sim, not this picture: it runs ahead less than its lag (so never past an event), and gives that back well before the next charge. */
const LEAD_MAX = .066, LEAD_WINDOW = 1.2, LEAD_BACK = .05;

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const smoother = (v: number) => { const x = clamp(v); return x * x * x * (x * (x * 6 - 15) + 10); };
const easeOutBack = (v: number) => { const x = clamp(v) - 1, c = 1.9; return 1 + (c + 1) * x * x * x + c * x * x; };
const fade = (v: number, t: number, d: number) => 1 - ease((v - t) / d);
const bump = (v: number) => Math.sin(Math.PI * clamp(v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (i: number) => { const n = Math.sin(i * 51.37 + 1.7) * 43758.5453; return n - Math.floor(n); };
const lerp = THREE.MathUtils.lerp;

const FX = "/assets/immortality-cultivation/fx/";
/** Straight blades with a solid guard, the third the most ornate; how much wider each slim model is drawn. */
const SWORDS = [["thunder.glb", 1.1], ["ember-vow.runtime.glb", 1.25], ["royal.glb", 1.4]] as const;
const CARDS = {
  fault: ["ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-a.v1-white.png", 4, 3],
  fault2: ["ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-e.v1-white.png", 4, 3],
  branch: ["ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-f.v1-white.png", 4, 3],
  scar: ["cloudpiercer-v3/lab/tex/scorch_02.png", 6, 1],
  smoke: ["cloudpiercer-v3/lab/tex/smoke_01.png", 150, 2],
} as const;
type Card = keyof typeof CARDS;
const CARD_KEYS = Object.keys(CARDS) as Card[];
const cardUrl = (key: Card) => FX + CARDS[key][0];
export const GUARD_V17_ART = { swords: SWORDS.map(([file]) => FX + "sword-guard-v17/swords/" + file), cards: CARD_KEYS.map(cardUrl) } as const;

export interface GuardV17Assets {
  readonly maps: Readonly<Record<Card, THREE.Texture>>;
  readonly swords: readonly { readonly map: THREE.Texture; readonly shape: BladeGeometry; readonly tones: readonly [number, number] }[];
  readonly rocks: RockShapes;
}
type Point = { readonly x: number; readonly z: number };
type Impact = { land: THREE.Vector3; time: number };
const V = () => new THREE.Vector3();
const three = <T>(f: () => T) => [f(), f(), f()] as [T, T, T];

/** One cast: its swords, light, colours and clock. Reused by later casts. */
export class GuardV17Cast {
  readonly group = new THREE.Group();
  readonly origin = V();
  readonly rubble = { minClearance: Infinity };
  readonly impacts: Impact[] = three(() => ({ land: V(), time: -1 }));
  readonly state = ["orbit", "orbit", "orbit"];
  /** Drawn blast over the lab's, from the sim's radius. */
  readonly scale = [1, 1, 1];
  /** Blasts the sim has landed. */
  struck = 0;
  active = false;
  /** Seconds since the cast appeared, on the picture's clock. */
  clock = 0;
  castId = -1;
  castTick = 0;
  reduced = false;
  private seat = 0;
  private follow = false;
  private seed = 0;
  /** Swords from here on will never fire; `cancelAt`: when that was said. */
  private limit = 3;
  private cancelAt = Infinity;
  private end = GUARD_V17_END;
  private frame = -1;
  private lead = 0;
  private launched = 0;
  // The sim's points, by sword: set with its events, used on the picture's frame.
  private readonly planned: (Point | null)[] = [null, null, null];
  private readonly charged: (Point | null)[] = [null, null, null];
  private readonly aimed: (Point | null)[] = [null, null, null];
  private readonly kit: LightKit;
  private readonly client: RefractClient;
  private readonly cards = {} as Record<Card, LightCards>;
  private readonly blades: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly rocks: RadialRocks;
  private readonly veil: OrbitVeil;
  private readonly sheaths: Streak[];
  private readonly wakes: Streak[];
  private readonly inflow: Inflow;
  private readonly fronts: ShockFront[];
  private readonly crowns: ShockFront[];
  private readonly waves: ShockFront[];
  private readonly flares: Flares;
  private readonly bolts: Bolts;
  private readonly sparks: Sparks;
  private readonly body: LightBody;
  private readonly bulbAt = [V(), V()] as const;
  private readonly lampPower = [0, 0];
  // Orbit (r16): one shared spin ψ and common phase φ; per-sword slot offsets.
  private psi = 0; private psiNow = 0; private spin = 0;
  private phi = 0; private phiFrom = 0; private phiTo = 0; private phiT0 = 0; private phiT1 = 0; private start = 0;
  private readonly off = [0, TAU / 3, 2 * TAU / 3];
  private readonly offFrom = [0, 0, 0];
  private readonly offTo = [0, 0, 0];
  private offT0 = -1;
  private readonly launchOf = [-1, -1, -1];
  private next = 0;
  private lastRelease = -10;
  // Per launch.
  private readonly thetaC = [0, 0, 0];
  private readonly target = three(V);
  private readonly gather = three(V);
  private readonly aim = three(V);
  private readonly hub = three(V);
  private readonly tip0 = three(V);
  private readonly emitted = [0, 0, 0];
  private readonly angles = [0, 0, 0];
  private readonly ages = [0, 0, 0];
  private readonly cools = [1, 1, 1];
  private readonly p = V(); private readonly q = V(); private readonly a = V(); private readonly b = V(); private readonly d = V();
  private readonly X = V(); private readonly Y = V(); private readonly Z = V(); private readonly S = V(); private readonly w = V();
  private readonly m = new THREE.Matrix4();
  private readonly rotY = new THREE.Matrix4();
  private readonly guardP = three(V);
  /** Index in PLACES, by sword; kept while it still shows, so a sword does not change sides on its way. */
  private readonly placeOf = [0, 0, 0];
  private readonly seam = [0, 0, 0];

  constructor(private readonly host: SkillViewHost, private readonly assets: GuardV17Assets) {
    const g = this.group, kit = this.kit = createLightKit("gold", host.stage.noise);
    g.name = "sword-guard-v17";
    g.visible = false;
    host.layer.add(g);
    this.client = host.stage.refract.join(kit.tone);
    const warp = this.client.warp;
    for (const key of CARD_KEYS) {
      const [, capacity, order] = CARDS[key], map = assets.maps[key];
      const pool = this.cards[key] = new LightCards(kit, g, "aegis17-" + key, capacity, "normal", [.2, .17, .14], order, .9);
      if (key === "fault" || key === "fault2" || key === "branch") meltSeams(kit, pool, "gold");
      pool.attach(map, pool.meta);
    }
    this.veil = new OrbitVeil(kit, g);
    this.body = new LightBody(kit, g);
    this.sheaths = three(() => new Streak(kit, g, null, "sheath", 12));
    this.wakes = three(() => new Streak(kit, g, warp, "wake", 10));
    this.inflow = new Inflow(kit, g, warp);
    this.fronts = three(() => new ShockFront(kit, g, warp));
    this.crowns = three(() => new ShockFront(kit, g, warp));
    this.waves = three(() => new ShockFront(kit, g, warp));
    this.flares = new Flares(kit, g);
    this.bolts = new Bolts(kit, g, host.camera);
    this.sparks = new Sparks(kit, g);
    this.rocks = new RadialRocks(g, assets.rocks);
    assets.swords.forEach(({ map, shape, tones }, i) => {
      const material = kit.own(moltenMaterial(kit, map, shape.half, tones, shape.guard));
      material.uniforms.uSeed!.value = i * .37;
      const blade = this.blades[i] = new THREE.Mesh(shape.geometry, material);
      blade.name = "aegis17-blade";
      blade.matrixAutoUpdate = false;
      blade.frustumCulled = false;
      g.add(blade);
    });
  }

  private amp(k: number) { return AMP[k]! * this.scale[k]!; }
  private ring(k: number) { return RING[k]! * this.scale[k]!; }

  /** Everything off, at once: the world gets its light back. */
  clear() {
    this.active = this.group.visible = false;
    this.clock = this.psi = this.phi = this.lead = 0;
    this.rocks.clear();
    this.client.begin();
    this.client.shown = false;
    this.host.stage.lamps.drop(this);
    this.host.stage.dim.drop(this);
  }

  /** aegis-open: the swords rise. */
  cast(e: SkillEvent, seed: number) {
    this.clear();
    this.castId = e.aegis!.castId;
    this.castTick = e.aegis!.castTick;
    this.follow = e.aegis!.follow === true;
    this.seat = e.seat;
    this.seed = seed;
    this.limit = 3;
    this.cancelAt = Infinity;
    this.end = GUARD_V17_END;
    this.frame = -1;
    this.launched = this.struck = 0;
    this.rubble.minClearance = Infinity;
    this.group.visible = this.active = true;
    this.sparks.clear();
    this.origin.set(e.x, 0, e.z);
    this.walk();
    this.launchOf.fill(-1);
    this.placeOf.fill(0);
    this.emitted.fill(0);
    this.scale.fill(1);
    for (let i = 0; i < 3; i++) { this.off[i] = i * TAU / 3; this.state[i] = "emerge"; this.impacts[i]!.time = -1; this.planned[i] = this.charged[i] = this.aimed[i] = null; }
    this.offT0 = -1;
    this.phiFrom = this.phiTo = this.phiT0 = this.phiT1 = this.next = 0;
    this.lastRelease = -10;
    this.planned[0] = { x: e.toX, z: e.toZ };
    this.start = this.planBearing(0, this.planned[0]) - .3 - OMEGA * (.31 + C0 - ARRIVE);
  }

  onEvent(e: SkillEvent) {
    const k = e.aegis!.k;
    if (e.stage === "aegis-plan") this.planned[k] = { x: e.toX, z: e.toZ };
    else if (e.stage === "aegis-charge") this.charged[k] = { x: e.toX, z: e.toZ };
    else if (e.stage === "aegis-aim") this.aimed[k] = { x: e.toX, z: e.toZ };
    else if (e.stage === "aegis-strike") {
      this.struck++;
      // Card area, grade and slot upgrades: the drawn blast is as wide as the one that hits.
      if (e.radiusM !== undefined) this.scale.fill(e.radiusM / RING[k]!, k);
    } else if (e.stage === "aegis-cancel") this.cancel(k);
  }

  /** Swords from `k` on will never fire: they fade where they are. One already in the air flies on. */
  private cancel(k: number) {
    const from = Math.max(k, this.launched);
    if (from >= this.limit) return;
    this.limit = from;
    this.cancelAt = Math.min(this.cancelAt, this.clock);
    this.end = Math.min(this.end, Math.max(from > 0 ? contactAt(from - 1) + AFTER : 0, this.cancelAt + 1.4));
  }

  /** `tick`: the sim's last stepped tick plus alpha. */
  advance(tick: number, info: Pick<FrameInfo, "dt" | "worldDt">) {
    const slow = info.dt - info.worldDt, held = info.worldDt > 0 && slow > info.dt * .05;
    let since = Infinity;
    for (let k = 0; k < this.limit; k++) if (this.clock >= contactAt(k)) since = this.clock - contactAt(k);
    if (held && since < LEAD_WINDOW) this.lead = Math.min(LEAD_MAX, this.lead + slow);
    else if (info.worldDt > 0) this.lead = Math.max(0, this.lead - LEAD_BACK * info.dt);
    this.run((tick - this.castTick - GUARD_V17_LAG) / 60 + this.lead);
  }

  /** One frame of real time: after a win the sim's clock stands still. */
  play(dt: number) { this.run(this.clock + dt); }

  private run(seconds: number) {
    const x = Math.max(this.clock, seconds) * 60, near = Math.round(x), frames = Math.abs(x - near) < 1e-6 ? near : x;
    this.walk();
    while (this.frame < Math.floor(frames)) this.step(++this.frame);
    const t = this.clock = frames / 60;
    if (t >= this.end) { this.clear(); return; }
    this.settle(t);
    this.psiNow = this.psi + this.spin * (t - this.frame / 60);
    this.draw(t);
  }

  private walk() {
    if (!this.follow) return;
    this.host.feet(this.seat, this.p);
    this.origin.set(this.p.x, 0, this.p.z);
  }

  /** Points sword `k` at the sim's target and picks the place it gathers; returns that place's bearing. */
  private planBearing(k: number, at: Point | null) {
    const o = this.origin, out = this.target[k]!, yaw = YAW[k]!;
    if (at) out.set(at.x, 0, at.z); else out.set(o.x + 11 * Math.sin(yaw), 0, o.z - 11 * Math.cos(yaw));
    const dx = out.x - o.x, dz = out.z - o.z, n = Math.hypot(dx, dz) || 1, g = this.gather[k]!, d = this.aim[k]!;
    const stand = (i: number) => {
      const fore = (k === 2 ? -1.6 : .4) + PLACES[i]![1], side = SIDE[k]! * PLACES[i]![0] * (k === 2 ? 5.6 : 4.8);
      g.set(o.x + dx / n * fore - dz / n * side, k === 2 ? 3.4 : 2.9, o.z + dz / n * fore + dx / n * side);
      d.subVectors(out, g).normalize();
    };
    /** Px of the guard's surroundings out of view in the still beat. */
    const lost = (i: number) => {
      stand(i);
      const sword = k === 2 ? 2 : this.next;
      return this.host.hidden?.(this.guardOf(sword, this.q.copy(g).addScaledVector(d, -BACK[k]!), d, GROWN[k]!, this.q), HEART) ?? 0;
    };
    let best = this.placeOf[k]!, least = lost(best);
    for (let i = 0; i < PLACES.length && least > 0; i++) { const now = lost(i); if (now < least) { least = now; best = i; } }
    this.placeOf[k] = best;
    stand(best);
    return Math.atan2(this.gather[k]!.z - o.z, this.gather[k]!.x - o.x);
  }

  private plan(k: number, now: number) {
    const bearing = this.planBearing(k, this.planned[k]!), c = chargeAt(k);
    let pick = -1, delta = 0, best = Infinity;
    // The most ornate sword is kept for the last blow.
    for (let j = 0; j < 3; j++) {
      if (this.launchOf[j]! >= 0 || (k < 2 && j === 2)) continue;
      const offT = this.offT0 >= 0 ? this.offTo[j]! : this.off[j]!;
      const d = wrap(bearing - (this.start + this.psi + OMEGA * (c - now) + offT + this.phi + .3));
      if (Math.abs(d) < best) { best = Math.abs(d); pick = j; delta = d; }
    }
    if (pick < 0) return;
    this.next = pick;
    this.phiFrom = this.phi;
    this.phiTo = this.phi + Math.max(-1.6, Math.min(2, delta));
    this.phiT0 = now;
    this.phiT1 = c - .1;
  }

  private respace(now: number) {
    const left: number[] = [];
    for (let j = 0; j < 3; j++) if (this.launchOf[j]! < 0) left.push(j);
    const n = left.length;
    if (!n) return;
    const norm = (v: number) => ((v % TAU) + TAU) % TAU;
    left.sort((a, b) => norm(this.off[a]!) - norm(this.off[b]!));
    let sx = 0, sy = 0;
    left.forEach((j, r) => { const v = this.off[j]! - r * TAU / n; sx += Math.cos(v); sy += Math.sin(v); });
    const base = Math.atan2(sy, sx);
    left.forEach((j, r) => { this.offFrom[j] = this.off[j]!; this.offTo[j] = this.off[j]! + wrap(base + r * TAU / n - this.off[j]!); });
    this.offT0 = now;
  }

  /** φ and the slot offsets are functions of time alone. */
  private settle(t: number) {
    if (this.phiT1 > this.phiT0) this.phi = this.phiFrom + (this.phiTo - this.phiFrom) * smoother((t - this.phiT0) / (this.phiT1 - this.phiT0));
    if (this.offT0 < 0) return;
    const u = smoother((t - this.offT0) / 1.1);
    for (let j = 0; j < 3; j++) if (this.launchOf[j]! < 0) this.off[j] = this.offFrom[j]! + (this.offTo[j]! - this.offFrom[j]!) * u;
  }

  /** One 1/60 s frame: the spin, what happens on it, and the sparks it throws. */
  private step(f: number) {
    const t = f / 60, cross = (at: number) => f === Math.ceil(at * 60 - 1e-6), own = this.seat === this.host.seat;
    let spin = ease(t / ARRIVE);
    for (let k = 0; k < 3; k++) {
      const c = chargeAt(k), r = releaseAt(k);
      if (t >= c && t < r + .6) spin *= 1 - .45 * ease((t - c) / .55) * (t < r ? 1 : 1 - ease((t - r) / .6));
    }
    this.spin = OMEGA * spin;
    if (f > 0) this.psi += this.spin / 60;
    this.psiNow = this.psi;
    this.settle(t);
    for (let k = 0; k < this.limit; k++) {
      const c = chargeAt(k), r = releaseAt(k), im = contactAt(k), last = k === 2;
      if (k > 0 && cross(releaseAt(k - 1) + .6)) this.plan(k, t);
      if (cross(c)) {
        const i = this.next;
        this.launchOf[i] = k;
        this.planBearing(k, this.charged[k] ?? this.planned[k]!);
        this.thetaC[k] = this.start + this.psi + this.off[i]! + this.phi;
        this.inflow.plan(last ? 9 : 6, .5, CHARGE - QUIET - .06, last ? 5.4 : 4.4, this.seed + k * 3.7);
      }
      // Just before the quiet beat it turns onto the foes the sim aims at.
      if (cross(r - QUIET - .05) && this.aimed[k]) this.target[k]!.set(this.aimed[k]!.x, 0, this.aimed[k]!.z);
      if (t >= c && t < r) this.gatherFrame(k, f, t - c);
      if (cross(r)) {
        this.launched = k + 1;
        this.lastRelease = r;
        if (own) this.host.shake(last ? 5 : 1.6, .14, 0);
        this.releaseSparks(k, r);
      }
      if (cross(r + .15)) this.respace(t);
      if (t >= r && t <= im) this.flightSparks(k, t);
      if (cross(im)) this.strike(k);
    }
    // Slow sparks shed by the blades still on the ring.
    const i = f % 4;
    if (!this.reduced && t > .3 && i < 3 && this.launchOf[i]! < 0 && this.limit === 3) {
      this.orbitPose(i, t, this.p, this.d);
      const p = this.p, h1 = hash(f), y = p.y + (h1 - .5) * 2;
      this.sparks.emit(t, p.x, y, p.z, Math.sin(this.angles[i]!) * .8, .2 + .3 * h1, -Math.cos(this.angles[i]!) * .8, .8 + .7 * h1, .017 + .014 * h1, 1.2, -.15, .8, .9, .3);
    }
  }

  /** The gathering sword on this frame: where it would leave from, and the motes drawn in to its guard. */
  private gatherFrame(k: number, f: number, tau: number) {
    const i = this.launchOf.indexOf(k), last = k === 2, big = last ? 1.35 : 1, p = this.p, d = this.d;
    if (i < 0) return;
    const len = this.chargePose(k, tau, p, d), hub = this.guardOf(i, p, d, len, this.hub[k]!);
    this.tip0[k]!.copy(p).addScaledVector(d, len * .5);
    if (this.reduced || tau <= DETACH || tau >= CHARGE - QUIET - .3) return;
    this.basis(d);
    for (let j = 0; j < (last ? 5 : 3); j++) {
      const h1 = hash(f * 3.7 + j), h2 = hash(f * 1.3 + j * 7), a = h1 * TAU, R = (1.8 + 1.8 * h2) * big, life = .42 + .2 * h2;
      const ox = this.X.x * Math.cos(a) + this.Y.x * Math.sin(a), oy = this.X.y * Math.cos(a) + this.Y.y * Math.sin(a), oz = this.X.z * Math.cos(a) + this.Y.z * Math.sin(a);
      this.sparks.emit(f / 60, hub.x + ox * R, hub.y + oy * R, hub.z + oz * R, -ox * R / life, -oy * R / life, -oz * R / life, life, .016 + .014 * h1, .02, 0, 1.2, .2, .7);
    }
  }

  private strike(k: number) {
    const g = this.target[k]!, hit = this.impacts[k]!, last = k === 2;
    hit.land.copy(g); hit.time = contactAt(k);
    this.rocks.reset(k, g, this.origin, this.seed * 13 + k, this.amp(k), this.rubble);
    if (this.seat === this.host.seat) {
      this.host.stop(last ? 75 : 60);
      this.host.shake(last ? 20 : 9, last ? .6 : .38, last ? .34 : .2);
    }
    this.impactSparks(k);
  }

  // ── Sparks ──
  private releaseSparks(k: number, t: number) {
    const s = this.sparks, c = this.hub[k]!, d = this.aim[k]!, n = this.reduced ? 40 : k === 2 ? 240 : 120;
    this.basis(d);
    for (let j = 0; j < n; j++) {
      const h1 = hash(j + k * 77), h2 = hash(j * 1.7 + 9), a = j * 2.399, back = -(2 + 9 * h1 * h1) * (k === 2 ? 1.5 : 1), r = (1.2 + 6.5 * h2) * (k === 2 ? 1.4 : 1);
      const vx = d.x * back + (this.X.x * Math.cos(a) + this.Y.x * Math.sin(a)) * r, vy = d.y * back + (this.X.y * Math.cos(a) + this.Y.y * Math.sin(a)) * r + 1, vz = d.z * back + (this.X.z * Math.cos(a) + this.Y.z * Math.sin(a)) * r;
      s.emit(t + .012 * h2, c.x, c.y, c.z, vx, vy, vz, .35 + .75 * h1, .018 + .03 * h2, 2.6, 1.6, .98, 1, .85);
    }
  }
  private flightSparks(k: number, t: number) {
    const s = this.sparks, d = this.aim[k]!, a = this.hub[k]!, b = this.p.copy(this.tip0[k]!).lerp(this.target[k]!, this.travel(t - releaseAt(k)));
    this.basis(d);
    const L = a.distanceTo(b), step = this.reduced ? .5 : k === 2 ? .1 : .14;
    for (let at = this.emitted[k]!; at < L; at += step) {
      const j = Math.round(at / step) + k * 500, h1 = hash(j), h2 = hash(j + .5), an = h2 * TAU, r = .08 + .42 * h1 * h1;
      const ox = this.X.x * Math.cos(an) + this.Y.x * Math.sin(an), oy = this.X.y * Math.cos(an) + this.Y.y * Math.sin(an), oz = this.X.z * Math.cos(an) + this.Y.z * Math.sin(an);
      const push = 1.2 + 5 * hash(j + .25);
      s.emit(t, a.x + d.x * at + ox * r, a.y + d.y * at + oy * r, a.z + d.z * at + oz * r, d.x * push + ox * .7, d.y * push + oy * .7 + .35, d.z * push + oz * .7, .45 + 1.1 * h1, .016 + .026 * h2, 2.4, .5, .95, 1.6, .5);
    }
    this.emitted[k] = L;
  }
  private impactSparks(k: number) {
    const s = this.sparks, g = this.target[k]!, d = this.aim[k]!, t = contactAt(k), last = k === 2, n = this.reduced ? 90 : last ? 420 : 230;
    for (let j = 0; j < n; j++) {
      const h1 = hash(j + 13 * k), h2 = hash(j * 2.3 + 4), a = j * 2.399 + k, out = (2 + 12 * h1) * this.amp(k), up = 2.5 + 11 * h2 * (1 - .4 * h1);
      s.emit(t + .02 * h2, g.x + Math.cos(a) * .3, .25, g.z + Math.sin(a) * .3, Math.cos(a) * out - d.x * 3.4 * h2, up, Math.sin(a) * out - d.z * 3.4 * h2, .5 + 1.05 * h1, .022 + .045 * h2 * h2, 1.5, 9, 1, .6, .5);
    }
    // Embers that hang and drift over the wound.
    for (let j = 0; j < (this.reduced ? 20 : last ? 130 : 70); j++) {
      const h1 = hash(j * 3.1 + k), a = j * 2.399, r = 4.6 * Math.sqrt(hash(j + 40)) * this.amp(k);
      s.emit(t + .12 + 1.1 * h1, g.x + Math.cos(a) * r, .1, g.z + Math.sin(a) * r, 0, .5 + 1.3 * hash(j + 2), 0, 1 + 1.3 * h1, .016 + .02 * hash(j + 7), .6, -.25, .72, 1.1, .25);
    }
    if (!last) return;
    const A = this.hub[k]!;
    this.basis(d);
    const L = A.distanceTo(g);
    for (let j = 0; j < (this.reduced ? 120 : 520); j++) {
      const h1 = hash(j + 700), h2 = hash(j * 1.3 + 90), u = hash(j * 5.7 + 3), a = h2 * TAU, r = .3 + .8 * h1, late = j % 3 ? 1.1 * hash(j + 31) : 0;
      const ox = this.X.x * Math.cos(a) + this.Y.x * Math.sin(a), oy = this.X.y * Math.cos(a) + this.Y.y * Math.sin(a), oz = this.X.z * Math.cos(a) + this.Y.z * Math.sin(a), v = late ? .6 + 1.8 * h1 : 3 + 8 * h1;
      s.emit(t + late, A.x + d.x * L * u + ox * r, A.y + d.y * L * u + oy * r, A.z + d.z * L * u + oz * r, ox * v - d.x * v * .5, oy * v + 1.2, oz * v - d.z * v * .5, .6 + 1.3 * h2, .018 + .034 * h1, 1.7, late ? -.3 : 2.4, late ? .78 : 1, 1.4, .55);
    }
  }

  // ── Poses ──
  private basis(d: THREE.Vector3) { this.X.crossVectors(d, UP).normalize(); this.Y.crossVectors(this.X, d).normalize(); }
  private travel(s: number) { const x = clamp(s / FLIGHT); return .35 * x + .65 * x * x; }

  private orbitPose(i: number, t: number, p: THREE.Vector3, d: THREE.Vector3) {
    const o = this.origin, theta = this.start + this.psiNow + this.off[i]! + this.phi, bob = .1 * Math.sin(1.9 * t + i * 2.1), e = t / ARRIVE;
    let r = RADIUS + .3 * Math.sin(Math.PI * clamp((t - this.lastRelease) / .5)), y = YC + bob;
    if (e < 1.4) { y = lerp(-1.5, YC, easeOutBack(e)) + bob * ease(e); r = lerp(1.2, r, ease(e)); }
    this.angles[i] = theta;
    p.set(o.x + r * Math.cos(theta), y, o.z + r * Math.sin(theta));
    d.set(Math.cos(theta) * Math.sin(LEAN), Math.cos(LEAN), Math.sin(theta) * Math.sin(LEAN));
  }

  /** Charge: out of the ring to the gathering point, tip onto the foes; grows inside the light; a still beat with a slow draw back. */
  private chargePose(k: number, tau: number, p: THREE.Vector3, d: THREE.Vector3) {
    const o = this.origin, g = this.gather[k]!, v = clamp(tau / DETACH), e = smoother(v), theta = this.thetaC[k]! + OMEGA * DETACH * (v - v * v / 2);
    this.aim[k]!.subVectors(this.target[k]!, g).normalize();
    const back = smoother((tau - CHARGE + QUIET) / QUIET), shake = .02 * ease((tau - .7) / .4) * fade(tau, CHARGE - QUIET - .05, .05);
    p.set(lerp(o.x + RADIUS * Math.cos(theta), g.x, e) + shake * Math.sin(tau * 71), lerp(YC, g.y, e) + .5 * Math.sin(Math.PI * v) + shake * Math.sin(tau * 89 + 1), lerp(o.z + RADIUS * Math.sin(theta), g.z, e));
    p.addScaledVector(this.aim[k]!, -BACK[k]! * back);
    d.set(Math.cos(theta) * Math.sin(LEAN), Math.cos(LEAN), Math.sin(theta) * Math.sin(LEAN)).lerp(this.aim[k]!, smoother(tau / (DETACH + .06))).normalize();
    return lerp(ORBIT, GROWN[k]!, smoother((tau - DETACH - .05) / 1.1));
  }

  private guardOf(i: number, p: THREE.Vector3, d: THREE.Vector3, len: number, out: THREE.Vector3) {
    return out.copy(p).addScaledVector(d, -(this.assets.swords[i]!.shape.guard + .035 - .5) * len);
  }

  private place(i: number, p: THREE.Vector3, d: THREE.Vector3, len: number, roll: number) {
    const blade = this.blades[i]!;
    this.Y.copy(d).negate();
    this.X.setFromMatrixColumn(this.host.camera.matrixWorld, 2);
    this.Z.crossVectors(this.X, this.Y);
    if (this.Z.lengthSq() < 1e-4) this.Z.setFromMatrixColumn(this.host.camera.matrixWorld, 0);
    this.Z.normalize();
    this.X.crossVectors(this.Y, this.Z).normalize();
    this.m.makeBasis(this.X, this.Y, this.Z);
    if (roll) this.m.multiply(this.rotY.makeRotationY(roll));
    this.m.scale(this.S.setScalar(len)).setPosition(p);
    blade.matrix.copy(this.m);
    blade.matrixWorldNeedsUpdate = true;
    blade.visible = true;
    this.guardOf(i, p, d, len, this.guardP[i]!);
  }

  /** Light on the paving, through the refraction pass. */
  private lamp(a: THREE.Vector3, b: THREE.Vector3, radius: number, power: number) { this.client.lamp(a, b, radius, power * LIT); }
  /** A flare of a sword that may be fading (`keep` 1 … 0). */
  private glow(keep: number, kind: number, p: THREE.Vector3, size: number, gain: number, aspect = 1, seed = 0) { this.flares.add(kind, p, size, gain * keep, aspect, seed); }

  private draw(t: number) {
    const o = this.origin, p = this.p, d = this.d, c = this.cards, F = this.flares, frame = this.frame, stage = this.host.stage;
    this.kit.time.value = t;
    for (const key of CARD_KEYS) c[key].begin();
    F.begin(); this.bolts.begin();
    this.inflow.hide(); this.body.hide();
    for (const x of [...this.sheaths, ...this.wakes, ...this.fronts, ...this.crowns, ...this.waves]) x.hide();
    this.lampPower[0] = this.lampPower[1] = 0;
    this.client.shown = true;
    this.client.begin();
    // World lamps: down with the first sword, lowest while one gathers, a little back between blows.
    let dark = .6 * ease(t / .55);
    for (let k = 0; k < 3; k++) if (k < this.limit || chargeAt(k) < this.cancelAt) dark = Math.max(dark, ease((t - chargeAt(k)) / .6) * (1 - .3 * ease((t - contactAt(k) - 1.3) / 1.2)));
    dark *= fade(t, this.end - 1.4, 1.3);
    const level = 1 - (1 - DARK) * dark;
    stage.dim.ask(this, { light: level, props: level, sky: 1, grade: dark });
    /** Of a sword that will never fire: 1 … 0. */
    const keep = fade(t, this.cancelAt, CANCEL);
    const on = this.veil.u.uOn!.value as THREE.Vector3;
    for (let i = 0; i < 3; i++) {
      const k = this.launchOf[i]!, u = this.blades[i]!.material.uniforms;
      this.blades[i]!.visible = false;
      u.uGlow!.value = 1; u.uHot!.value = 0; u.uCool!.value = 0; u.uErode!.value = 0; u.uBody!.value = 1;
      if (k < 0 || t < chargeAt(k)) {
        this.orbitPose(i, t, p, d);
        const calm = (this.launchOf.some((q, j) => j !== i && q >= 0 && t >= chargeAt(q) && t < releaseAt(q)) ? .82 : 1) * keep;
        on.setComponent(i, ease((t - .25) / .5) * keep);
        this.state[i] = keep <= 0 ? "gone" : keep < 1 ? "fade" : t < ARRIVE ? "emerge" : "orbit";
        if (keep <= 0) continue;
        this.place(i, p, d, ORBIT, .35 * Math.sin(.9 * t + i * 1.7));
        u.uErode!.value = Math.max(fade(t, .05, .4) * .95, 1 - keep);
        u.uGlow!.value = calm;
        u.uHot!.value = .3 * fade(t, .2, .6);
        this.lamp(this.a.copy(p).setY(.7), this.b.copy(p).setY(2.4), 1.5, 5.5 * calm * ease(t / .4));
        // A thin lens line slides through each blade now and then.
        const g = this.guardP[i]!, beat = bump(((t * .42 + i * .37) % 1) / .3);
        F.add(2, g, 1.9, .3 * beat * calm, .03, i); F.add(2, this.q.copy(g).addScaledVector(d, 1.1), 1.5, .22 * beat * calm, .026, i);
        F.add(0, g, .8, .28 * calm);
        continue;
      }
      on.setComponent(i, fade(t, chargeAt(k), .35));
      const tau = t - chargeAt(k), s = t - releaseAt(k), last = k === 2;
      if (k >= this.limit) {
        // Cancelled while it gathered: it stops where it was, the light leaves it.
        this.state[i] = keep > 0 ? "fade" : "gone";
        if (keep <= 0) continue;
        const stopped = this.cancelAt - chargeAt(k), len = this.chargePose(k, Math.min(tau, stopped), p, d);
        this.place(i, p, d, len, .3 * Math.sin(Math.min(tau, stopped) * 2.2 + .6));
        u.uErode!.value = 1 - keep;
        this.charge(k, i, Math.max(stopped, Math.min(tau, CHARGE - QUIET - .07)), p, d, len, frame, keep);
        continue;
      }
      if (s < 0) {
        const len = this.chargePose(k, tau, p, d);
        this.place(i, p, d, len, .3 * Math.sin(tau * 2.2 + .6));
        this.state[i] = tau < DETACH ? "detach" : tau < CHARGE - QUIET ? "gather" : "quiet";
        this.charge(k, i, tau, p, d, len, frame, 1);
        continue;
      }
      if (t < contactAt(k) && !last) {
        const x = this.travel(s), len = lerp(GROWN[k]!, FLOWN[k]!, ease(s / FLIGHT));
        d.copy(this.aim[k]!);
        p.copy(this.tip0[k]!).lerp(this.target[k]!, x).addScaledVector(d, -.5 * len);
        this.place(i, p, d, len, .3);
        u.uHot!.value = .34;
        this.state[i] = "fly";
      } else {
        // Planted along the line it flew; the third is drawn out to the giant sword the light was hiding.
        const im = t - contactAt(k), span = this.hub[k]!.distanceTo(this.target[k]!);
        const len = last ? lerp(GROWN[2], span * 1.13, ease(s / FLIGHT)) : FLOWN[k]!;
        d.copy(this.aim[k]!);
        p.copy(this.tip0[k]!).lerp(this.target[k]!, this.travel(s)).addScaledVector(d, -.5 * len + (last ? .06 : BURY) * len * ease(im / .07));
        const gone = last ? clamp((im - .7) / 1.5) : clamp((im - .7) / 1.7);
        if (gone < 1) this.place(i, p, d, len, .3);
        u.uHot!.value = last ? .42 * fade(im, .5, .9) : .3 * fade(im, 0, .6);
        u.uGlow!.value = last ? 1.1 : 1;
        u.uCool!.value = .85 * ease((im - .45) / (last ? 1.6 : 1.7));
        u.uErode!.value = gone;
        u.uBody!.value = last ? 2.6 : 1;
        this.state[i] = im < 0 ? "fly" : gone < 1 ? "planted" : "gone";
        if (!last && gone < 1 && im >= 0) this.lamp(this.a.copy(this.target[k]!).setY(.4), this.b.copy(p), 2, 5 * (1 - gone));
      }
    }
    const vu = this.veil.u;
    (vu.uO!.value as THREE.Vector3).copy(o); (vu.uAng!.value as THREE.Vector3).set(this.angles[0]!, this.angles[1]!, this.angles[2]!);
    vu.uR!.value = RADIUS + .05; vu.uGain!.value = (this.reduced ? .5 : .85) * ease((t - .3) / .4);
    this.veil.mesh.visible = t < releaseAt(2) && keep > 0;
    for (let k = 0; k < 3; k++) {
      const s = t - releaseAt(k), age = t - contactAt(k), fired = k < this.limit;
      if (fired && s >= 0) this.shot(k, s, frame);
      this.ages[k] = age;
      this.cools[k] = fade(age, 2.6, 1.3) * fade(t, this.end - .5, .5);
      if (fired && age >= 0) this.impact(k, age, frame);
    }
    this.rocks.update(this.ages, this.cools, this.reduced, c.smoke, this.host.camera);
    F.end(); this.bolts.end(); this.sparks.flush();
    for (const key of CARD_KEYS) { const pool = c[key]; pool.end(); pool.mesh.visible = pool.count > 0; }
    stage.lamps.set(this, 0, this.bulbAt[0], this.kit.tone.light, this.lampPower[0]!, 15);
    stage.lamps.set(this, 1, this.bulbAt[1], this.kit.tone.light, this.lampPower[1]!, 17);
    // Reduced motion: no bent air. The light on the paving stays.
    if (this.reduced) for (const mesh of this.client.warp.children) mesh.visible = false;
  }

  /** One of the cast's two lamps in the world; the strongest ask of the frame wins. */
  private bulb(i: 0 | 1, at: THREE.Vector3, up: number, power: number) {
    if (power <= this.lampPower[i]!) return;
    this.lampPower[i] = power;
    this.bulbAt[i]!.copy(at).setY(Math.max(.9, at.y) + up);
  }

  private charge(k: number, i: number, tau: number, p: THREE.Vector3, d: THREE.Vector3, len: number, frame: number, keep: number) {
    const hub = this.guardP[i]!, last = k === 2, big = last ? 1.35 : 1, u = this.blades[i]!.material.uniforms;
    const quiet = ease((tau - CHARGE + QUIET + .07) / .07), live = 1 - quiet;
    const born = tau - DETACH + .03;                                  // the ball of light opens as the sword arrives
    const ball = born > 0 ? (ease(born / .07) * .35 + .65 * fade(born, .07, .38)) * fade(born, .25, .6) : 0;
    const build = ease((tau - DETACH) / 1.2) * live;
    u.uHot!.value = (.04 + .5 * ball + .12 * build * (.75 + .25 * Math.sin(tau * 31)) + .05 * quiet) * keep;
    // Glow at the guard: a flash, a breath, then steady gathering.
    this.glow(keep, 1, hub, 1.9 * big * (.55 + .45 * ball), .95 * ball, 1, k + tau);
    this.glow(keep, 0, hub, 3.4 * big, .7 * ball + .16 * build);
    this.glow(keep, 1, hub, (.34 + .22 * build) * big, .75 * build * (.85 + .15 * Math.sin(tau * 43)), 1, tau);
    this.glow(keep, 0, p, len * .5, .1 * live * ease(tau / .3) + .05 * quiet);
    // Thin horizontal lens lines at the guard, mid-blade and near the point.
    this.glow(keep, 2, hub, 3.4 * big * (.5 + .5 * ball), .8 * ball + .3 * build * (.7 + .3 * Math.sin(tau * 23)), .035, k);
    for (let j = 0; j < 3; j++) {
      this.q.copy(hub).addScaledVector(d, len * (.17 + .2 * j));
      this.glow(keep, 2, this.q, (1.8 - .35 * j) * big, (.16 + .3 * bump(((tau * 1.7 + j * .37) % 1) / .5)) * build, .03, j);
    }
    this.basis(d);
    this.inflow.u.uScale!.value = 1;
    this.inflow.show(hub, this.X, this.Y, d, tau, live > .01 ? 1.15 * live * keep : 0);
    // Small arcs crawl on the steel.
    if (build > .1 && !this.reduced) for (let j = 0; j < (last ? 4 : 2); j++) {
      const phase = Math.floor(frame / 5) + j * 13 + k * 71;
      if (hash(phase) > .72) continue;
      const u0 = .5 * hash(phase + 3), a = this.a.copy(hub).addScaledVector(d, len * (u0 * .5 - .06)), b = this.b.copy(a).addScaledVector(d, len * (.2 + .24 * hash(phase + 5)));
      this.w.copy(this.X).multiplyScalar(j % 2 ? 1 : -1).addScaledVector(this.Y, .5).normalize();
      this.bolts.arc(a, b, this.w, .16 + .2 * hash(phase + 1), .2, .045 * big, build * .85 * keep, .93, phase, frame, last ? 1 : 0);
    }
    const lit = 6 + 12 * ball + 5 * build;
    this.lamp(this.a.copy(p).addScaledVector(d, -.45 * len), this.b.copy(p).addScaledVector(d, .45 * len), 1.9 + .8 * ball, lit * ease(tau / .3) * (1 - .3 * quiet) * keep);
    this.bulb(0, hub, .9, (12 + 26 * ball + 10 * build) * ease(tau / .3) * keep);
  }

  /** Release and flight. Everything starts at full strength on the release frame. */
  private shot(k: number, s: number, frame: number) {
    const F = this.flares, hub = this.hub[k]!, d = this.aim[k]!, last = k === 2, big = last ? 1.6 : 1, gain = this.reduced ? .6 : 1, seed = this.seed + k * 7.3;
    const x = this.travel(s), tip = this.a.copy(this.tip0[k]!).lerp(this.target[k]!, x), im = s - FLIGHT, len = last ? lerp(GROWN[2], 11, ease(s / FLIGHT)) : FLOWN[k]!;
    if (s < .3) {
      const f = fade(s, .02, .14);
      if (last) {
        const white = s < .034 ? 1 : .8 * fade(s, .034, .075);
        F.add(1, hub, 6.6, 1.25 * white, 1, seed); F.add(3, hub, 9, .9 * fade(s, .03, .2), 1, seed); F.add(0, hub, 9, .85 * fade(s, .05, .24));
        F.add(2, hub, 16, 1.5 * fade(s, .05, .24), .03, 1);
      } else {
        F.add(1, hub, 1.95 * (1 - .4 * ease(s / .15)), 1.05 * f, 1, seed); F.add(3, hub, 3.4, .85 * fade(s, 0, .12), 1, seed); F.add(0, hub, 3.2, .55 * fade(s, .03, .2));
        F.add(2, hub, 6.5, 1.25 * fade(s, .04, .2), .03, 1);
      }
      if (last && !this.reduced) {
        const at = this.q.copy(hub).project(this.host.camera);
        this.client.blur(.32 * fade(s, .03, .2), at.x * .5 + .5, at.y * .5 + .5);
      }
    }
    // The bell of pressed air: opens in six frames, tears for twenty.
    const open = 1 - (1 - clamp(s / .3)) ** 2.6, tear = .4 + .66 * ease((s - .04) / .42);
    if (s < .5) this.fronts[k]!.set(this.q.copy(hub).addScaledVector(d, .5 * big), d, { r: (.7 + 2.1 * open) * big, l: (1 + 2 * open) * big, bow: .62, tear, gain: 1.3 * gain, heat: 1.12 - .4 * ease(s / .4), shell: 2.6, bend: .02 * WARP_GAIN * fade(s, .2, .28), seed });
    this.lamp(this.b.copy(hub), this.q.copy(hub).addScaledVector(d, 1), 2.6 * big, 19 * fade(s, .02, .3));
    if (im < .02) {
      // Glass point ahead of the steel, long taper behind it.
      const head = this.p.copy(tip).addScaledVector(d, len * .3 * (1 - x * .8)), back = Math.min(len * 2.9, head.distanceTo(hub) + .4);
      if (head.y < .05) head.addScaledVector(d, (head.y - .05) / Math.max(.05, -d.y));
      if (!last) this.sheaths[k]!.set(head, this.q.copy(head).addScaledVector(d, -back), .5, 1, 0, 0, seed);
      this.lamp(this.b.copy(tip), this.q.copy(tip).addScaledVector(d, -len * 1.2), 2.4 * big, 14);
      this.bulb(0, this.q.copy(tip).addScaledVector(d, -1.5), 2.4, 24);
    } else if (im < .12 && !last) {
      const head = this.p.copy(this.target[k]!).setY(.06);
      this.sheaths[k]!.set(head, this.q.copy(head).addScaledVector(d, -len * 2.6), .5, .9 * fade(im, 0, .12), ease(im / .12) * .8, 0, seed);
    }
    // Path wake: refracting plates and a beaded hairline that bends and breaks.
    if (s < 1.15 && !last) this.wakes[k]!.set(im < 0 ? tip : this.p.copy(this.target[k]!).setY(.1), hub, .85, 1 * fade(s, .5, .6), ease((s - .2) / .8), .55 * ease((s - .1) / .9), seed, .95 * WARP_GAIN, im < 0 ? Math.min(.9, len * 1.02 / Math.max(.1, tip.distanceTo(hub))) : Math.min(.9, len * .8 / Math.max(.1, this.target[k]!.distanceTo(hub))));
    if (last) this.giant(s, im, frame);
  }

  /** The third sword's body of light: whole for 0.7 s, then torn into threads that cool from gold to violet-red. */
  private giant(s: number, im: number, frame: number) {
    const A = this.a.copy(this.hub[2]!).addScaledVector(this.aim[2]!, -.8), B = this.b.copy(this.target[2]!).setY(.35), d = this.aim[2]!, gain = this.reduced ? .6 : 1;
    const grow = Math.max(.25, this.travel(s)), erode = ease((im - .42) / 1.5), cool = ease((im - .3) / 1.4), white = fade(s, .035, .09);
    if (im < 2.1) this.body.set(A, B, grow, BODY_WIDTH * (1 - .2 * ease(im / .5)), (.55 + .45 * ease((im - .06) / .16)) * gain * (.72 + .28 * fade(im, .25, .4)) * fade(im, 1.5, .6), erode, cool, white * .8, 1);
    const L = A.distanceTo(B);
    this.lamp(A, this.q.copy(A).lerp(B, grow), 3, 30 * fade(im, .05, .5) * (1) + 9 * fade(im, .5, 1.3));
    this.bulb(0, this.q.copy(A).addScaledVector(d, L * .3), 2.2, 40 * fade(im, .1, .9) + 9 * fade(im, .8, 1));
    // Lightning winds round the body: thick at the guard, eight arcs at the height, the last ones thin.
    const power = fade(im, .4, .6);
    if (power > .02 && im > -.06) {
      this.basis(d);
      const X = this.X.clone(), Y = this.Y.clone(), n = this.reduced ? 4 : 9;
      for (let j = 0; j < n; j++) {
        const id = j * 17 + Math.floor((frame + j * 3) / 9) * 31, a0 = hash(id) * TAU, u0 = .02 + .34 * hash(id + 1), u1 = Math.min(1, u0 + .42 + .5 * hash(id + 2)), out = this.w.copy(X).multiplyScalar(Math.cos(a0)).addScaledVector(Y, Math.sin(a0) * .8 + .25).normalize();
        const flick = hash(Math.floor(frame / 2) + j * 9) > .16 ? 1 : .35;
        this.bolts.arc(this.p.copy(A).addScaledVector(d, L * u0), this.q.copy(A).addScaledVector(d, L * u1), out, (1.1 + 1.7 * hash(id + 3)) * (.8 + .2 * power), .75, (j < 3 ? .15 : .085) * (.35 + .65 * power), power * flick, .97, id, frame, j % 2 ? 2 : 1);
      }
      // Three arcs spring back off the guard.
      if (im < .5) for (let j = 0; j < 4; j++) {
        const id = 400 + j * 23 + Math.floor(frame / 7) * 11, a0 = j * TAU / 4 + hash(id), out = this.w.copy(X).multiplyScalar(Math.cos(a0)).addScaledVector(Y, Math.sin(a0)).normalize();
        const hub = this.hub[2]!;
        this.bolts.arc(this.p.copy(hub), this.q.copy(hub).addScaledVector(out, 2.4 + 1.6 * hash(id + 1)).addScaledVector(d, -1.2 - 1.6 * hash(id + 2)), d, .3, .5, .13, fade(im, .15, .35), .97, id, frame, 1);
      }
    }
    // The guard burns through the light for a while.
    this.flares.add(1, this.hub[2]!, 1.3, .8 * fade(im, .03, .4), 1, s);
    this.flares.add(0, this.hub[2]!, 4.4, .45 * fade(im, .2, .9));
    this.flares.add(2, this.hub[2]!, 9, .85 * fade(im, .1, .7), .028, 1);
  }

  private crack(pool: LightCards, g: THREE.Vector3, size: number, angle: number, age: number, alpha: number, k: number) {
    this.seam[0] = .4 * (1 - (1 - clamp(age / .22)) ** 2.4);
    this.seam[1] = .28 * fade(age, .5, 2.6) + .72 * Math.exp(-Math.max(0, age - .1) * 1.7);
    this.seam[2] = k * .31 + angle;
    pool.ground(this.p.copy(g).setY(.06 + .01 * k), size, alpha, 0, angle, this.seam);
  }

  private impact(k: number, age: number, frame: number) {
    const F = this.flares, c = this.cards, light = this.kit.tone.light, g = this.target[k]!, d = this.aim[k]!, amp = this.amp(k), ring = this.ring(k), last = k === 2, gain = this.reduced ? .6 : 1, cool = this.cools[k]!, seed = this.seed + k * 5.1, cam = this.host.camera;
    const at = this.q.copy(g).setY(.5);
    if (age < .5) {
      F.add(1, at, (last ? 1.5 : 2) * amp * (.8 + .3 * ease(age / .1)), 1.1 * gain * fade(age, .02, .09), 1, seed);
      F.add(3, at, (last ? 7.6 : 6.4) * amp, .9 * gain * fade(age, .02, .16), 1, seed + 2);
      F.add(0, at, 5.6 * amp, .42 * gain * fade(age, .03, .36));
      F.add(2, at, 8 * this.scale[k]!, .9 * gain * fade(age, .02, .16), .026, 1);
    }
    // The blast wave: a low bell of torn air running over the paving, and a crown thrown back up the line.
    const run = 1 - (1 - clamp(age / .5)) ** 2.4;
    if (age < .62) this.waves[k]!.set(this.p.copy(g).setY(.15 + 1.1 * run), UP, { r: 1 + ring * run, l: .1 + 1.05 * run, bow: 1, tear: .22 + .85 * ease((age - .06) / .5), gain: 1.2 * gain * (.15 + .85 * ease((age - .03) / .1)), heat: 1.02 - .45 * ease(age / .5), shell: 3.2, wild: 1.7, freq: 3, bend: .03 * WARP_GAIN * fade(age, .25, .33), seed });
    if (age < .5) this.crowns[k]!.set(this.p.copy(g).setY(.1), this.w.copy(d).setY(-.42).normalize(), { r: (.8 + 3.1 * run) * amp, l: (.9 + 3.3 * run) * amp, bow: .7, tear: .3 + .8 * ease((age - .02) / .36), gain: 1.2 * gain * (.25 + .75 * ease(age / .07)), heat: 1.1 - .5 * ease(age / .4), shell: 3.4, bend: .018 * WARP_GAIN * fade(age, .2, .28), seed: seed + 3 });
    // Ground: scorch, molten seams that cool for more than two seconds.
    c.scar.ground(this.p.copy(g).setY(.036 + .002 * k), 8.6 * amp, .8 * cool * ease(age / .05), 0, seed, [.03, .022, .018]);
    this.crack(c.fault, g, 9.6 * amp, hash(seed) * TAU, age, .95 * cool, k);
    if (last) {
      this.crack(c.fault2, g, 12.5 * this.scale[k]!, hash(seed + 2) * TAU, age - .02, .9 * cool, k);
      const mid = this.a.copy(this.hub[2]!).lerp(g, .72).setY(0);
      this.crack(c.branch, mid, 11 * this.scale[k]!, Math.atan2(-d.z, d.x), age - .03, .8 * cool, k);
    }
    // Arcs crawl over the ground out of the wound.
    if (age < .55 && !this.reduced) for (let j = 0; j < (last ? 7 : 5); j++) {
      const id = 900 + k * 57 + j * 19 + Math.floor((frame + j * 2) / 6) * 13, a = j * 2.399 + hash(id), R = (2.4 + 3 * hash(id + 1)) * amp;
      this.bolts.arc(this.a.copy(g).setY(.25), this.b.set(g.x + Math.cos(a) * R, .12, g.z + Math.sin(a) * R), UP, .5 + .5 * hash(id + 2), .45, .1 * amp, fade(age, .1, .42) * .9, .92, id, frame, 1);
    }
    // Thin dust: dark, lit gold from inside for a moment, never a wall.
    for (let j = 0; j < (this.reduced ? 5 : last ? 13 : 10); j++) {
      const h1 = hash(j + 13 * k), local = age - .04 - .008 * j;
      if (local <= 0 || local > 1.7) continue;
      const a = j * 2.399 + seed, dist = (.8 + (2.8 + 3 * hash(j * 3)) * (1 - Math.exp(-local * 3))) * amp, glow = fade(local, .05, .5);
      const tint: [number, number, number] = [.11 + .55 * glow * light.r, .1 + .42 * glow * light.g, .095 + .3 * glow * light.b];
      this.p.set(g.x + Math.cos(a) * dist, .35 + .8 * ease(local / .8) + .3 * h1, g.z + Math.sin(a) * dist);
      if (Math.hypot(this.p.x - this.origin.x, this.p.z - this.origin.z) < 2.6) continue;
      c.smoke.billboard(cam, this.p, 2.1 + 3 * ease(local / 1.1) + .8 * h1, .4 * ease(local / .08) * fade(local, .3, 1.35), 0, j * 1.3, tint);
    }
    const ember = fade(age, .4, 2.4);
    this.lamp(this.a.copy(g).setY(.7), this.b.copy(g).setY(1.2), 3.6 * amp, 24 * fade(age, .03, .4) + 5 * ember);
    this.bulb(1, g, 2.6, 52 * amp * fade(age, .03, .5) + 7 * ember);
  }
  dispose() {
    this.clear();
    this.client.leave();
    this.rocks.dispose();
    this.kit.dispose();
    this.group.removeFromParent();
  }
}

const SKILL = "hoi-kiem-ho-than";

/** The skill's view: loads the models and pictures once, keeps two casts, follows the sim's events. */
export class SwordGuardV17 implements SkillFx {
  readonly ready: Promise<void>;
  private readonly casts: GuardV17Cast[] = [];
  private readonly held: string[] = [];
  private assets: GuardV17Assets | null = null;
  private won = false;
  private settled = false;
  private serial = 0;
  private disposed = false;

  constructor(private readonly host: SkillViewHost, load: (host: SkillViewHost, held: string[]) => Promise<GuardV17Assets> = loadGuardV17) {
    this.ready = load(host, this.held).then(async assets => {
      this.assets = assets;
      if (this.disposed) return;
      for (let i = 0; i < GUARD_V17_CASTS; i++) {
        const cast = new GuardV17Cast(host, assets);
        cast.reduced = host.reduced();
        this.casts.push(cast);
        // compile() only walks visible objects: show the hidden pools while the match prepares.
        const shown: [THREE.Object3D, boolean][] = [];
        cast.group.traverse(o => { shown.push([o, o.visible]); o.visible = true; });
        const textures = i ? [] : [...Object.values(assets.maps), ...assets.swords.map(s => s.map), ...assets.rocks.mineral ? [assets.rocks.mineral] : [], host.stage.noise.ensure()];
        try { await host.warm(cast.group, textures); }
        finally { if (!cast.active) for (const [o, visible] of shown) o.visible = visible; }
        if (this.disposed) return;
      }
    }).finally(() => { if (this.disposed) this.release(); });
  }

  /** Casts on screen. */
  get casting(): number { return this.casts.filter(c => c.active).length; }
  get live(): boolean { return this.casting > 0; }
  get capacity(): number { return this.casts.length; }
  get landed(): boolean { return this.won && this.casts.some(c => c.active && c.struck > 0); }

  onEvent(e: SkillEvent): void {
    if (e.skill !== SKILL || !e.aegis || !this.casts.length) return;
    if (e.stage === "aegis-open") {
      this.won = false;
      (this.casts.find(c => !c.active) ?? this.casts.reduce((a, b) => a.castTick <= b.castTick ? a : b)).cast(e, ++this.serial);
    } else this.casts.find(c => c.active && c.castId === e.aegis!.castId)?.onEvent(e);
  }

  frame(world: World, info: FrameInfo): void {
    if (this.won) return;
    for (const cast of this.casts) if (cast.active) cast.advance(world.tick - 1 + info.alpha, info);
  }

  /** `won`: a cast with a blast on the ground plays on; which ones is known at the first `playOut`, with the winning tick's events. */
  clear(won = false): void {
    if (won) { if (!this.won) this.settled = false; this.won = true; return; }
    this.won = false;
    for (const cast of this.casts) if (cast.active) cast.clear();
  }

  playOut(_world: World, info: FrameInfo, events: readonly SimEvent[]): void {
    for (const e of events) if (e.type === "skill-fx") { if (e.stage !== "aegis-open") this.onEvent(e); }
    for (const cast of this.casts) {
      if (!cast.active) continue;
      if (!this.settled && cast.struck === 0) cast.clear(); else cast.play(info.dt);
    }
    this.settled = true;
  }

  setReduced(on: boolean): void { for (const cast of this.casts) cast.reduced = on; }

  private release(): void {
    for (const cast of this.casts) cast.dispose();
    this.casts.length = 0;
    if (this.assets) {
      for (const { map, shape } of this.assets.swords) { map.dispose(); shape.geometry.dispose(); }
      this.assets.rocks.dispose();
      this.assets = null;
    }
    for (const url of this.held.splice(0)) this.host.stage.textures.release(url);
  }
  dispose(): void { if (this.disposed) return; this.disposed = true; this.release(); }
}

/** `held` names every shared texture asked for, so a failed load gives them back too. */
async function loadGuardV17(host: SkillViewHost, held: string[]): Promise<GuardV17Assets> {
  const gltf = gameModels;
  const maps = CARD_KEYS.map(async key => { held.push(cardUrl(key)); return [key, await host.stage.textures.acquire(cardUrl(key))] as const; });
  const swords = SWORDS.map(async ([, wide], i) => {
    const { scene } = await gltf.loadAsync(GUARD_V17_ART.swords[i]!);
    scene.updateMatrixWorld(true);
    const mesh = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const shape = prepareBlade(mesh), map = mesh.material.map!;
    // Slim models: a touch more blade to read at the play distance.
    shape.geometry.scale(1, 1, wide);
    mesh.geometry.dispose(); mesh.material.dispose();
    return { map, tones: mapTones(map), shape: { ...shape, half: shape.half * wide } };
  });
  const [cards, blades, rocks] = await Promise.all([Promise.all(maps), Promise.all(swords), loadRocks()]);
  return { maps: Object.fromEntries(cards) as Record<Card, THREE.Texture>, swords: blades, rocks };
}
