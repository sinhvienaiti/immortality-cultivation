/**
 * Ice Meteor Rain in the game: lab `?meteor=v16s1` (owner-approved 22/12/2026, "Chậm 20 %"): snow from the cast on, 40 small
 * lotuses of six shapes instead of ice meteors, on v14 B's four big lotuses with their light and darker field. The sim
 * (sim/frost-lance.ts) picks the 41 strikes and every victim, this view draws the lab's picture on the sim's clock and never
 * looks for foes. Every time is read from the charge event, so replays of the older, faster rain wear the same look.
 * Shakes follow the lab: contacts come from the sim's frost-impact, launches from the picture (they have no event).
 * Left out against the lab: the 13 and 8 ms rain hit-stops (shorter than a frame) and the sound (src/audio).
 */
import * as T from "three";
import type { FrostChargeFx, FrostEndFx, FrostImpactFx } from "../../content/types";
import { Rand } from "./fxkit";
import { ease, loadMaps, tau } from "./ice-meteor-v13/art";
import { loadImpactMaps } from "./ice-meteor-v13/impact";
import { lotusLight } from "./ice-meteor-v13/lotus-light";
import { lotusLook } from "./ice-meteor-v13/lotus-rain";
import { CENTRE_Z, FINISH, IceMeteorCast, loadStones, type MeteorAssets, type MeteorHost, type MeteorStrike } from "./ice-meteor-v13/meteor";

/** The shortest cooldown (talisman mode, 7.56 s = 454 ticks) overlaps two casts (741 ticks, 671 in older rules), never three. */
export const ICE_CASTS = 2;
/** The lab dims the world lights by 20 % at the cast; a finisher that comes later than v13's (tick 494) holds them longer. */
export const DARK = .20;
export const darkSeconds = (finishAt: number): number => (628 + (finishAt * 60 - 494) / .786) / 60;
/** v14 B: the field goes darker while the lotuses hover; their collision gives the light back. No desaturation. */
export const HOVER_DARK = .45;
/** The frame wears the lab's exposure and bloom during a cast (scene-dim.ts grade): in and out in seconds, gone with the aftermath. */
const GRADE_IN = .4, GRADE_OUT = 1.1;
/** Casts of the lab's stream before the approved film's: the first cast of a match wears the film's seeds and sizes (163 draws a cast). */
const FILM_CAST = 2, CAST_DRAWS = 163;

export interface IceMeteorHost {
  /** World space: no transform on it or above it. */
  readonly layer: T.Object3D;
  /** World position of the local caster's palm; used when `charge` gets no source of its own. */
  hand(out: T.Vector3): void;
  /**
   * `ms`: hit-stop (0 = none); `px`: shake at 1080p, gone in `seconds`, rolling up to `rollDeg` (the lab's ScreenFx.shake).
   * In reduced motion only (70, 0) is asked, once, at the finisher.
   */
  slam(ms: number, px: number, seconds?: number, rollDeg?: number): void;
  /** A held shake under the many rain contacts; it never stacks (the lab's ScreenFx.rumble). Never asked in reduced motion. */
  rumble(px: number, seconds: number): void;
  /** Camera zoom: `share` of the field of view, back to rest in `seconds`. Never asked in reduced motion. */
  punch(share: number, seconds: number): void;
  /** Dims the world's lights, not the effects; overlapping calls keep the darkest. `darken(0, 0)` lifts it now. */
  darken(strength: number, seconds: number): void;
  /** Holds the world's lights `level` lower until it is set to 0; `desat` drains its colour (0: none). Never asked for in reduced motion. */
  holdDark?(level: number, desat: number): void;
  /** Burns cast `index`'s lamp in the world this frame, 0 puts it out (skill-lamps.ts). Without it each cast keeps a light of its own in the scene. */
  lamp?(index: number, at: T.Vector3, colour: T.Color, power: number, distance: number, decay: number): void;
  /** Uploads the textures and links the object's shaders. */
  warm?(object: T.Object3D, textures?: readonly T.Texture[]): Promise<void> | void;
}
export type HandSource = (out: T.Vector3) => void;
/** Swapped out by tests; the default reads public/assets. */
export interface IceMeteorLoader { load(): { assets: Promise<MeteorAssets>; textures: readonly T.Texture[] } }

const defaultLoader: IceMeteorLoader = {
  load() {
    const textures = new T.TextureLoader(), maps = loadMaps(textures), impact = loadImpactMaps(textures);
    return {
      textures: [...Object.values(maps.maps), ...Object.values(impact.maps)],
      assets: Promise.all([loadStones(), maps.ready, impact.ready]).then(([stones]) => ({ maps: maps.maps, impact: impact.maps, stones })),
    };
  },
};

/** Where strike `k` stands in the lab's own list, which its seeds are drawn in: every fourth one leads a volley (k 0–4). */
const labIndex = (k: number): number => k < FINISH ? 4 * k : k - FINISH - 1 < 15 ? Math.floor((k - FINISH - 1) / 3) * 4 + (k - FINISH - 1) % 3 + 1 : k - 1;

