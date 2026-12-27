/**
 * Effects wiring (canon §12.1, §20.2–20.3, §21.1; PB-36): events go to Lane
 * 1's hit sparks, damage numbers, ink smoke and sword pool. This file never
 * re-implements them; it picks what, where and how many:
 * - `hit` → a spark at the beast's drawn centre and a damage number (merged
 *   per target by Lane 1; style by grade and source) when the tier's row has
 *   one;
 * - `death` → ink smoke sized by the death tier; the sweep counter;
 * - the skills of the four slots draw themselves: skills/skill-views.ts holds
 *   one row per skill, this file loops over the rows of the equipped ones and
 *   lends them its shake, hit stop and shared stage (skill-stage.ts);
 * - other `skill-fx` → swords from the one shared pool of the tier (TT_BUDGETS
 *   swords 150 / 300 / 500, canon §20.2): Phi Kiếm 1, each Ngự Kiếm sword 1,
 *   Nhất Tuyến Xuyên Vân a volley along its line plus a ground streak, Lạc
 *   Kiếm Trận a volley into its zone, Thiên Hà Kiếm Vũ the tier's whole pool
 *   over its 3 volleys; an ally's cast takes ALLY_SHARE; the zones are drawn
 *   from `world.skills.zones` (place, radius, end tick) while they last;
 * - Lôi Hỏa Phù, phá thế, a cracked Trận Trụ, a mechanism firing: sparks and smoke.
 * The strongest blow of a frame asks the game's feedback profile
 * (feedback-profile.ts) for one hit stop and one shake. Hit stop:
 * `worldDt(dt, nowMs)` gives the app the world's seconds for a frame (stops
 * slow the world, never the keys). Shake: the projection moves by whole CSS
 * pixels (kit Trauma), never the camera; off with reduced motion (canon §24),
 * which also keeps stops short (reducedProfile).
 * Lane 1b's factories may not have landed yet: a factory that still throws its
 * "TODO(lane-1)" stub is replaced by a silent stand-in and listed in
 * `missing` (any other error is thrown).
 * Owner: Lane 6.
 */
import * as THREE from "three";
import type { FrameInfo, Presenter, Projector } from "../app/contracts";
import { SCHOOL_KIEM } from "../content/data/school-kiem";
import { TT_BUDGETS } from "../content/rules";
import { wantedSkills } from "../app/battle-skills";
import type { Quality, SimEvent, SkillId, World } from "../content/types";
import { CAST_COST } from "./dynamic-resolution";
import { HitStop } from "../kit/feedback/hitstop";
import { STYLE } from "../kit/feedback/numbers";
import type { FeedbackProfile } from "../kit/feedback/profiles";
import { tier as tierRow } from "../kit/feedback/tiers";
import { Trauma } from "../kit/feedback/trauma";
import { DEATH_S, DEATH_REDUCED_S } from "./actors";
import { uToM } from "../sim/fixed";
import type { BeastAnchor, Point3 } from "./actors";
import { IC_FEEDBACK_PROFILE, reducedProfile } from "./feedback-profile";
import type { SwordFxBridge } from "./skills/sword-fx-bridge";
import { SkillCamera, foeBearing, type ShotFrame } from "./skill-camera";
import { CameraPunch } from "./camera-punch";
import { LabShake } from "./lab-shake";
import { createSkillStage, type SkillStage } from "./skill-stage";
import { hitSkill, SKILL_VIEWS, type SkillFx, type SkillViewHost } from "./skills/skill-views";
import { FROST_LANCE } from "../content/data/frost-lance";
import { VAN_KIEM } from "../content/data/van-kiem";
import type { HeroFormationView } from "./skills/hero-formation-view";
import type { CrescentBarrageW1 } from "./skills/crescent-barrage-w1";
import { warmSkill } from "./prewarm";
import { warmTextures } from "./warm-textures";
import { createLineVolleyFx } from "./line-volley-fx";
import { createDamageNumbers, createHitFx, createInkSmoke, type DamageNumbers, type HitFx, type InkSmoke } from "./hitfx";
import { hiddenPx, projectPoint, type Renderer3D } from "./renderer";
import { createSwords, LINE_SWORD, type SwordOptions, type SwordPool } from "./swords";
import { SWORD_COMPONENTS } from "./skills/sword-components-flag";


/** Lane 1's factories (view/hitfx.ts, view/swords.ts); tests and the preview pass their own. */
export interface FxDeps {
  readonly swordNumbers?: Pick<SwordFxBridge, "number">;
  hitFx(renderer: Renderer3D): HitFx;
  damageNumbers(renderer: Renderer3D, capacity: number): DamageNumbers;
  inkSmoke(renderer: Renderer3D): InkSmoke;
  swords(renderer: Renderer3D, pool: number, options?: SwordOptions): SwordPool;
}

export const LANE1_FX: FxDeps = { hitFx: createHitFx, damageNumbers: createDamageNumbers, inkSmoke: createInkSmoke, swords: createSwords };

/** Ink smoke size (metres) by death tier T0–T5 (view only). */
export const SMOKE_M: readonly number[] = [0.6, 0.8, 1.1, 1.5, 2.2, 3.6];

/** Ô 1 row: five lanes over 2.5 m (school-kiem.ts widthMm), owner 23/11/2026. */
const LINE_LANES = 5;
/** Drawn beast positions for ô 1's hit-through flashes (fixed size). */
const BEAST_XS = new Float32Array(256);
const BEAST_YS = new Float32Array(256);
const BEAST_ZS = new Float32Array(256);
const LINE_ROW_M = 2.5;

/** Thiên Hà Kiếm Vũ's volleys (canon §12.1: 3 in 2 s); a beat more than this long after the last starts a new cast. */
// WANT EVENT: skill-fx "ultimate" carrying its volley index 0–2 (Lane 4 skills.ts strike.part), so the view need not count beats by time.
export const ULTIMATE_VOLLEYS = 3;
const ULTIMATE_GAP_MS = 2500;

/** An ally's cast takes this share of the shared pool (canon §20.2: 0.4–0.6); M0a is solo. */
export const ALLY_SHARE = 0.5;

/** Swords of volley `beat` (0–2) of a "vạn kiếm" of `total` swords: the three add up to exactly `total`. */
export function ultimateVolley(total: number, beat: number): number {
  const b = Math.max(0, Math.min(ULTIMATE_VOLLEYS - 1, beat | 0));
  return Math.floor(((b + 1) * total) / ULTIMATE_VOLLEYS) - Math.floor((b * total) / ULTIMATE_VOLLEYS);
}

