// Source: games/.wt-ic-lab-all/src/view/skills/crescent-barrage.ts (approved v13, 23/11/2026; authoritative sim events, fixed game pools).
import * as THREE from "three";
import type { SimEvent } from "../../content/types";
import { ONE_FRAME, type FlipbookPlayer, type FlipbookPool, type FlipOptions } from "./flipbook";
import { crescentMatter, heldCrescent, layFlat } from "./crescent-parts";
import { CrescentTrail } from "./crescent-trail";
import type { Rand } from "./fxkit";

export interface CrescentHost {
  readonly flipbooks: FlipbookPlayer;
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  readonly rand: Rand;
  time: number;
  /** Uploads a texture and compiles a material before the first cast (no first-cast stall). */
  warm?: (object: THREE.Object3D, texture?: THREE.Texture) => void;
}
export const CRESCENT_POOL = { bodies: 24, trails: 24, spawn: 32, sparks: 32, sparkle: 160, small: 8 } as const;
type Event = Extract<SimEvent, { type: "skill-fx" }>;
/** One fade envelope for the entire body and its entire trail (never edges-to-centre), eased over the last 0.4 s. */
export const FADE_S = 0.4;
export function barrageFade(age: number, full = 0.75): number {
  if (age < 0 || age >= full) return 0;
  const tail = Math.max(0, Math.min(1, (age - (full - FADE_S)) / FADE_S));
  return Math.min(1, age / 0.1) * (1 - tail * tail * tail * (tail * (tail * 6 - 15) + 10));
}
const FOLDER = "metal";
const JADE = new THREE.Color(0.45, 1.0, 0.82);
/** Three size and thickness classes for waves 1–3 (judges 23/11: one shape and size read as copy-paste). */
const CLASSES = [{ size: 0.72, thick: 1.15 }, { size: 1.0, thick: 1.3 }, { size: 1.32, thick: 1.55 }] as const;
const GOLD = new THREE.Color(1.0, 0.86, 0.6);
const COOL = new THREE.Color(0.7, 0.92, 1.0);
const SEAL_TINT = new THREE.Color(0.75, 0.95, 1.0);
const IDS = {
  /** The broad energy variant of body A (Firefly i2v from its still, 23/11/2026; metal-crescent-thick kept in the library). */
  body: "metal-crescent-broad",
  spawn: "metal-cb-spawn",
  sparks: "metal-cb-sparks",
  charge: "metal-charge",
  seal: "metal-caster-seal",
  sparkle: "metal-sparkle",
  mark: "metal-ground-mark",
  release: "metal-release",
  ring: "metal-ring-burst",
} as const;
type Part = keyof typeof IDS;
/** Crescent-shaped cuts left at impact points (drawn from the body pool's extra cards). */
const CUTS = 8;
const CUT_S = 0.2;

export const BARRAGE = {
  chargeS: 0.25,
  rangeM: 18,
  speed: 24,
  fadeS: FADE_S,
  widthM: 2.0,
  heavyWidthM: 2.2,
  height: 0.95,
  /** The drawn crescent over its hit width (the art's soft horns and halo sit inside the card). */
  drawScale: 1.75,
  cooldownS: 11,
  /** Typed damage per crescent (W) and the caps per cast (canon: area skill caps). */
  wordW: 0.22,
  heavyW: 0.32,
  castCapW: 3.6,
  beastCapW: 1.2,
  pierce: 4,
} as const;

interface Wave { readonly t: number; readonly gapMs: number; readonly angles: readonly number[]; readonly heavy: boolean; readonly cross: boolean }
/**
 * The choreography (s after the charge; degrees, + = to the right of the aim). Waves 1–3 widened to ±75° with uneven gaps
 * (owner 23/11/2026: "Nới rộng, không đều"); every angle ≥ 4° from all of the previous wave's, neighbours ≥ 16° apart.
 */
export const WAVES: readonly Wave[] = [
  { t: 0.0, gapMs: 45, angles: [-71, -38, -9, 24], heavy: false, cross: false },
  { t: 0.3, gapMs: 40, angles: [75, 47, 18, -15, -52], heavy: false, cross: false },
  { t: 0.56, gapMs: 35, angles: [-62, 70, -27, 33], heavy: false, cross: true },
  { t: 0.82, gapMs: 38, angles: [0, -22, 22, -44, 44, -66, 66], heavy: true, cross: false },
];
export const BARRAGE_COUNT = WAVES.reduce((n, w) => n + w.angles.length, 0);

