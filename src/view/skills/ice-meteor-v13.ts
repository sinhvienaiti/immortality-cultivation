/**
 * Ice Meteor Rain v13 in the game (lab `?meteor=v13`, owner 22/12/2026 "Đạt"): the sim (sim/frost-lance.ts) picks the
 * 41 strikes and every victim, this view draws the lab's picture on the sim's clock and never looks for foes.
 * Shakes follow the lab: contacts come from the sim's frost-impact, launches from the picture (they have no event).
 * Left out against the lab: the 13 and 8 ms rain hit-stops (shorter than a frame) and the sound (src/audio).
 */
import * as T from "three";
import type { FrostChargeFx, FrostEndFx, FrostImpactFx } from "../../content/types";
import { Rand } from "./fxkit";
import { loadMaps, tau } from "./ice-meteor-v13/art";
import { loadImpactMaps } from "./ice-meteor-v13/impact";
import { CENTRE_Z, FINISH, IceMeteorCast, loadStones, type MeteorAssets, type MeteorHost, type MeteorStrike } from "./ice-meteor-v13/meteor";

/** The shortest cooldown (talisman mode, 7.56 s = 454 ticks) overlaps two 671-tick casts, never three. */
export const ICE_CASTS = 2;
/** The finisher's contact after the cast tick: past it, a victory lets the aftermath play out. */
const FINISH_TICK = 494;
/** The lab dims the world lights by 20 % for this long at the cast. */
export const DARK = .20, DARK_TICKS = 628;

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

/**
 * The sim's strikes in the cast's own space. Seeds and sizes are the view's: the same stream and order as the lab's
 * plan, whose place draws are skipped, so the first cast wears the lab's first look.
 */
export function gamePlan(e: FrostChargeFx, rng: Rand): MeteorStrike[] {
  const x0 = e.centreX / 1000, z0 = e.centreZ / 1000 - CENTRE_Z;
  const strike = (s: FrostChargeFx["strikes"][number]): MeteorStrike => {
    const seed = rng.range(0, tau), size = s.k === FINISH ? 1 : rng.range(.71, 1.19) * (s.k < FINISH ? 1.34 : 1);
    rng.next(); rng.next();
    return { k: s.k, start: (s.launchTick - e.castTick) / 60, hit: (s.hitTick - e.castTick) / 60, seed, size, flower: s.flower, x: s.x / 1000 - x0, z: s.z / 1000 - z0 };
  };
  const rain = e.strikes.filter(s => s.k !== FINISH).sort((a, b) => a.launchTick - b.launchTick);
  return [...e.strikes.filter(s => s.k === FINISH), ...rain].map(strike);
}

interface Slot { readonly view: IceMeteorCast; castId: number; castTick: number; hand: HandSource; /** The match is won and the sim's clock stands still. */ free: boolean }

export class IceMeteorV13Skill {
  /** Every asset loaded, both casts uploaded and linked. */
  readonly ready: Promise<void>;
  private readonly slots: Slot[] = [];
  /** The play camera as last given to `update`: the pooled casts are built before they see one. */
  private readonly camera = new T.PerspectiveCamera();
  private readonly rng = new Rand(191);
  private readonly textures: readonly T.Texture[];
  private stones: readonly T.BufferGeometry[] = [];
  private reduced = false;
  private won = false;
  private disposed = false;

  constructor(private readonly host: IceMeteorHost, loader: IceMeteorLoader = defaultLoader) {
    const loading = loader.load();
    this.textures = loading.textures;
    this.ready = loading.assets.then(async assets => {
      this.stones = assets.stones;
      if (this.disposed) return;
      // Both first: a lamp added later would change the light count and relink what is already warm.
      for (let i = 0; i < ICE_CASTS; i += 1) this.slots.push(this.slot(assets));
      for (const [i, slot] of this.slots.entries()) await this.link(slot.view, i ? [] : this.textures);
    }).finally(() => { if (this.disposed) this.release(); });
  }

  /** Same promise as `ready`: loading starts with the constructor. */
  warm(): Promise<void> { return this.ready; }