/**
 * The sim's strikes in the cast's own space, finisher first, then the rain in launch order. Seeds and sizes are the view's:
 * the same stream and order as the lab's plan, whose place draws are skipped.
 */
export function gamePlan(e: FrostChargeFx, rng: Rand): MeteorStrike[] {
  const x0 = e.centreX / 1000, z0 = e.centreZ / 1000 - CENTRE_Z;
  const strike = (s: FrostChargeFx["strikes"][number]): MeteorStrike => {
    const seed = rng.range(0, tau), size = s.k === FINISH ? 1 : rng.range(.71, 1.19) * (s.k < FINISH ? 1.34 : 1);
    rng.next(); rng.next();
    return { k: s.k, start: (s.launchTick - e.castTick) / 60, hit: (s.hitTick - e.castTick) / 60, seed, size, flower: s.flower, x: s.x / 1000 - x0, z: s.z / 1000 - z0 };
  };
  const drawn = [...e.strikes].sort((a, b) => (a.k === FINISH ? -1 : labIndex(a.k)) - (b.k === FINISH ? -1 : labIndex(b.k))).map(strike);
  return [drawn[0]!, ...drawn.slice(1).sort((a, b) => a.start - b.start)];
}

interface Slot { readonly view: IceMeteorCast; castId: number; castTick: number; hand: HandSource; /** The match is won and the sim's clock stands still. */ free: boolean;
  /** Its lotuses still hold the field dark. */ dark: boolean }

export class IceMeteorV13Skill {
  /** Every asset loaded, both casts uploaded and linked. */
  readonly ready: Promise<void>;
  private readonly slots: Slot[] = [];
  /** The play camera as last given to `update`: the pooled casts are built before they see one. */
  private readonly camera = new T.PerspectiveCamera();
  private readonly rng = new Rand(191);
  private readonly lampAt = new T.Vector3();
  private readonly textures: readonly T.Texture[];
  private stones: readonly T.BufferGeometry[] = [];
  private reduced = false;
  private won = false;
  /** The held darkening asked of the host now. */
  private held = false;
  private disposed = false;

  constructor(private readonly host: IceMeteorHost, loader: IceMeteorLoader = defaultLoader) {
    for (let i = 0; i < FILM_CAST * CAST_DRAWS; i += 1) this.rng.next();
    const loading = loader.load();
    this.textures = loading.textures;
    this.ready = loading.assets.then(async assets => {
      this.stones = assets.stones;
      if (this.disposed) return;
      // Both first: on a host without shared lamps, one added later would change the light count and relink what is already warm.
      for (let i = 0; i < ICE_CASTS; i += 1) this.slots.push(this.slot(assets));
      for (const [i, slot] of this.slots.entries()) await this.link(slot.view, i ? [] : this.textures);
    }).finally(() => { if (this.disposed) this.release(); });
  }

  /** Same promise as `ready`: loading starts with the constructor. */
  warm(): Promise<void> { return this.ready; }

  get live(): number { return this.slots.filter(s => s.view.time >= 0).length; }
  /** 0 … 1: how much of the lab's exposure and bloom the frame should wear now (none in reduced motion). */
  get grade(): number {
    if (this.reduced) return 0;
    let k = 0;
    for (const { view: { time: t, endAt } } of this.slots) if (t >= 0) k = Math.max(k, ease(t / GRADE_IN) * ease((endAt - t) / GRADE_OUT));
    return k;
  }
  get capacity(): number { return this.slots.length; }
  /** The pooled casts, for tests and captures. */
  get casts(): readonly IceMeteorCast[] { return this.slots.map(s => s.view); }

  private slot(assets: MeteorAssets): Slot {
    const slot = { castId: -1, castTick: 0, hand: (out: T.Vector3) => this.host.hand(out), free: false, dark: false } as { -readonly [K in keyof Slot]: Slot[K] };
    // Contacts shake on the sim's frost-impact and the hero's clip is player-view's, so both callbacks stay empty (M2).
    const host: MeteorHost = { layer: this.host.layer, camera: this.camera, hand: out => slot.hand(out), release: () => undefined, impact: () => undefined, lamps: this.host.lamp !== undefined };
    slot.view = new IceMeteorCast(host, this.reduced, null, () => { if (!this.reduced) this.host.slam(0, 2.1, .12, .04); }, assets, lotusLight(), lotusLook);
    return slot;
  }

  /** compile() may walk visible objects only: show the empty pools while it links. The lamp stays out, or it would count twice. */
  private async link(view: IceMeteorCast, textures: readonly T.Texture[]): Promise<void> {
    if (this.disposed) return;
    const shown: [T.Object3D, boolean][] = [];
    view.shapes.traverse(o => { shown.push([o, o.visible]); o.visible = true; });
    try { await this.host.warm?.(view.shapes, textures); }
    finally { for (const [o, visible] of shown) o.visible = visible; }
  }

