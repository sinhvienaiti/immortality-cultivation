/**
 * Myriad Swords in the game: lab v13 round 1 (owner approved 22/12/2026). The sim (sim/van-kiem.ts) picks every point
 * and tick and says them in `van-*` events; this view draws the film's cast (van-kiem-v13/galaxy.ts) on that clock.
 *
 * The clock (skills3-ingame B8): in the lab the picture runs on through a hit stop while the foes stand. So a cast
 * leads the sim by the time a stop held back, at most 75 ms, and gives the lead back before anything the sim has yet
 * to do: the merge, the last blow and, for each sword on its own clock, its shot and its contact. No picture is early.
 */
import * as THREE from "three";
import { OPEN_GROUND_EXTENT } from "../open-ground";
import { VAN_KIEM } from "../../content/data/van-kiem";
import type { SimEvent, VanFx, World } from "../../content/types";
import { uToM } from "../../sim/fixed";
import type { SkillViewHost } from "./skill-views";
import { END, GalaxyCast, SHOTS } from "./van-kiem-v13/galaxy";
import { loadVanAssets, type VanAssets } from "./van-kiem-v13/kit";

const { effect } = VAN_KIEM;
/** The most a cast may lead the sim, and how long before the sim's next deed the lead is gone (s). */
export const LEAD_MAX = .075, LEAD_BACK = .2;
/** The ground fades out over its last metres in the lowered view. */
const EDGE_FADE = 10;
/** The camera's way home when a cast is cut short: .3 s with the two frames it can take to notice. */
export const HOME_S = .26;
/** The film's shakes, px at 1080p and seconds: the wheel full, the first two swords, the others, the great one. */
export const SHAKE = { full: [2, .16], first: [2.6, .13], small: [1.5, .13], great: [16, .55, .28] } as const;
/** The last blow's hit stop (the film's 75 ms; 70 is the game's longest). */
const STOP_MS = 70;

/** What is left of `lead` when the sim's next deed is `left` seconds away. */
export const heldLead = (lead: number, left: number): number => Math.max(0, Math.min(lead, LEAD_MAX, LEAD_MAX * left / LEAD_BACK));

interface Slot {
  readonly cast: GalaxyCast;
  id: number; tick: number; seat: number;
  /** Of the wheel and the great sword, then of each small sword (s). */
  lead: number; readonly leads: Float64Array;
  /** Swords shot and landed so far. */
  readonly fired: boolean[]; readonly hit: boolean[];
  full: boolean;
  /** Match won with the great sword down: the sim's clock stands still, the picture runs on real time. */
  free: boolean;
}

export class VanKiemV13 {
  /** Every file loaded and uploaded, the first cast built and linked. */
  readonly ready: Promise<void>;
  private readonly slots: Slot[] = [];
  private assets: VanAssets | null = null;
  private reduced: boolean;
  private won = false;
  private disposed = false;
  /** How far down the camera is (0 play view … 1), over whom, and since when it goes home (ms, −1: it does not). */
  private low = 0; private lowOver: GalaxyCast | null = null; private homeAt = -1; private homeFrom = 0;
  /** The mist as the stage keeps it, while the lowered view borrows it. */
  private fog: { readonly fog: THREE.Fog; readonly near: number; readonly far: number } | null = null;

  constructor(private readonly host: SkillViewHost, load: () => Promise<VanAssets> = () => loadVanAssets(host.stage.textures), private readonly now: () => number = () => performance.now()) {
    this.reduced = host.reduced();
    this.ready = load().then(async assets => {
      if (this.disposed) { assets.dispose(); return; }
      this.assets = assets;
      const { cast } = this.slot(assets), noise = host.stage.noise.uniform.value;
      await host.warm(cast.group, noise ? [...assets.textures, noise] : assets.textures);
    });
  }

  get live(): number { return this.slots.filter(s => s.cast.active).length; }
  /** The casts built so far (tests, captures). */
  get casts(): readonly GalaxyCast[] { return this.slots.map(s => s.cast); }
  /** How far down the camera is, 0 … 1. */
  get lowered(): number { return this.low; }

