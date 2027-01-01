import { inEventFog } from "../sim/run-events";
/**
 * Beasts on screen (canon §10.3–10.5, §10.9, §21.1) through Lane 1's crowd:
 * the draw mode by tier from rules.ts CROWD_MODE (the HN0 verdict; procedural
 * until VAT lands). Positions are read straight from `world.beasts` each
 * frame (no events; the path holds 300 like the bench), interpolated between
 * the last two ticks with FrameInfo.alpha; heading follows the walk, standing
 * beasts face the Trận Tâm. Clips by mode (walk → Move, bite/throw/dive/
 * capture → Attack, the rest Idle); status tints (sealed, broken, held,
 * slowed, elite); elites drawn × 1.25 (rules.ts ELITES.sizePm) with an aura
 * ring; the thú tướng on its family's layer (canon §21.2: same model, other
 * size and material) × 1.4 (GENERAL.sizePm), aura tint and its 6 m aura
 * ring (≥ 80 px at 1080p, tests/view/actors.test.ts); the Thú Vương a large
 * GLB through boss-model.ts, retaining its crowd placeholder while loading.
 * Swarm clusters get a ground ring in
 * their family colour. Hit reactions (flash, fake knock-back, squash) from
 * kit/feedback Reactions with the game's profile; deaths dissolve into ink
 * where they fell. Flyers are drawn lower than the sim's flight height (a
 * view-only number, rules.ts FIELD.flyHeightMm) so a Hỏa Nha entering at the
 * far sky corner stays inside the camera's fitted headroom (canon D48: every
 * beast in frame, with the Bàn Quyết band below). Nothing allocates per
 * frame after warm-up.
 * Owner: Lane 6.
 */
import * as THREE from "three";
import type { FrameInfo, Presenter } from "../app/contracts";
import { BOSS_MODEL_FOR, type BossPresentationId } from "../content/boss-assets";
import { BOSSES } from "../content/data/boss";
import { BEASTS, GENERALS } from "../content/data/beasts";
import { CROWD_MODE, ELITES, FIELD, GENERAL, SIM } from "../content/rules";
import type { BeastId, BeastMode, BeastState, BossId, FeedbackTier, HitSource, SimEvent, SkillId, SpeciesId, World } from "../content/types";
import type { FeedbackProfile } from "../kit/feedback/profiles";
import { Reactions } from "../kit/feedback/reaction";
import { uToM } from "../sim/fixed";
import { FROST_FINISH_K } from "../sim/frost-lance";
import { VAN_GREAT_K } from "../sim/van-kiem";
import { CLIP, CROWD_LOOKS, TINT, TINT_HEX, createCrowd, type Crowd, type CrowdDrawMode, type CrowdInstance, type CrowdLook, type CrowdRing } from "./crowd";
import { LUNGE_PEAK_S } from "./beast-life";
import { createBeastMotes } from "./beast-motes";
import { IC_FEEDBACK_PROFILE } from "./feedback-profile";
import { retainBossLoader } from "./boss-load";
import { bossAttackFor } from "./boss-attack";
import type { BossModel, loadBossModel } from "./boss-model";
import type { TaotieModel } from "./taotie-boss";
import type { XiangliuModel } from "./xiangliu-boss";
import { createHealthBars } from "./health-bars";
import { VIEW, type Renderer3D } from "./renderer";
import { burnsFor, type BurnMark } from "./skills/forge/lab/herd";
import type { ForgeFx } from "../content/types";
import { stormHit } from "./skills/forge/storm/actors";
import { palmHit } from "./skills/forge/palms/actors";
import { thoughtHit, poseFlight, flight } from "./skills/forge/thought/actors";
import { FLAME_DECREE } from "../content/data/flame-decree";
import { hitSkill, SKILL_VIEWS } from "./skills/skill-views";
import { touchFallen, touchFoe } from "./world-touch";

/** Layers in use (generals draw on their family's layer). */
const LAYERS: readonly SpeciesId[] = ["thach-thu", "phong-lang", "hoa-nha", "nham-vien", "thiet-giap-tru", "thiet-boi-lang-vuong", "tuong-lieu", "taotie"];

/** The sim's flight height (metres, view only: the rules never read it). */
const FLY_SIM_M = FIELD.flyHeightMm / 1000;

/**
 * Drawn flight height (metres): the flyer look's hover, but never so high that
 * its body leaves the headroom the fixed camera keeps over the far edge
 * (renderer.ts VIEW.headroomM). The sky-route hint and the screen zones use it too.
 */
export const FLY_DRAW_M = Math.min(CROWD_LOOKS["hoa-nha"].hoverM, VIEW.headroomM - CROWD_LOOKS["hoa-nha"].sizeM[1]);

/** The drawn height of a flyer whose sim height is `simYm` (a dive keeps its proportion down to the ground). */
export function drawnLift(simYm: number): number {
  if (simYm <= 0) return 0;
  const lift = (simYm * FLY_DRAW_M) / FLY_SIM_M;
  return lift > FLY_DRAW_M ? FLY_DRAW_M : lift;
}

/** Seconds a dead beast takes to dissolve (reduced motion: shorter, canon §24 "VFX ngắn"). */
export const DEATH_S = 0.6;
export const DEATH_REDUCED_S = 0.3;
/** Who falls on a burning court (world-touch.ts) goes to ash this many times slower. */
const ASH_SLOWER = 2.6;

/** The crowd mode of a tier (rules.ts CROWD_MODE, the HN0 verdict). */
export function crowdModeFor(quality: keyof typeof CROWD_MODE): CrowdDrawMode {
  return CROWD_MODE[quality];
}

/** The clip a beast plays in `mode` (canon §21.2 beasts: Idle, Move, Attack, Death). */
export function clipOf(mode: BeastMode): number {
  switch (mode) {
    case "walk":
    case "leave":
    case "ram":
      return CLIP.move;
    case "bite":
    case "throw":
    case "dive":
    case "capture":
      return CLIP.attack;
    default:
      return CLIP.idle;
  }
}

/** Gait strength by mode (procedural crowd: 0 standing … 1 walking; a ram runs). */
export function strideOf(mode: BeastMode): number {
  switch (mode) {
    case "walk":
    case "leave":
      return 1;
    case "ram":
      return 1.6;
    case "stunned":
    case "downed":
      return 0;
    default:
      return 0.12;
  }
}

/** The status tint (TINT id) of a beast at `tick`, strongest first: Ấn, phá thế, held, slowed, elite, general's aura. */
export function tintOf(beast: BeastState, tick: number): number {
  if (beast.seal >= 0) return TINT.seal;
  if (beast.mode === "downed" || (beast.posture !== null && beast.posture.brokenUntil > tick)) return TINT.broken;
  if (beast.hardUntil > tick && beast.slows.some((s) => s.source === "frost-lance" && s.until > tick)) return TINT.frost;
  if (beast.mode === "stunned" || beast.hardUntil > tick) return TINT.held;
  for (const slow of beast.slows) if (slow.until > tick && slow.pct > 0) return TINT.slow;
  if (beast.elite !== null) return TINT.elite;
  if (beast.general) return TINT.aura;
  return TINT.none;
}

/** Tint mix of a TINT id: statuses read strongly, the elite and aura tints stay a hue. */
export function tintMixOf(tint: number): number {
  if (tint === TINT.none) return 0;
  if (tint === TINT.elite) return 0.55;
  if (tint === TINT.aura) return 0.4;
  if (tint === TINT.slow) return 0.5;
  return 0.85;
}

/**
 * The crowd layer a beast is drawn on. Canon §21.2: an elite, a general and
 * an element variant use their family's model, resized, with another material
 * and an aura; so Lang Đầu Đàn draws on Phong Lang's layer (lang family).
 */
export function layerOf(species: SpeciesId): SpeciesId {
  return LAYER_OF.get(species) ?? species;
}

/** Generals → the plain species of their family (built once). */
const LAYER_OF: ReadonlyMap<SpeciesId, SpeciesId> = new Map(
  (Object.keys(GENERALS) as SpeciesId[]).map((general) => {
    const family = (GENERALS as Partial<Record<SpeciesId, { family: string }>>)[general]!.family;
    const base = (Object.keys(BEASTS) as BeastId[]).find((id) => BEASTS[id].family === family);
    return [general, base ?? general] as const;
  }),
);

/** View only: the open arena's ordinary and elite silhouettes read larger on stone. */
export const OPEN_BEAST_SCALE = { swarm: 1.7, ordinary: 1.4, elite: 1.25 } as const;

/** Drawn scale; the open arena keeps generals and kings at their existing size. */
export function drawSize(beast: Pick<BeastState, "elite" | "general"> & Partial<Pick<BeastState, "boss" | "species">>, openArena = false): number {
  if (beast.general) return GENERAL.sizePm / 1000;
  const base = beast.elite !== null ? ELITES.sizePm / 1000 : 1;
  if (!openArena || beast.boss || beast.species === "thiet-boi-lang-vuong") return base;
  const scale = beast.elite !== null ? OPEN_BEAST_SCALE.elite
    : beast.species !== undefined && CROWD_LOOKS[beast.species].gait === "swarm" ? OPEN_BEAST_SCALE.swarm
    : OPEN_BEAST_SCALE.ordinary;
  return base * scale;
}

