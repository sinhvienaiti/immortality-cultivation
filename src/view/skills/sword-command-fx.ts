/**
 * Sword Command (ô 1, ngu-kiem-quyet) from the owner-approved Metal components, built to the 05/12 keyframe board
 * (owner-review/2026-12-05/tu-tien/sword-keyframes/sword-command-keyframes.jpg) and van-kiem-PHASES.md:
 * 1 charge: the caster seal under the hero, five platinum swords rising in a fan behind the hero with silk sheaths;
 * 2 release: a short core-burst flash at the hand, the fan turns to the target;
 * 3 travel: each 3D sword flies a fanned arc to the target with a sword-streak trail and a silk sheath;
 * 4 impact: one core-burst accent on the first sword (smaller on the rest), the round shock ring, the seal opening as a
 *   formation on the ground under the foe, a camera jolt per sword;
 * 5 aftermath: three swords stay planted round the target, the formation cools, gold motes rise, then all dissolve.
 * View only: the times come from the sim's queued strikes; nothing here changes damage or timing.
 */
import * as THREE from "three";
import { SwordAtlases } from "./sword-atlases";
import { BladeSet, loadSwordModels } from "./blades";
import { smooth01 } from "./fxkit";
import { Cards, FULL, massArtPath } from "./sword-rain-mass-fx";

const ART = {
  seal: "/art-src/lab/vfx/metal-components/caster-seal.v1-try1.alpha.png",
  streak: "/art-src/lab/vfx/metal-components/sword-streak.v1-try3.alpha.png",
  core: "/art-src/lab/vfx/metal-components/core-burst.v1-try1.alpha.png",
  sheath: "/art-src/lab/vfx/metal-components/sheath.v1-try1.png",
  ring: "/art-src/lab/vfx/metal-components/shockring.v1-try1-round.png",
  star: "/art-src/lab/tex/star_07.png",
  blade: "/art-src/lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
} as const;
/** Platinum and champagne only (no blue, no pure white blobs). */
const CHAMPAGNE: readonly [number, number, number] = [1, .88, .66];
const GOLD: readonly [number, number, number] = [1, .78, .42];
const SWORDS = 5;
/** Ribbon segments left along each flight path (board phase 3: sweeping light ribbons); they fade after arrival. */
const TRAIL = 7, TRAIL_FADE = .45;
const BLADE_M = 3.2;
/** The ground marks span the boss footprint (board: the formation rings the foe). */
const FORMATION_M = 12, RING_M = 14, PLANT_R = 4.6;
const END_S = 2.7;

export interface SwordCommandHost {
  readonly layer: THREE.Group;
  readonly camera: THREE.Camera;
  /** A self of the hero swings (sim/mirror.ts): no formation and no planted swords, so four casts stay readable. */
  readonly light?: boolean;
  readonly soul?: boolean;
  /** One sword arrived (index 0 first): drives the camera jolt and foe reactions. */
  impact(index: number, x: number, z: number): void;
}
export interface SwordCommandCast {
  /** The hero (world, m). */
  readonly fromX: number; readonly fromZ: number;
  /** Where the swords converge (the splash point, or a point along the line). */
  readonly toX: number; readonly toZ: number;
  /** The target's body radius (m): the impact flash sits on its near surface, not inside it. */
  readonly nearM?: number;
  /** Seconds from now to each sword's hit (sim ticks / 60), one per sword. */
  readonly hits: readonly number[];
}

export class SwordCommandFx {
  readonly ready: Promise<void>;
  private readonly group = new THREE.Group();
  private readonly blades = new BladeSet(SWORDS + 1, 1.1, SWORDS + 1, { hero: false, mid: false });
  private readonly batches: Cards[] = [];
  private readonly atlases = new SwordAtlases();
  private seal!: Cards; private formation!: Cards; private streak!: Cards; private sheath!: Cards; private core!: Cards; private ring!: Cards; private glint!: Cards;
  private loaded = false;
  private disposed = false;
  private pre = -1; private preAlpha = 0; private preTime = 0;
  private clock = -1; private cast: SwordCommandCast | null = null; private sent = 0; private near = 0;
  private readonly hero = new THREE.Vector3(); private readonly v = new THREE.Vector3(); private readonly w = new THREE.Vector3();
  private readonly start: THREE.Vector3[] = Array.from({ length: SWORDS }, () => new THREE.Vector3());
  private readonly end: THREE.Vector3[] = Array.from({ length: SWORDS }, () => new THREE.Vector3());