  private slot(assets: VanAssets): Slot {
    const slot: Slot = { cast: new GalaxyCast(this.host.layer, this.host.camera, this.host.stage, assets, this.reduced), id: -1, tick: 0, seat: -1,
      lead: 0, leads: new Float64Array(SHOTS), fired: [], hit: [], full: false, free: false };
    this.slots.push(slot);
    return slot;
  }
  private of(id: number): Slot | undefined { return this.slots.find(s => s.id === id && s.cast.active); }
  private shake([px, seconds, roll = 0]: readonly [number, number, number?]): void { if (!this.reduced) this.host.jolt(px, seconds, roll); }

  onEvent(van: VanFx, seat: number): void {
    if (!this.assets) return;
    if (van.stage === "van-charge") {
      this.won = false;
      // The sim allows one cast a seat, so a second slot is only built for a second player.
      const slot = this.slots.find(s => !s.cast.active) ?? this.slot(this.assets);
      Object.assign(slot, { id: van.castId, tick: van.castTick, seat, lead: 0, full: false, free: false });
      slot.leads.fill(0); slot.fired.length = slot.hit.length = 0;
      slot.cast.reduced = this.reduced;
      slot.cast.begin(van.x / 1000, van.z / 1000);
      return;
    }
    const slot = this.of(van.castId);
    if (!slot) return;
    const { cast } = slot, own = slot.seat === this.host.seat;
    switch (van.stage) {
      case "van-pull": cast.pull(van.k, van.x / 1000, van.z / 1000); break;
      case "van-fire": cast.fire(van.k, van.x / 1000, van.z / 1000); slot.fired[van.k] = true; break;
      case "van-merge": cast.merge(van.x / 1000, van.z / 1000); break;
      case "van-impact":
        if (van.k < SHOTS) { cast.strike(van.k); slot.hit[van.k] = true; if (own) this.shake(van.k < 2 ? SHAKE.first : SHAKE.small); break; }
        cast.finale();
        if (own) { this.host.stop(STOP_MS); this.shake(SHAKE.great); }
        break;
      // Cut short before the last blow. A whole cast ends on its own clock.
      case "van-end": if (van.cancelled && !cast.landed) this.drop(slot); break;
      default: break; // van-hit is the foes' (actors.ts) and the number's (fx.ts).
    }
  }

  /** Seconds the sim has done of a cast. */
  private static done(slot: Slot, world: World, alpha: number): number {
    const raw = world.tick - 1 + alpha - slot.tick, near = Math.round(raw);
    return Math.max(0, (Math.abs(raw - near) < 1e-6 ? near : raw) / 60);
  }
  private static left(slot: Slot, t: number): number {
    return slot.cast.landed ? Infinity : (slot.cast.merged ? effect.hitTick : effect.mergeTick) / 60 - t;
  }

  /** Once a drawn frame while the match runs. `dt` real seconds, `worldDt` what the hit stop left of them; 0: paused. */
  update(world: World, alpha: number, dt: number, worldDt: number): void {
    const gain = worldDt > 0 ? Math.max(0, dt - worldDt) : 0;
    for (const slot of this.slots) {
      const { cast } = slot;
      if (!cast.active || slot.free) continue;
      const t = VanKiemV13.done(slot, world, alpha);
      slot.lead = heldLead(slot.lead + gain, VanKiemV13.left(slot, t));
      const row = world.skills?.vanKiem?.find(c => c.id === slot.id);
      effect.swords.forEach(([draw, fire, hit], k) => {
        if (t * 60 < draw) return;
        // The aim follows its foe until the shot (the sim's own point, never a foe looked for here).
        const aim = slot.fired[k] ? undefined : row?.swords[k]?.at;
        if (aim) cast.aimAt(k, uToM(aim.x), uToM(aim.z));
        slot.leads[k] = heldLead(slot.leads[k]! + gain, slot.hit[k] ? Infinity : (slot.fired[k] ? hit : fire) / 60 - t);
        cast.tick(k, t + slot.leads[k]!);
      });
      this.draw(slot, t + slot.lead);
    }
  }
  private draw(slot: Slot, t: number): void {
    if (t >= END) { this.drop(slot); return; }
    if (!slot.full && t * 60 >= effect.fullTick) { slot.full = true; if (slot.seat === this.host.seat) this.shake(SHAKE.full); }
    slot.cast.draw(t);
  }