/** Where on a drawn beast: its ground point, body centre, or just over its head. */
export type BeastAnchor = "base" | "center" | "top";

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** Ô 1 hit reactions: at most one per beast every 0.15 s, at 45 % flash. */
const K1_FLASH_GAP_S = 0.15;
const K1_FLASH = 0.45;
export const HIT_FLASH_GAP_S = 0.12;
export const HIT_FLASH_S = 0.18;
export const HIT_FLASH_MAX = 0.8;
export const HIT_ATTACK_S = 0.035;
export const HIT_RETURN_S = 0.245;
export const HIT_LEAN_MAX = Math.PI / 12;
/** Fractions of drawn body height: even a 20 px body gets a readable ground kick. */
const HIT_PUSH_HEIGHT = [0.74, 0.78, 0.84, 0.9, 0.96, 1] as const;
const HIT_SQUASH = 0.28;
const DEATH_COLLAPSE = 0.35;
const DEATH_SQUASH = 0.32;
const DEATH_LEAN = Math.PI * 0.38;
// xa7 v4 (judges: knock-back could not be seen): a higher toss with a short hang, and the sim's 1.5 m push drawn as an
// outward flight along it instead of a one-tick snap.
const FROST_LIFT_S = 0.55;
const FROST_RISE_S = 0.16;
const FROST_LIFT_M = 1.4; // claude r2 (judges: no visible juggle)

/** The view-only toss of Cloudpiercer, Swordfall and Sword Ward (first made for the five-fall Frost rain): an eased rise and return. */
function frostLift(age: number): number {
  if (age < 0 || age >= FROST_LIFT_S) return 0;
  if (age < FROST_RISE_S) return FROST_LIFT_M * (1 - (1 - age / FROST_RISE_S) ** 3);
  const u = (age - FROST_RISE_S) / (FROST_LIFT_S - FROST_RISE_S);
  return FROST_LIFT_M * (1 - u * u * (3 - 2 * u));
}
/** Share of that push still to fly (1 at the hit, 0 on landing): the body eases out along the push. */
function frostKnock(age: number): number {
  if (age < 0 || age >= FROST_LIFT_S) return 0;
  return (1 - age / FROST_LIFT_S) ** 2.2;
}

/** Myriad Swords throws a foe into the air when it stands this close to the blade (lab v13), mm. */
const VAN_HOP_MM = { small: 2000, great: 6500 } as const;

/**
 * Ice Meteor Rain, ported from the lab's foes (v13, the higher hop and the cold rim from v16; lab/ice-meteor-rain.ts `recoilAt` and its instance loop), seconds of
 * world time: the push eases out over 0.12 s, what was left of an older blow fades over 0.16 s, one hop, a stagger, and an
 * ice glaze that fades from 1.4 to 2.1 s. The sim's push is final (the lab slid its foes home after 1.6 s).
 */
const ICE_HOLD_S = 0.032, ICE_PUSH_S = 0.12, ICE_BLEND_S = 0.16, ICE_HOP_S = 0.48, ICE_FLASH_S = 3 / 60;
export const ICE_HOP_M = { rain: 1.45, finish: 0.55 } as const;
/** The lab's flashes (1.08, 1.52, 1.84 and 1.4, 2.0, 2.6 on the albedo) at the same hue under the 0.9 ceiling: here they are emission. */
export const ICE_HIT_TINT = { rain: [0.53, 0.74, 0.9], finish: [0.48, 0.69, 0.9] } as const satisfies Record<string, readonly [number, number, number]>;
/** Mix of the frost tint that gives the lab's glazed body (red × 0.75). */
const ICE_GLAZE = 0.62;
/** The lab's rim (v16): the standing edge and the glaze's share of it; drawn in full to RIM_FULL_M from the rain's centre, gone at RIM_OUT_M. */
const ICE_RIM = 0.68, ICE_RIM_GLAZE = 0.45, RIM_FULL_M = 16, RIM_OUT_M = 22;
const smooth01 = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

/** Linear RGB, below the owner's 0.9 ceiling; keyed by source, never damageType. */
export const HIT_TINT: Record<HitSource, readonly [number, number, number]> = {
  auto: [0.9, 0.871875, 0.7875],
  slot1: [0.72, 0.84, 0.9],
  slot2: [0.9, 0.51, 0.26],
  slot3: [0.9, 0.88, 0.84],
  slot4: [0.64, 0.52, 0.9],
  slot5: [0.9, 0.76, 0.34],
  seal: [0.36, 0.78, 0.9],
  cleanse: [0.45, 0.9, 0.69],
  mechanism: [0.79, 0.67, 0.44],
  consumable: [0.52, 0.9, 0.53],
  formation: [0.73, 0.58, 0.9],
};

/** Fast ease-out into one damped spring; absolute view seconds, no accumulated dt. */
export function hitEnvelope(age: number): number {
  if (age < 0 || age >= HIT_ATTACK_S + HIT_RETURN_S) return 0;
  if (age < HIT_ATTACK_S) return 1 - (1 - age / HIT_ATTACK_S) ** 3;
  const u = (age - HIT_ATTACK_S) / HIT_RETURN_S;
  return Math.cos(u * Math.PI * 2) * Math.exp(-6 * u * u) * (1 - u * u) ** 2;
}

interface BeastRec {
  serial: number;
  slot: number;
  species: SpeciesId;
  look: CrowdLook;
  elite: boolean;
  general: boolean;
  cluster: number;
  /** Positions at the last two ticks seen (metres) and the tick of the latter. */
  px: number;
  pz: number;
  cx: number;
  cz: number;
  tick: number;
  speedMps: number;
  x: number;
  z: number;
  lift: number;
  heading: number;
  size: number;
  /** Half the body's ground diagonal at size 1 (metres): how far a corner reaches, whatever the heading. */
  reach: number;
  clipTime: number;
  /** Strike tick of its last throw or dive (−1e9: none): the body strikes on that tick, not on a loop. */
  strikeTick: number;
  /** Seconds since death (−1: alive). */
  dying: number;
  /** Last ô 1 hit (view seconds): its blows flash softer and at most every K1_FLASH_GAP_S (owner 23/11: white blow-out). */
  k1At: number;
  /** Non-slot1 gate is independent of the slot1 gate. */
  colourAt: number;
  hitAt: number;
  frostAt: number;
  taotieLift: number;
  /** How far a skill has carried its picture from where it stands (m), and whether it is out of sight. */
  awayX: number; awayZ: number; gone: boolean; carried: boolean;
  taotieScale: number;
  taotieConsumed: boolean;
  /** It fell on a burning court: black, and slowly to ash. */
  charred: boolean;
  /** xa7 v4: the sim's frost push (m, world x/z) still drawn back from the pushed position. */
  frostDX: number;
  frostDZ: number;
  /** Ice Meteor Rain: the last blow, seconds of world time (NaN: struck since the last frame, its first frame is age 0). */
  iceAt: number;
  iceFinish: boolean;
  /** Offset still shown when that blow landed, its push (m), and the offset drawn now. */
  iceFrom: { x: number; y: number; z: number };
  icePush: { x: number; z: number };
  iceNow: { x: number; y: number; z: number };
  /** The last blow was by a skill with its own hit colour: its damage family, whose kill then keeps that colour. */
  ownTint: HitSource | null;
  /** Myriad Swords: when the foe last left the ground (its next blow lands sooner than it does). */
  hopAt: number;
  /** Sword Ward r16: a blast at this frostAt throws the foe out without the toss (lab: only foes within 4.5 m fly). */
  aegisFlat?: number;
  hitTier: FeedbackTier;
  hitDirX: number;
  hitDirZ: number;
  /** Sword Command / Swordfall blows (05/12, owner): a stronger visible flinch. Frost paths never set it. */
  swordKick?: number;
  tintR: number;
  tintG: number;
  tintB: number;
  boss: boolean;
  /** Death starts from the sampled hit pose rather than snapping upright. */
  burn?: BurnMark;
  deathKick: number;
  deathLean: number;
  deathSquash: number;
  bossModel: BossModel | null;
  bossLoading: boolean;
  crowdHidden: boolean;
  seen: number;
}

interface ClusterAcc {
  ring: CrowdRing;
  n: number;
  sx: number;
  sz: number;
  far: number;
  members: number;
  cluster: number;
  stamp: number;
}

export interface ActorsView extends Presenter {
  clearFx(): void;
  debugPoolCounts(): Record<"beastMotes" | "taotieFx" | "xiangliuFx" | "healthBars", { live: number; capacity: number; kind: string }>;

  clear(): void;
  readonly crowd: Crowd;
  /** Beasts drawn now (alive and dissolving). */
  readonly drawn: number;
  /** The drawn position of beast {slot, serial} (metres); false when it is not drawn. */
  locate(slot: number, serial: number, anchor: BeastAnchor, out: Point3): boolean;
  /** A URL override selected before the first frame; never touches the simulation. */
  setBossModel(model: BossPresentationId | undefined): void;
  /** Prepare only this match's selected boss, hidden, before its entrance. */
  preloadBoss?(world: World, id?: BossId): Promise<void>;
}