  constructor(private readonly host: SwordCommandHost, private readonly heroAt: (out: THREE.Vector3) => void) {
    this.group.name = "sword-command-fx"; this.group.visible = false;
    host.layer.add(this.group); this.group.add(this.blades.mesh);
    this.ready = this.load().catch(error => { this.atlases.dispose(); throw error; });
  }

  private async load(): Promise<void> {
    const tex = (path: string) => this.atlases.acquire(massArtPath(path)).ready;
    const [seal, streak, core, sheath, ring, star] = await Promise.all([ART.seal, ART.streak, ART.core, ART.sheath, ART.ring, ART.star].map(tex));
    if (this.disposed) return;
    const make = (t: THREE.Texture, n: number, name: string, order: number, premul: boolean): Cards => {
      const c = new Cards(t, n, `command-${name}`, true, order, premul); this.batches.push(c); this.group.add(c.mesh); return c;
    };
    // Drawn after the boss's ink fog (its cloud otherwise hides the whole impact); the ground parts stay depth-tested.
    this.seal = make(seal!, 2, "seal", 3, true); this.seal.decal();
    this.formation = make(seal!, 2, "formation", 38, true); this.formation.decal();
    this.ring = make(ring!, 2, "ring", 39, true); this.ring.decal();
    this.streak = make(streak!, SWORDS * (TRAIL + 1), "streak", 37, true);
    this.sheath = make(sheath!, SWORDS + 2, "sheath", 37, true);
    this.core = make(core!, SWORDS + 1, "core", 40, true);
    this.glint = make(star!, 48, "motes", 41, false);
    const m = await loadSwordModels({ model: massArtPath(ART.blade) });
    if (this.disposed) return;
    if (!m.full.real) throw new Error("Sword Command needs the platinum sword GLB");
    this.blades.setModel(m.full, m.full);
    this.loaded = true;
  }

  /** Typing progress of the ô 1 word (0…1), or −1 when it is not being typed. */
  preCharge(progress: number): void { this.pre = progress; }

  /** The cast resolved: the swords leave now and land at `hits`. */
  fire(cast: SwordCommandCast): void {
    if (!this.loaded) return;
    this.cast = cast; this.clock = 0; this.sent = 0; this.pre = -1; this.near = cast.nearM ?? 0;
  }

  update(dt: number): void {
    if (!this.loaded) return;
    this.heroAt(this.hero);
    if (this.clock < 0) {
      this.preAlpha = Math.max(0, Math.min(1, this.preAlpha + (this.pre >= 0 ? dt / .2 : -dt / .3)));
      this.preTime += dt;
      this.group.visible = this.preAlpha > 0;
      if (this.group.visible) this.draw(-1);
      return;
    }
    this.clock += dt;
    const c = this.cast!;
    while (this.sent < c.hits.length && this.clock >= c.hits[this.sent]!) {
      const k = this.sent++; this.endPoint(k, this.w); this.host.impact(k, this.w.x, this.w.z);
    }
    if (this.clock >= (c.hits.at(-1) ?? 0) + END_S) { this.clock = -1; this.cast = null; this.preAlpha = 0; this.group.visible = false; return; }
    this.group.visible = true;
    this.draw(this.clock);
  }