  get live(): number { return this.slots.filter(s => s.view.time >= 0).length; }
  get capacity(): number { return this.slots.length; }
  /** The pooled casts, for tests and captures. */
  get casts(): readonly IceMeteorCast[] { return this.slots.map(s => s.view); }

  private slot(assets: MeteorAssets): Slot {
    const slot = { castId: -1, castTick: 0, hand: (out: T.Vector3) => this.host.hand(out), free: false } as { -readonly [K in keyof Slot]: Slot[K] };
    // Contacts shake on the sim's frost-impact and the hero's clip is player-view's, so both callbacks stay empty (M2).
    const host: MeteorHost = { layer: this.host.layer, camera: this.camera, hand: out => slot.hand(out), release: () => undefined, impact: () => undefined };
    slot.view = new IceMeteorCast(host, this.reduced, null, () => { if (!this.reduced) this.host.slam(0, 2.1, .12, .04); }, assets);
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
  charge(event: FrostChargeFx, handSource?: HandSource): void {
    if (!this.slots.length) return;
    this.won = false;
    const slot = this.slots.find(s => s.view.time < 0) ?? this.slots.reduce((a, b) => a.castTick <= b.castTick ? a : b);
    slot.castId = event.castId; slot.castTick = event.castTick; slot.free = false;
    slot.hand = handSource ?? (out => this.host.hand(out));
    slot.view.group.position.set(event.centreX / 1000, 0, event.centreZ / 1000 - CENTRE_Z);
    if (!slot.view.cast(gamePlan(event, this.rng))) return;
    if (!this.reduced) this.host.darken(DARK, DARK_TICKS / 60);
  }

  /** frost-impact: the lab's shake, zoom and hit-stop for this strike. */
  impact(event: Pick<FrostImpactFx, "k">): void {
    const { k } = event;
    if (this.reduced) { if (k === FINISH) this.host.slam(70, 0); return; }
    if (k === FINISH) { this.host.slam(70, 18, .46, .37); this.host.punch(.046, .34); }
    else if (k < FINISH) { this.host.slam(0, 5, .14, .07); this.host.punch(.009, .12); }
    else this.host.rumble(3.6, .054);
  }

  /** frost-end. */
  end(event: Pick<FrostEndFx, "castId">): void {
    for (const s of this.slots) if (s.castId === event.castId && !s.free) this.drop(s);
  }

  /**
   * `tick`: world.tick, the step still to come; the last one that ran is tick − 1, so a contact never shows before the
   * sim made it. `worldDt` (s) only moves the aftermath after a victory, when the sim's clock stands still.
   */
  update(tick: number, alpha: number, camera: T.Camera, worldDt = 1 / 60): void {
    if (!this.live) return;
    const c = this.camera;
    c.position.copy(camera.position); c.quaternion.copy(camera.quaternion);
    c.matrixWorld.copy(camera.matrixWorld); c.matrixWorldInverse.copy(camera.matrixWorldInverse);
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    let lost = false;
    for (const s of this.slots) {
      const view = s.view;
      if (view.time < 0) continue;
      let t = view.time + worldDt;
      if (!s.free) {
        const passed = tick - 1 - s.castTick;
        // Won before the finisher: nothing left to show. Won with or after it: the blast plays to its end.
        if (this.won) { if (passed < FINISH_TICK) { this.drop(s); lost = true; continue; } s.free = true; }
        const raw = passed + alpha, near = Math.round(raw);
        t = Math.max(0, (Math.abs(raw - near) < 1e-6 ? near : raw) / 60);
      }
      view.update(Math.max(0, t - view.time), true);
      if (view.time < 0) this.drop(s);
    }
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
    this.host.darken(0, 0);
  }

  setReduced(on: boolean): void {
    if (on === this.reduced) return;
    this.reduced = on;
    for (const s of this.slots) s.view.setReduced(on);
    if (on) this.host.darken(0, 0);
  }

  private drop(s: Slot): void { s.view.clear(); s.castId = -1; s.free = false; }

  private release(): void {
    for (const s of this.slots) s.view.dispose();
    this.slots.length = 0;
    for (const g of this.stones) g.dispose();
    for (const t of this.textures) t.dispose();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.release();
  }
}