/**
 * Swords a skill-fx beat shows (canon §12.1): Phi Kiếm 1, one Ngự Kiếm sword
 * per `volley` event (Lane 4 sends one per sword), a Xuyên Vân line 3, Lạc Kiếm
 * Trận 6 into its zone; Thiên Hà Kiếm Vũ the tier's whole pool over its 3
 * volleys (TT_BUDGETS swords 150 / 300 / 500, canon §20.2), `beat` 0–2.
 */
export function swordsFor(stage: Extract<SimEvent, { type: "skill-fx" }>["stage"], count: number, quality: Quality, beat = 0): number {
  switch (stage) {
    case "auto":
      return 1;
    case "volley":
      return Math.max(1, count);
    case "line":
      return Math.max(3, count);
    case "zone-open":
      return Math.max(6, count);
    case "ultimate":
      return ultimateVolley(TT_BUDGETS[quality].swords, beat);
    default:
      return 0;
  }
}

/** The damage number's style (kit STYLE): Chớp and Hoàn hảo words, zone and mechanism ticks, T4+ blows. */
export function numberStyle(event: Pick<Extract<SimEvent, { type: "hit" }>, "grade" | "source" | "tier">): number {
  if (event.grade === "flash" || event.grade === "perfect") return STYLE.perfect;
  if (event.source === "slot4" || event.source === "mechanism") return STYLE.tick;
  if (event.tier >= 4) return STYLE.crit;
  return STYLE.normal;
}

/** DamageNumbers.show with Lane 1b's optional style (the 1a stub took six arguments). */
type ShowNumber = (target: number, amount: number, x: number, y: number, z: number, tier: number, style?: number) => void;

/** Ground streak of Xuyên Vân: width from the school data (canon §12.1: 14 × 1.2 m), metres. */
function streakWidth(): number {
  for (const skill of SCHOOL_KIEM) if (skill.effect.kind === "line") return skill.effect.widthMm / 1000;
  return 1.2;
}

// Silent stand-ins while a Lane 1b factory is still a stub. Cast: Lane 1b's interfaces carry more members
// (counts, draw calls) that this file never calls; only the calls below are used here.
const NULL_HIT = { live: 0, spark() {}, setShare() {}, update() {}, drawCalls: () => 0, dispose() {} } as unknown as HitFx;
const NULL_NUMBERS = { live: 0, show() {}, update() {}, drawCalls: () => 0, dispose() {} } as unknown as DamageNumbers;
const NULL_SMOKE = { live: 0, puff() {}, update() {}, drawCalls: () => 0, dispose() {} } as unknown as InkSmoke;
const nullSwords = (capacity: number): SwordPool =>
  ({ capacity, live: 0, impactX: new Float32Array(0), impactZ: new Float32Array(0), impactCount: 0, volley: () => 0, cast: () => 0, setVfxShare() {}, update() {}, drawCalls: () => 0, triangles: () => 0, textureBytes: () => 0, dispose() {} }) as unknown as SwordPool;

/** Calls a Lane 1 factory; a stub still throwing "TODO(lane-1)" gives the stand-in and is noted in `missing`. */
function lane1<T>(name: string, make: () => T, standIn: T, missing: string[]): T {
  try {
    return make();
  } catch (error) {
    if (error instanceof Error && error.message.includes("TODO(lane-1)")) {
      missing.push(name);
      return standIn;
    }
    throw error;
  }
}

export interface FxView extends Presenter {
  readonly disposed: boolean;
  debugPoolCounts(): Record<string, { live: number; capacity: number; kind: string }>;
  /** Return live effects to their pools; teardown disposes the view. `won`: an ice rain whose finishing blow has landed stays for `playOut`. */
  clear(won?: boolean): void;
  /** The match is won and this view is no longer framed, but an ice rain's aftermath is still on screen. */
  readonly playingOut: boolean;
  /** Includes the last visible frame of a cast and any staggered echoes. */
  readonly castCost: number;
  /**
   * One frame of that aftermath, on real time: the sim's clock has stopped. `events`: the frame's batch. The app ends the
   * match before it hands events out, so a finishing blow that wins it is felt (shake, zoom) from here.
   */
  playOut(world: World, info: FrameInfo, events?: readonly SimEvent[]): void;
  preload?(world: World): Promise<void>;
  /** Lets a skill on stage move the camera; call it right after the renderer has placed it for this frame. */
  readonly skillCamera: SkillCamera;
  frameCamera(camera: THREE.PerspectiveCamera, world: World, alpha: number, frame?: ShotFrame): void;
  /** Legacy shots keep edge arrows at play bearings. New paths use the camera on screen. */
  readonly playProject: Projector;
  /**
   * Disposes the views of skills nobody holds any more (the player changed the set in prep). False: one is still on
   * screen, ask again. No view keeps a light in the scene (skill-lamps.ts), so dropping one relinks nothing.
   */
  releaseUnused(world: World): boolean;
  /** What the skill views share: world light, lamps, refraction. */
  readonly skillStage: SkillStage;
  /** The view of a skill this match has loaded or is loading. */
  skillFx(id: SkillId): SkillFx | null;
  readonly hitStop: HitStop;
  readonly trauma: Trauma;
  readonly swords: SwordPool;
  /** Lane 1 factories still stubs (their effects are silent stand-ins). */
  readonly missing: readonly string[];
  /** World seconds for a frame of `dt` real seconds ending at `nowMs` (hit stop applied). */
  worldDt(dt: number, nowMs: number): number;
  /** Swords asked for and taken from the pool so far (tests, scenarios). */
  readonly swordStats: { asked: number; taken: number };
  readonly crescent: CrescentBarrageW1 | null;
}

export interface FxOptions {
  readonly deps?: Partial<FxDeps>;
  /** This machine's seat: an ally's swords take ALLY_SHARE of the pool (default 0). */
  readonly seat?: number;
  readonly damageNumbers?: () => boolean;
  readonly reduced?: () => boolean;
  /** Where a beast is drawn (actors view): sparks and numbers land on its body, flyers included. */
  readonly locate?: (slot: number, serial: number, anchor: BeastAnchor, out: Point3) => boolean;
  readonly profile?: FeedbackProfile;
  /** Shake the projection (default true; the preview may turn it off). */
  readonly shake?: boolean;
}

interface ZoneMark {
  id: number;
  mesh: THREE.Mesh;
  active: boolean;
}

interface Streak {
  mesh: THREE.Mesh;
  life: number;
}