  /** The fan slot of sword i behind the hero, facing (fx, fz). */
  private fanPoint(i: number, fx: number, fz: number, out: THREE.Vector3): THREE.Vector3 {
    const rx = -fz, rz = fx, k = i - (SWORDS - 1) / 2;
    if (this.host.soul) return out.copy(this.hero);
    return out.set(this.hero.x + rx * k * 1.05 - fx * .5, 3 + .9 * (1 - Math.abs(k) / 2), this.hero.z + rz * k * 1.05 - fz * .5);
  }
  private endPoint(i: number, out: THREE.Vector3): THREE.Vector3 {
    const c = this.cast!, dx = c.toX - c.fromX, dz = c.toZ - c.fromZ, l = Math.hypot(dx, dz) || 1, k = i - (SWORDS - 1) / 2;
    return out.set(c.toX + (-dz / l) * k * .45, 0, c.toZ + (dx / l) * k * .45);
  }
  private facing(): [number, number] {
    const c = this.cast;
    const cam = this.host.camera.position;
    const dx = c ? c.toX - c.fromX : this.hero.x - cam.x, dz = c ? c.toZ - c.fromZ : this.hero.z - cam.z, l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }
  /** Screen angle for a camera-facing card whose +y should point along world direction d (from p). */
  private screenAngle(p: THREE.Vector3, d: THREE.Vector3): number {
    const cam = this.host.camera;
    this.v.copy(p).project(cam); this.w.copy(p).add(d).project(cam);
    return Math.atan2(-(this.w.x - this.v.x), this.w.y - this.v.y);
  }

  /** Point and unit tangent at u on sword i's arc (start fan slot → side/up → target). */
  private arc(i: number, u: number, fx: number, fz: number, p: THREE.Vector3, tan: THREE.Vector3): void {
    const s = this.start[i]!, e = this.end[i]!, k = i - (SWORDS - 1) / 2;
    const mx = (s.x + e.x) / 2 + (-fz) * k * 3, my = 5, mz = (s.z + e.z) / 2 + fx * k * 3, q = 1 - u;
    p.set(q * q * s.x + 2 * q * u * mx + u * u * e.x, q * q * s.y + 2 * q * u * my + u * u * (e.y + .4), q * q * s.z + 2 * q * u * mz + u * u * e.z);
    tan.set(2 * q * (mx - s.x) + 2 * u * (e.x - mx), 2 * q * (my - s.y) + 2 * u * (e.y + .4 - my), 2 * q * (mz - s.z) + 2 * u * (e.z - mz)).normalize();
  }
  private readonly pa = new THREE.Vector3(); private readonly ta = new THREE.Vector3(); private readonly back = new THREE.Vector3();
  /** The light ribbon behind sword i from u0 to u1, faded by `a`. */
  private ribbon(i: number, u0: number, u1: number, a: number, fx: number, fz: number): void {
    if (a <= .01 || u1 <= u0) return;
    const cam = this.host.camera;
    for (let j = 0; j < TRAIL; j++) {
      const ua = u0 + (u1 - u0) * j / TRAIL, ub = u0 + (u1 - u0) * (j + 1) / TRAIL, um = (ua + ub) / 2;
      this.arc(i, ua, fx, fz, this.pa, this.ta); const ax = this.pa.x, ay = this.pa.y, az = this.pa.z;
      this.arc(i, ub, fx, fz, this.pa, this.ta); const len = Math.hypot(this.pa.x - ax, this.pa.y - ay, this.pa.z - az);
      this.arc(i, um, fx, fz, this.pa, this.ta); this.back.copy(this.ta).negate();
      const taper = (j + 1) / TRAIL;
      this.streak.put(cam, "camera", this.pa.x, this.pa.y, this.pa.z, .55 + .5 * taper, len * 1.35, this.screenAngle(this.pa, this.back), FULL, a * (.35 + .55 * taper), 1, CHAMPAGNE);
    }
  }