export function waveModels(stage: World["stage"], wave: number): Set<SpeciesId> {
  const ids = new Set<SpeciesId>();
  for (const def of stage.waves.slice(wave - 1, wave + 1)) for (const group of def.groups) {
    ids.add(group.species);
    if (group.general) ids.add(GENERALS["lang-dau-dan"].howl.species);
  }
  if (stage.boss && wave + 1 >= stage.waves.length)
    for (const group of BOSSES[stage.boss].summon) ids.add(group.species);
  return ids;
}

export interface ActorsOptions {
  stage?: World["stage"];
  /** Stage frame supplies the current match arena; absent retains the legacy view. */
  readonly openArena?: () => boolean;
  /** Crowd capacity per species layer (default 320: the 60 of the rules, dying ones, summons, and the bench's 300). */
  readonly capacity?: number;
  /** False retains the previous reactions and death path, for the CPU/visual control. */
  readonly hitReactions?: boolean;
  /** Injected by node tests; the game loads the existing Kenney CC0 sprite. */
  readonly moteTexture?: THREE.Texture;
  /** Reduced motion (canon §24): no fake knock-back or squash, shorter dissolve. */
  readonly reduced?: () => boolean;
  readonly profile?: FeedbackProfile;
  /** Draw mode (default by the renderer's tier, CROWD_MODE). */
  readonly mode?: CrowdDrawMode;
  readonly loadBoss?: typeof loadBossModel;
}

const REACTION_SLOTS = 512;
const RING_POOL = 160;
/** A swarm body's half-size plus a margin round a cluster ring (metres). */
const SWARM_BODY_M = Math.max(CROWD_LOOKS["thach-thu"].sizeM[0], CROWD_LOOKS["thach-thu"].sizeM[2]) * 0.6 + 0.3;

/** Ground metres a point moves north on screen per metre of height under the fixed tilt (1 / tan tilt). */
const COT_TILT = 1 / Math.tan((VIEW.tiltDeg * Math.PI) / 180);

/** `value` kept in [lo, hi] (the middle when the range is empty). */
function clampM(value: number, lo: number, hi: number): number {
  if (lo > hi) return (lo + hi) / 2;
  return value < lo ? lo : value > hi ? hi : value;
}

/** Shortest turn from `from` towards `to` by at most `step` radians. */
function turnToward(from: number, to: number, step: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return Math.abs(delta) <= step ? to : from + Math.sign(delta) * step;
}