  /** After the renderer has set the camera for this frame: down to see the wheel round, and home again. */
  frameCamera(camera: THREE.PerspectiveCamera, world: World, alpha: number, over: boolean): void {
    const slot = over || this.won || this.reduced ? undefined : this.slots.find(s => s.cast.active && s.seat === this.host.seat);
    let want = 0;
    if (slot) {
      const t = VanKiemV13.done(slot, world, alpha);
      want = GalaxyCast.lowAt(t + heldLead(slot.lead, VanKiemV13.left(slot, t)));
      if (want > 0) this.lowOver = slot.cast;
      this.homeAt = -1;
    } else if (this.low > 0) {
      if (this.homeAt < 0) { this.homeAt = this.now(); this.homeFrom = this.low; }
      const u = Math.min(1, (this.now() - this.homeAt) / (HOME_S * 1000));
      want = this.homeFrom * (1 - u * u * (3 - 2 * u));
    }
    this.low = want;
    this.showEdge();
    if (want <= 0) return;
    this.lowOver?.lower(camera, want);
    if (world.stage.arena === "open") this.hideEdge(camera, want);
  }
  /** Lowered, the camera sees past the north end of the ground: the dark takes its last metres, so no cut line shows. */
  private hideEdge(camera: THREE.PerspectiveCamera, u: number): void {
    const { fog } = this.host.scene, e = camera.matrixWorld.elements, p = camera.position;
    if (!(fog instanceof THREE.Fog)) return;
    this.fog = { fog, near: fog.near, far: fog.far };
    // The end is in view before the camera is all the way down.
    const w = Math.min(1, u * 2.5), depth = Math.max(EDGE_FADE + 1, e[9]! * p.y + e[10]! * (p.z - OPEN_GROUND_EXTENT.minZ));
    fog.near = Math.min(fog.near, THREE.MathUtils.lerp(fog.near, depth - EDGE_FADE, w)); fog.far = Math.min(fog.far, THREE.MathUtils.lerp(fog.far, depth, w));
  }
  private showEdge(): void {
    if (this.fog) { this.fog.fog.near = this.fog.near; this.fog.fog.far = this.fog.far; }
    this.fog = null;
  }

  /**
   * `true`: victory; a cast whose great sword is down plays on through `playOut`, the others go there. Else all go now.
   */
  clear(won = false): void {
    this.won = won;
    if (!won) for (const slot of this.slots) this.drop(slot);
  }
  /** One frame after a win, on real time. `events`: the last step's, which the app hands out only here. */
  playOut(world: World, dt: number, events: readonly SimEvent[]): void {
    for (const event of events) if (event.type === "skill-fx" && event.van && event.van.stage !== "van-charge") this.onEvent(event.van, event.seat);
    for (const slot of this.slots) {
      const { cast } = slot;
      if (!cast.active) continue;
      if (!slot.free) {
        // Won before the great sword landed: there is nothing left to show.
        if (!cast.landed && world.tick - 1 - slot.tick >= effect.hitTick) cast.finale();
        if (!cast.landed) { this.drop(slot); continue; }
        slot.free = true;
      }
      const t = Math.max(cast.clock + dt, effect.hitTick / 60);
      for (let k = 0; k < SHOTS; k++) cast.tick(k, t);
      this.draw(slot, t);
    }
  }
  /** A won cast is playing out. */
  get landed(): boolean { return this.won && this.live > 0; }

  setReduced(on: boolean): void {
    if (on === this.reduced) return;
    this.reduced = on;
    for (const { cast } of this.slots) cast.reduced = on;
  }
  private drop(slot: Slot): void { slot.cast.clear(); slot.id = -1; slot.free = false; }

  dispose(): void {
    this.showEdge();
    if (this.disposed) return;
    this.disposed = true;
    for (const { cast } of this.slots) cast.dispose();
    this.slots.length = 0;
    this.assets?.dispose();
    this.assets = null;
  }
}