  private draw(t: number): void {
    const cam = this.host.camera, [fx, fz] = this.facing();
    for (const b of this.batches) b.begin(); this.blades.hideAll();
    const hx = this.hero.x, hz = this.hero.z;
    if (t < 0) {
      // 1 Charge: seal under the hero, the fan of swords forming with the typing, motes drawn in.
      const a = this.preAlpha, p = Math.max(0, this.pre), tt = this.preTime, d = 5.4 * (.55 + .45 * smooth01(p * 1.4));
      this.seal.put(cam, "ground", hx, .05, hz, d, d, tt * .4, FULL, a * (.45 + .35 * p), .9);
      for (let i = 0; i < SWORDS; i++) {
        const born = smooth01((p * SWORDS - i) / 1.1) * a;
        if (born < .02) continue;
        this.fanPoint(i, fx, fz, this.v); this.v.y += Math.sin(tt * 2.2 + i) * .05 + (1 - born) * -.6;
        this.blade(i, this.v.x, this.v.y, this.v.z, 0, 1, 0, BLADE_M * (.7 + .3 * born), .35 + .5 * born, 0);
        this.sheath.put(cam, "camera", this.v.x, this.v.y, this.v.z, BLADE_M * .32, BLADE_M * 1.25, Math.PI / 2, FULL, born * .55, .8, CHAMPAGNE);
      }
      for (let i = 0; i < 14; i++) {
        const u = (tt * 1.2 + i * .137) % 1, ang = i * 2.39996, r = 3.2 * (1 - u);
        this.glint.put(cam, "camera", hx + Math.cos(ang) * r, .3 + 2.2 * u, hz + Math.sin(ang) * r * .8, .22, .22, i, FULL, Math.sin(u * Math.PI) * a * (.4 + .6 * p), .85, GOLD);
      }
    } else {
      const c = this.cast!, launch = .04;
      // 2 Release: one short flash at the hand, the seal snaps bright and fades.
      if (t < .14) {
        const k = t / .14, hy = this.host.soul ? this.hero.y : 1.4;
        this.core.put(cam, "camera", hx + fx * .5, hy, hz + fz * .5, 1.6 + 1.2 * k, 1.6 + 1.2 * k, 0, FULL, 1 - smooth01(k), 1.1, CHAMPAGNE);
      }
      if (!this.host.soul && t < .5) this.seal.put(cam, "ground", hx, .05, hz, 5.4, 5.4, t * .4, FULL, .8 * (1 - smooth01(t / .5)), 1, CHAMPAGNE);
      for (let i = 0; i < SWORDS; i++) {
        const hit = c.hits[i] ?? c.hits.at(-1)!;
        this.fanPoint(i, fx, fz, this.start[i]!); this.endPoint(i, this.end[i]!);
        const s = this.start[i]!, e = this.end[i]!;
        if (t < hit) {
          // 3 Travel: a fanned arc (out to the side and up, then down onto the target), tip along the path, a light
          // ribbon left behind it.
          const u = smooth01(Math.max(0, (t - launch) / Math.max(.05, hit - launch)));
          this.arc(i, u, fx, fz, this.pa, this.ta);
          let tx = this.ta.x, ty = this.ta.y, tz = this.ta.z; const px = this.pa.x, py = this.pa.y, pz = this.pa.z;
          if (t < launch) { tx = 0; ty = 1; tz = 0; }
          this.blade(i, px + tx * BLADE_M / 2, py + ty * BLADE_M / 2, pz + tz * BLADE_M / 2, tx, ty, tz, BLADE_M, .9, 0);
          if (t > launch) {
            this.ribbon(i, 0, u, 1, fx, fz);
            this.v.set(px, py, pz); this.w.set(-tx, -ty, -tz);
            this.sheath.put(cam, "camera", px, py, pz, BLADE_M * 1.3, BLADE_M * .35, this.screenAngle(this.v, this.w) - Math.PI / 2, FULL, .5, .8, CHAMPAGNE);
          }
        } else {
          const age = t - hit;
          if (age < TRAIL_FADE) this.ribbon(i, smooth01(age / TRAIL_FADE) * .9, 1, 1 - smooth01(age / TRAIL_FADE), fx, fz);
          // 4 Impact: the first sword carries the accent; the others flash small.
          if (age < (i === 0 ? .22 : .16)) {
            const big = i === 0, k = age / (big ? .22 : .16), sz = (big ? 3.6 : 1.8) * (.7 + .5 * k);
            this.core.put(cam, "camera", e.x - fx * this.near, big ? 1.8 : 1.2, e.z - fz * this.near, sz * 1.4, sz * 1.4, i * 1.3, FULL, 1 - smooth01(k), big ? 1.6 : .9, CHAMPAGNE);
          }
          // 5 Aftermath: swords 0, 2, 4 stay planted round the target, tilted out; 1 and 3 break into motes.
          const out = (i - (SWORDS - 1) / 2) * .5, gone = smooth01((age - 1.6) / .5);
          if (i % 2 === 0 && gone < 1 && !this.host.light) {
            const ang = i * 2.1 + .4, ox = Math.cos(ang) * PLANT_R, oz = Math.sin(ang) * PLANT_R, tilt = .2;
            const ax = Math.cos(ang) * tilt, az = Math.sin(ang) * tilt, ay = Math.sqrt(1 - tilt * tilt), sink = .35 * BLADE_M;
            const bx = e.x + ox - ax * sink, by = -ay * sink, bz = e.z + oz - az * sink;
            this.blade(i, bx + ax * BLADE_M / 2, by + ay * BLADE_M / 2, bz + az * BLADE_M / 2, -ax, -ay, -az, BLADE_M, .35 + .4 * Math.max(0, 1 - age / .3), gone);
            this.sheath.put(cam, "camera", bx + ax * BLADE_M * .5, by + ay * BLADE_M * .5, bz + az * BLADE_M * .5, BLADE_M * .3, BLADE_M * 1.1, Math.PI / 2, FULL, .35 * (1 - gone) * (.7 + .3 * Math.sin(t * 3 + i)), .7, CHAMPAGNE);
          } else if (age < .5) {
            for (let j = 0; j < 4; j++) {
              const u = age / .5, a2 = j * 1.57 + i;
              this.glint.put(cam, "camera", e.x + Math.cos(a2) * u * 1.2 + out, .6 + u * 1.4, e.z + Math.sin(a2) * u * .8, .2, .2, j, FULL, 1 - u, .85, GOLD);
            }
          }
        }
      }
      // Impact ground: the round shock ring and the formation under the target, from the first hit.
      const first = c.hits[0]!, age = t - first;
      if (age >= 0) {
        if (age < .5) { const k = age / .5, d = 3 + (RING_M - 3) * smooth01(k); this.ring.put(cam, "ground", c.toX, .06, c.toZ, d, d, first, FULL, (1 - k) * .9, 1, CHAMPAGNE); }
        const fa = this.host.light ? 0 : smooth01(age / .12) * (1 - smooth01((age - 1.5) / .7)), d = FORMATION_M * (.85 + .15 * smooth01(age / .3));
        this.formation.put(cam, "ground", c.toX, .05, c.toZ, d, d, -t * .25, FULL, fa * (age < .25 ? 1 : .7), age < .25 ? 1.2 : .85, CHAMPAGNE);
        for (let i = 0; i < 12; i++) {
          const u = (age * .45 + i * .083) % 1, ang = i * 2.39996, r = 3 + 2.5 * ((i * .618) % 1);
          this.glint.put(cam, "camera", c.toX + Math.cos(ang) * r, .2 + u * 2.6, c.toZ + Math.sin(ang) * r * .8, .16, .16, i, FULL, Math.sin(u * Math.PI) * fa * .8, .85, GOLD);
        }
      }
    }
    this.blades.sync(); for (const b of this.batches) b.end();
  }
  private blade(i: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number, len: number, glow: number, dissolve: number): void {
    this.blades.setWhole(i, cx, cy, cz, dx, dy, dz, len, i * 1.7);
    this.blades.look(i, glow, 0, CHAMPAGNE[0] * .9, CHAMPAGNE[1] * .9, CHAMPAGNE[2] * .9, dissolve);
  }
  clear(): void {
    this.cast = null; this.clock = this.pre = -1; this.preAlpha = 0;
    this.blades.hideAll(); this.blades.sync();
    for (const b of this.batches) { b.begin(); b.end(); }
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    // The command owns the instanced view, never its cached model or maps.
    this.blades.mesh.dispose();
    this.blades.mesh.geometry.dispose();
    for (const b of this.batches) b.dispose();
    this.atlases.dispose();
    this.group.removeFromParent();
  }
}