const ZONE_POOL = 4;
const STREAK_POOL = 4;
const STREAK_S = 0.35;
/** Loads of one skill view before the match goes on without its picture. */
const VIEW_TRIES = 5;
const OURS = "#e6eef8";

export function createFx(renderer: Renderer3D, options: FxOptions = {}): FxView {
  const deps: FxDeps = { ...LANE1_FX, ...options.deps };
  const reduced = options.reduced ?? (() => false);
  const profile = options.profile ?? IC_FEEDBACK_PROFILE;
  const quality: Quality = renderer.quality ?? "high";
  const budget = TT_BUDGETS[quality];
  const missing: string[] = [];
  const hitFx = lane1("createHitFx", () => deps.hitFx(renderer), NULL_HIT, missing);
  const numbers = lane1("createDamageNumbers", () => deps.damageNumbers(renderer, budget.numbers), NULL_NUMBERS, missing);
  const smoke = lane1("createInkSmoke", () => deps.inkSmoke(renderer), NULL_SMOKE, missing);
  const swords = lane1("createSwords", () => deps.swords(renderer, budget.swords, { hideFlat: typeof document !== "undefined" }), nullSwords(budget.swords), missing);
  const stopFull = new HitStop(profile);
  const stopReduced = new HitStop(reducedProfile(profile));
  const trauma = new Trauma(profile, () => 0.37);
  /** Skill jolts (owner 05/12, Swordfall r12 "rung mạnh hơn"): the same trauma noise with a wider range (~17 px at
   * 1080p near full), a slower fall and its roll applied; reduced motion turns it off like the blow shake. */
  const jolt = new Trauma({ ...profile, trauma: { ...profile.trauma, maxPx: 22, decay: 1.6 } }, () => 0.61);
  const swordStats = { asked: 0, taken: 0 };
  const point: Point3 = { x: 0, y: 0, z: 0 };
  /** The strongest blow of the frame's events (−1 none): one hit stop request and one shake a frame, so a storm of T3 hits never stacks shake. */
  let pendingTier = -1;
  /** A crescent sweep's hit stop tier this frame (−1 none): the stop alone, its shake goes through the jolt. */
  let pendingStop = -1;
  const blow = (tier: number): void => {
    if (tier > pendingTier) pendingTier = tier;
  };
  const seat = options.seat ?? 0;
  const show = numbers.show.bind(numbers) as ShowNumber;
  /** Per seat: the last ultimate beat (0–2) and its wall time, so the 3 volleys add up to the tier's swords. */
  const ultimateBeat: number[] = [];
  const ultimateAt: number[] = [];
  let nowMs = 0;
  let pendingKills = 0;
  /** Foes last hit by a skill whose kills leave no ink smoke and stop nothing (crescents: the sweep has its own). */
  const cleanHitSerials = new Int32Array(256).fill(-1);
  /** Foes last hit by a skill that alone stops or shakes the world (the ice rain's finishing blow). */
  const ownHitSerials = new Int32Array(256).fill(-1);
  /** One number per ice blow, not one per foe (90 foes under the finishing blow): each front's damage adds up and shows once it has passed; only the finishing blow wears the grade's word. */
  interface IceBlow { readonly key: number; readonly at: number; readonly x: number; readonly z: number; sum: number; tier: number; style: number }
  const iceBlows: IceBlow[] = [];
  let iceHit: { serial: number; amount: number; tier: number; style: number } | null = null;
  const iceKey = (castId: number, k: number): number => 1_000_000 + castId * 64 + k;
  /**
   * Myriad Swords' open number: the great sword's own, or a beat of the volley. Its 26 swords land every 4 ticks or
   * so, and a number each would hide them; a beat's hits add up into one total, at the sword that hurt most.
   */
  interface VanBlow extends IceBlow { x: number; z: number; readonly castId: number; readonly great: boolean; part: number; best: number; partX: number; partZ: number }
  let vanBlow: VanBlow | null = null;
  const VAN_BEAT_TICKS = 30;
  const vanKey = (castId: number, k: number): number => 2_000_000 + castId * 64 + k;
  let shaken = false;
  /** The camera as the renderer set it this frame, before a skill moved it. */
  const playCamera = new THREE.PerspectiveCamera(), projected = new THREE.Vector3();
  let lowered = false;
  const skillCamera = new SkillCamera(renderer.camera, seat, reduced);
  let legacy: "van-kiem" | "thien-ha-tinh-ha" | null = null;
  let shotWidth = 0, bossSerial = -1, bossPhase = false;
  let skipVan = false;

  // Our zones (Lạc Kiếm Trận) and Xuyên Vân streaks: pale steel, never the enemy's red.
  const group = new THREE.Group();
  group.name = "fx-ours";
  renderer.layers.fx.add(group);
  let heroFormations: HeroFormationView | null = null;
  let formationsLoading: Promise<void> | null = null;
  let disposed = false;
  const prepareFormations = (): Promise<void> | undefined => {
    if (typeof document === "undefined" || disposed) return;
    return formationsLoading ??= import("./skills/hero-formation-view").then(async ({ HeroFormationView }) => {
      if (disposed) return;
      heroFormations = new HeroFormationView(group, seat, renderer.layers.actors, renderer.layers.ground);
      await heroFormations.preload(renderer.stage.renderer);
    }).catch(error => { formationsLoading = null; throw error; });
  };
  const zoneGeometry = new THREE.RingGeometry(0.9, 1, 64);
  zoneGeometry.rotateX(-Math.PI / 2);
  const zones: ZoneMark[] = [];
  for (let k = 0; k < ZONE_POOL; k += 1) {
    const mesh = new THREE.Mesh(zoneGeometry, new THREE.MeshBasicMaterial({ color: OURS, transparent: true, opacity: 0.75, depthWrite: false }));
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    zones.push({ id: -1, mesh, active: false });
  }
  const streakGeometry = new THREE.PlaneGeometry(1, 1);
  streakGeometry.rotateX(-Math.PI / 2);
  streakGeometry.translate(0, 0, 0.5);
  const streaks: Streak[] = [];
  for (let k = 0; k < STREAK_POOL; k += 1) {
    const mesh = new THREE.Mesh(streakGeometry, new THREE.MeshBasicMaterial({ color: OURS, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    mesh.visible = false;
    mesh.renderOrder = 2;
    group.add(mesh);
    streaks.push({ mesh, life: 0 });
  }
  const streakW = streakWidth();

  const at = (slot: number, serial: number, x: number, z: number): Point3 => {
    if (options.locate?.(slot, serial, "center", point)) return point;
    point.x = x;
    point.y = 0.9;
    point.z = z;
    return point;
  };

  /** Per seat: the last ô 1 lane (0–4), so a band's five swords take five lanes side by side. */
  const lineLane: number[] = [];
  /** Per seat: the last ô 1 line's direction (its hits' slash flashes run along it). */
  const lineDirX: number[] = [];
  const lineDirZ: number[] = [];
  // Ô 1's layers (spawn, sheath, glints, glitter, slash-flash impacts, aftermath), ported from the lab (owner 23/11).
  let swordBridge: SwordFxBridge | null = null;
  let swordLoading: Promise<void> | null = null;
  const prepareSwordFx = (): Promise<void> | undefined => {
    if (typeof document === "undefined" || typeof renderer.stage.renderer?.getContext !== "function" || disposed) return;
    return swordLoading ??= import("./skills/sword-fx-bridge").then(async ({ SwordFxBridge }) => {
      if (disposed) return;
      swordBridge = new SwordFxBridge(renderer, { seat, reduced, locate: options.locate,
        shake: amount => trauma.add(amount), jolt: amount => jolt.add(amount), dim: stage.dim, hitStop: ms => { if (ms > 0) blow(ms >= 80 ? 5 : ms >= 65 ? 3 : 1); } });
      await swordBridge.ready();
    });
  };
  const lineFx = typeof document === "undefined" ? null : createLineVolleyFx(renderer.layers.fx, undefined, { camera: renderer.camera, gl: renderer.stage.renderer, onSword: (...pose) => swordBridge?.lineSword(...pose) });
  let handBone: THREE.Object3D | undefined;
  const heroOf = (s: number, out: THREE.Vector3): THREE.Object3D | undefined => {
    const own = s === seat ? renderer.layers.actors?.getObjectByName("player") : undefined;
    if (own !== undefined) own.getWorldPosition(out);
    else { const h = lastWorld?.heroes?.[s]; out.set(h ? uToM(h.x) : 0, 0, h ? uToM(h.z) : 0); }
    return own;
  };
  const stage = createSkillStage(renderer);
  const punch = new CameraPunch(), labShake = new LabShake();
  let punchReady = false;
  /** What every skill view may use (skill-views.ts): the lab's calls on the game's feedback. */
  const skillHost: SkillViewHost = {
    seat, skillCamera, layer: group, camera: renderer.camera, scene: renderer.scene, renderer: renderer.stage?.renderer, stage, reduced,
    // The rigged body stands beside "player" (player-view.ts), which holds the rings and the capsule.
    hero: (s) => s === seat ? renderer.layers.actors?.getObjectByName("hero-a3") : undefined,
    feet: (s, out) => { heroOf(s, out); },
    hand: (s, out) => {
      const hero = heroOf(s, out);
      handBone ??= hero?.getObjectByName("hand_r") ?? hero?.getObjectByName("RightHand");
      if (hero !== undefined && handBone !== undefined) handBone.getWorldPosition(out); else out.y = 1.2;
    },
    locate: (ref, out) => {
      if (!options.locate?.(ref.slot, ref.serial, "center", point)) return false;
      out.set(point.x, point.y, point.z); return true;
    },
    hidden: (at, radius) => {
      const { width, height } = renderer.stage.size, view = lowered ? playCamera : renderer.camera, bands = renderer.viewInsets ?? { top: 0, bottom: 0 };
      return hiddenPx(view, width, height, bands, at, radius, projected);
    },
    light: (at, gain, colour) => renderer.stage.flash(at, colour, gain),
    slam: (s, ms, px) => {
      if (s !== seat || reduced()) return;
      if (ms > 0) pendingStop = Math.max(pendingStop, ms >= 70 ? 5 : 4);
      // trauma² × the jolt's range = the lab's px; a running shake is topped up, never summed into a bigger one.
      jolt.add(Math.max(0, Math.sqrt(Math.min(1, px / jolt.profile.trauma.maxPx)) - jolt.trauma));
    },
    stop: (ms) => {
      if (reduced()) { if (ms >= 70) blow(5); }
      else if (ms > 0) pendingStop = Math.max(pendingStop, ms >= 70 ? 5 : 4);
    },
    shake: (px, seconds, rollDeg = 0) => { if (!reduced()) labShake.shake(px, seconds, rollDeg); },
    jolt: (px, seconds, rollDeg = 0) => { if (!reduced()) labShake.jolt(px, seconds, rollDeg); },
    rumble: (px, seconds) => { if (!reduced()) labShake.rumble(px, seconds); },
    punch: (share, seconds) => punch.hit(share, seconds),
    darken: (strength, seconds) => swordBridge?.darkenWorld(strength, seconds),
    holdDark: (level, desat = 0) => swordBridge?.holdWorldDark(level, desat),
    // Decode, upload and link in prep, so the first cast does not stall.
    warm: async (object, textures = [], pass) => {
      const gl = renderer.stage.renderer;
      if (!gl?.compileAsync) return;
      if (textures.length) await warmTextures(gl, textures);
      await warmSkill(renderer, object, pass ? [pass] : []);
    },
  };
  const views = new Map<SkillId, { readonly fx: SkillFx; readonly ready: Promise<void> }>();
  /** Views whose files did not load: how often, and when the next try is due (ms). */
  const failed = new Map<SkillId, { tries: number; at: number }>();
  /** Starts the views that are missing. onEvents asks every frame, so a failed one waits 1, 2, 4 … s; the fifth failure is the last until a `preload`. */
  const prepareSkills = (world: World): Promise<unknown> => {
    if (typeof document === "undefined" || disposed) return Promise.resolve();
    for (const id of wantedSkills(world)) {
      const row = SKILL_VIEWS[id];
      const wait = failed.get(id);
      if (wait !== undefined && (wait.tries >= VIEW_TRIES || performance.now() < wait.at)) continue;
      if (views.has(id) || row === undefined || (!row.anyHost && typeof renderer.stage.renderer?.getContext !== "function")) continue;
      if (!punchReady && renderer.scene && renderer.camera) { punchReady = true; punch.attach(renderer.scene, renderer.camera); }
      const fx = row.create(skillHost);
      const ready = fx.ready.then(() => { failed.delete(id); }, (error: unknown) => {
        const tries = (failed.get(id)?.tries ?? 0) + 1;
        failed.set(id, { tries, at: performance.now() + 1000 * 2 ** (tries - 1) });
        fx.dispose(); if (views.get(id)?.fx === fx) views.delete(id); throw error;
      });
      ready.catch((error: unknown) => console.warn(id + " preload failed", error));
      views.set(id, { fx, ready });
    }
    return Promise.all([...views.values()].map(view => view.ready));
  };
  /** A won match with a landed blow still on screen (the ice rain, the great sword). */
  const playing = (): boolean => { for (const { fx } of views.values()) if (fx.playOut !== undefined && fx.live) return true; return false; };
  let lastWorld: World | null = null;
  let lastTick = -1;
  /** `won`: a cast whose last blow has landed plays on, its zoom and the world's dimming with it. */
  const clearSkills = (won: boolean): void => {
    skillCamera.cancel();
    for (const { fx } of views.values()) fx.clear(won);
    const keep = won && playing();
    swordBridge?.clear(keep);
    if (!keep) { stage.dim.clear(); stage.lamps.clear(); punch.clear(); labShake.clear(); }
    stage.refract.frame();
    pendingStop = -1; cleanHitSerials.fill(-1); ownHitSerials.fill(-1); iceBlows.length = 0; iceHit = vanBlow = null;
  };
  const volley = (count: number, x: number, z: number, toX: number, toZ: number, flat = false, radiusM?: number, fxKind = 0): void => {
    if (count <= 0) return;
    swordStats.asked += count;
    swordStats.taken += swords.volley(count, x, z, toX, toZ, flat, radiusM, fxKind);
  };

  const streak = (x: number, z: number, toX: number, toZ: number, width = streakW): void => {
    const free = streaks.reduce((best, item) => (item.life < best.life ? item : best));
    const length = Math.hypot(toX - x, toZ - z);
    if (length < 0.1) return;
    free.life = STREAK_S;
    free.mesh.visible = true;
    free.mesh.position.set(x, 0.07, z);
    free.mesh.rotation.y = Math.atan2(toX - x, toZ - z);
    free.mesh.scale.set(width, 1, length);
  };

  const applyShake = (dt: number): void => {
    const camera = renderer.camera;
    const size = renderer.stage?.size ?? { width: 1, height: 1 };
    trauma.reduced = reduced();
    trauma.update(dt, size.height);
    jolt.reduced = trauma.reduced;
    jolt.update(dt, size.height);
    if (trauma.reduced) labShake.clear();
    labShake.update(dt, size.height);
    const ox = Math.round(trauma.offsetX + jolt.offsetX + labShake.offsetX);
    const oy = Math.round(trauma.offsetY + jolt.offsetY + labShake.offsetY);
    const roll = jolt.roll * 1.5 + labShake.roll;
    const shaking = (options.shake ?? true) && (ox !== 0 || oy !== 0 || Math.abs(roll) > 1e-4);
    if (!shaking && !shaken) return;
    if (camera === undefined) return;
    camera.updateProjectionMatrix();
    if (shaking) {
      // Whole CSS pixels: shift the projection, never the camera (Rồng camera.ts).
      camera.projectionMatrix.elements[8] = (-2 * ox) / Math.max(1, size.width);
      camera.projectionMatrix.elements[9] = (2 * oy) / Math.max(1, size.height);
      if (Math.abs(roll) > 1e-4) {
        // Roll about the view centre in pixel space (aspect-correct): rotate clip rows x and y.
        const e = camera.projectionMatrix.elements, c = Math.cos(roll), sn = Math.sin(roll), k = Math.max(1, size.width) / Math.max(1, size.height);
        for (const col of [0, 4, 8, 12]) {
          const x = e[col]!, y = e[col + 1]!;
          e[col] = c * x - sn * y / k; e[col + 1] = sn * x * k + c * y;
        }
      }
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    }
    if (skillCamera.showing) skillCamera.saveProjection();
    shaken = shaking;
  };

  const crescent = (): CrescentBarrageW1 | null => (views.get("nguyet-nhan-lien-hoan")?.fx.inner as CrescentBarrageW1 | null | undefined) ?? null;

  const resetLive = (won = false): void => {
      clearSkills(won); heroFormations?.clear();
      hitFx.clear?.(); numbers.clear?.(); smoke.clear?.(); swords.clear?.();
      for (const mark of zones) { mark.active = false; mark.mesh.visible = false; }
      for (const item of streaks) { item.life = 0; item.mesh.visible = false; }
      pendingTier = -1; pendingKills = 0;
      lineFx?.clear?.();
  };

  return {
    get disposed() { return disposed; },
    debugPoolCounts() {
      const empty = { live: 0, capacity: 0, kind: "absent" };
      const bridge = swordBridge?.debugPoolCounts();
      const formations = group.children.filter(o => o.name.startsWith("hero-skill-formation-"));
      return {
        swords: { live: swords.live, capacity: swords.capacity, kind: "pool" },
        hits: hitFx.debugPoolCounts(), smoke: smoke.debugPoolCounts(), numbers: numbers.debugPoolCounts(),
        trails: swords.debugTrailCounts(), lineVolley: lineFx?.debugPoolCounts() ?? empty,
        screenFx: bridge?.screenFx ?? empty, swordFxBridge: bridge?.swordFxBridge ?? empty,
        elementStage: bridge?.elementStage ?? empty,
        flipbook: bridge?.flipbook ?? empty,
        crescent: { live: crescent()?.live ?? 0, capacity: crescent()?.capacity ?? 0, kind: crescent() === null ? "absent" : "pool" },
        formation: { live: formations.filter(o => o.visible).length, capacity: formations.length, kind: "pool" },
      };
    },
    clear(won = false): void { resetLive(won); },
    get playingOut() { return playing(); },
    get castCost() {
      let total = 0;
      for (const [id, { fx }] of views) if (fx.live) total += CAST_COST[id] ?? 1;
      return total;
    },
    playOut(world, info, events = []): void {
      if (!playing()) return;
      for (const { fx } of views.values()) if (fx.live) { fx.setReduced(reduced()); fx.playOut?.(world, info, events); }
      punch.update(info.dt);
      // The world already runs on real time: a hit stop asked now would only wait for the next match.
      pendingTier = pendingStop = -1;
      if (playing()) swordBridge?.fadeWorld(info.dt);
      else { swordBridge?.clear(); stage.dim.clear(); stage.lamps.clear(); punch.clear(); labShake.clear(); }
      stage.frame();
      applyShake(info.dt);
    },
    skillCamera,
    frameCamera(camera, world, alpha, frame): void {
      skillCamera.restore();
      // Only the fields read by hiddenPx/projectPoint and the legacy ownership check. Camera.copy clones userData.
      playCamera.position.copy(camera.position);
      playCamera.quaternion.copy(camera.quaternion);
      playCamera.matrixWorldInverse.copy(camera.matrixWorldInverse);
      playCamera.projectionMatrix.copy(camera.projectionMatrix);
      playCamera.fov = camera.fov;
      const serial = world.boss?.beast?.serial ?? -1;
      const boss = world.phase === "boss" || !!world.waves?.bossStarted;
      const arriving = (boss && !bossPhase) || (serial >= 0 && serial !== bossSerial);
      bossPhase = boss;
      bossSerial = serial;
      if (skillCamera.busy) {
        const exit = arriving || !!frame?.stopped || world.phase === "defeat" || world.phase === "victory";
        const hero = world.heroes?.[seat];
        skillCamera.frame(world.tick - 1 + alpha, frame?.dt ?? 1 / 60, exit,
          frame?.hero.x ?? uToM(hero?.x ?? 0), frame?.hero.z ?? uToM(hero?.z ?? 0), renderer.scene?.fog);
        shotWidth = frame?.width ?? renderer.stage.size.width;
        skillCamera.height = frame?.height ?? renderer.stage.size.height;
        skillCamera.bottom = frame?.bottom ?? skillCamera.height - (renderer.viewInsets?.bottom ?? 0);
        lowered = skillCamera.showing;
        return;
      }
      // Van Kiem can still be easing home with no live slot. Only the local, non-echo Galaxy has a forge lift.
      const owner = legacy === null && skipVan ? undefined : views.get(legacy ?? "van-kiem")?.fx;
      owner?.frameCamera?.(camera, world, alpha);
      lowered = !camera.position.equals(playCamera.position) || !camera.quaternion.equals(playCamera.quaternion);
      if (legacy && !lowered && !owner?.live) legacy = null;
      skillCamera.legacy = legacy !== null || lowered;
    },
    playProject(x, y, z, out) {
      if (skillCamera.showing) {
        renderer.project(x, y, z, out);
        if (out.y >= skillCamera.bottom) out.visible = false;
        return foeBearing(renderer.camera, shotWidth, skillCamera.height, x, y, z, out, projected);
      }
      if (!lowered) return renderer.project(x, y, z, out);
      const size = renderer.stage.size;
      return projectPoint(playCamera, size.width, size.height, x, y, z, out, projected);
    },
    releaseUnused(world): boolean {
      const wanted = wantedSkills(world);
      let left = false;
      for (const [id, { fx }] of views) {
        if (wanted.has(id)) continue;
        if (fx.live) { left = true; continue; }
        fx.clear(false); fx.dispose(); views.delete(id);
      }
      return !left;
    },
    skillStage: stage,
    skillFx: (id) => views.get(id)?.fx ?? null,
    async preload(world): Promise<void> {
      // The player changed the set or a match begins: a file that failed before is worth another try.
      failed.clear();
      await Promise.all([
        prepareSwordFx(), swords.ready,
        prepareSkills(world), prepareFormations(),
      ]);
    },
    get hitStop() {
      return reduced() ? stopReduced : stopFull;
    },
    trauma,
    swords,
    missing,
    swordStats,
    get crescent() { return crescent(); },
    worldDt(dt: number, nowMs: number): number {
      return (reduced() ? stopReduced : stopFull).worldDt(dt, nowMs);
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      trauma.reduced = reduced();
      if ((lastWorld !== null && lastWorld !== world) || world.tick < lastTick || world.phase === "victory" || world.phase === "defeat") {
        const won = world.phase === "victory" && lastWorld === world && world.tick >= lastTick;
        clearSkills(won); heroFormations?.clear();
      }
      lastWorld = world;
      lastTick = world.tick;
      void prepareSkills(world).catch(() => { /* said once by prepareSkills */ });
      if (world.phase !== "victory" && world.phase !== "defeat") heroFormations?.onEvents(events, world);
      swordBridge?.onEvents(events, world);
      for (const event of events) {
        switch (event.type) {
          case "hit": {
            const p = at(event.beast.slot, event.beast.serial, event.x, event.z);
            const skill = hitSkill(event, world.seats?.[event.seat]?.loadout) as SkillId | undefined;
            const row = skill === undefined ? undefined : SKILL_VIEWS[skill];
            // Its view draws the contact and asks for its own stop.
            const own = row?.ownFx === true || event.cleave !== undefined, ice = skill === "frost-lance", merged = ice || skill === "van-kiem";
            if (own) views.get(event.cleave ? "nhat-tuyen-xuyen-van" : skill!)?.fx.onHit?.(event, p.y);
            if (event.source === "slot1" && lineFx !== null && event.seat === seat && !SWORD_COMPONENTS) lineFx.impact(p.x, p.y, p.z, lineDirX[seat] ?? 0, lineDirZ[seat] ?? -1);
            else if (!own && !swordBridge?.ownsHit(event)) hitFx.spark(p.x, p.y, p.z, event.tier);
            iceHit = ice ? { serial: event.beast.serial, amount: event.amount, tier: event.tier, style: numberStyle(event) } : null;
            if (skill === "van-kiem" && vanBlow) { vanBlow.sum += event.amount; vanBlow.part += event.amount; vanBlow.tier = Math.max(vanBlow.tier, event.tier); if (vanBlow.great) vanBlow.style = Math.max(vanBlow.style, numberStyle(event));
              if (vanBlow.part > vanBlow.best) { vanBlow.best = vanBlow.part; vanBlow.x = vanBlow.partX; vanBlow.z = vanBlow.partZ; } }
            if (!merged && options.damageNumbers?.() !== false && event.amount > 0 && tierRow(event.tier, profile.tiers).number !== null && !(deps.swordNumbers ?? swordBridge)?.number(event, p)) {
              const serial = event.beast.serial, amount = event.amount, nx = p.x, ny = p.y + 0.6, nz = p.z, tier = event.tier, style = numberStyle(event);
              const shown = (total = amount): void => { show(serial, total, nx, ny, nz, tier, style); };
              shown();
            }
            cleanHitSerials[event.beast.slot] = row?.kills === "clean" ? event.beast.serial : -1;
            ownHitSerials[event.beast.slot] = row?.kills === "own" ? event.beast.serial : -1;
            if (!own) blow(event.tier);
            break;
          }
          case "death": {
            // Rebase onto the drawn alpha ramp, preserving alpha without extending a number's life.
            // The spare 10% expires it before the body, including the reduced-motion dissolve.
            const field = numbers.field;
            if (field != null) {
              const fadeS = (reduced() ? DEATH_REDUCED_S : DEATH_S) * 0.9;
              for (let i = 0; i < field.alive.length; i += 1) {
                if (field.alive[i] === 0 || field.key[i] !== event.beast.serial) continue;
                const life = field.life[i]!;
                if (life <= 0 || field.age[i]! >= life) continue;
                const alpha = Math.min(1, (1 - field.age[i]! / life) * 3.5);
                field.life[i] = Math.min(life, fadeS * 3.5);
                // Read back Float32 life before age: rounding must never brighten the number.
                field.age[i] = field.life[i]! * (1 - alpha / 3.5);
                if (Math.min(1, (1 - field.age[i]! / field.life[i]!) * 3.5) > alpha) {
                  field.age[i] = field.age[i]! + field.life[i]! * 1e-7;
                }
              }
            }
            // Ô 1 kills leave pale motes, not ink smoke (owner 23/11: no debris on the spam skill).
            if (event.by === "slot1" && lineFx !== null) lineFx.kill(event.x, 0.8, event.z);
            else if (cleanHitSerials[event.beast.slot] !== event.beast.serial) smoke.puff(event.x, 0.5, event.z, SMOKE_M[event.tier] ?? 1);
            if (cleanHitSerials[event.beast.slot] !== event.beast.serial && ownHitSerials[event.beast.slot] !== event.beast.serial) {
              pendingKills += 1;
              if (event.tier >= 3) blow(event.tier);
            }
            break;
          }
          case "skill-fx": {
            if (event.stage === "splash") { if (!(SWORD_COMPONENTS && event.seat === seat)) lineFx?.area(event.toX, event.toZ, event.radiusM!); break; }
            if (event.stage === "ultimate" && event.radiusM !== undefined) lineFx?.area(event.toX, event.toZ, event.radiusM);
            if (event.skill === "frost-lance") {
              // One number per ice blow; frost-hit is the foes' (actors.ts).
              const meteor = event.frost;
              if (meteor?.stage === "frost-impact") {
                const wave = meteor.k === 5 ? FROST_LANCE.effect.finishRingMm : FROST_LANCE.effect.rainRingMm;
                iceBlows.push({ key: iceKey(meteor.castId, meteor.k), at: event.tick + wave.length, x: meteor.x / 1000, z: meteor.z / 1000, sum: 0, tier: 0, style: STYLE.normal });
              } else if (meteor?.stage === "frost-hit" && iceHit?.serial === meteor.beast.serial) {
                const key = iceKey(meteor.castId, meteor.k), sum = iceBlows.find(b => b.key === key);
                if (sum) { sum.sum += iceHit.amount; sum.tier = Math.max(sum.tier, iceHit.tier); if (meteor.k === 5) sum.style = Math.max(sum.style, iceHit.style); }
                iceHit = null;
              }
            }
            if (event.seat === seat && (event.van?.stage === "van-charge" ||
                (event.skill === "thien-ha-tinh-ha" && event.forge?.stage === "forge-cast" && event.forge.echo === undefined))) {
              if (event.van) skipVan = skillCamera.busy || (legacy !== null && legacy !== "van-kiem");
              if (skillCamera.busy) skillCamera.cancel();
              else if (legacy === null) {
                legacy = event.van ? "van-kiem" : "thien-ha-tinh-ha";
                skillCamera.legacy = true;
              }
            }
            if (event.van?.stage === "van-impact") {
              // The hits a sword deals follow its landing in the same step (sim/van-kiem.ts).
              const { castId, k } = event.van, x = event.van.x / 1000, z = event.van.z / 1000, great = k === VAN_KIEM.effect.swords.length;
              if (great || vanBlow === null || vanBlow.great || vanBlow.castId !== castId || event.tick > vanBlow.at) {
                vanBlow = { key: vanKey(castId, k), at: great ? event.tick : event.tick + VAN_BEAT_TICKS, x, z, sum: 0, tier: 0, style: STYLE.normal, castId, great, part: 0, best: 0, partX: x, partZ: z };
                iceBlows.push(vanBlow);
              } else { vanBlow.part = 0; vanBlow.partX = x; vanBlow.partZ = z; }
            }
            if (SKILL_VIEWS[event.skill as SkillId]?.ownFx) { views.get(event.skill as SkillId)?.fx.onEvent(event, world); break; }
            let beat = 0;
            if (event.stage === "ultimate") {
              const last = ultimateBeat[event.seat];
              beat = last === undefined || nowMs - (ultimateAt[event.seat] ?? 0) > ULTIMATE_GAP_MS || last >= ULTIMATE_VOLLEYS - 1 ? 0 : last + 1;
              ultimateBeat[event.seat] = beat;
              ultimateAt[event.seat] = nowMs;
            }
            const count = swordsFor(event.stage, event.count, quality, beat);
            if (event.seat === seat && swordBridge?.active && (event.stage === "auto" || event.stage === "line" || event.stage === "ultimate")) {
              if (event.stage === "ultimate" && beat === ULTIMATE_VOLLEYS - 1) blow(5);
              break;
            }
            if (event.skill === "ngu-kiem-quyet" && SWORD_COMPONENTS && event.seat === seat) {
              // 06/12: our Sword Command is drawn by the bridge's components (sword-command-fx.ts).
            } else if (event.skill === "ngu-kiem-quyet") {
              // Owner 23/11: the band flies side by side, a parallel row LINE_ROW_M wide (the sim's 2.5 m strip), not single file.
              const lane = (lineLane[event.seat] = ((lineLane[event.seat] ?? -1) + 1) % LINE_LANES);
              const dx = event.toX - event.x;
              const dz = event.toZ - event.z;
              const len = Math.hypot(dx, dz) || 1;
              const off = (lane - (LINE_LANES - 1) / 2) * (LINE_ROW_M / LINE_LANES);
              const ox = (-dz / len) * off;
              const oz = (dx / len) * off;
              volley(event.seat === seat ? count : Math.max(1, Math.round(count * ALLY_SHARE)), event.x + ox, event.z + oz, event.toX + ox, event.toZ + oz, true);
              lineDirX[event.seat] = dx / len;
              lineDirZ[event.seat] = dz / len;
              if (event.seat === seat && lane === 0) lineFx?.release(event.x, event.z, dx, dz);
              lineFx?.launch(event.x + ox, event.z + oz, event.toX + ox, event.toZ + oz, LINE_SWORD.flightS, LINE_SWORD.overrun);
            } else volley(event.seat === seat ? count : Math.max(1, Math.round(count * ALLY_SHARE)), event.x, event.z, event.toX, event.toZ, false, event.radiusM, event.stage === "line" ? 2 : event.stage === "zone-open" ? 4 : event.stage === "ultimate" ? 5 : event.stage === "auto" ? 6 : 0);
            if (event.stage === "line") streak(event.x, event.z, event.toX, event.toZ, event.widthM);
            // The last volley of Thiên Hà Kiếm Vũ is a T5 blow (feedback-profile.ts); its hits bring their own tiers.
            if (event.stage === "ultimate" && beat === ULTIMATE_VOLLEYS - 1) blow(5);
            break;
          }
          case "consumable":
            if (event.kind === "loi-hoa-phu") {
              hitFx.spark(event.x, 0.6, event.z, 3);
              smoke.puff(event.x, 0.4, event.z, 1.4);
              blow(3);
            }
            break;
          case "posture":
            if (event.stage === "break" && cleanHitSerials[event.beast.slot] !== event.beast.serial) {
              const beast = world.beasts.list[event.beast.slot];
              const p = at(event.beast.slot, event.beast.serial, beast ? uToM(beast.x) : 0, beast ? uToM(beast.z) : 0);
              hitFx.spark(p.x, p.y, p.z, 4);
              if (ownHitSerials[event.beast.slot] !== event.beast.serial) blow(4);
            }
            break;
          case "pillar": {
            const pillar = world.formation?.pillars?.find((item) => item.id === event.pillar);
            if (pillar) {
              const x = uToM(pillar.at.x);
              const z = uToM(pillar.at.z);
              hitFx.spark(x, 1.6, z, 3);
              if (event.stage === "crack") smoke.puff(x, 1.2, z, 1.6);
            }
            blow(event.stage === "crack" ? 4 : 3);
            break;
          }
          case "mechanism":
            if (event.stage === "trigger") hitFx.spark(event.x, 0.6, event.z, 1);
            break;
          case "player-hit":
            if (!event.blocked) trauma.add(0.1);
            else for (const { fx } of views.values()) fx.onBlock?.(event.seat, world);
            break;
          default:
            break;
        }
      }
    },
    frame(world: World, info: FrameInfo): void {
      nowMs = info.now;
      if (lineFx !== null) {
        // The drawn beasts, for ô 1's hit-through flashes (fixed arrays, no allocation).
        let n = 0;
        for (const beast of world.beasts.list) {
          if (!beast.alive || n >= BEAST_XS.length) continue;
          const p = at(beast.slot, beast.serial, uToM(beast.x), uToM(beast.z));
          BEAST_XS[n] = p.x; BEAST_YS[n] = p.y; BEAST_ZS[n] = p.z; n += 1;
        }
        lineFx.setBeasts(BEAST_XS, BEAST_YS, BEAST_ZS, n);
      }
      // The setting may have changed since the last frame: the shake follows it before any blow adds to it.
      trauma.reduced = reduced();
      const stop = reduced() ? stopReduced : stopFull;
      const blowTier = pendingTier;
      if (pendingTier >= 0) {
        trauma.add(tierRow(pendingTier, stop.profile.tiers).trauma);
        pendingTier = -1;
      }
      for (const { fx } of views.values()) { fx.setReduced(reduced()); fx.frame(world, info); }
      punch.update(info.dt);
      // One request a frame, the longest: two stops are 250 ms apart, so a kill's 30 ms asked first would cost a finisher its 70.
      const stopTier = Math.max(blowTier, pendingStop);
      if (stopTier >= 0) stop.request(stopTier, info.now);
      pendingStop = -1;
      if (pendingKills > 0) stop.kill(pendingKills, info.now);
      pendingKills = 0;
      // Our zones from the world's list (place, radius; gone when it ends).
      const list = world.skills?.zones;
      const zoneCount = list === undefined ? 0 : list.length;
      for (let k = 0; k < zones.length; k += 1) {
        const mark = zones[k]!;
        const zone = k < zoneCount ? list![k]! : null;
        // Swordfall components: the art formation marks the area, so the plain ring stand-in stays hidden.
        mark.active = zone !== null && !zone.stakes && zone.untilTick > world.tick && !SWORD_COMPONENTS;
        mark.mesh.visible = mark.active;
        if (zone === null || !mark.active) continue;
        mark.id = zone.id;
        const r = uToM(zone.radiusU);
        mark.mesh.position.set(uToM(zone.at.x), 0.07, uToM(zone.at.z));
        mark.mesh.scale.set(r, 1, r);
        if (!reduced()) mark.mesh.rotation.y += info.worldDt * 0.8;
      }
      for (let k = 0; k < streaks.length; k += 1) {
        const item = streaks[k]!;
        if (item.life <= 0) continue;
        item.life -= info.worldDt;
        const material = item.mesh.material as THREE.MeshBasicMaterial;
        material.opacity = Math.max(0, item.life / STREAK_S) * 0.7;
        item.mesh.visible = item.life > 0;
      }
      hitFx.update(info.worldDt);
      for (let i = 0; i < iceBlows.length; i += 1) {
        const b = iceBlows[i]!;
        if (world.tick <= b.at) continue;
        iceBlows.splice(i--, 1);
        if (b.sum > 0 && options.damageNumbers?.() !== false) show(b.key, b.sum, b.x, 3.2, b.z, b.tier, b.style);
      }
      numbers.update(info.dt);
      smoke.update(info.worldDt);
      swords.update(info.worldDt);
      // Like the lab's k1, the spam blades keep flying through hit-stop.
      lineFx?.update(info.dt);
      if (world.phase !== "victory" && world.phase !== "defeat") swordBridge?.frame(world, info, swords);
      if (world.phase === "victory" && playing()) swordBridge?.fadeWorld(info.dt);
      stage.frame(info.paused);
      if (world.phase !== "victory" && world.phase !== "defeat") heroFormations?.frame(world, info, reduced());
      applyShake(info.dt);
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      resetLive();
      skillCamera.dispose();
      hitFx.dispose();
      numbers.dispose();
      smoke.dispose();
      swords.dispose();
      lineFx?.dispose();
      for (const { fx } of views.values()) fx.dispose();
      swordBridge?.dispose();
      punch.dispose(); stage.dispose();
      heroFormations?.dispose();
      group.removeFromParent();
      zoneGeometry.dispose();
      streakGeometry.dispose();
      for (const mark of zones) (mark.mesh.material as THREE.Material).dispose();
      for (const item of streaks) (item.mesh.material as THREE.Material).dispose();
      if (shaken) renderer.camera?.updateProjectionMatrix();
    },
  };
}