  /** frost-charge. A third live cast takes the oldest one's place. */
  charge(event: FrostChargeFx, handSource?: HandSource, camera?: T.Camera): void {
    if (!this.slots.length) return;
    // The flowers choose their side of the screen at the cast.
    if (camera) this.see(camera);
    this.won = false;
    const slot = this.slots.find(s => s.view.time < 0) ?? this.slots.reduce((a, b) => a.castTick <= b.castTick ? a : b);
    slot.castId = event.castId; slot.castTick = event.castTick; slot.free = false;
    slot.hand = handSource ?? (out => this.host.hand(out));
    slot.view.group.position.set(event.centreX / 1000, 0, event.centreZ / 1000 - CENTRE_Z);
    if (!slot.view.cast(gamePlan(event, this.rng))) return;
    if (!this.reduced) { this.host.darken(DARK, darkSeconds(slot.view.finishAt)); slot.dark = true; }
    this.hold();
  }

  /** The field stays dark while any cast's four lotuses have yet to meet; every way out of a cast ends here. */
  private hold(): void {
    const on = this.slots.some(s => s.dark);
    if (on === this.held) return;
    this.held = on;
    this.host.holdDark?.(on ? HOVER_DARK : 0, 0);
  }

  private see(camera: T.Camera): void {
    const c = this.camera;
    c.position.copy(camera.position); c.quaternion.copy(camera.quaternion);
    c.matrixWorld.copy(camera.matrixWorld); c.matrixWorldInverse.copy(camera.matrixWorldInverse);
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  }

  /** frost-impact: the lab's shake, zoom and hit-stop for this strike. */
  impact(event: Pick<FrostImpactFx, "k" | "castId">): void {
    const { k, castId } = event, rank = this.slots.find(s => s.castId === castId)?.view.rank(k) ?? 0;
    if (this.reduced) { if (k === FINISH) this.host.slam(70, 0); return; }
    if (k === FINISH) { this.host.slam(70, 18, .46, .37); this.host.punch(.046, .34); }
    else if (k < FINISH) { this.host.slam(0, 6.5, .16, .10); this.host.punch(.009, .12); }
    else if (rank === 2) this.host.slam(0, 6.5, .16, .10);
    else this.host.rumble(4.2 + 1.4 * rank, .075);
  }

  /** frost-end. */
  end(event: Pick<FrostEndFx, "castId">): void {
    for (const s of this.slots) if (s.castId === event.castId && !s.free) this.drop(s);
    this.hold();
  }

  /**
   * `tick`: world.tick, the step still to come; the last one that ran is tick − 1, so a contact never shows before the
   * sim made it. `worldDt` (s) only moves the aftermath after a victory, when the sim's clock stands still.
   */
  update(tick: number, alpha: number, camera: T.Camera, worldDt = 1 / 60): void {
    if (!this.live) return;
    this.see(camera);
    let lost = false;
    for (const s of this.slots) {
      const view = s.view;
      if (view.time < 0) continue;
      let t = view.time + worldDt;
      if (!s.free) {
        const passed = tick - 1 - s.castTick;
        // Won before the finisher: nothing left to show. Won with or after it: the blast plays to its end.
        if (this.won) { if (passed < Math.round(view.finishAt * 60)) { this.drop(s); lost = true; continue; } s.free = true; }
        const raw = passed + alpha, near = Math.round(raw);
        t = Math.max(0, (Math.abs(raw - near) < 1e-6 ? near : raw) / 60);
      }
      view.update(Math.max(0, t - view.time), true);
      if (view.time < 0) { this.drop(s); continue; }
      this.burn(s);
      if (view.time >= view.finishAt) s.dark = false;
    }
    this.hold();
    if (lost && !this.live) this.host.darken(0, 0);
  }

  /**
   * Nothing: defeat, a new match, a rewind: everything goes now. `true`: victory; casts whose finisher has landed play
   * on (keep calling `update`), the rest go at the next `update`. Safe to call each frame.
   */
  clear(won = false): void {
    if (won) { this.won = true; return; }
    this.won = false;
    for (const s of this.slots) this.drop(s);
    this.hold();
    this.host.darken(0, 0);
  }

  setReduced(on: boolean): void {
    if (on === this.reduced) return;
    this.reduced = on;
    for (const s of this.slots) { s.view.setReduced(on); if (on) s.dark = false; }
    this.hold();
    if (on) this.host.darken(0, 0);
  }

  private drop(s: Slot): void { s.view.clear(); s.castId = -1; s.free = s.dark = false; this.burn(s); }
  private burn(s: Slot): void {
    const { lamp, group } = s.view;
    this.host.lamp?.(this.slots.indexOf(s), this.lampAt.copy(lamp.position).add(group.position), lamp.color, lamp.intensity, lamp.distance, lamp.decay);
  }

  private release(): void {
    for (const s of this.slots) s.view.dispose();
    this.slots.length = 0;
    for (const g of this.stones) g.dispose();
    this.stones = [];
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of this.slots) this.drop(s);
    this.hold();
    this.release();
    for (const t of this.textures) t.dispose();
  }
}