/** Beasts through the crowd on the renderer's actors layer. */
export function createActors(renderer: Renderer3D, options: ActorsOptions = {}): ActorsView {
  // The live limit in Survival is 200. Leave space for fading bodies,
  // and respect both larger custom stages and an explicit bench capacity.
  const capacity = options.capacity ?? (renderer.quality === "low"
    ? Math.max(224, (options.stage?.liveCap ?? 0) + 24) : 320);
  const healthBars = createHealthBars(renderer.layers.actors, capacity * LAYERS.length);
  const hitReactions = options.hitReactions !== false;
  const ownsMoteTexture = hitReactions && options.moteTexture === undefined;
  const moteTexture = hitReactions ? options.moteTexture ?? (typeof document === "undefined"
    ? new THREE.Texture()
    : new THREE.TextureLoader().load("/assets/immortality-cultivation/fx/k1/star_07.png")) : null;
  const haloTexture = !hitReactions ? null : typeof document === "undefined" ? new THREE.Texture()
    : new THREE.TextureLoader().load("/assets/immortality-cultivation/fx/k1/circle_05.png");
  const motes = moteTexture === null ? null : createBeastMotes({ texture: moteTexture, haloTexture: haloTexture! });
  if (motes !== null) renderer.layers.actors.add(motes.object3d);
  const hitRgb: [number, number, number] = [0.9, 0.871875, 0.7875];
  const reduced = options.reduced ?? (() => false);
  const openArena = options.openArena ?? (() => false);
  let preparedWave = 1;
  const crowd = createCrowd(renderer, options.mode ?? crowdModeFor(renderer.quality ?? "high"), {
    capacity, openArena, reduced, openingSpecies: options.stage && waveModels(options.stage, preparedWave),
  });
  // Every layer exists from the start, so a warm-up compile covers it (no stall at the first beast of a kind).
  for (const species of LAYERS) crowd.prepare(species);
  const reactions = new Reactions(REACTION_SLOTS, options.profile ?? IC_FEEDBACK_PROFILE);
  const recs = new Map<number, BeastRec>();
  const attacks = new Map<number, { id: number; strikeTick: number; def: string; toX?: number; toZ?: number }>();
  let bossOverride: BossPresentationId | undefined;
  let disposed = false;
  let releaseLoader: (() => void) | undefined;
  const bossPreloads = new Map<string, Promise<BossModel> | BossModel>();
  const bossKey = (id: BossId): string => `${id}:${bossOverride ?? BOSS_MODEL_FOR[id]}`;
  const pendingBoss = new Map<Promise<BossModel>, AbortController>();
  const loadingFor = new Map<number, AbortController>();
  const cancelBossLoads = () => {
    for (const load of pendingBoss.values()) load.abort();
    // Results can freeze the scene well before disposal. A preload that
    // never reached an actor has no pose to preserve during that interval.
    for (const [key, pending] of bossPreloads) {
      if ("root" in pending) continue;
      bossPreloads.delete(key);
      void pending.then(model => model.dispose(), () => {});
    }
  };
  const loadBoss = (id: BossId): Promise<BossModel> => {
    const controller = new AbortController();
    const { signal } = controller;
    const presentation = bossOverride ?? BOSS_MODEL_FOR[id];
    // The background job awaits the module and its model/GPU warmup.
    const job = id === "taotie" ? import("./taotie-boss").then(m => m.loadTaotieModel(renderer, reduced, signal))
      : presentation === "xiangliu" ? import("./xiangliu-boss").then(m => m.loadXiangliuModel(renderer, reduced, signal))
      : options.loadBoss ? options.loadBoss(presentation, BOSSES[id].placeholder.heightMm)
      : import("./boss-model").then(m => m.loadBossModel(presentation, BOSSES[id].placeholder.heightMm));
    pendingBoss.set(job, controller);
    const done = () => { pendingBoss.delete(job); };
    void job.then(done, done);
    return job;
  };
  /** The same records as an array (indexed loops: no iterator per frame). */
  const live: BeastRec[] = [];
  const pool: BeastRec[] = [];
  const sample = new Float32Array(5);
  const instance: CrowdInstance = { x: 0, y: 0, z: 0, heading: 0, clip: CLIP.move, clipTime: 0, flash: 0, hitTint: undefined, lean: 0, squash: 1, dissolve: 0, tint: 0, size: 1, tintMix: 0, stride: 1, lift: 0, knockX: 0, knockZ: 0, outline: 1 };
  const rings: CrowdRing[] = [];
  const ringPool: CrowdRing[] = [];
  for (let k = 0; k < RING_POOL; k += 1) ringPool.push({ x: 0, y: 0, z: 0, radius: 1, colour: "#ffffff", alpha: 0.9 });
  const clusters: ClusterAcc[] = [];
  for (let k = 0; k < 48; k += 1) clusters.push({ ring: { x: 0, y: 0, z: 0, radius: 1, colour: "#ffffff", alpha: 0.9 }, n: 0, sx: 0, sz: 0, far: 0, members: 0, cluster: -1, stamp: -1 });
  const generalAura = (GENERALS["lang-dau-dan"]?.aura.radiusMm ?? 6000) / 1000;
  let stamp = 0;
  let nowS = 0;
  /** World seconds (hit stops slow it): the ice rain's reactions run on it, as in the lab. */
  let worldS = 0;
  /** Where each blow of a live ice rain lands ("castId:k" → mm), for the way its victims fall. */
  const iceCentres = new Map<string, { readonly x: number; readonly z: number }>();
  /** The live ice rains: centre (m), and on worldS the cast and the finisher's contact. */
  const iceRains: { readonly id: number; readonly x: number; readonly z: number; readonly from: number; readonly hit: number }[] = [];
  let rimmed = false;
  /** The last blade each live Myriad Swords put in the ground (cast id → mm). */
  const vanCentres = new Map<number, { readonly x: number; readonly z: number }>();
  let ringsUsed = 0;
  /** The field's edges this frame, metres. */
  let minX = FIELD.minXMm / 1000;
  let maxX = FIELD.maxXMm / 1000;
  let minZ = FIELD.minZMm / 1000;
  let maxZ = FIELD.maxZMm / 1000;
  const ringColourOf = new Map<SpeciesId, string>(LAYERS.map((species) => [species, CROWD_LOOKS[species].colour]));

  const takeRing = (): CrowdRing | null => (ringsUsed < ringPool.length ? ringPool[ringsUsed++]! : null);

  const newRec = (beast: BeastState, x: number, z: number, tick: number): BeastRec => {
    const rec = pool.pop() ?? ({} as BeastRec);
    rec.serial = beast.serial;
    rec.slot = beast.slot;
    rec.species = layerOf(beast.species);
    rec.look = CROWD_LOOKS[rec.species];
    rec.elite = beast.elite !== null;
    rec.general = beast.general;
    rec.cluster = rec.look.gait === "swarm" ? beast.cluster : -1;
    rec.px = rec.cx = rec.x = x;
    rec.pz = rec.cz = rec.z = z;
    rec.tick = tick;
    rec.speedMps = 0;
    rec.lift = 0;
    rec.heading = Math.atan2(-x, -z);
    rec.size = drawSize(beast, openArena());
    rec.reach = Math.hypot(rec.look.sizeM[0], rec.look.sizeM[2]) / 2;
    rec.clipTime = 0;
    rec.strikeTick = -1e9;
    rec.burn = undefined;
    rec.dying = -1;
    rec.k1At = -1;
    rec.colourAt = rec.hitAt = -1e9;
    rec.frostAt = -1e9; rec.taotieLift = 0; rec.taotieScale = 1; rec.taotieConsumed = rec.charred = false; rec.awayX = rec.awayZ = 0; rec.gone = rec.carried = false;
    rec.frostDX = rec.frostDZ = 0;
    rec.iceAt = -1e9; rec.iceFinish = false; rec.ownTint = null; rec.hopAt = -1e9;
    rec.iceFrom = { x: 0, y: 0, z: 0 }; rec.icePush = { x: 0, z: 0 }; rec.iceNow = { x: 0, y: 0, z: 0 };
    rec.hitTier = 0;
    const length = Math.hypot(x, z) || 1;
    rec.hitDirX = x / length;
    rec.hitDirZ = z / length;
    rec.tintR = HIT_TINT.auto[0];
    rec.tintG = HIT_TINT.auto[1];
    rec.tintB = HIT_TINT.auto[2];
    rec.boss = beast.boss;
    rec.deathKick = rec.deathLean = 0;
    rec.deathSquash = 1;
    rec.bossModel = null;
    rec.bossLoading = false;
    rec.crowdHidden = false;
    rec.seen = stamp;
    return rec;
  };

  const clusterAcc = (cluster: number): ClusterAcc | null => {
    let free: ClusterAcc | null = null;
    for (const acc of clusters) {
      if (acc.stamp === stamp && acc.cluster === cluster) return acc;
      if (free === null && acc.stamp !== stamp) free = acc;
    }
    if (free === null) return null;
    free.stamp = stamp;
    free.cluster = cluster;
    free.n = 0;
    free.sx = 0;
    free.sz = 0;
    free.far = 0;
    return free;
  };

  const writeInstance = (rec: BeastRec, flashOnly: boolean): void => {
    reactions.sample(rec.slot % REACTION_SLOTS, rec.serial, nowS, sample);
    instance.burn = undefined;
    instance.lean = 0;
    instance.hitTint = undefined;
    instance.flash = sample[0]! * (rec.k1At >= 0 && nowS - rec.k1At < 0.3 ? K1_FLASH : 1);
    if (flashOnly || reduced()) {
      instance.knockX = 0;
      instance.knockZ = 0;
      instance.squash = 1;
    } else {
      instance.knockX = sample[1]!;
      instance.knockZ = sample[2]!;
      instance.squash = sample[3]!;
    }
    if (!hitReactions) return;
    hitRgb[0] = rec.tintR;
    hitRgb[1] = rec.tintG;
    hitRgb[2] = rec.tintB;
    instance.hitTint = hitRgb;
    const age = nowS - rec.hitAt;
    const colourAge = nowS - rec.colourAt;
    const k1Age = rec.k1At < 0 ? HIT_FLASH_S : nowS - rec.k1At;
    // Independent source envelopes overlap by max, never addition or a weaker restart.
    instance.flash = Math.max(
      colourAge >= 0 && colourAge < HIT_FLASH_S ? HIT_FLASH_MAX * (1 - colourAge / HIT_FLASH_S) : 0,
      k1Age >= 0 && k1Age < HIT_FLASH_S ? HIT_FLASH_MAX * K1_FLASH * (1 - k1Age / HIT_FLASH_S) : 0,
    );
    if (reduced()) return;
    const weight = rec.boss || rec.general || rec.elite ? 0.5 : 1;
    if (flashOnly) {
      const u = Math.min(1, rec.dying / (DEATH_S * DEATH_COLLAPSE));
      const collapse = u * u;
      instance.squash = rec.deathSquash + (DEATH_SQUASH - rec.deathSquash) * collapse;
      const kick = rec.deathKick + (rec.look.sizeM[1] * rec.size * 0.4 * weight - rec.deathKick) * collapse;
      instance.knockX = rec.hitDirX * kick;
      instance.knockZ = rec.hitDirZ * kick;
      instance.lean = rec.deathLean + (DEATH_LEAN * weight - rec.deathLean) * collapse;
    } else {
      const spring = hitEnvelope(age) * weight;
      const sword = rec.swordKick ?? 1;
      const kick = rec.look.sizeM[1] * rec.size * HIT_PUSH_HEIGHT[rec.hitTier] * spring * sword;
      instance.knockX = rec.hitDirX * kick;
      instance.knockZ = rec.hitDirZ * kick;
      instance.lean = HIT_LEAN_MAX * ((rec.hitTier + 1) / 6) * spring * Math.min(1.6, sword);
      instance.squash = 1 - HIT_SQUASH * spring;
    }
  };

  /** The ice rain's blow on a body the sim has just moved: the drawn pose never jumps, whatever is still under way. */
  const iceStrike = (rec: BeastRec, k: number, pushX: number, pushZ: number): void => {
    const { iceFrom, iceNow } = rec;
    iceFrom.x = iceNow.x; iceFrom.y = iceNow.y; iceFrom.z = iceNow.z;
    rec.icePush.x = pushX; rec.icePush.z = pushZ;
    iceNow.x -= pushX; iceNow.z -= pushZ;
    rec.iceAt = NaN; rec.iceFinish = k === FROST_FINISH_K;
    const rgb = rec.iceFinish ? ICE_HIT_TINT.finish : ICE_HIT_TINT.rain;
    rec.tintR = rgb[0]; rec.tintG = rgb[1]; rec.tintB = rgb[2];
  };
  /** After writeInstance: the flash, hop, push and stagger of the last ice blow. Returns the glaze (0–1). */
  const iceReaction = (rec: BeastRec): number => {
    if (rec.iceAt === -1e9) return 0;
    if (Number.isNaN(rec.iceAt)) rec.iceAt = worldS;
    const age = worldS - rec.iceAt;
    if (age < 0 || age >= 2.1) { rec.iceAt = -1e9; rec.iceNow.x = rec.iceNow.y = rec.iceNow.z = 0; return 0; }
    // Reduced motion: the lab's flash one frame shorter, no hop and no stagger.
    if (age < ICE_FLASH_S - (reduced() ? 1 / 60 : 0) - 1e-6) instance.flash = 1;
    if (reduced()) { rec.iceNow.x = rec.iceNow.y = rec.iceNow.z = 0; return 1 - smooth01((age - 1.4) / 0.7); }
    const t = rec.iceFinish ? age : Math.max(0, age - ICE_HOLD_S);
    const old = 1 - smooth01(t / ICE_BLEND_S), left = 1 - smooth01(t / ICE_PUSH_S);
    const hop = t < ICE_HOP_S ? (rec.iceFinish ? ICE_HOP_M.finish : ICE_HOP_M.rain) * Math.sin(Math.PI * t / ICE_HOP_S) : 0;
    rec.iceNow.x = rec.iceFrom.x * old - rec.icePush.x * left;
    rec.iceNow.y = rec.iceFrom.y * old + hop;
    rec.iceNow.z = rec.iceFrom.z * old - rec.icePush.z * left;
    instance.knockX = (instance.knockX ?? 0) + rec.iceNow.x;
    instance.knockZ = (instance.knockZ ?? 0) + rec.iceNow.z;
    instance.lean = (instance.lean ?? 0) + Math.sin(age * 11) * Math.exp(-age * 9) * 0.2
      + (!rec.iceFinish && age < 0.48 ? 0.3 * Math.exp(-Math.max(0, age - 0.04) * 9) * Math.cos(Math.max(0, age - 0.04) * 17) : 0);
    return 1 - smooth01((age - 1.4) / 0.7);
  };

  /** After iceReaction: the cold edge that keeps a foe readable under the rain, and its flare at a blow. */
  const iceRim = (rec: BeastRec, x: number, z: number, glaze: number): void => {
    let cold = 0;
    for (const r of iceRains) {
      const near = 1 - smooth01((Math.hypot(x - r.x, z - r.z) - RIM_FULL_M) / (RIM_OUT_M - RIM_FULL_M));
      cold = Math.max(cold, near * ICE_RIM * smooth01((worldS - r.from - 1.2) / 0.6) * (1 - smooth01((worldS - r.hit - 1.367) / 1.2)));
    }
    const age = rec.iceAt === -1e9 || Number.isNaN(rec.iceAt) ? 1 : worldS - rec.iceAt;
    instance.rimCold = cold + ICE_RIM_GLAZE * glaze;
    instance.rimStruck = age < 1 && !rec.iceFinish ? 1 - smooth01((age - 0.035) / 0.15) : 0;
  };

  const view: ActorsView = {
    crowd,
    setBossModel(model): void { bossOverride = model; },
    async preloadBoss(world, id = world.stage.boss ?? undefined): Promise<void> {
      if (disposed || !id || options.loadBoss || typeof document === "undefined") return;
      releaseLoader ??= retainBossLoader();
      const key = bossKey(id);
      // A review summon can name a different boss. Retire the unused rig as on match exit.
      for (const [other, pending] of bossPreloads) if (other !== key) {
        bossPreloads.delete(other);
        if (!("root" in pending)) pendingBoss.get(pending)?.abort();
        void Promise.resolve(pending).then(model => model.dispose(), () => {});
      }
      const loading = bossPreloads.get(key) ?? loadBoss(id);
      if ("root" in loading) return;
      bossPreloads.set(key, loading);
      try {
        const model = await loading;
        if (disposed || bossPreloads.get(key) !== loading) return;
        bossPreloads.set(key, model);
        model.root.visible = false;
        renderer.layers.actors.add(model.root);
      } catch (error) {
        if (bossPreloads.get(key) === loading) bossPreloads.delete(key);
        throw error;
      }
    },
    get drawn(): number {
      return recs.size;
    },

    locate(slot: number, serial: number, anchor: BeastAnchor, out: Point3): boolean {
      const rec = recs.get(serial);
      if (rec === undefined || rec.slot !== slot || anchor === "top" && rec.gone) return false;
      const h = (rec.bossModel?.heightM ?? rec.look.sizeM[1]) * rec.size;
      out.x = rec.x + (anchor === "top" ? rec.awayX : 0);
      out.z = rec.z + (anchor === "top" ? rec.awayZ : 0);
      out.y = anchor === "base" ? 0 : rec.lift + (anchor === "center" ? h * 0.5 : h + 0.2);
      return true;
    },

    onEvents(events: readonly SimEvent[], _world: World): void {
      const burns = burnsFor(renderer.scene);
      let storm: Extract<ForgeFx, { stage: "forge-strike" }> | undefined;
      let palms: Extract<ForgeFx, { stage: "forge-strike" }> | undefined;
      let thought: Extract<ForgeFx, { stage: "forge-strike" }> | undefined;
      let strike: Extract<ForgeFx, { stage: "forge-strike" }> | undefined;
      for (const event of events) {
        if (event.type === "skill-fx" && event.skill === "mua-kiem" && event.forge?.stage === "forge-strike") storm = event.forge;
        if (event.type === "skill-fx" && event.skill === "van-phong-van" && event.forge?.stage === "forge-strike") palms = event.forge;
        if (event.type === "skill-fx" && event.skill === "nhat-niem" && event.forge?.stage === "forge-strike") thought = event.forge;
        if (event.type === "skill-fx" && event.skill === "hoa-tu-quyet" && event.forge?.stage === "forge-strike") strike = event.forge;
        if (event.type === "telegraph" && event.source !== null) {
          const striker = recs.get(event.source.serial);
          if (striker !== undefined && striker.slot === event.source.slot) striker.strikeTick = event.stage === "cancel" ? -1e9 : event.strikeTick;
          const beast = _world.beasts.list.find((b) => b.slot === event.source!.slot && b.serial === event.source!.serial);
          if (beast && bossAttackFor(event, beast) !== null) {
            attacks.set(beast.serial, { id: event.id, strikeTick: event.strikeTick, def: event.def, toX: event.toX, toZ: event.toZ });
            const model = recs.get(beast.serial)?.bossModel;
            if (model) model.attack(Math.max(0, (event.strikeTick - _world.tick) / SIM.tickHz), event.def, event.toX, event.toZ, event.id);
          } else if (event.stage === "strike" && attacks.get(event.source.serial)?.id === event.id) {
            recs.get(event.source.serial)?.bossModel?.release?.(event.def, event.id);
          } else if (event.stage === "cancel" && attacks.get(event.source.serial)?.id === event.id) {
            attacks.delete(event.source.serial);
            recs.get(event.source.serial)?.bossModel?.cancel();
          }
        } else if (event.type === "hit") {
          // A blow pushes outwards from the Trận Tâm (the hit has no attacker point); flash, kick, squash.
          // Ô 1 sends five swords a word and hits every beast on its line: ivory flashes stacked under bloom blew the pack
          // out to white (23/11), so its blows react at most every K1_FLASH_GAP_S and flash at K1_FLASH (local, no bloom change).
          const rec = recs.get(event.beast.serial);
          const loadout = _world?.seats?.[event.seat]?.loadout, skill = hitSkill(event, loadout), ice = skill === "frost-lance";
          const own = SKILL_VIEWS[skill as SkillId]?.hitTint;
          // forge-strike precedes its hits; hpLeft belongs to that hit, even if another skill also struck this tick.
          if (event.skill === "van-phong-van" && palms && rec && rec.slot === event.beast.slot && !rec.boss && !rec.general) {
            const beast = _world.beasts.list[rec.slot];
            palmHit(renderer.scene, palms, rec.serial, rec.slot, event.x, event.z, beast?.tier === "medium" || !!beast?.elite, event.hpLeft <= 0);
          }
          if (event.skill === "mua-kiem" && storm && rec && rec.slot === event.beast.slot && !rec.boss && !rec.general) {
            const beast = _world.beasts.list[rec.slot];
            stormHit(renderer.scene, storm, rec.serial, rec.slot, event.x, event.z,
              beast?.tier === "medium" || !!beast?.elite, event.hpLeft <= 0);
          }
          if (event.skill === "nhat-niem" && thought && rec && rec.slot === event.beast.slot && !rec.boss && !rec.general) {
            const beast = _world.beasts.list[rec.slot];
            thoughtHit(renderer.scene, thought, rec.serial, rec.slot, event.x, event.z,
              beast?.tier === "medium" || !!beast?.elite, event.hpLeft <= 0);
          }
          if (burns.active && rec && rec.slot === event.beast.slot && event.skill === "hoa-tu-quyet" && strike !== undefined) {
            const blow = FLAME_DECREE.effect.strikes[strike.k]!, aside = blow.aside;
            // As in r5, carry the two halves along the cut and out from its edge.
            const dx = event.x - strike.x / 1000, dz = event.z - strike.z / 1000;
            const d = Math.hypot(dx, dz) || 1, cut = !!blow.once && blow.once <= 4;
            const angle = cut && aside
              ? Math.atan2(.55 * aside.dz / 1e6 + .85 * dz / d, .55 * aside.dx / 1e6 + .85 * dx / d)
              : Math.atan2(dz, dx);
            burns.sparks?.(rec.serial, event.x, event.z, angle, event.hpLeft <= 0);
            if (event.hpLeft <= 0) rec.burn = cut ? burns.cleave(rec.serial, angle) : burns.burnKill(rec.serial, false, angle);
          }
          if (rec) rec.ownTint = own !== undefined ? event.source : null;
          // Ice Meteor Rain: the frost-hit after this one owns an ordinary body's whole reaction (the lab's hop and push).
          if (ice && hitReactions && rec && !rec.boss && !rec.general) {
            rec.tintR = ICE_HIT_TINT.rain[0]; rec.tintG = ICE_HIT_TINT.rain[1]; rec.tintB = ICE_HIT_TINT.rain[2];
            continue;
          }
          if (event.cleave && hitReactions && rec && rec.slot === event.beast.slot && !rec.boss && !rec.general) {
            // The hit records the pre-push centre. Ease from there to the actual, field-clamped sim position.
            const b = _world.beasts.list[event.beast.slot];
            const pushed = _world.survival && b?.serial === event.beast.serial && b.alive;
            rec.frostAt = nowS;
            rec.frostDX = pushed ? event.x - uToM(b.x) : 0;
            rec.frostDZ = pushed ? event.z - uToM(b.z) : 0;
            // frostKnock supplies the entire interpolation, including the first frame.
            if (pushed && !reduced()) { rec.cx = uToM(b.x); rec.cz = uToM(b.z); }
          }
          if (event.source === "slot1") {
            if (rec !== undefined) {
              if (rec.k1At >= 0 && nowS - rec.k1At < K1_FLASH_GAP_S) continue;
              rec.k1At = nowS;
            }
          }
          // The slot1 continue above drops the entire reaction. Other sources still reach the kit.
          if (hitReactions && rec !== undefined && (event.source === "slot1" || nowS - rec.colourAt >= HIT_FLASH_GAP_S - 1e-9)) {
            if (event.source !== "slot1") rec.colourAt = nowS;
            rec.hitAt = nowS;
            rec.hitTier = event.tier;
            rec.bossModel?.hit?.();
            const length = Math.hypot(event.x, event.z) || 1;
            rec.hitDirX = event.x / length;
            rec.hitDirZ = event.z / length;
            // Loadouts from before the four slots kick harder only when they name Swordfall, never by default.
            const { skills, slot4 } = loadout ?? {};
            rec.swordKick = skill === "lac-kiem-tran" && (skills !== undefined || slot4 === "lac-kiem-tran") ? 1.8 : 1;
            const tintScale = event.source === "slot1" ? K1_FLASH : 1;
            const rgb = own ?? HIT_TINT[event.source] ?? HIT_TINT.auto;
            rec.tintR = rgb[0] * tintScale;
            rec.tintG = rgb[1] * tintScale;
            rec.tintB = rgb[2] * tintScale;
          }
          reactions.hit(event.beast.slot % REACTION_SLOTS, event.beast.serial, event.tier, event.x, event.z, nowS);
        } else if (event.type === "skill-fx" && event.stage === "zone-hit" && event.array?.beast) {
          const { slot, serial } = event.array.beast;
          const rec = recs.get(serial);
          if (!hitReactions || !rec || rec.slot !== slot) continue;
          const dx = event.x - event.toX, dz = event.z - event.toZ, d = Math.hypot(dx, dz) || 1;
          const sign = event.array.kind === "pulse" ? -1 : 1;
          rec.hitDirX = sign * dx / d;
          rec.hitDirZ = sign * dz / d;
          if (event.array.kind === "fall" && !rec.boss && !rec.general) {
            rec.frostAt = nowS;
            const push = (event.array.pushMm ?? 0) / 1000;
            rec.frostDX = -rec.hitDirX * push;
            rec.frostDZ = -rec.hitDirZ * push;
          }
        } else if (event.type === "skill-fx" && event.stage === "aegis-hit" && event.aegis?.beast) {
          // Sword Ward r16: the sim threw the foe out from the blast (toX, toZ); ease from where it stood (x, z) to there.
          const { slot, serial } = event.aegis.beast;
          const rec = recs.get(serial);
          if (!hitReactions || !rec || rec.slot !== slot || rec.boss || rec.general) continue;
          const dx = event.x - event.toX, dz = event.z - event.toZ, d = Math.hypot(dx, dz) || 1;
          rec.hitDirX = dx / d;
          rec.hitDirZ = dz / d;
          const b = _world.beasts.list[slot];
          const pushed = (event.aegis.pushMm ?? 0) > 0 && b?.serial === serial && b.alive;
          if (!pushed && !event.aegis.lift) continue;
          rec.frostAt = nowS;
          rec.aegisFlat = event.aegis.lift ? -1 : nowS;
          rec.frostDX = pushed ? event.x - uToM(b.x) : 0;
          rec.frostDZ = pushed ? event.z - uToM(b.z) : 0;
          if (pushed && !reduced()) { rec.cx = uToM(b.x); rec.cz = uToM(b.z); }
        } else if (event.type === "skill-fx" && event.van?.stage === "van-impact") {
          vanCentres.set(event.van.castId, event.van);
        } else if (event.type === "skill-fx" && event.van?.stage === "van-end") {
          vanCentres.delete(event.van.castId);
        } else if (event.type === "skill-fx" && event.van?.stage === "van-hit") {
          // Myriad Swords: the sim threw the foe from x, z to toX, toZ (mm). It eases there, and hops when it stood close to
          // the blade: 2 m for a small sword, 6.5 m for the great one, the lab's own reach. Kings and generals only flash.
          const { beast: victim, k, x, z, toX, toZ, pushMm, castId } = event.van;
          const rec = recs.get(victim.serial);
          if (!hitReactions || !rec || rec.slot !== victim.slot || rec.boss || rec.general) continue;
          const centre = vanCentres.get(castId), far = centre ? Math.hypot(x - centre.x, z - centre.z) : Infinity;
          const lift = far < (k === VAN_GREAT_K ? VAN_HOP_MM.great : VAN_HOP_MM.small);
          let dx = toX - x, dz = toZ - z, d = Math.hypot(dx, dz);
          if (d < 1 && centre) { dx = x - centre.x; dz = z - centre.z; d = Math.hypot(dx, dz); }
          if (d > 1) { rec.hitDirX = dx / d; rec.hitDirZ = dz / d; }
          const b = _world.beasts.list[victim.slot];
          const pushed = pushMm > 0 && b?.serial === victim.serial && b.alive;
          // Lab: a foe still in the air is not tossed again. What is left of the last throw goes into this one: blades land every few ticks.
          if (lift && nowS - rec.hopAt >= FROST_LIFT_S) rec.hopAt = nowS;
          if (!pushed) continue;
          const left = frostKnock(nowS - rec.frostAt);
          rec.frostDX = rec.frostDX * left + (x - toX) / 1000;
          rec.frostDZ = rec.frostDZ * left + (z - toZ) / 1000;
          rec.frostAt = rec.aegisFlat = nowS;
          if (!reduced()) { rec.cx = uToM(b.x); rec.cz = uToM(b.z); }
        } else if (event.type === "skill-fx" && event.frost?.stage === "frost-charge") {
          for (const s of event.frost.strikes) iceCentres.set(event.frost.castId + ":" + s.k, s);
          const { castId: id, castTick, centreX, centreZ, strikes } = event.frost;
          iceRains.push({ id, x: centreX / 1000, z: centreZ / 1000, from: worldS, hit: worldS + (strikes.find((s) => s.k === FROST_FINISH_K)!.hitTick - castTick) / SIM.tickHz });
        } else if (event.type === "skill-fx" && event.frost?.stage === "frost-end") {
          for (let k = iceRains.length - 1; k >= 0; k -= 1) if (iceRains[k]!.id === event.frost.castId) iceRains.splice(k, 1);
          for (const key of iceCentres.keys()) if (key.startsWith(event.frost.castId + ":")) iceCentres.delete(key);
        } else if (event.type === "skill-fx" && event.frost?.stage === "frost-hit") {
          // Ice Meteor Rain: the sim threw the foe out along the wave, from x, z to toX, toZ (mm). Kings and generals only flash.
          const { beast: victim, k, x, z, toX, toZ, pushMm } = event.frost;
          const rec = recs.get(victim.serial);
          if (!hitReactions || !rec || rec.slot !== victim.slot || rec.boss || rec.general) continue;
          const centre = iceCentres.get(event.frost.castId + ":" + k);
          const dx = x - (centre?.x ?? 0), dz = z - (centre?.z ?? 0), d = Math.hypot(dx, dz);
          if (d > 1) { rec.hitDirX = dx / d; rec.hitDirZ = dz / d; }
          iceStrike(rec, k, pushMm > 0 ? (toX - x) / 1000 : 0, pushMm > 0 ? (toZ - z) / 1000 : 0);
          // iceReaction supplies the whole flight, its first frame included (as for Sword Ward).
          const b = _world.beasts.list[victim.slot];
          if (pushMm > 0 && b?.serial === victim.serial && b.alive && !reduced()) { rec.cx = uToM(b.x); rec.cz = uToM(b.z); }
        } else if (event.type === "death") {
          const rec = recs.get(event.beast.serial);
          if (rec !== undefined && rec.dying < 0) {
            if (rec.species === "taotie") rec.bossModel?.cancel();
            if (hitReactions && !reduced()) {
              const spring = hitEnvelope(nowS - rec.hitAt) * (rec.boss || rec.general || rec.elite ? 0.5 : 1);
              rec.deathKick = rec.look.sizeM[1] * rec.size * HIT_PUSH_HEIGHT[rec.hitTier] * spring;
              rec.deathLean = HIT_LEAN_MAX * ((rec.hitTier + 1) / 6) * spring;
              rec.deathSquash = 1 - HIT_SQUASH * spring;
            }
            if (motes !== null) {
              // A kill by a skill with its own hit colour (ice, molten gold, platinum) keeps what its last blow set.
              const rgb = rec.ownTint === event.by ? null : Object.hasOwn(HIT_TINT, event.by) ? HIT_TINT[event.by] : null;
              if (rgb !== null) {
                rec.tintR = rgb[0]; rec.tintG = rgb[1]; rec.tintB = rgb[2];
              }
              hitRgb[0] = rec.tintR; hitRgb[1] = rec.tintG; hitRgb[2] = rec.tintB;
              if (rec.taotieLift > 0) { hitRgb[0] = .9; hitRgb[1] = .55; hitRgb[2] = .12; }
              motes.spawn(event.x, rec.lift + rec.taotieLift + rec.look.sizeM[1] * rec.size * rec.taotieScale * 0.4, event.z, hitRgb, reduced() ? 2 : 6 + Math.min(4, event.tier));
            }
            rec.dying = 0;
            rec.cx = rec.px = rec.x = event.x;
            rec.cz = rec.pz = rec.z = event.z;
          }
        }
      }
    },

    frame(world: World, info: FrameInfo): void {
      if (options.stage && world.waves.index > preparedWave) {
        preparedWave = world.waves.index;
        crowd.prepareModels?.(waveModels(options.stage, preparedWave));
      }
      stamp += 1;
      nowS = info.now / 1000;
      worldS += info.worldDt;
      motes?.update(nowS);
      const field = world.stage?.field ?? FIELD;
      minX = field.minXMm / 1000;
      maxX = field.maxXMm / 1000;
      minZ = field.minZMm / 1000;
      maxZ = field.maxZMm / 1000;
      ringsUsed = 0;
      rings.length = 0;
      const alpha = info.alpha < 0 ? 0 : info.alpha > 1 ? 1 : info.alpha;
      const tick = world.tick;
      const turn = info.dt * 9;
      const list = world.beasts.list;
      for (let index = 0; index < list.length; index += 1) {
        const beast = list[index]!;
        if (!beast.alive || beast.freed) continue;
        const x = uToM(beast.x);
        const z = uToM(beast.z);
        let rec = recs.get(beast.serial);
        if (rec === undefined) {
          if (!crowd.add(beast.serial, layerOf(beast.species))) continue;
          rec = newRec(beast, x, z, tick);
          recs.set(beast.serial, rec);
          live.push(rec);
        } else if (rec.tick !== tick) {
          rec.speedMps = Math.hypot(x - rec.cx, z - rec.cz) * SIM.tickHz / (tick - rec.tick);
          // More than one tick since the last frame: no stale start point to slide from.
          if (tick - rec.tick > 1) {
            rec.px = x;
            rec.pz = z;
          } else {
            rec.px = rec.cx;
            rec.pz = rec.cz;
          }
          rec.cx = x;
          rec.cz = z;
          rec.tick = tick;
        }
        if (beast.boss && !rec.bossLoading) {
          rec.bossLoading = true;
          const bossId = beast.species as BossId;
          const record = rec, serial = beast.serial;
          // Xiangliu is assembled in code from heads, necks and the pit (xiangliu-boss.ts); the others are one GLB each.
          const key = bossKey(bossId);
          const loading = bossPreloads.get(key) ?? loadBoss(bossId);
          bossPreloads.delete(key);
          if (!("root" in loading)) {
            const controller = pendingBoss.get(loading);
            if (controller) {
              loadingFor.set(serial, controller);
              const done = () => { loadingFor.delete(serial); };
              void loading.then(done, done);
            }
          }
          if ("root" in loading) record.bossModel = loading;
          else void loading.then((model) => {
            if (disposed || recs.get(serial) !== record || record.serial !== serial || record.dying >= 0) { model.dispose(); return; }
            record.bossModel = model;
            renderer.layers.actors.add(model.root);
          }, (error: unknown) => { if (!disposed) console.warn("boss GLB not loaded; crowd placeholder kept", error); });
        }
        rec.seen = stamp;
        rec.elite = beast.elite !== null;
        rec.size = drawSize(beast, openArena());
        // The sim's height (a snared flyer is pulled to the ground, canon §8.3), drawn lower (FLY_DRAW_M).
        rec.lift = drawnLift(uToM(beast.y));
        // A body entering at the far edge or a corner is drawn just inside the field, and a body taller
        // than the camera's headroom further in, so all of it shows (view only, canon D48).
        const reach = rec.reach * rec.size;
        const top = rec.lift + rec.look.sizeM[1] * rec.size;
        const tall = top > VIEW.headroomM ? (top - VIEW.headroomM) * COT_TILT : 0;
        const drawX = beast.species === "taotie" ? rec.px + (rec.cx - rec.px) * alpha : clampM(rec.px + (rec.cx - rec.px) * alpha, minX + reach, maxX - reach);
        const drawZ = beast.species === "taotie" ? rec.pz + (rec.cz - rec.pz) * alpha : clampM(rec.pz + (rec.cz - rec.pz) * alpha, minZ + reach + tall, maxZ - reach);
        const mx = rec.cx - rec.px;
        const mz = rec.cz - rec.pz;
        const want = mx * mx + mz * mz > 1e-8 ? Math.atan2(mx, mz) : Math.atan2(-drawX, -drawZ);
        rec.heading = turnToward(rec.heading, want, turn);
        rec.x = drawX;
        rec.z = drawZ;
        let clip = clipOf(beast.mode);
        rec.clipTime = clip === CLIP.attack ? (rec.clipTime + info.worldDt) % 1 : 0;
        if (beast.mode === "throw" || beast.mode === "dive") {
          // Between throws it stands and breathes; its one strike peaks on the sim's strike tick.
          const at = (tick + alpha - rec.strikeTick) / SIM.tickHz + LUNGE_PEAK_S;
          if (at > 0 && at < 1) rec.clipTime = at;
          else { clip = CLIP.idle; rec.clipTime = 0; }
        }
        writeInstance(rec, false);
        instance.x = drawX;
        instance.y = 0;
        instance.z = drawZ;
        instance.heading = rec.heading;
        instance.clip = clip;
        instance.clipTime = rec.clipTime;
        instance.dissolve = 0;
        const tint = tintOf(beast, tick);
        instance.tint = tint;
        instance.tintMix = tintMixOf(tint);
        const iced = iceReaction(rec), glaze = iced * ICE_GLAZE;
        iceRim(rec, drawX, drawZ, iced);
        if (glaze > 0 && (tint === TINT.none || tint === TINT.slow)) { instance.tint = TINT.frost; instance.tintMix = glaze; }
        instance.size = rec.size;
        instance.stride = beast.hardUntil > tick ? 0 : strideOf(beast.mode); // Frozen or rooted: only a shallow breath.
        instance.lift = rec.lift + (reduced() || rec.aegisFlat === rec.frostAt ? 0 : frostLift(nowS - rec.frostAt)) + (reduced() ? 0 : frostLift(nowS - rec.hopAt)) + rec.iceNow.y;
        if (!reduced()) { const fk = frostKnock(nowS - rec.frostAt); instance.knockX = (instance.knockX ?? 0) + rec.frostDX * fk; instance.knockZ = (instance.knockZ ?? 0) + rec.frostDZ * fk; }
        let taotiePull = false;
        for (const t of world.telegraphs?.active ?? []) {
          const swallowed = t.def === "taotie-beam-pull" && t.taotieVictims?.some(v => v.serial === beast.serial && v.slot === beast.slot);
          const vacuum = t.def === "taotie-suction" && !beast.boss && (uToM(beast.x - t.from.x) ** 2 + uToM(beast.z - t.from.z) ** 2 <= 64);
          if (!swallowed && !vacuum) continue;
          const u = Math.max(0, Math.min(1, (tick + alpha - t.startTick) / Math.max(1, t.strikeTick - t.startTick)));
          taotiePull = true;
          rec.taotieLift = u * u * (3 - 2 * u) * (swallowed ? .7 : 1.2);
          rec.taotieScale = 1;
          rec.taotieConsumed = false;
        }
        if (!taotiePull) { rec.taotieLift *= Math.exp(-info.worldDt * 9); rec.taotieScale += (1 - rec.taotieScale) * (1 - Math.exp(-info.worldDt * 9)); rec.taotieConsumed = false; }
        instance.lift += rec.taotieLift; instance.size *= rec.taotieScale;
        instance.outline = rec.elite || beast.general || beast.boss || beast.species === "thiet-giap-tru" ? 1 : 0.75;
        instance.bodyHidden = inEventFog(world, beast);
        const ownX = instance.knockX ?? 0, ownZ = instance.knockZ ?? 0, ownSize = instance.size;
        const ownLift = instance.lift, ownLean = instance.lean, ownTint = instance.tint;
        poseFlight(renderer.scene, rec.serial, tick + alpha, instance, reduced());
        touchFoe(beast, instance); // an open court's pull and rings, the picture only
        // A skill that carries its picture off (Void Sword) takes its bar and badge along; the short slides of the shared court leave them where they are.
        rec.awayX = (instance.knockX ?? 0) - ownX; rec.awayZ = (instance.knockZ ?? 0) - ownZ;
        // The badge thresholds below must not leave a smaller displacement frozen on retreat.
        rec.carried = rec.awayX !== 0 || rec.awayZ !== 0 || instance.size !== ownSize || instance.lift !== ownLift
          || instance.lean !== ownLean || instance.tint !== ownTint || instance.heading !== rec.heading;
        if (Math.hypot(rec.awayX, rec.awayZ) < .9) rec.awayX = rec.awayZ = 0;
        rec.gone = instance.size < ownSize * .35;
        if (rec.bossModel !== null) {
          if (!rec.crowdHidden) {
            // Hand off the body once, on the first complete GLB pose.
            rec.crowdHidden = true;
            if (!openArena()) crowd.remove(beast.serial);
            const attack = attacks.get(beast.serial);
            if (attack && attack.strikeTick > tick) {
              const remainingS = (attack.strikeTick - tick) / SIM.tickHz;
              // Xiangliu needs the locked aim and telegraph identity when its model arrives late.
              if (attack.def.startsWith("tuong-lieu-") || attack.def.startsWith("taotie-")) rec.bossModel.attack(remainingS, attack.def, attack.toX, attack.toZ, attack.id);
              else rec.bossModel.attack(remainingS);
            }
          }
          const speed = rec.speedMps;
          // Bosses that aim (Xiangliu) watch and strike at the nearest hero.
          const aimed = rec.bossModel as BossModel & { target?: (x: number, z: number) => void };
          if (aimed.target && world.heroes && world.heroes.length > 0) {
            let best = world.heroes[0]!, bestD = Infinity;
            for (const h of world.heroes) { const d = (uToM(h.x) - drawX) ** 2 + (uToM(h.z) - drawZ) ** 2; if (d < bestD) { bestD = d; best = h; } }
            aimed.target(uToM(best.x), uToM(best.z));
          }
          if (beast.species === "taotie") (rec.bossModel as TaotieModel).observe(world);
          if (beast.species === "tuong-lieu") (rec.bossModel as XiangliuModel).observe(world);
          rec.bossModel.pose(instance, info.worldDt, speed);
          // Keep the existing contact-shadow record underneath the full GLB.
          if (openArena()) {
            if (!crowd.has(beast.serial)) crowd.add(beast.serial, layerOf(beast.species));
            instance.bodyHidden = true;
            crowd.set(beast.serial, instance);
          } else if (crowd.has(beast.serial)) crowd.remove(beast.serial);
        } else crowd.set(beast.serial, instance);

        // Ground rings: a swarm cluster's outline, an elite's aura, the general's 6 m aura.
        if (rec.cluster >= 0) {
          const acc = clusterAcc(rec.cluster);
          if (acc !== null) {
            acc.n += 1;
            acc.sx += drawX;
            acc.sz += drawZ;
            acc.members = acc.n;
            acc.ring.colour = ringColourOf.get(rec.species)!;
          }
        }
        if (rec.elite || beast.general) {
          const ring = takeRing();
          if (ring !== null) {
            ring.x = drawX;
            ring.y = 0;
            ring.z = drawZ;
            ring.radius = beast.general ? generalAura : Math.max(rec.look.sizeM[0], rec.look.sizeM[2]) * rec.size * 0.75;
            ring.colour = beast.general ? TINT_HEX[TINT.aura]! : TINT_HEX[TINT.elite]!;
            ring.alpha = beast.general ? 0.45 : 0.9;
            rings.push(ring);
          }
        }
      }

      // Cluster rings round their drawn members (2 or more alive).
      for (let k = 0; k < clusters.length; k += 1) {
        const acc = clusters[k]!;
        if (acc.stamp !== stamp || acc.n < 2) continue;
        acc.ring.x = acc.sx / acc.n;
        acc.ring.z = acc.sz / acc.n;
        acc.ring.y = 0;
        acc.far = 0;
      }
      for (let k = 0; k < live.length; k += 1) {
        const rec = live[k]!;
        if (rec.cluster < 0 || rec.seen !== stamp || rec.dying >= 0) continue;
        const acc = clusterAcc(rec.cluster);
        if (acc === null || acc.n < 2) continue;
        const d = Math.hypot(rec.x - acc.ring.x, rec.z - acc.ring.z);
        if (d > acc.far) acc.far = d;
      }
      for (let k = 0; k < clusters.length; k += 1) {
        const acc = clusters[k]!;
        if (acc.stamp !== stamp || acc.n < 2) continue;
        acc.ring.radius = acc.far + SWARM_BODY_M;
        acc.ring.alpha = 0.9;
        rings.push(acc.ring);
      }

      // Dying beasts dissolve where they fell; beasts gone without a death (left the field) fade too.
      const deathS = reduced() ? DEATH_REDUCED_S : DEATH_S;
      for (let k = live.length - 1; k >= 0; k -= 1) {
        const rec = live[k]!;
        if (rec.seen === stamp && rec.dying < 0) continue;
        if (rec.dying < 0) { rec.dying = 0; rec.charred = false; }
        if (rec.bossLoading && !rec.bossModel) loadingFor.get(rec.serial)?.abort();
        if (rec.burn && (!rec.burn.owner.active || rec.burn.serial !== rec.serial)) rec.burn = undefined;
        const mark = rec.burn;
        const airborne = flight(renderer.scene, rec.serial);
        rec.dying += mark || airborne?.dead ? info.worldDt : info.dt;
        // A boss model may ask for a longer death (Xiangliu sinks its heads back into the pit).
        const deathFor = (rec.bossModel as (BossModel & { deathS?: number }) | null)?.deathS ?? (airborne?.dead ? airborne.seconds : mark ? mark.seconds : rec.charred ? deathS * ASH_SLOWER : deathS);
        if (rec.dying >= deathFor) {
          rec.bossModel?.dispose();
          rec.bossModel = null;
          attacks.delete(rec.serial);
          crowd.remove(rec.serial);
          recs.delete(rec.serial);
          live[k] = live[live.length - 1]!;
          live.pop();
          pool.push(rec);
          continue;
        }
        writeInstance(rec, true);
        iceRim(rec, rec.x, rec.z, iceReaction(rec));
        instance.x = rec.x;
        instance.y = 0;
        instance.z = rec.z;
        instance.heading = hitReactions && !reduced()
          ? turnToward(rec.heading, Math.atan2(-rec.hitDirX, -rec.hitDirZ), Math.PI * Math.min(1, rec.dying / (DEATH_S * DEATH_COLLAPSE)) ** 2)
          : rec.heading;
        instance.clip = CLIP.death;
        instance.clipTime = rec.dying;
        instance.dissolve = Math.min(1, rec.dying / deathFor);
        if (mark) {
          const u = instance.dissolve;
          instance.burn = mark;
          instance.dissolve = mark.kind === 3 ? (u < .6 ? .06 + .16 * (1 - (1 - Math.min(1, u / .36)) ** 3) : .22 + .78 * ((u - .6) / .4) ** 1.6) : u*u*(3-2*u);
          if (!reduced()) {
            const t = Math.min(1, rec.dying / .58), slide = (1 - (1-t)**2) * 3.4;
            instance.x += Math.cos(mark.angle) * slide; instance.z += Math.sin(mark.angle) * slide;
            instance.y = 2.2 * 4*t*(1-t);
          }
        }
        instance.flash = Math.max(instance.flash, (hitReactions ? HIT_FLASH_MAX : 1) * (1 - rec.dying * (hitReactions ? 1 / HIT_FLASH_S : 8)));
        instance.tint = TINT.none;
        instance.tintMix = 0;
        instance.size = rec.gone ? .001 : rec.size * rec.taotieScale; // it died where a skill had carried its picture
        instance.stride = 0;
        // Flyers sink as they go.
        instance.lift = (rec.lift + rec.taotieLift) * (1 - instance.dissolve) + (reduced() || rec.aegisFlat === rec.frostAt ? 0 : frostLift(nowS - rec.frostAt)) + (reduced() ? 0 : frostLift(nowS - rec.hopAt)) + rec.iceNow.y;
        if (airborne?.dead) poseFlight(renderer.scene, rec.serial, tick + alpha, instance, reduced());
        instance.outline = 0.75;
        instance.bodyHidden = rec.taotieConsumed;
        // It may still catch fire in the first moments: the court's clock follows a frame behind the blow.
        if ((rec.charred || rec.dying < 0.3) && rec.bossModel === null) rec.charred = touchFallen(rec.serial, rec.dying, instance.dissolve, instance) || rec.charred;
        if (rec.bossModel !== null) {
          if (!rec.crowdHidden) { rec.crowdHidden = true; crowd.remove(rec.serial); }
          if (openArena() && crowd.has(rec.serial)) crowd.remove(rec.serial);
          rec.bossModel.pose(instance, info.dt, 0);
        }
        else crowd.set(rec.serial, instance);
      }
      crowd.setRings(rings);
      if (iceRains.length > 0 !== rimmed) { rimmed = !rimmed; crowd.setRim(rimmed); }
      crowd.update(info.dt);
      healthBars.update(world, view.locate, renderer.camera);
    },

    debugPoolCounts() {
      const counts = { healthBars: healthBars.debugCounts(), beastMotes: motes?.debugPoolCounts() ?? { live: 0, capacity: 0, kind: "absent" },
        taotieFx: { live: 0, capacity: 0, kind: "absent" }, xiangliuFx: { live: 0, capacity: 0, kind: "absent" } };
      for (const rec of live) {
        const model = rec.bossModel as (BossModel & { debugPoolCounts?: () => { live: number; capacity: number; kind: string } }) | null;
        if (!model?.debugPoolCounts) continue;
        const key = model.root.name.includes("xiangliu") ? "xiangliuFx" : "taotieFx";
        const c = model.debugPoolCounts(); counts[key].live += c.live; counts[key].capacity += c.capacity; counts[key].kind = c.kind;
      }
      return counts;
    },
    clearFx(): void {
      motes?.clear();
      for (const rec of live) (rec.bossModel as (BossModel & { clearFx?: () => void }) | null)?.clearFx?.();
    },
    clear(): void {
      cancelBossLoads();
      disposed = true; // Pending model loads must not reattach effects after results.
      healthBars.clear();
      attacks.clear(); iceCentres.clear(); iceRains.length = 0; crowd.setRim(rimmed = false); vanCentres.clear();
      // Results freeze the crowd. A court may still be carrying a live beast
      // away or hiding it, and no more actor frames will undo that pose.
      let restored = false;
      for (const rec of live) {
        if (rec.dying < 0 && rec.carried) {
          rec.gone = rec.carried = false;
          rec.awayX = rec.awayZ = 0;
          const rest: CrowdInstance = {
            x: rec.x, y: 0, z: rec.z, lift: rec.lift, heading: rec.heading, size: rec.size,
            clip: CLIP.idle, clipTime: 0, flash: 0, squash: 1, dissolve: 0, tint: TINT.none,
          };
          rec.bossModel?.pose(rest, 0, 0);
          if (crowd.has(rec.serial)) {
            rest.bodyHidden = rec.bossModel !== null;
            crowd.set(rec.serial, rest);
            restored = true;
          }
        }
        rec.bossModel?.clear?.();
      }
      if (restored) crowd.update(0);
      motes?.clear();
    },
    dispose(): void {
      disposed = true;
      cancelBossLoads();
      for (const loading of bossPreloads.values()) void Promise.resolve(loading).then(model => model.dispose(), () => {});
      bossPreloads.clear();
      releaseLoader?.();
      for (const rec of live) rec.bossModel?.dispose();
      attacks.clear();
      healthBars.dispose();
      motes?.dispose();
      haloTexture?.dispose();
      if (ownsMoteTexture) moteTexture?.dispose();
      crowd.dispose();
      recs.clear();
      live.length = 0;
    },
  };
  return view;
}