/** A fixed stratified jitter in [−1, 1] (no runtime re-roll: neighbours never clump, casts differ by `seed`). */
function jit(i: number, k: number, seed: number): number {
  const s = Math.sin((i + 1) * 12.9898 + (k + 1) * 78.233 + seed * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

interface Shot {
  live: boolean; t0: number; ox: number; oz: number; hx: number; hz: number;
  curve: number; speed: number; width: number; bright: number; frameOff: number;
  heavy: boolean; look: number; thick: number; dist: number; trail: number; spawned: boolean;
  bodyFade: number; trailFade: number;
}
export class CrescentBarrage {
  private t = 0;
  private start = -100;
  private lastInflow = -1;
  private cx = 0;
  private cz = 0;
  private ax = 0;
  private az = -1;
  private readonly shots: Shot[] = [];
  private readonly pools: Partial<Record<Part, FlipbookPool>> = {};
  private readonly trails: CrescentTrail[] = [];
  private readonly o: FlipOptions = {};
  private readonly cuts = Array.from({ length: CUTS }, () => ({ t0: -100, x: 0, z: 0, rot: 0, size: 1 }));
  private cutNext = 0;
  private readonly held = { alpha: 0, turn: 0 };
  private readonly v = new THREE.Vector3();
  private readonly unwatch: () => void;
  readonly audit = { drawn: 0, recycled: 0, peakBodies: 0, peakTrails: 0 };
  readonly ready: Promise<void>;

  constructor(private readonly stage: CrescentHost) {
    for (let i = 0; i < CRESCENT_POOL.bodies; i += 1) this.shots.push({ live: false, t0: 0, ox: 0, oz: 0, hx: 0, hz: -1, curve: 0, speed: 24, width: 2, bright: 1, frameOff: 0, heavy: false, look: 1, thick: 1, dist: 0, trail: i, spawned: false, bodyFade: 0, trailFade: 0 });
    const lib = stage.flipbooks.library(FOLDER);
    this.unwatch = lib.watch(id => this.adopt(id));
    this.ready = lib.load?.() ?? Promise.resolve();
  }

  private adopt(id: string): void {
    const part = (Object.keys(IDS) as Part[]).find(p => IDS[p] === id);
    if (part === undefined || this.pools[part] !== undefined) return;
    const e = this.stage.flipbooks.library(FOLDER).get(id);
    if (e === null) return;
    const order = part === "mark" || part === "seal" || part === "ring" ? 5 : part === "body" ? 12 : 13;
    const capacity = part === "body" ? CRESCENT_POOL.bodies + CUTS : part === "sparkle" ? CRESCENT_POOL.sparkle : part === "sparks" || part === "spawn" ? CRESCENT_POOL.spawn : CRESCENT_POOL.small;
    const pool = this.stage.flipbooks.pool(FOLDER, id, { mode: e.meta.mode, capacity, renderOrder: order });
    // These authored cards have no back-face lighting; render each transparent plane once.
    pool.mesh.material.forceSinglePass = true;
    if (part === "mark" || part === "seal" || part === "ring") layFlat(pool);
    this.pools[part] = pool;
    this.stage.warm?.(pool.mesh, e.texture);
    if (part === "body") {
      const matter = crescentMatter(e.meta, e.texture, { core: [1, 1, 1], edge: [0.82, 0.92, 0.9], body: [0.35, 0.55, 0.55], soot: [0, 0, 0] });
      for (let i = 0; i < CRESCENT_POOL.trails; i += 1) {
        const trail = new CrescentTrail(matter, 11, 10, { fadeS: FADE_S });
        trail.wholeFade = true;
        trail.mesh.material.forceSinglePass = true;
        this.trails.push(trail);
        this.stage.layer.add(trail.mesh);
      }
      if (this.trails[0] !== undefined) this.stage.warm?.(this.trails[0].mesh);
    }
  }

  onEvent(event: Event): void {
    const meta = event.crescent;
    if (meta === undefined || event.skill !== "nguyet-nhan-lien-hoan") return;
    if (event.stage === "crescent-charge") {
      this.start = meta.castTick / 60;
      this.lastT = -1;
      this.lastInflow = -1;
      this.cx = event.x; this.cz = event.z;
      const dx = event.toX - event.x, dz = event.toZ - event.z;
      const len = Math.hypot(dx, dz) || 1;
      this.ax = dx / len; this.az = dz / len;
      this.stage.rand.reseed(meta.castId);
    } else if (event.stage === "crescent-launch") {
      let s = this.shots.find(shot => !shot.live);
      if (s === undefined) {
        s = this.shots.reduce((old, shot) => shot.t0 < old.t0 ? shot : old);
        this.trails[s.trail]?.clear();
        this.audit.recycled += 1;
      }
      const i = meta.shot, seed = meta.castId;
      const angle = jit(i, 0, seed) * 2 * Math.PI / 180;
      const dx = event.toX - event.x, dz = event.toZ - event.z;
      const len = Math.hypot(dx, dz) || 1;
      const c = Math.cos(angle), sn = Math.sin(angle);
      s.hx = (dx * c - dz * sn) / len; s.hz = (dz * c + dx * sn) / len;
      s.ox = event.x; s.oz = event.z;
      s.t0 = meta.launchTick / 60 + 0.006 * jit(i, 1, seed);
      s.curve = (3 * jit(i, 2, seed) + Math.sign(meta.angleMdeg) * 1.5) * Math.PI / 180;
      s.speed = 24 * (1 + 0.06 * jit(i, 3, seed));
      s.width = meta.widthMm / 1000; // The sim owns the widened footprint.
      s.heavy = meta.wave === 3;
      const cls = CLASSES[(i + seed) % 3]!;
      s.look = s.heavy ? (meta.angleMdeg === 0 ? 3 : 1.5) : cls.size * (1 + 0.06 * jit(i, 7, seed));
      s.thick = s.heavy ? 1.45 : cls.thick;
      s.bright = (s.heavy ? 1 : 0.88) * (1 + 0.06 * jit(i, 5, seed));
      s.frameOff = Math.abs(jit(i, 6, seed)) * 3;
      s.live = true; s.spawned = false; s.dist = 0;
      s.bodyFade = s.trailFade = 0;
    } else if (event.stage === "crescent-hit") {
      const dx = event.toX - event.x, dz = event.toZ - event.z;
      const len = Math.hypot(dx, dz) || 1;
      const ux = dx / len, uz = dz / len;
      // Sparks thrown along the slash direction.
      const sparks = this.pools.sparks;
      if (sparks?.ready === true) {
        const o = this.opts();
        o.alpha = 0.45; o.intensity = 0.9; o.tint = COOL; o.rate = 1.8;
        o.rot = Math.atan2(event.z - event.toZ, event.toX - event.x);
        o.vx = ux * 6; o.vz = uz * 6; o.drag = 4;
        sparks.spawn(this.v.set(event.toX, 1.1, event.toZ), meta.wave === 3 ? 2.2 : 1.7, o);
      }
      // A crisp, small, cool flash at the impact point (halo ≤ 0.9).
      const flash = this.pools.spawn;
      if (flash?.ready === true) {
        const o = this.opts();
        o.alpha = 0.55; o.intensity = 0.9; o.tint = COOL; o.rate = 3.2;
        o.until = Math.min(8, flash.meta!.frames - 1);
        flash.spawn(this.v.set(event.toX, 1.2, event.toZ), meta.wave === 3 ? 1.9 : 1.5, o);
      }
      const cut = this.cuts[this.cutNext]!;
      this.cutNext = (this.cutNext + 1) % CUTS;
      cut.t0 = this.stage.time; cut.x = event.toX; cut.z = event.toZ;
      cut.rot = Math.atan2(-uz, ux) + Math.PI / 2; cut.size = meta.wave === 3 ? 1.5 : 1.15;
      this.sparkle(event.toX, 1.2, event.toZ, 3, 0.3);
      if (meta.wave === 3 || meta.pierce === 1) this.markAt(event.toX, event.toZ, 0, 0.6);
    } else if (event.stage === "crescent-end") {
      this.markAt(event.toX, event.toZ, 0, 0.45);
      this.sparkle(event.toX, 0.6, event.toZ, 4, 0.3);
    }
  }

  update(dt: number): void {
    // Held cards are rewritten once, including paused frames (ONE_FRAME would otherwise accumulate at dt = 0).
    this.pools.body?.clear();
    this.pools.charge?.clear();
    this.pools.seal?.clear();
    this.t = this.stage.time - this.start;
    if (this.t >= 0 && this.t <= 1.6) this.chargePhase();
    let bodies = 0;
    for (const s of this.shots) {
      if (!s.live || this.stage.time < s.t0) continue;
      if (!s.spawned) this.release(s);
      this.fly(s, dt);
      if (s.live) bodies += 1;
    }
    this.drawCuts();
    let trails = 0;
    for (const tr of this.trails) {
      tr.update(dt, this.stage.camera);
      if (tr.mesh.visible) trails += 1;
    }
    this.audit.peakBodies = Math.max(this.audit.peakBodies, bodies);
    this.audit.peakTrails = Math.max(this.audit.peakTrails, trails);
  }

  private fly(s: Shot, dt: number): void {
    const age = this.stage.time - s.t0;
    const full = BARRAGE.rangeM / s.speed;
    const tr = this.trails[s.trail];
    const fade = barrageFade(age, full);
    s.bodyFade = s.trailFade = fade;
    if (age >= full) { s.live = false; tr?.clear(); return; }
    const u = age / full;
    s.dist = BARRAGE.rangeM * (1 - (1 - u) * (1 - u));
    const turn = s.curve * u, mid = turn * 0.5;
    const hx = s.hx * Math.cos(turn) - s.hz * Math.sin(turn);
    const hz = s.hz * Math.cos(turn) + s.hx * Math.sin(turn);
    const px = s.ox + (s.hx * Math.cos(mid) - s.hz * Math.sin(mid)) * s.dist;
    const pz = s.oz + (s.hz * Math.cos(mid) + s.hx * Math.sin(mid)) * s.dist;
    const body = this.pools.body;
    if (body?.ready !== true) return;
    const o = this.opts();
    const held = heldCrescent(body, fade, this.held);
    o.life = ONE_FRAME; o.rate = 0; o.fadeOut = 0;
    const nF = Math.min(18, body.meta!.frames - 1);
    const k = nF > 0 ? ((this.stage.time + s.frameOff) * body.meta!.fps * 0.8) % (2 * nF) : 0;
    o.frame = k <= nF ? k : 2 * nF - k;
    o.rot = Math.atan2(-hz, hx) + Math.PI / 2 + held.turn;
    o.alpha = held.alpha; o.lift = 0.7; o.ground = 0; o.occlude = 0.5;
    const grow = 0.6 + 0.4 * Math.min(1, age / 0.12);
    const size = s.width * BARRAGE.drawScale * s.look * grow / Math.max(0.2, body.meta!.aspect ?? 1);
    // One card per body keeps two overlapping casts inside the requested 24-card pool.
    // Only the centre crescent of the last wave carries the white-gold accent and a hot core; the rest stay ≤ 1.
    const centre = s.heavy && s.look > 2;
    o.tint = centre ? GOLD : undefined;
    o.intensity = (centre ? 1.6 : 1.15) * s.bright;
    body.spawn(this.v.set(px, BARRAGE.height, pz), size, o);
    this.audit.drawn += 1;
    if (tr !== undefined) {
      tr.gain = fade * 0.3;
      if (dt > 0) tr.head(px - hx * 0.5, BARRAGE.height, pz - hz * 0.5, s.width * s.look * 1.1);
    }
    if (Math.floor(age / 0.18) !== Math.floor((age - dt) / 0.18)) {
      const side = s.width * 0.45;
      this.sparkle(px - hz * side, BARRAGE.height, pz + hx * side, 1, 0.25 * fade);
      this.sparkle(px + hz * side, BARRAGE.height, pz - hx * side, 1, 0.25 * fade);
    }
  }

  /** Read-only allocation is confined to explicit probes/tests. */
  stats() {
    return { bodies: this.pools.body?.live ?? 0, trails: this.trails.filter(t => t.mesh.visible).length,
      liveCards: this.stage.flipbooks.live,
      drawCalls: Object.values(this.pools).filter(p => p.mesh.visible).length + this.trails.filter(t => t.mesh.visible).length,
      envelopes: this.shots.filter(s => s.live).map(s => [s.bodyFade, s.trailFade]), ...this.audit };
  }
  clear(): void {
    for (const shot of this.shots) { shot.live = false; shot.bodyFade = shot.trailFade = 0; }
    for (const tr of this.trails) tr.clear();
    this.start = -100; this.lastT = -1;
    for (const c of this.cuts) c.t0 = -100;
  }
  dispose(): void {
    this.unwatch();
    this.clear();
    for (const tr of this.trails) tr.dispose();
  }
  /** Charge: the metal charge clip gathering at the chest, the caster seal under the feet, a few pale glints. */
  private chargePhase(): void {
    const k = this.t / BARRAGE.chargeS;
    this.beats();
    const o = this.opts();
    const charge = this.pools.charge;
    if (charge?.ready === true && k <= 1) {
      o.life = ONE_FRAME;
      o.rate = 0;
      o.frame = Math.min(charge.meta!.frames - 1, Math.floor(k * (charge.meta!.frames - 1)));
      o.alpha = 0.3;
      o.intensity = 0.9;
      charge.spawn(this.v.set(this.cx + this.ax * 0.5, 1.2, this.cz + this.az * 0.5), 3.8, o);
      const beat = Math.floor(this.t / 0.04);
      if (beat > this.lastInflow) { this.inflow(); this.lastInflow = beat; }
    }
    const seal = this.pools.seal;
    if (seal?.ready === true) {
      const fade = Math.min(1, k * 2) * (1 - Math.max(0, Math.min(1, (this.t - BARRAGE.chargeS - 0.9) / 0.4)));
      if (fade > 0.01) {
        const o2 = this.opts();
        o2.life = ONE_FRAME;
        o2.rate = 0;
        o2.frame = Math.floor((this.t * seal.meta!.fps) % seal.meta!.frames);
        o2.alpha = 0.3 * fade;
        o2.intensity = 0.5;
        o2.tint = SEAL_TINT;
        o2.rot = this.t * 0.6;
        seal.spawn(this.v.set(this.cx, 0.03, this.cz), 3.2, o2);
      }
    }
  }

  private lastT = -1;
  private crossed(prev: number, time: number): boolean { return prev < time && this.t >= time; }
  /** One-shot beats: the release flare at the end of the charge, a ground ring and flare before the heavy wave. */
  private beats(): void {
    const prev = this.lastT;
    this.lastT = this.t;
    const rel = this.pools.release;
    if (this.crossed(prev, BARRAGE.chargeS - 0.04) && rel?.ready === true) {
      const o = this.opts();
      o.alpha = 0.3;
      o.intensity = 0.9;
      rel.spawn(this.v.set(this.cx + this.ax * 0.6, 1.1, this.cz + this.az * 0.6), 2.2, o);
    }
    // Each wave opens with a flare at the hand (the spawn flash, large, pale).
    for (const w of WAVES) {
      if (!this.crossed(prev, BARRAGE.chargeS + w.t - 0.02) || w.heavy) continue;
      const sp = this.pools.spawn;
      if (sp?.ready !== true) continue;
      const o = this.opts();
      o.alpha = 0.3;
      o.intensity = 0.9;
      o.rot = this.stage.rand.range(0, Math.PI * 2);
      sp.spawn(this.v.set(this.cx + this.ax * 0.7, 1.1, this.cz + this.az * 0.7), 2.0, o);
    }
    const heavyT = BARRAGE.chargeS + WAVES[WAVES.length - 1]!.t;
    const ring = this.pools.ring;
    if (this.crossed(prev, heavyT - 0.06) && ring?.ready === true) {
      const o = this.opts();
      o.alpha = 0.3;
      o.intensity = 0.6;
      o.tint = JADE;
      o.rate = 1.5;
      ring.spawn(this.v.set(this.cx, 0.05, this.cz), 6, o);
    }
    if (this.crossed(prev, heavyT + 0.3) && rel?.ready === true) {
      // Afterglow: a soft cloud of motes round the caster (the spiky release card read as a generic starburst).
      this.sparkle(this.cx, 1.2, this.cz, 10, 0.35);
    }
    if (this.crossed(prev, heavyT - 0.06)) {
      // The heavy wave's flare: the crescent's own light (the spawn flash, large) and motes, not the spiky release card.
      const sp = this.pools.spawn;
      if (sp?.ready === true) {
        const o = this.opts();
        o.alpha = 0.3;
        o.intensity = 0.9;
        sp.spawn(this.v.set(this.cx + this.ax * 0.7, 1.1, this.cz + this.az * 0.7), 2.6, o);
      }
      this.sparkle(this.cx + this.ax * 0.7, 1.1, this.cz + this.az * 0.7, 6, 0.35);
    }
  }

  /** Release at the hand: the Firefly spawn flash (turned at random), pale glints. */
  private release(s: Shot): void {
    s.spawned = true;
    const spawn = this.pools.spawn;
    if (spawn?.ready === true) {
      const o = this.opts();
      o.rot = this.stage.rand.range(0, Math.PI * 2);
      o.alpha = 0.3;
      o.intensity = 0.8;
      spawn.spawn(this.v.set(s.ox + s.hx * 0.6, BARRAGE.height + 0.15, s.oz + s.hz * 0.6), s.heavy ? 1.5 : 1.1, o);
    }
    this.sparkle(s.ox + s.hx * 0.8, BARRAGE.height + 0.2, s.oz + s.hz * 0.8, 2, 0.35);
    this.trails[s.trail]?.clear();
  }

  private markAt(x: number, z: number, rot: number, alpha: number): void {
    const mark = this.pools.mark;
    if (mark?.ready !== true) return;
    const o = this.opts();
    o.rot = rot;
    o.alpha = Math.min(0.3, alpha * 0.5);
    o.intensity = 0.8;
    o.tint = JADE;
    o.life = 2.4;
    o.fadeOut = 2.0;
    mark.spawn(this.v.set(x, 0.03, z), 3.4, o);
  }

  /** Charge: glints drawn in from a ring round the caster toward the hand. */
  private inflow(): void {
    const p = this.pools.sparkle;
    if (p?.ready !== true) return;
    const R = this.stage.rand;
    const hx = this.cx + this.ax * 0.5;
    const hz = this.cz + this.az * 0.5;
    for (let k = 0; k < 3; k += 1) {
      const a = R.range(0, Math.PI * 2);
      const r = R.range(1.6, 2.4);
      const o = this.opts();
      o.alpha = 0.3;
      o.intensity = 0.6;
      o.life = 0.25;
      o.vx = (-Math.cos(a) * r) / 0.25;
      o.vz = (-Math.sin(a) * r) / 0.25;
      o.vy = 1.6;
      p.spawn(this.v.set(hx + Math.cos(a) * r, 0.6, hz + Math.sin(a) * r), R.range(0.35, 0.55), o);
    }
  }

  private sparkle(x: number, y: number, z: number, n: number, alpha: number): void {
    const p = this.pools.sparkle;
    if (p?.ready !== true || alpha <= 0.01) return;
    const R = this.stage.rand;
    for (let k = 0; k < n; k += 1) {
      const o = this.opts();
      o.alpha = Math.min(0.3, alpha);
      o.intensity = 0.5;
      o.life = R.range(0.5, 1.0);
      o.vy = R.range(0.2, 0.6);
      o.rot = R.range(0, Math.PI * 2);
      p.spawn(this.v.set(x + R.range(-0.3, 0.3), y + R.range(-0.1, 0.3), z + R.range(-0.3, 0.3)), R.range(0.35, 0.6), o);
    }
  }

  /** Impact cuts: a small crescent card that snaps in and fades as a whole over CUT_S. */
  private drawCuts(): void {
    const body = this.pools.body;
    if (body?.ready !== true) return;
    for (const c of this.cuts) {
      const k = (this.stage.time - c.t0) / CUT_S;
      if (k < 0 || k >= 1) continue;
      const o = this.opts();
      o.life = ONE_FRAME; o.rate = 0; o.fadeOut = 0; o.frame = 2;
      o.rot = c.rot; o.lift = 0.7; o.ground = 0; o.occlude = 0.5;
      o.alpha = 0.8 * (1 - k * k); o.intensity = 0.9; o.tint = COOL;
      body.spawn(this.v.set(c.x, 1.15, c.z), c.size * (0.8 + 0.3 * k) / Math.max(0.2, body.meta!.aspect ?? 1), o);
    }
  }

  private opts(): FlipOptions {
    const o = this.o;
    o.life = o.rate = o.frame = o.until = o.rot = o.spin = o.grow = o.alpha = o.intensity = o.occlude = undefined;
    o.vx = o.vy = o.vz = o.drag = o.gravity = o.ground = o.fadeIn = o.fadeOut = o.delay = o.cool = o.lift = undefined;
    o.tint = undefined;
    return o;
  }
}
