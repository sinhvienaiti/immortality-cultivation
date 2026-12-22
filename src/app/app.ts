/**
 * The game page (M0A_PLAN §6.9): speed card → prep → the match (world,
 * `local`, frame loop, key router, every presenter) → Thu Hoạch, and again.
 *
 * Match loading (canon §6.4, §17.1, §23.2): the profile (`.skill`, `?wpm=` or
 * the speed card), the new-word ledger (`.newwords`), the learning records
 * (Lane 3's loadDeckSource: the portal's lookup, or a cold start, or the
 * labelled fallback set); the deck by buildDeck; the ledger's `remaining` as
 * `newWordAllowance`; the replay header (with the Chớp floor `flashEX1000`)
 * before tick 0. `word-first-seen` → the ledger's take(wordId, Date.now(),
 * channel) → `.newwords` saved (app/learning.ts onLedgerChange).
 *
 * Each frame (Rồng LANES "Integration"): drain the events → learning.onEvents
 * → the app's flow (pace-update after wave 1, Thẻ Ôn, finish) → every
 * presenter's onEvents → every presenter's frame (the camera is fixed, so it
 * is placed before any DOM projection) → draw. Commands enter the world at
 * once (match.ts), so a hit-stop slows the world, never the keys.
 * The sim stands still while a learning panel is open (the break clock with
 * it), in the pause menu, under the focus veil, on the speed card and in the
 * 3-2-1 after a pause in a live phase.
 *
 * URL flags: ?q=low|medium|high, ?seed=, ?preset=, ?wpm=, ?motion=,
 * ?review=0, ?speech=0, ?guard=ward (the dash was removed 23/11), ?tam=kiem-tam|tich-kiem,
 * ?mode=survival (open arena, front spawns), ?arena=fan|open, ?spawn=front|ring,
 * ?mode=survival&skills=talisman (opt-in skill tables), ?speed=N (dev builds only;
 * rules unchanged), ?debug=1 → window.__ic.
 * Owner: step 0 / integration (LANES.md).
 */
import { OPEN_ARENA } from "../content/open-arena";
import { FAN_ARENA } from "../content/fan-arena";
import { Vector3, type InstancedMesh } from "three";
import { createSoundHooks, type SoundHooks } from "../audio/hooks";
import { BEASTS, GENERALS } from "../content/data/beasts";
import { BOSSES, OPEN_FRONT_BOSS } from "../content/data/boss";
import { CARDS } from "../content/data/cards";
import { TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS } from "../content/data/talisman-cards";
import { BOSS_ASSETS, CODE_BOSSES, type BossPresentationId } from "../content/boss-assets";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { SHOP_ITEMS } from "../content/data/economy";
import { ELITE_TRAITS } from "../content/data/elites";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { SCHOOL_KIEM, TAM_PHAP } from "../content/data/school-kiem";
import { THANH_THACH_AI } from "../content/data/stage-m0a";
import { SUMMONED_TELEGRAPHS, TELEGRAPHS } from "../content/data/telegraphs";
import { GRADES, TALISMANS, TRIALS } from "../content/data/talismans";
import { TWIN_PEARL, type SwordKey2 } from "../content/data/twin-pearl";
import { AUDIO, CARDS_RULES, DEFAULT_TIER, GAME_ID, NEW_WORDS, PRESETS, RULES, SIM, SURVIVAL, TALISMAN_RULES, OPEN_ARENA_TUNING, TT_BUDGETS, contentHash, matchMode, type KeyAction } from "../content/rules";
import type { BossId,
  BeastRef,
  DeckWord,
  TalismanId, TalismanTier, TrialKind,
  GuardChoice,
  Loadout,
  LocalState,
  MatchMode,
  PointU,
  Preset,
  Quality,
  Replay,
  ReplayHeader,
  SeatProfile,
  SkillMode,
  SimCommand,
  SimEvent,
  StageDef,
  TamPhapId,
  World,
  WordRecord,
} from "../content/types";
import { createRng } from "../kit/platform/rng";
import { setSpeechNotice, speakEnglish, stopSpeech } from "../kit/speech/speech";
import { playerPos } from "../local/index";
import { uToM } from "../sim/fixed";
import { hashLocal, hashWorld, hex32 } from "../sim/hash";
import { paceFor } from "../sim/pace";
import { isBanQuyetLive } from "../sim/words";
import { buildDeck } from "../typing/deck";
import { createNewWordLedger, type NewWordLedger } from "../typing/new-word-ledger";
import type { BanQuyetPresenter } from "../ui/ban-quyet";
import { measureUiCoverage, protectedFieldRects } from "../ui/coverage";
import type { HudPresenter } from "../ui/hud";
import { createFoeBadges, FOE_BADGE_PX } from "../ui/foe-badges";
import { createImeBanner } from "../ui/ime-banner";
import { createQuickSettings, quickPatch } from "./quick";
import { createRestReminder } from "./rest-reminder";
import { createMenu, PRESET_LABELS, type MenuSettings } from "../ui/menu";
import { createDefeatStreak } from "./defeat-streak";
import type { Outcome, ResultsPresenter } from "../ui/results";
import { createReviewCard, type ReviewCardPanel } from "../ui/review-card";
import { quyetBand, viewInsets } from "../ui/screen-zones";
import { createShopMode, type ShopModePresenter } from "../ui/shop-mode";
import { createShopStrip } from "../ui/shop-strip";
import { createSlot4Choice } from "../ui/slot4-choice";
import { resolveTheme, setTheme } from "../ui/theme/tokens";
import { applySkin, BTN_SLICE, el, watchMotion } from "../ui/skin";
import type { RunCardsPanel } from "../ui/run-cards";
import type { Renderer3D } from "../view/renderer";
import { createRenderer } from "../view/renderer";
import type { GreyBoxView } from "../view/stage";
import { bossWarmup } from "../view/boss-warmup";
import { beginSceneWarmup } from "../view/prewarm";
import type { FrameInfo, Presenter } from "./contracts";
import { percentile, SampleRing } from "./metrics";
import type { FoeSize, FrameReport } from "./debug";
import type { RealmOfInsight } from "../ui/realm-of-insight";
import { createRealmTimeout } from "./realm-timeout";
import { buildTrial, type TrialSheet } from "./trial-build";
import { createTrialLearning, type TrialLearning, type TrialRecord } from "./trial-learning";
import { loadTrialSources, type TrialSources } from "./trial-sources";
import { createInputRouter, type InputRouter, type KeyPanel, type PointerPick } from "./input-router";
import { createLearning, loadDeckSource, type DeckSource, type GlossOf, type LearningSession, type ReviewQuestion } from "./learning";
import { createLoop, type LoopTiming } from "./loop";
import { createMatchRunner, replayCheck, type MatchRunner, type ReplayCheck } from "./match";
import { showPaceCard, type PaceCardChoice } from "./pace-card";
import { loadSettings, saveNewWords, saveSettings } from "./save";
import { PRESET_IDS, loadKey, loadSkill, type KeyStore, type SettingsV1 } from "./storage";
import { PaceMeter, finishMatch, flashFloorFor, paceUpdateAfterWave1, readPaceMemory, startingProfile } from "./typing-pace";

// ── Match loading (canon §6.4, §17.1, §23.2) ────────────────────────────────

/** Everything a match needs from outside the sim. */
export interface MatchRequest {
  readonly devTools?: boolean;
  readonly arena?: "fan" | "open";
  readonly spawn?: "front" | "ring";
  readonly mode?: MatchMode;
  readonly skillMode?: SkillMode;
  readonly seed: number;
  readonly stage: StageDef;
  readonly preset: Preset;
  /** Settings "Nhịp tự điều" (pace director on). */
  readonly pacing: boolean;
  readonly loadout: Loadout;
  /** From `.skill`, the speed card or `?wpm=` (D18): e WPM, a and cv in permille. */
  readonly profile: SeatProfile;
  /** Learning records of the deck's candidates; empty = cold start (every M0a match, canon §25). */
  readonly records: readonly WordRecord[];
  /** Vocabulary level of the profile (cold start takes base words one level below). */
  readonly level: number;
  /** Words due for review in the learning core (> 80: at most 4 new words). */
  readonly dueCount: number;
  /** Wall clock at load (the ledger's sliding window). */
  readonly nowMs: number;
  /** The Chớp floor (canon §6.5; typing-pace.ts flashFloorFor); left out of the header when absent. */
  readonly flashEX1000?: number;
}

/** The lane functions match loading uses; tests and bots pass their own. */
export interface MatchDeps {
  readonly ledger: () => NewWordLedger;
  readonly buildDeck: typeof buildDeck;
  readonly kPm: (profile: SeatProfile) => number;
  readonly rulesHash: (stage: StageDef, variant?: { readonly swordKey2?: SwordKey2; readonly mode?: MatchMode; readonly skillMode?: SkillMode; readonly arena?: "fan" | "open" }) => string;
}

export interface LoadedMatch {
  readonly header: ReplayHeader;
  /** The ledger to `take` new words into during the match, then save. */
  readonly ledger: NewWordLedger;
}

/** canon §6.4: the match may bring `remaining` new words, at most 4 when more than 80 words are due. */
export function newWordAllowance(remaining: number, dueCount: number): number {
  const left = Math.max(0, Math.floor(remaining));
  return dueCount > NEW_WORDS.manyDue ? Math.min(left, NEW_WORDS.manyDueCap) : left;
}

/**
 * Hash of every rule and data table a replay depends on: rules.ts, the stage
 * (with its waves) and each data file. A replay whose hash differs was made
 * under other rules. A header with a trial variant (`swordKey2`, `mode`, `skillMode`) adds that
 * variant's table, so its replays are covered too; without one the parts and
 * the hash are what they were.
 */
export function matchRulesHash(stage: StageDef, variant: { readonly swordKey2?: SwordKey2; readonly mode?: MatchMode; readonly skillMode?: SkillMode; readonly arena?: "fan" | "open" } = {}): string {
  const parts: unknown[] = [RULES, stage, BEASTS, GENERALS, ELITE_TRAITS, BOSSES, TELEGRAPHS, SCHOOL_KIEM, TAM_PHAP, MECHANISM_DEFS, CONSUMABLE_DEFS, SHOP_ITEMS];
  if (variant.swordKey2 === "twin-pearl") parts.push(TWIN_PEARL);
  if (variant.mode === "survival") parts.push(SURVIVAL, CARDS, CARDS_RULES);
  if (variant.mode === "survival" && variant.skillMode === "talisman") parts.push(TALISMANS, TRIALS, GRADES, TALISMAN_RULES, TALISMAN_CARD_OVERRIDES, TALISMAN_NEW_CARDS);
  if (variant.arena === "fan") parts.push(FAN_ARENA);
  // The open field's front assault fights Xiangliu (OPEN_FRONT_BOSS), so its def and telegraphs hash with the field.
  if (variant.arena === "open") parts.push(OPEN_ARENA, OPEN_FRONT_BOSS, SUMMONED_TELEGRAPHS);
  if (variant.arena === "open" && variant.skillMode === "talisman") parts.push(OPEN_ARENA_TUNING);
  return contentHash(parts);
}

/** canon §23.2 header, field order fixed (it is hashed by the replay tools). */
export function createReplayHeader(request: MatchRequest, deck: readonly DeckWord[], allowance: number, kPm: number, rulesHash: string): ReplayHeader {
  if (request.arena && request.mode !== "survival") throw new Error("match: arena " + request.arena + " needs survival");
  if (request.skillMode === "talisman" && request.mode !== "survival") throw new Error("match: skillMode talisman needs survival");
  const profile = { e: request.profile.e, a: request.profile.a, cv: request.profile.cv };
  return {
    v: 1,
    gameId: GAME_ID,
    rulesHash,
    seed: request.seed >>> 0,
    stageId: request.stage.id,
    preset: request.preset,
    pacing: request.pacing,
    seats: [request.flashEX1000 === undefined ? { seat: 0, profile, kPm } : { seat: 0, profile, kPm, flashEX1000: request.flashEX1000 }],
    deck: deck.map((word) => ({ wordId: word.wordId, text: word.text, group: word.group, mastery: word.mastery, recalls: word.recalls, assumed: word.assumed })),
    newWordAllowance: allowance,
    loadout: {
      guard: request.loadout.guard,
      tamPhap: request.loadout.tamPhap,
      ...(request.loadout.slot4 !== undefined ? { slot4: request.loadout.slot4 } : {}),
    },
    ...(request.mode === "survival" ? { mode: request.mode } : {}),
    ...(request.skillMode === "talisman" ? { skillMode: request.skillMode } : {}),
    ...(request.arena ? { arena: request.arena } : {}),
    ...(request.arena === "open" && request.spawn ? { spawn: request.spawn } : {}),
    ...(request.devTools === true ? { devTools: true } : {}),
  };
}

export function defaultMatchDeps(store?: KeyStore): MatchDeps {
  return {
    ledger: () => createNewWordLedger(loadKey("newwords", store).value),
    buildDeck,
    kPm: (profile) => paceFor(profile).kPm,
    rulesHash: matchRulesHash,
  };
}

/** The deck draws from its own stream of the match seed, so it never shifts the world's streams. */
const DECK_SEED_SALT = 0x5eed_dec0;

/** Reads the ledger once, builds the deck, and writes the header before tick 0 (M0A_PLAN §6.9). */
export function loadMatch(request: MatchRequest, deps: MatchDeps = defaultMatchDeps()): LoadedMatch {
  if (request.arena && request.mode !== "survival") throw new Error("match: arena " + request.arena + " needs survival");
  if (request.skillMode === "talisman" && request.mode !== "survival") throw new Error("match: skillMode talisman needs survival");
  const ledger = deps.ledger();
  const allowance = newWordAllowance(ledger.remaining(request.nowMs), request.dueCount);
  const rng = createRng((request.seed ^ DECK_SEED_SALT) >>> 0);
  const deck = deps.buildDeck(request.records, request.level, allowance, rng.words);
  const header = createReplayHeader(request, deck, allowance, deps.kPm(request.profile), deps.rulesHash(request.stage, { mode: request.mode, skillMode: request.skillMode, ...(request.arena ? { arena: request.arena } : {}) }));
  return { header, ledger };
}

// ── Options (URL flags) and the default tier ────────────────────────────────

export interface AppOptions {
  readonly pauseArt?: boolean;
  readonly btnArt?: boolean;
  /** xm93 art on the prep slot-4 panel: on by default (xa136); ?slot4Art=0 shows the old CSS panel. */
  readonly slot4Art?: boolean;
  /** Survival defaults to the open field; ?arena=fan|open overrides it. */
  readonly arena?: "fan" | "open";
  /** Open survival defaults to front; ?spawn=ring restores perimeter spawns. */
  readonly spawn?: "front" | "ring";
  /** ?mode=survival: opt in; absent keeps legacy heart mode. */
  readonly mode?: MatchMode;
  /** ?mode=survival&skills=talisman: opt in; absent keeps legacy slots. */
  readonly skillMode?: SkillMode;
  /** ?q=: the tier; else the settings' one; else by GPU (canon §20.1). */
  readonly quality?: Exclude<Quality, "ultra">;
  readonly seed?: number;
  readonly preset?: Preset;
  /** ?review=0: no Thẻ Ôn in the breaks (canon §17: optional). */
  readonly review?: boolean;
  /** ?speech=0: no pronunciation (browser TTS of the word in learning panels). */
  readonly speech?: boolean;
  readonly guard?: GuardChoice;
  readonly tamPhap?: TamPhapId;
  /** Dev builds only: world time × speed (rules unchanged; scenarios play a stage faster). */
  readonly speed?: number;
  /** ?debug=1: window.__ic. */
  readonly debug?: boolean;
  /** ?debug=1&liveCap=N: benchmark-only live cap (1–2000), outside replay rules. */
  readonly liveCap?: number;
  /** ?boss=: explicit presentation override, also available in a built review host. */
  readonly boss?: BossPresentationId;
}

export function resolvePreset(settingsPreset: Preset | null, urlPreset?: Preset): Preset {
  return settingsPreset ?? urlPreset ?? "balanced";
}

const TIERS: readonly Exclude<Quality, "ultra">[] = ["low", "medium", "high"];
// Owner 23/11: the dash (Radiant Step) is removed from the game; its sim code stays unused.
const GUARDS: readonly GuardChoice[] = ["ward"];
const TAM_PHAPS: readonly TamPhapId[] = ["kiem-tam", "tich-kiem"];

/** The URL's flags (`?wpm=` and `?motion=` are read where they are used: typing-pace.ts, ui/skin.ts). */
export function optionsFromUrl(search: string, dev: boolean): AppOptions {
  const params = new URLSearchParams(search);
  const pick = <T extends string>(name: string, list: readonly T[]): T | undefined => {
    const value = params.get(name);
    return list.find((item) => item === value);
  };
  const number = (name: string): number | undefined => {
    const raw = params.get(name);
    if (raw === null || raw.trim() === "") return undefined;
    const value = Number(raw);
    return Number.isFinite(value) ? value : undefined;
  };
  const seed = number("seed");
  const speed = number("speed");
  const liveCap = number("liveCap");
  const mode = params.get("mode") === "survival" ? "survival" : undefined;
  const arena = mode === "survival" ? pick("arena", ["fan", "open"] as const) ?? "open" : undefined;
  return {
    quality: pick("q", TIERS),
    mode,
    ...(arena ? { arena } : {}),
    ...(arena === "open" ? { spawn: pick("spawn", ["front", "ring"] as const) ?? "front" } : {}),
    skillMode: params.get("mode") === "survival" && params.get("skills") === "talisman" ? "talisman" : undefined,
    seed: seed === undefined || seed < 0 ? undefined : Math.floor(seed) >>> 0,
    preset: pick("preset", PRESET_IDS),
    review: params.get("review") !== "0",
    speech: params.get("speech") !== "0",
    guard: pick("guard", GUARDS),
    tamPhap: pick("tam", TAM_PHAPS),
    speed: dev && speed !== undefined && speed > 0 ? Math.min(16, Math.max(0.25, speed)) : undefined,
    debug: params.get("debug") === "1",
    ...(params.get("pauseArt") === "1" ? { pauseArt: true } : {}),
    ...(params.get("btnArt") === "1" ? { btnArt: true } : {}),
    slot4Art: params.get("slot4Art") !== "0",
    ...(params.get("debug") === "1" && liveCap !== undefined && Number.isInteger(liveCap) && liveCap >= 1 && liveCap <= 2000 ? { liveCap } : {}),
    boss: pick("boss", [...Object.keys(BOSS_ASSETS), ...CODE_BOSSES] as BossPresentationId[]),
  };
}

/** canon §20.1 first-run tier: High on a discrete GPU, Medium on Apple, Low otherwise (software renderers included). */
export function tierForGpu(gpu: string): Exclude<Quality, "ultra"> {
  const name = gpu.toLowerCase();
  if (name.includes("apple")) return DEFAULT_TIER.apple;
  if (/swiftshader|llvmpipe|softpipe|software|basic render/.test(name)) return DEFAULT_TIER.other;
  if (/nvidia|geforce|quadro|rtx|gtx|radeon\s*(\(tm\)\s*)?(rx|pro)|arc\(tm\)\s*a|intel\(r\) arc|arc a\d/.test(name)) return DEFAULT_TIER.discrete;
  return DEFAULT_TIER.other;
}

type TimingSamples = SampleRing | readonly number[];

function timingPercentile(samples: TimingSamples, p: number): number {
  return samples instanceof SampleRing ? samples.percentile(p) : percentile(samples, p);
}

/**
 * canon §20.1: after the first 10 s of play, frames over budget only suggest a lower tier. Over budget here
 * (đề xuất của vòng này, chờ chủ dự án xác nhận; the page cannot turn vsync off): the CPU part of a frame
 * over the tier's cpuP95Us, or the frame interval's p95 over 1.5 × its median (frames dropped regularly).
 */
export function overBudget(quality: Quality, intervalsMs: TimingSamples, cpuMs: TimingSamples): boolean {
  if (intervalsMs.length < 60) return false;
  const p95 = timingPercentile(intervalsMs, 0.95);
  const median = timingPercentile(intervalsMs, 0.5);
  return timingPercentile(cpuMs, 0.95) > TT_BUDGETS[quality].cpuP95Us / 1000 || p95 > 1.5 * median;
}

// ── The page ────────────────────────────────────────────────────────────────

/** Countdown after a pause in a live phase (canon §4.1 "3-2-1"). */
export const COUNTDOWN_MS = 3000;
/** Thẻ Ôn opens this long after a wave ends (UI timing, not a rule): a word typed through the wave's end never answers it. */
export const REVIEW_DELAY_MS = 800;
/** Left-click pick radius around a beast's drawn centre, CSS px. */
const PICK_PX = 44;
/** Vocabulary level of a profile with no level yet: A1 (base words from it, canon §17.1). */
const VOCAB_LEVEL = 1;
const AUDIENCE = "adult" as const;
const SEAT = 0;
/** Phases the Bàn Quyết is live in (canon §6.1, D42): a pause there ends with a 3-2-1. */
const LIVE_PHASES: ReadonlySet<string> = new Set(["warning", "wave", "lull", "boss"]);
const STYLE_ID = "ic-app-style";
const CSS = `
.ic-boot { position: absolute; left: 50%; top: 42%; translate: -50% -50%; padding: calc(14px * var(--ui, 1)) calc(20px * var(--ui, 1)); font-size: calc(17px * var(--ui, 1)); font-weight: 700; z-index: 40; }
.ic-veil { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(8, 10, 14, 0.55); pointer-events: auto; z-index: 65; }
.ic-veil.is-soft { background: rgba(8, 10, 14, 0.2); pointer-events: none; }
.ic-veil__text { padding: calc(12px * var(--ui, 1)) calc(20px * var(--ui, 1)); font-size: calc(20px * var(--ui, 1) * var(--ic-text-scale, 1)); font-weight: 800; }
.ic-countdown { position: absolute; left: 50%; top: 40%; translate: -50% -50%; z-index: 66; pointer-events: none; font-size: calc(110px * var(--ui, 1)); font-weight: 800; color: #F2EBDD; text-shadow: 0 2px 0 #1b1d24, 0 0 18px rgba(14, 18, 24, 0.8); }
.ic-quyet.is-hushed .ic-bq__word { visibility: hidden; }
`;

function installStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID) !== null) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.append(style);
}

/** View contract for T11: the view owns relative key times and submits its local seat's record. */
export interface AppTrial { readonly seat: number; readonly uid: number; readonly sheet: TrialSheet }
export interface App {
  trial(): AppTrial | null;
  submitTrial(record: TrialRecord): boolean;
  dispose(): void;
}

/** What the debug handle reports about a match's events (scenarios). */
interface Tally {
  readonly types: Record<string, number>;
  /** Telegraph charge (strike tick − start tick) by def: count and shortest, ms. */
  readonly telegraphs: Record<string, { n: number; minMs: number; shape: string }>;
  readonly casts: Record<string, number>;
  /** Frames the hit stop slowed the world. */
  slowFrames: number;
}

/** One match and everything that reads it; rebuilt on "chơi lại". */
interface Match {
  readonly runner: MatchRunner;
  readonly profile: SeatProfile;
  /** "Chưa biết" on the card: pace-update after wave 1 (canon §6.5, D41). */
  readonly unknown: boolean;
  readonly ledger: NewWordLedger;
  readonly learning: LearningSession;
  readonly trialLearning: TrialLearning | null;
  /** The whole match's word timings (`.skill` after it) and wave 1's (pace-update). */
  readonly meter: PaceMeter;
  readonly wave1: PaceMeter;
  readonly scene: GreyBoxView;
  readonly banQuyet: BanQuyetPresenter;
  readonly hud: HudPresenter;
  readonly runCards: RunCardsPanel;
  readonly shopMode: ShopModePresenter;
  readonly slot4Choice: ReturnType<typeof createSlot4Choice>;
  readonly shopStrip: ReturnType<typeof createShopStrip>;
  readonly review: ReviewCardPanel;
  readonly results: ResultsPresenter;
  readonly sound: SoundHooks;
  /** Scene first (stage, beasts, player, telegraphs, effects, motes), then sound and the DOM. */
  readonly presenters: readonly Presenter[];
  readonly ui: readonly Presenter[];
  readonly tally: Tally;
  outcome: Outcome | null;
  paceSent: boolean;
  /** `.skill` took this match (enough words, kit updateSkill). */
  measured: boolean | null;
  /** The last Thẻ Ôn's questions (scenarios answer by keyboard). */
  questions: readonly ReviewQuestion[];
  /** Thẻ Ôn of this wave opens at this page time (−1: none waiting). */
  reviewAt: number;
  reviewWave: number;
}

declare global {
  interface Window {
    /** Scenario handle (dev builds, or ?debug=1). */
    __ic?: IcHandle;
  }
}

/** `window.__ic` (M0A_PLAN §6.9; Lane 7's scenarios). Scenario controls include send, action, setSpeed, restart, openReview and notify. */
export interface IcHandle {
  textureAudit(): ReturnType<typeof import("./debug").textureAudit> | null;
  debugFxPoolCounts(): Record<string, { live: number; capacity: number; kind: string }>;
  realmDemo(kind: TrialKind, tier: TalismanTier, talisman?: TalismanId): string | null;
  /** Dev builds with ?debug=1: the Thú Vương enters now, `aheadM` in front of the hero (a replayed dev command; ?boss= picks its look). */
  summonBoss(aheadM?: number, boss?: BossId): boolean;
  /** Dev builds with ?debug=1: hit damage to the live boss (a replayed dev command), for death reviews. */
  damageBoss(amount: number): boolean;
  trialState(): { open: boolean; kind: TrialKind | null; tier: TalismanTier | null; sheet: TrialSheet | null; typedIndex: number };
  /** A match runs (after the deck and the speed are known). */
  layout(): ReturnType<typeof measureUiCoverage> | null;
  /** Actual health-bar instances for the mixed full/damaged screenshot fixture. */
  healthBars(): { count: number; visible: boolean; fractions: number[] } | null;
  foeBadges(): { count: number; visible: boolean; roles: number[]; sizes: readonly number[] } | null;
  readonly ready: boolean;
  state(): Record<string, unknown>;
  /** A command into the world as if a panel or key made it (logged in the replay). */
  send(command: SimCommand): boolean;
  /** A command key's action as if pressed (router order). */
  action(name: KeyAction): boolean;
  /** Rebuilds the match from its replay and compares hashWorld and hashLocal (ic-replay). */
  replayCheck(): ReplayCheck | null;
  /** The replay (canon §23.2): header, body, tail (B9 export). */
  replay(): Replay | null;
  trial(): AppTrial | null;
  submitTrial(record: TrialRecord): boolean;
  hash(): { world: string; local: string } | null;
  /** Drawn sizes of every live beast and the player (ic-scale). */
  foeSizes(): FoeSize[];
  /** Field landmarks and every live beast projected as drawn (ic-camera-frame). */
  frame(): FrameReport | null;
  /** The Bàn Quyết as drawn (ic-words): live, cells, and each cell's box. */
  words(): Record<string, unknown> | null;
  openReview(questions: ReviewQuestion[]): boolean;
  notify(text: string, kind: import("../ui/hud").NoticeKind): void;
  /** The last Thẻ Ôn's questions in order (text, kind, the right choice): scenarios answer by keyboard. */
  review(): readonly { readonly text: string; readonly kind: string; readonly answer: number }[];
  events(): Record<string, unknown>;
  memory(): { geometries: number; textures: number; programs: number };
  perf(): Record<string, unknown>;
  world(): World | null;
  local(): LocalState | null;
  setSpeed(speed: number): void;
  restart(): void;
}

function randomSeed(): number {
  return Math.floor(Math.random() * 0x1_0000_0000) >>> 0;
}

/** Keep the realm frozen until all results arrive, then permit its authoritative closing tick. */
export function realmWorldDt(runner: MatchRunner, dt: number): number | null {
  return runner.world.talismans?.realm ? (runner.paused ? 0 : dt) : null;
}

export function quitAction(state: { hasMatch: boolean; finished: boolean; context: "play" | "title" }): "retreat" | "title" {
  return state.hasMatch && !state.finished && state.context === "play" ? "retreat" : "title";
}

export function startApp(doc: Document = document, given?: AppOptions): App {
  const view = doc.defaultView;
  if (!view) throw new Error("app: the document has no window");
  const dev = import.meta.env.DEV;
  const search = view.location.search;
  const options = given ?? optionsFromUrl(search, dev);
  const arena = options.arena ?? (options.mode === "survival" ? "open" : undefined);
  const stage = THANH_THACH_AI;
  const streak = createDefeatStreak();
  // Fetch selected code alongside renderer setup and words, before the existing battle warmup.
  const sceneCode = import("../view/stage");
  const panelsCode = import("../ui/match-panels");
  const resultsCode = import("../ui/results");
  const runCardsCode = import("../ui/run-cards");
  let bossJob: ReturnType<typeof bossWarmup> | undefined;
  let settings: SettingsV1 = loadSettings();
  let preset = resolvePreset(settings.preset, options.preset);
  let speed = options.speed ?? 1;

  // ── Skin, renderer, persistent DOM ──
  applySkin(doc, settings.textScale, resolveTheme(settings.theme));
  installStyle(doc);
  function applyReadability(): void {
    doc.documentElement.dataset.wordContrast = settings.highContrastWords ? "high" : "normal";
    doc.documentElement.dataset.keyHints = settings.keyHints ? "on" : "off";
  }
  applyReadability();
  const motion = watchMotion(view, settings.motion);
  const reduced = (): boolean => motion.reduced;
  const canvasHost = doc.getElementById("ic-canvas");
  const overlay = doc.getElementById("ic-overlay");
  const quyetHost = doc.getElementById("ic-quyet");
  if (!canvasHost || !overlay || !quyetHost) throw new Error("app: #ic-canvas, #ic-overlay or #ic-quyet missing from index.html");
  if (options.btnArt) {
    overlay.classList.add("btn-art");
    overlay.style.setProperty("--btn-left", String(BTN_SLICE.primary.left));
    overlay.style.setProperty("--btn-right", String(BTN_SLICE.primary.right));
    overlay.style.setProperty("--btn-source-h", String(BTN_SLICE.primary.height));
  }
  overlay.replaceChildren();
  quyetHost.replaceChildren();

  const asked = options.quality ?? settings.quality ?? null;
  const renderer: Renderer3D = createRenderer(canvasHost, asked ?? "low");
  let quality: Quality = asked ?? tierForGpu(renderer.info().gpu);
  if (quality !== renderer.quality) renderer.setQuality(quality);
  const applyInsets = (): void => renderer.setViewInsets(viewInsets(view.innerWidth, view.innerHeight, settings.textScale));
  applyInsets();
  view.addEventListener("resize", applyInsets);

  const boot = el(doc, "div", "ic-panel ic-boot", "Loading words…");
  const veil = el(doc, "div", "ic-veil");
  const veilText = el(doc, "div", "ic-panel ic-veil__text");
  veil.append(veilText);
  veil.hidden = true;
  const countdownNode = el(doc, "div", "ic-countdown");
  countdownNode.hidden = true;
  overlay.append(boot, veil, countdownNode);
  const ime = createImeBanner(overlay);

  // Pronunciation (Học trước, Thẻ Ôn "nghe rồi gõ", listen buttons): the browser's English voice, never a game sound.
  const speak = (text: string): void => speakEnglish(text, { enabled: options.speech !== false, rate: 0.9, volume: settings.muted ? 0 : settings.master * settings.voice / 10000 });
  setSpeechNotice((text) => match?.hud.notify(text, "soft"));

  // ── State ──
  let source: DeckSource | null = null;
  let trialSources: TrialSources | null = null;
  let realmView: RealmOfInsight | null = null;
  let matchPanels: typeof import("../ui/match-panels") | null = null;
  let createResultsFn: typeof import("../ui/results").createResults | null = null;
  let createRunCardsFn: typeof import("../ui/run-cards").createRunCards | null = null;
  let createGreyBoxView: typeof import("../view/stage").createGreyBoxView | null = null;
  let debugTools: typeof import("./debug") | null = null;
  let gloss: GlossOf = () => null;
  let match: Match | null = null;
  let assetsReady = true;
  let pendingAudio: SoundHooks | null = null;
  let disposed = false;
  let paceOpen = false;
  /** Focus veil: "focus" stops the sim; "soft" is the first-load hint. */
  let veilMode: "none" | "focus" | "soft" = "none";
  let countdownUntil = 0;
  /** xa133: a Results cue (ui-confirm/ui-back) is still sounding until this time; the teardown it starts lets it finish. */
  let resultsCueUntil = 0;
  /** `lengthMs` of ui-confirm and ui-back in audio/catalog.ts. */
  const RESULTS_CUE_MS = 650;
  let qualityHint = "";
  let playMs = 0;
  const restEveryMs = 30 * 60_000;
  const restReminder = createRestReminder({ everyMs: restEveryMs });
  let lastFrameAt = 0;
  let frames = 0;
  let keysToSim = 0;
  const intervals = new SampleRing(600);
  const cpu = new SampleRing(600);
  const keyLatency = new SampleRing(2000);
  const castLatency = new SampleRing(500);
  const pendingKeys: number[] = [];
  const pendingCasts: number[] = [];
  let lastFinish: Record<string, unknown> | null = null;

  const world = (): World | null => match?.runner.world ?? null;
  const finished = (): boolean => match === null || match.runner.finished;
  const liveNow = (): boolean => {
    const w = world();
    return w !== null && !finished() && !w.talismans?.realm && LIVE_PHASES.has(w.phase);
  };

  const prepareBattle = (runner: Match["runner"], warm: () => Promise<void>): void => {
    assetsReady = false;
    boot.textContent = "Preparing battle…";
    overlay.append(boot);
    void warm().catch((error: unknown) => console.warn("Battle prewarm failed", error)).finally(() => {
      if (match?.runner !== runner || disposed) return;
      // Present the full scene before exposing the interactive frame.
      renderer.render(0);
      assetsReady = true;
      boot.remove();
      const job = bossJob;
      view.requestAnimationFrame(() => view.requestAnimationFrame(() => job?.schedule()));
    });
  };

  // ── Commands: into the world at once, logged with their tick (match.ts) ──
  const send = (command: SimCommand): void => {
    const m = match;
    if (!m || !assetsReady) return;
    const castBefore = command.type === "key" ? (m.runner.world.casts.lastAction[SEAT] ?? -1) : 0;
    if (!m.runner.send(command)) return;
    if (command.type === "loadout" && m.runner.world.phase === "prep") {
      const warm = beginSceneWarmup(renderer);
      if (warm) prepareBattle(m.runner, () => Promise.all([
        m.scene.fx.preload?.(m.runner.world),
      ]).catch((error: unknown) => console.warn("Battle assets preload failed", error)).then(warm));
    }
    if (command.type !== "key") return;
    keysToSim += 1;
    const at = router.stats.lastLetterAt > 0 ? router.stats.lastLetterAt : view.performance.now();
    pendingKeys.push(at);
    // This key's last letter made a Cast: the stroke leaving the Bàn Quyết is drawn next frame (canon §20.2).
    if ((m.runner.world.casts.lastAction[SEAT] ?? -1) !== castBefore) pendingCasts.push(at);
  };

  // ── Pointer: ground point and beast under the cursor ──
  const ray = { near: new Vector3(), dir: new Vector3() };
  const mouse = { x: 0, y: 0, in: false };
  const groundAt = (clientX: number, clientY: number): PointU | null => {
    const rect = renderer.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const camera = renderer.camera;
    ray.near.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1, 0.5).unproject(camera);
    ray.dir.copy(ray.near).sub(camera.position).normalize();
    if (ray.dir.y >= -1e-6) return null;
    const t = -camera.position.y / ray.dir.y;
    const xM = camera.position.x + ray.dir.x * t;
    const zM = camera.position.z + ray.dir.z * t;
    const field = stage.field;
    if (xM * 1000 < field.minXMm || xM * 1000 > field.maxXMm || zM * 1000 < field.minZMm || zM * 1000 > field.maxZMm) return null;
    return { x: Math.round(xM * SIM.uPerM) + 0, z: Math.round(zM * SIM.uPerM) + 0 };
  };
  const pickPoint = { x: 0, y: 0, z: 0 };
  const pickScreen = { x: 0, y: 0, visible: false };
  const beastAtScreen = (clientX: number, clientY: number): BeastRef | null => {
    const m = match;
    if (!m) return null;
    const rect = renderer.canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: BeastRef | null = null;
    let bestD = PICK_PX * PICK_PX;
    for (const beast of m.runner.world.beasts.list) {
      if (!beast.alive || !m.scene.actors.locate(beast.slot, beast.serial, "center", pickPoint)) continue;
      renderer.project(pickPoint.x, pickPoint.y, pickPoint.z, pickScreen);
      if (!pickScreen.visible) continue;
      const d = (pickScreen.x - px) * (pickScreen.x - px) + (pickScreen.y - py) * (pickScreen.y - py);
      if (d < bestD) {
        bestD = d;
        best = { slot: beast.slot, serial: beast.serial };
      }
    }
    return best;
  };
  const pick = (event: MouseEvent): PointerPick => ({ ground: groundAt(event.clientX, event.clientY), beast: event.button === 0 ? beastAtScreen(event.clientX, event.clientY) : null });
  const onMouseMove = (event: MouseEvent): void => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouse.in = true;
  };
  const onMouseLeave = (): void => {
    mouse.in = false;
  };
  canvasHost.addEventListener("mousemove", onMouseMove);
  canvasHost.addEventListener("mouseleave", onMouseLeave);

  // ── Panels and the key router (canon §5.1) ──
  const menu = createMenu(overlay, {
    onSound: id => match?.sound.playUi(id),
    settings: (): MenuSettings => ({ keymap: settings.keymap }),
    onContinue: () => startCountdownIfLive(),
    onRestart: () => {
      const m = match;
      if (m) newMatch({ profile: m.profile, unknown: m.unknown });
    },
    onRetreat: () => retreat(),
    onQuick: () => quick.openFromPause(),
  });

  // Keep one router keydown listener in the same position across keymap changes.
  // Quick Settings otherwise captures F1/F2 first and stops immediate propagation.
  let routeDown: EventListener | undefined;
  const onRouterKey = (event: KeyboardEvent): void => {
    if (quick.blocking) return;
    const shortcut = event.key === "F1" || event.key === "F2";
    if (shortcut && !match?.results.revealing) return;
    routeDown?.(event);
    if (shortcut && !event.isComposing && match?.results.isOpen && !match.results.revealing) {
      event.stopImmediatePropagation(); // preserve browser default, skip the kit toggle
    }
  };
  view.addEventListener("keydown", onRouterKey, { capture: true });
  const routerTarget = {
    performance: view.performance,
    addEventListener(type: string, fn: EventListener, opts?: AddEventListenerOptions) {
      if (type === "keydown") routeDown = fn;
      else view.addEventListener(type, fn, opts);
    },
    removeEventListener(type: string, fn: EventListener, opts?: EventListenerOptions) {
      if (type === "keydown") routeDown = undefined;
      else view.removeEventListener(type, fn, opts);
    },
  } as Window;

  const quickContext = (): "play" | "title" => match ? "play" : "title";
  const quick = createQuickSettings({
    host: overlay,
    readSettings: () => ({ ...settings, preset, quality: quality === "ultra" ? null : quality }),
    onKeys: keymap => changeSettings({keymap}),
    onPace: paceFromMenu,
    onDifficulty: restartOnDifficulty,
    onLetterDeparture: effect => match?.sound.playLetterEffect(effect),
    onBack: () => { loop.setPaused(true); menu.open(1); },
    getValues: () => ({ theme: settings.theme, master: settings.master, muted: settings.muted, music: settings.music, effects: settings.effects,
      keyboardVolume: settings.keyboardVolume, voice: settings.voice, ui: settings.ui,
      wordStyle: settings.wordStyle, letterEffect: settings.letterEffect, letterTattoo: settings.letterTattoo,
      typingFx: settings.typingFx, textScale: String(settings.textScale),
      keyboard: settings.keySounds ? "cultivation" : "off", quality, reducedMotion: reduced(), learnMeaning: settings.learnMeaning }),
    onChange: (id, value) => {
      if (id === "hud" && (value === "full" || value === "minimal")) changeSettings({ hud: value });
      else if (id === "damageNumbers" && typeof value === "boolean") changeSettings({ damageNumbers: value });
      else changeSettings(quickPatch(id, value));
    },
    onPreview: group => { if (group === "voice") speak("Cultivation"); else match?.sound.preview(group); },
    context: quickContext,
    onPause: () => {
      menu.close();
      router.releaseArrows();
      countdownUntil = 0;
      loop.setPaused(true);
    },
    onResume: () => loop.setPaused(pausedNow(view.performance.now())),
    onQuit: onQuickQuit,
  });

  const activePanel = (): KeyPanel | null => {
    if (menu.isOpen) return menu;
    const m = match;
    if (!m) return null;
    if (m.review.isOpen) return m.review;
    if (m.results.isOpen) return m.results;
    return null;
  };

  /** A press while the veil is up lifts it; the focus veil uses the press up (and a live phase gets its 3-2-1). */
  const liftVeil = (): boolean => {
    if (veilMode === "none") return false;
    const was = veilMode;
    veilMode = "none";
    veil.hidden = true;
    if (was === "soft") return false;
    startCountdownIfLive();
    return true;
  };

  const intercept = (event: KeyboardEvent, action: KeyAction | null, letter: string | null): boolean => {
    if (match?.results.revealing) return interceptReveal(match.results, event, action, letter);
    // The speed card listens on its own (pace-card.ts); nothing types or acts under it.
    if (quick.blocking || paceOpen) return true;
    const modal = menu.isOpen ? ".ic-menu" : match?.review.isOpen ? ".ic-lpanel" : match?.results.isOpen ? ".ic-results" : match?.shopMode.isOpen ? ".ic-shopmode" : null;
    if (!modal && match && interceptHud(doc, event, match.shopStrip, action)) return true;
    const strip = !modal && doc.activeElement?.closest<HTMLElement>('[data-ui="shop-strip"]:not([hidden])');
    if (strip && event.code === "Enter") {
      if (!event.repeat) (doc.activeElement as HTMLButtonElement).click();
      return true;
    }
    const review = modal === ".ic-lpanel";
    if (review && action === "enter" && doc.activeElement?.matches(".ic-lpanel button:enabled")) {
      if (!event.repeat) (doc.activeElement as HTMLButtonElement).click();
      return true;
    }
    const results = modal === ".ic-results";
    if (results && (action === "enter" || event.code === "Space") && doc.activeElement?.matches(".ic-results button:enabled")) {
      if (!event.repeat) (doc.activeElement as HTMLButtonElement).click();
      return true;
    }
    const choices = review && (action === "arrow-up" || action === "arrow-down");
    const arrows = choices || ((strip || results) && action?.startsWith("arrow-"));
    if ((modal && event.code === "Tab") || arrows) {
      const panel = modal ? overlay.querySelector(modal) : strip || null;
      const buttons = Array.from(panel?.querySelectorAll<HTMLButtonElement>(choices ? ".ic-lpanel__choice:enabled" : "button:enabled") ?? [])
        .filter(button => button.tabIndex >= 0 && button.getClientRects().length > 0);
      const index = buttons.findIndex(button => button === doc.activeElement);
      const reverse = arrows ? action === "arrow-left" || action === "arrow-up" : event.shiftKey;
      const next = reverse ? (index <= 0 ? buttons.length - 1 : index - 1) : (index + 1) % buttons.length;
      buttons[next]?.focus();
      buttons[next]?.scrollIntoView({ block: "nearest" });
      return true;
    }
    if (veilMode !== "none" && liftVeil()) return true;
    return countdownUntil > view.performance.now();
  };

  const makeRouter = (): InputRouter =>
    createInputRouter(
      routerTarget,
      { command: send, local: (input) => match?.runner.input(input) },
      {
        seat: SEAT,
        keymap: settings.keymap,
        intercept,
        ownsKey: event => {
          if (quick.blocking && event.target instanceof view.Node && quick.root.contains(event.target)) return false;
          // The router returns before intercept for browser shortcuts. Keep their default.
          if (event.type === "keydown" && (event.ctrlKey || event.metaKey) && match?.results.revealing) interceptReveal(match.results, event, null, null);
          return true;
        },
        realm: () => {
          // The triggering letter may open the realm between animation frames.
          const active = world()?.talismans?.realm;
          if (active && realmView && !realmView.isOpen) {
            const current = trial();
            if (current) realmView.open({ ...current, talisman: active.talisman, quick: active.quick });
          }
          return realmView;
        },
        panel: activePanel,
        cards: () => menu.isOpen ? null : match?.runCards ?? null,
        shop: () => match?.shopMode ?? null,
        canShop: () => {
          const w = world();
          return w !== null && !w.cardOffer && !finished() && (w.phase === "prep" || w.phase === "break");
        },
        banQuyetLive: () => {
          const w = world();
          return w !== null && !finished() && isBanQuyetLive(w, SEAT);
        },
        locked: () => (world()?.words.seats[SEAT]?.locked ?? -1) >= 0,
        origin: () => (match ? playerPos(match.runner.local) : { x: 0, z: 0 }),
        aim: () => (mouse.in ? groundAt(mouse.x, mouse.y) : null),
        enterCommand: () => {
          const w = world();
          if (w === null || finished()) return null;
          if (w.phase === "prep") return { type: "start" };
          if (w.phase === "break" && PRESETS[w.preset].breakMs === "enter") return { type: "continue" };
          return null;
        },
        fallback: (action) => {
          if (action !== "escape" || finished() || match?.results.isOpen) return false;
          if (match?.slot4Choice.isOpen) { match.slot4Choice.close(); return true; }
          match?.shopMode.close();
          menu.open();
          return true;
        },
        onImeSign: () => ime.show(),
        pointer: { element: canvasHost, pick },
      },
    );
  // Created before any speed card: its listener runs first, so a card's keys never reach the match.
  let router = makeRouter();

  // ── Settings (menu → `.settings`) ──
  function changeSettings(patch: Partial<SettingsV1>): void {
    if (patch.theme !== undefined) {
      if (quickContext() !== "title") return;
      const theme = resolveTheme(patch.theme);
      void setTheme(doc, theme, { reducedMotion: reduced() }).then(applied => {
        if (applied) {
          settings = { ...settings, theme };
          saveSettings(settings);
        }
      });
      if (Object.keys(patch).length === 1) return;
      const { theme: _theme, ...rest } = patch;
      patch = rest;
    }
    settings = { ...settings, ...patch };
    saveSettings(settings);
    if (patch.learnMeaning !== undefined) match?.runner.send({ type: "learn-meaning", seat: SEAT, enabled: settings.learnMeaning });
    // No separate menu/UI audio exists: a future match receives these levels at creation.
    match?.sound.setLevels(settings);
    if (patch.master !== undefined || patch.voice !== undefined || patch.muted !== undefined) stopSpeech();
    if (patch.quality) {
      quality = patch.quality;
      renderer.setQuality(quality);
      qualityHint = "";
      const url = new URL(view!.location.href);
      if (url.searchParams.has("q")) { url.searchParams.set("q", quality); view!.history.replaceState(null, "", url); }
    }
    if (patch.textScale !== undefined) {
      applySkin(doc, settings.textScale, resolveTheme(settings.theme));
      applyInsets();
    }
    if (patch.keyHints !== undefined || patch.highContrastWords !== undefined) applyReadability();
    if (patch.motion !== undefined) motion.set(settings.motion);
    if (patch.keySounds !== undefined) match?.sound.setBusMuted("typing", !settings.keySounds);
    if (patch.keymap !== undefined) {
      router.dispose();
      router = makeRouter();
    }
  }

  // ── Pause, focus, 3-2-1 ──
  function startCountdownIfLive(): void {
    if (liveNow()) countdownUntil = view!.performance.now() + COUNTDOWN_MS;
  }
  const pausedNow = (now: number): boolean => {
    const m = match;
    if (!m) return true;
    return !assetsReady || quick.blocking || menu.isOpen || paceOpen || veilMode === "focus" || countdownUntil > now || m.review.isOpen || m.results.isOpen;
  };
  const onBlur = (): void => {
    if (!match || finished()) return;
    veilMode = "focus";
    veilText.textContent = "Click or press any key to resume";
    veil.classList.remove("is-soft");
    veil.hidden = false;
    countdownUntil = 0;
    // Now, not at the next frame: no tick slips in.
    loop.setPaused(true);
    match.learning.flush();
  };
  const onVisibility = (): void => {
    if (doc.visibilityState === "hidden") onBlur();
  };
  const onPageHide = (): void => match?.learning.flush();
  const onPointerDown = (): void => {
    view.focus();
    liftVeil();
  };
  view.addEventListener("blur", onBlur);
  doc.addEventListener("visibilitychange", onVisibility);
  view.addEventListener("pagehide", onPageHide);
  view.addEventListener("pointerdown", onPointerDown, { capture: true });

  // ── A match ──
  function restartOnDifficulty(next: Preset): void {
    changeSettings({ preset: next });
    const m = match;
    if (!m) { preset = next; return; }
    if (next === m.runner.world.preset) return;
    preset = next;
    newMatch({ profile: m.profile, unknown: m.unknown });
    match?.hud.notify("Restart on " + PRESET_LABELS[next], "info");
  }

  function newMatch(choice: PaceCardChoice): void {
    if (disposed || source === null || createGreyBoxView === null || matchPanels === null
      || createResultsFn === null || createRunCardsFn === null) return;
    disposeMatch();
    const loadout: Loadout = { guard: options.guard ?? "ward", tamPhap: options.tamPhap ?? "kiem-tam" };
    const loaded = loadMatch({
      mode: options.mode,
      skillMode: options.skillMode,
      ...(dev && options.debug === true ? { devTools: true } : {}),
      ...(arena ? { arena } : {}),
      ...(arena === "open" ? { spawn: options.spawn ?? "front" } : {}),
      seed: options.seed ?? randomSeed(),
      stage,
      preset,
      pacing: settings.pacing,
      loadout,
      profile: choice.profile,
      records: source.records,
      level: VOCAB_LEVEL,
      dueCount: source.dueCount,
      nowMs: Date.now(),
      flashEX1000: flashFloorFor(choice.profile, readPaceMemory()),
    });
    const runner = createMatchRunner(loaded.header, stage);
    if (settings.learnMeaning) runner.send({ type: "learn-meaning", seat: SEAT, enabled: true });
    // Debug pressure fixtures intentionally do not alter canonical rules or replay headers.
    if (options.debug === true && options.liveCap !== undefined && Number.isInteger(options.liveCap) && options.liveCap >= 1 && options.liveCap <= 2000) {
      Object.assign(runner.world, { liveCap: options.liveCap });
    }
    const ledger = loaded.ledger;
    const learning = createLearning({ dryRun: false, ledger, now: () => Date.now(), gloss, onLedgerChange: (taken) => saveNewWords(taken.snapshot()) });
    const trialLearning = trialSources ? createTrialLearning({ runner, learning, localSeat: SEAT, versions: trialSources.versions }) : null;
    let hudRef: HudPresenter | null = null;
    // Start the match arena's texture loads now, before its first render frame.
    const warm = beginSceneWarmup(renderer);
    assetsReady = warm === null;
    const scene = createGreyBoxView(renderer, { stage: runner.stage, seat: SEAT, reduced, overlay: overlay!, damageNumbers: () => settings.damageNumbers, moteTarget: () => hudRef?.linhSaAnchor() ?? null });
    scene.actors.setBossModel(options.boss);
    const fxReady = warm ? scene.fx.preload?.(runner.world) : undefined;
    const highlight = (index: number): void => scene.stage.highlightSlot(index);
    const sound = createSoundHooks({ deferBoss: !!warm, seat: SEAT, voices: quality === "low" ? AUDIO.voicesLow : AUDIO.voices, keySounds: settings.keySounds, levels: settings, reduced });
    const keymap = () => settings.keymap;
    const banQuyet = matchPanels.createBanQuyet(quyetHost!, SEAT, { keymap, gloss,
      learnMeaning: () => settings.learnMeaning,
      typingFx: () => settings.typingFx,
      wordStyle: () => settings.highContrastWords ? "classic" : settings.wordStyle,
      letterEffect: () => settings.letterEffect,
      letterTattoo: () => settings.highContrastWords ? "none" : settings.letterTattoo,
      onLetterDeparture: effect => sound.playLetterEffect(effect),
      hintsPaused: () => loop.paused || pausedNow(view!.performance.now()) || !!runner.world.talismans?.realm || doc.hidden ||
        !!doc.querySelector(".kit-qs__corner[aria-expanded='true'], .kit-qs__count:not([hidden])"),
      keepouts: world => protectedFieldRects(world, renderer.project, { survival: matchMode(world.header) === "survival", hero: { x: scene.player.position.x, z: scene.player.position.z } }) });
    const hud = matchPanels.createHud(overlay!, SEAT, () => sound.playUi("ui-notify"), { hudMode: () => settings.hud });
    const runCards = createRunCardsFn(overlay!, send, { seat: SEAT, world: () => runner.world, gloss, speak, reduced,
      onTyping: wrong => sound.typedCardLetter(wrong) });
    const foeBadges = createFoeBadges(renderer.layers.actors, {
      project: renderer.project, locate: scene.actors.locate,
      viewport: () => ({ width: view!.innerWidth, height: view!.innerHeight }),
    });
    hudRef = hud;
    const waveCard = matchPanels.createWaveCard(overlay!, { keymap, stage, project: renderer.project });
    const shopMode = createShopMode(overlay!, send, SEAT, { keymap, onOpen: (): void => { slot4Choice.close(); shopStrip.close(); }, onCursor: highlight, onSound: id => sound.playUi(id) });
    const slot4Choice = createSlot4Choice(overlay!, send, SEAT, { keymap, onOpen: (): void => { shopMode.close(); shopStrip.close(); }, art: options.slot4Art !== false });
    const shopStrip = createShopStrip(overlay!, send, SEAT, { keymap, mode: shopMode, onOpen: (): void => slot4Choice.close(), onCursor: highlight });
    const review = createReviewCard(overlay!, send, SEAT, { learning, speak, keymap, onSound: id => sound.playUi(id) });
    const results = createResultsFn(overlay!, { keymap, seat: SEAT, learning: () => ({ words: learning.matchWords(), book: learning.wordBook() }), speak, onAgain: () => again(), onMenu: toPaceCard, reduced,
      suggestLower: () => streak.suggest(stage.id, preset),
      onLower: restartOnDifficulty,
      replay: () => match?.runner.replay() ?? null,
      onSound: id => { sound.playUi(id); resultsCueUntil = view!.performance.now() + RESULTS_CUE_MS; } });
    const ui: Presenter[] = [sound, foeBadges, banQuyet, hud, waveCard, shopStrip, shopMode, slot4Choice, review, results, runCards];
    match = {
      runner,
      profile: choice.profile,
      unknown: choice.unknown,
      ledger,
      learning,
      trialLearning,
      meter: new PaceMeter(),
      wave1: new PaceMeter(),
      scene,
      banQuyet,
      hud,
      runCards,
      shopMode, shopStrip, slot4Choice,
      review,
      results,
      sound,
      presenters: [...scene.presenters, ...ui],
      ui,
      tally: { types: {}, telegraphs: {}, casts: {}, slowFrames: 0 },
      outcome: null,
      paceSent: false,
      measured: null,
      questions: [],
      reviewAt: -1,
      reviewWave: 0,
    };
    countdownUntil = 0;
    playMs = 0;
    if (warm) {
      // AudioContext creation and the initial fetch burst need a separate
      // loading task. Leave all events queued for the normal frame.
      pendingAudio = sound;
      view!.setTimeout(() => {
        if (pendingAudio !== sound || match?.runner !== runner || disposed) return;
        pendingAudio = null;
        sound.onEvents([], runner.world);
      }, 0);
    }
    if (warm) bossJob = bossWarmup(async () => {
      try {
        const audio = sound.preloadBoss?.();
        await scene.actors.preloadBoss?.(runner.world);
        if (disposed || match?.runner !== runner) return;
        await Promise.all([audio, beginSceneWarmup(renderer, true)?.()]);
        if (match?.runner === runner) view!.performance.mark("boss-warm");
      } catch (error) { console.warn("Boss preload failed", error); }
    }, () => assetsReady && match?.runner === runner);
    // Survival can request either rig on the very first wave. Promote at
    // match creation so the two loads overlap prep, without awaiting the job.
    if (warm && runner.world.header.mode === "survival") {
      const job = bossJob;
      view!.setTimeout(() => { if (match?.runner === runner) void job?.promote(); }, 0);
    }
    if (warm) prepareBattle(runner, () => Promise.all([fxReady])
      .catch((error: unknown) => console.warn("Battle assets preload failed", error)).then(warm));
  }

  function disposeMatch(): void {
    bossJob?.cancel(); bossJob = undefined;
    realmView?.reset();
    quyetHost!.style.visibility = "";
    const old = match;
    if (!old) return;
    match = null;
    old.learning.dispose();
    // A Results cue started this teardown: its mixer closes when the cue ends, not mid-sound.
    const tail = resultsCueUntil - view!.performance.now();
    resultsCueUntil = 0;
    for (const presenter of old.ui) {
      if (presenter === old.sound && tail > 0) view!.setTimeout(() => presenter.dispose(), tail);
      else presenter.dispose();
    }
    // Sword Command and mass rain detach their BladeSets during scene disposal.
    // Only the instanced views own iFx/iRim. Keep the cached model buffers and material.
    const bridge = renderer.layers.fx?.getObjectByName("sword-fx-bridge");
    for (const group of bridge?.children ?? []) {
      if (group.name !== "sword-command-fx" && group.name !== "sword-rain-mass-dev-only") continue;
      group.traverse(node => {
        const mesh = node as InstancedMesh;
        if (!mesh.isInstancedMesh || (mesh.name !== "bladesHero" && mesh.name !== "bladesMid")) return;
        const geometry = mesh.geometry;
        geometry.setIndex(null);
        for (const name of Object.keys(geometry.attributes)) {
          if (name !== "iFx" && name !== "iRim") geometry.deleteAttribute(name);
        }
        mesh.dispose();
        geometry.dispose();
      });
    }
    // The renderer stays; each view takes its own objects off it.
    old.scene.dispose();
  }

  /** The match ended (won, lost, retreat): learning sent, `.skill` measured, `.newwords` saved (canon §23.1). */
  function finish(m: Match, outcome: Outcome): void {
    if (m.outcome !== null) return;
    m.outcome = outcome;
    streak.record(stage.id, outcome);
    m.scene.actors.clearFx();
    m.scene.clear(outcome === "victory");
    m.sound.clear(outcome === "victory" ? m.runner.world.tick - 1 : undefined);
    m.learning.flush();
    if (m.review.isOpen) m.review.close();
    m.shopMode.close();
    const w = m.runner.world;
    const formation = w.formation;
    const safety = outcome === "victory" && formation.heartMax > 0 ? formation.heart / formation.heartMax : 0;
    // A dev run at another world speed (`?speed=`) measures wall time against a faster world: it never updates `.skill`.
    const sample = speed === 1 ? m.meter.sample(outcome === "victory" ? "won" : outcome === "defeat" ? "lost" : "quit", w.stats, safety) : null;
    const done = finishMatch(sample, { audience: AUDIENCE, mode: w.preset, nowMs: Date.now() });
    m.measured = done.accepted;
    saveNewWords(m.ledger.snapshot());
    lastFinish = { outcome, measured: done.accepted, words: m.meter.words, wpm: Math.round(m.meter.wpm * 10) / 10, tick: w.tick };
  }

  function retreat(): void {
    const m = match;
    if (!m || m.runner.finished) return;
    m.runner.stop();
    finish(m, "retreat");
    m.results.show("retreat");
  }

  function onQuickQuit(): void {
    const action = quitAction({ hasMatch: match !== null, finished: finished(), context: quickContext() });
    if (action === "title") return toPaceCard();
    countdownUntil = 0;
    menu.close();
    retreat();
  }

  /** Quit and Results share one teardown and one speed card. */
  function toPaceCard(): void {
    if (paceOpen || disposed) return;
    paceOpen = true;
    loop.setPaused(true);
    match?.results.hide();
    match?.learning.flush();
    disposeMatch();
    countdownUntil = 0;
    veilMode = "none";
    veil.hidden = true;
    void showPaceCard(overlay!, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then(choice => {
      paceOpen = false;
      if (!disposed) newMatch(choice);
    });
  }

  /** Thu Hoạch → Enter: the stage again, at the measured speed when there is one now. */
  function again(): void {
    const m = match;
    if (!m) return;
    const measured = startingProfile(search, loadSkill(AUDIENCE, preset));
    newMatch(measured !== null ? { profile: measured, unknown: false } : { profile: m.profile, unknown: m.unknown });
  }

  /** Pause menu → Tốc độ gõ: another speed plays the stage again with it; the same one goes back to the game. */
  function paceFromMenu(): void {
    const m = match;
    if (!m) return;
    paceOpen = true;
    void showPaceCard(overlay!, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then((choice) => {
      paceOpen = false;
      if (disposed || match !== m) return;
      const same = choice.unknown === m.unknown && choice.profile.e === m.profile.e && choice.profile.a === m.profile.a && choice.profile.cv === m.profile.cv;
      if (same) {
        startCountdownIfLive();
        return;
      }
      newMatch(choice);
      match?.hud.notify("Restart at " + choice.profile.e + " WPM", "info");
    });
  }

  // ── The app's own flow over a frame's events ──
  function follow(m: Match, events: readonly SimEvent[], now: number): void {
    const w = m.runner.world;
    for (const event of events) {
      switch (event.type) {
        case "realm-open": {
          m.shopMode.close();
          router.releaseArrows();
          const current = trial();
          if (current) realmView?.open({ ...current, talisman: event.talisman, quick: event.quick });
          break;
        }
        case "realm-close":
          // Realm-paused runners discard local input; clear the old held mask after closing.
          m.runner.input({ type: "arrows", mask: 0 });
          realmView?.close(event);
          break;
        case "card-offer":
          m.shopMode.close();
          router.releaseArrows();
          break;
        case "wave-end":
          // Thẻ Ôn a moment later: letters still in flight from the wave's last word never answer it.
          if (options.review !== false) {
            m.reviewWave = event.wave;
            m.reviewAt = now + REVIEW_DELAY_MS;
          }
          // canon §6.5, D41: the first match of an unknown profile re-measures k from wave 1, applied from wave 2.
          if (event.wave === 1 && m.unknown && !m.paceSent) {
            m.paceSent = true;
            const update = paceUpdateAfterWave1(m.wave1, SEAT, m.profile, w.stats, (profile) => paceFor(profile).kPm);
            if (update !== null) {
              send(update);
              m.hud.notify("Wave 1 typing speed: " + Math.round(m.wave1.wpm) + " WPM", "info");
            }
          }
          break;
        case "victory":
          finish(m, "victory");
          break;
        case "defeat":
          finish(m, "defeat");
          break;
        default:
          break;
      }
    }
  }

  /** Thẻ Ôn (canon §17): up to 3 questions from the wave just held, in its break; the break clock stops while it is open. */
  function openReview(m: Match, now: number): void {
    // Shop mode keeps the keys until it closes (the card then opens if the break still runs).
    if (m.runner.world.talismans?.realm || m.reviewAt < 0 || now < m.reviewAt || quick.blocking || menu.isOpen || paceOpen || veilMode === "focus" || m.shopMode.isOpen || m.runner.world.cardOffer) return;
    m.reviewAt = -1;
    const w = m.runner.world;
    if (w.phase !== "break" || m.review.isOpen || m.outcome !== null) return;
    const questions = m.learning.reviewQuestions(m.reviewWave);
    m.questions = questions;
    if (questions.length > 0) m.review.open(questions);
  }

  /** Counts for the debug handle (scenarios): event types, telegraph charges, Cast states. */
  function observe(m: Match, events: readonly SimEvent[]): void {
    const tally = m.tally;
    for (const event of events) {
      tally.types[event.type] = (tally.types[event.type] ?? 0) + 1;
      if (event.type === "telegraph" && event.stage === "start") {
        const ms = ((event.strikeTick - event.tick) * 1000) / SIM.tickHz;
        const row = (tally.telegraphs[event.def] ??= { n: 0, minMs: Infinity, shape: event.shape });
        row.n += 1;
        row.minMs = Math.min(row.minMs, ms);
      } else if (event.type === "cast" && event.seat === SEAT) tally.casts[event.state] = (tally.casts[event.state] ?? 0) + 1;
    }
  }

  // ── The frame ──
  const info = { dt: 0, worldDt: 0, alpha: 0, now: 0, local: null as unknown as LocalState };
  const frameInfo = info as FrameInfo;
  let cameraMatch: Match | null = null;
  let cameraTick = -1;
  let cameraPrevX = 0, cameraPrevZ = 0, cameraX = 0, cameraZ = 0;
  // updateCamera consumes these synchronously and retains only its own derived state.
  const cameraFollow = { x: 0, z: 0 };
  const cameraBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  const cameraStatus = {
    arena: undefined as "open" | undefined,
    enabled: false, reducedMotion: false, followReset: false,
    follow: null as typeof cameraFollow | null,
    bounds: cameraBounds,
  };
  const realmTimeout = createRealmTimeout();

  function frame(timing: LoopTiming): void {
    const started = view!.performance.now();
    const m = match;
    if (lastFrameAt > 0) intervals.push(timing.now - lastFrameAt);
    lastFrameAt = timing.now;
    frames += 1;
    if (!m) {
      renderer.render(timing.dt);
      return;
    }
    if (pendingAudio === m.sound) return;
    const w = m.runner.world;
    if (assetsReady && bossJob && !bossJob.urgent && (w.phase === "lull" || w.waves.index >= w.waves.total || w.phase === "warning")) {
      void bossJob.promote();
    }
    realmTimeout.update(w, timing.now, command => m.trialLearning ? m.trialLearning.timeout(command) : m.runner.send(command), m.runner.hasTrialResult);
    const events = m.runner.drain();
    observe(m, events);
    m.learning.onEvents(events, w);
    m.trialLearning?.onEvents(events);
    m.meter.onEvents(events);
    if (!m.paceSent) m.wave1.onEvents(events);
    follow(m, events, timing.now);
    realmView?.frame();
    quyetHost!.style.visibility = w.talismans?.realm ? "hidden" : "";
    openReview(m, timing.now);
    const survival = matchMode(w.header) === "survival";
    const cameraReset = cameraMatch !== m;
    const local = m.runner.local;
    const x = uToM(local.x), z = uToM(local.z);
    // Match PlayerView's tick interpolation before any DOM projection this frame.
    if (cameraReset || w.tick - cameraTick > 1) {
      cameraPrevX = cameraX = x;
      cameraPrevZ = cameraZ = z;
    } else if (w.tick !== cameraTick) {
      cameraPrevX = cameraX; cameraPrevZ = cameraZ;
      cameraX = x; cameraZ = z;
    }
    cameraMatch = m;
    cameraTick = w.tick;
    const alpha = Math.max(0, Math.min(1, timing.alpha));
    const field = w.stage.field;
    cameraStatus.arena = w.header.arena === "open" ? "open" : undefined;
    cameraStatus.enabled = (!survival || cameraStatus.arena === "open") && !pausedNow(timing.now) && !m.shopMode.isOpen && !m.runner.finished;
    cameraStatus.reducedMotion = reduced();
    if (survival) {
      cameraFollow.x = cameraPrevX + (cameraX - cameraPrevX) * alpha;
      cameraFollow.z = cameraPrevZ + (cameraZ - cameraPrevZ) * alpha;
    }
    cameraStatus.follow = survival ? cameraFollow : null;
    cameraStatus.followReset = cameraReset;
    cameraBounds.minX = field.minXMm / 1000;
    cameraBounds.maxX = field.maxXMm / 1000;
    cameraBounds.minZ = field.minZMm / 1000;
    cameraBounds.maxZ = field.maxZMm / 1000;
    renderer.updateCamera(timing.dt, cameraStatus);
    const live = match === m;
    const presenters = m.outcome === null ? m.presenters : m.ui;
    const playOut = m.outcome !== null && m.scene.fx.playingOut;
    for (const presenter of presenters) presenter.onEvents(events, w);
    info.dt = timing.dt;
    info.worldDt = timing.worldDt;
    info.alpha = timing.alpha;
    info.now = timing.now;
    info.local = m.runner.local;
    // A win under an ice rain: its blast plays to its end behind the results instead of freezing on screen.
    if (playOut) m.scene.fx.playOut(w, frameInfo, events);
    for (const presenter of presenters) presenter.frame(w, frameInfo);
    // A live render would upload every newly visible map synchronously, racing
    // the warm queue. Keep the last canvas while the loading UI animates.
    if (assetsReady) renderer.render(timing.dt);
    if (!live) return;
    afterFrame(m, timing);
    cpu.push(view!.performance.now() - started);
  }

  function afterFrame(m: Match, timing: LoopTiming): void {
    const now = view!.performance.now();
    for (const at of pendingKeys) keyLatency.push(now - at);
    for (const at of pendingCasts) castLatency.push(now - at);
    pendingKeys.length = 0;
    pendingCasts.length = 0;
    const paused = pausedNow(timing.now);
    if (!paused && timing.worldDt < timing.dt * speed * 0.99) m.tally.slowFrames += 1;
    loop.setPaused(paused);
    const left = countdownUntil - timing.now;
    countdownNode.hidden = left <= 0;
    if (left > 0) countdownNode.textContent = String(Math.ceil(left / 1000));
    // Words stay hidden while the game stands still in a live phase (no reading ahead in the pause), and once the match is over.
    quyetHost!.classList.toggle("is-hushed", m.runner.finished || (liveNow() && (quick.blocking || menu.isOpen || paceOpen || veilMode === "focus" || left > 0)));
    if (veilMode === "soft") veil.hidden = activePanel() !== null;
    // canon §20.1: after 10 s of play, only a suggestion.
    if (!paused && liveNow()) {
      playMs += timing.dt * 1000;
      restReminder.add(timing.dt * 1000);
    }
    if (restReminder.take(m.runner.world.phase)) {
      const minutes = Math.floor(restReminder.playedMs / restEveryMs) * 30;
      m.hud.notify(`You have played for ${minutes} minutes. Rest your eyes and hands for a moment.`, "soft");
    }
    if (qualityHint === "" && quality !== "low" && playMs >= DEFAULT_TIER.suggestAfterMs && overBudget(quality, intervals, cpu)) {
      const lower = quality === "medium" ? "low" : "medium";
      qualityHint = lower;
      m.hud.notify("Game running slowly: lower Graphics quality in Settings", "soft");
    }
  }

  const loop = createLoop({
    step: () => { if (assetsReady) match?.runner.tick(); },
    frame,
    worldDt: (dt, now) => match?.outcome != null ? dt : match ? (realmWorldDt(match.runner, dt) ?? match.scene.worldDt(dt, now)) : dt,
    speed: () => speed,
  });

  // ── Boot: deck source, speed, the first match ──
  view.focus();
  loop.setPaused(true);
  loop.start();
  void Promise.all([
    loadDeckSource(VOCAB_LEVEL),
    options.skillMode === "talisman" ? loadTrialSources([Math.max(1, VOCAB_LEVEL - 1), VOCAB_LEVEL, VOCAB_LEVEL + 1]) : Promise.resolve(null),
    options.skillMode === "talisman" ? import("../ui/realm-of-insight").then(async module => ({
      assets: await module.loadRealmAssets(), create: module.createRealmOfInsight,
    })) : Promise.resolve(null),
    dev || options.debug === true ? import("./debug").then(module => { debugTools = module; }) : Promise.resolve(),
    sceneCode,
    panelsCode,
    resultsCode,
    runCardsCode,
  ]).then(([loadedSource, loadedTrialSources, realmModule, , sceneModule, panelsModule, resultsModule, runCardsModule]) => {
    if (disposed) return;
    source = loadedSource;
    createGreyBoxView = sceneModule.createGreyBoxView;
    matchPanels = panelsModule;
    createResultsFn = resultsModule.createResults;
    createRunCardsFn = runCardsModule.createRunCards;
    trialSources = loadedTrialSources;
    if (realmModule) realmView = realmModule.create(overlay, {
      assets: realmModule.assets, now: () => view.performance.now(), reduced, submit: record => submitTrial(record), voiceFromEvents: true,
      sound: {
        playTrialKey: () => match?.sound.playTrialKey(),
        playTrialError: () => match?.sound.playTrialError(),
        playTrialTick: () => match?.sound.playTrialTick(),
        playTrialBackspace: () => match?.sound.playTrialBackspace(),
        playTrialSubmit: () => match?.sound.playTrialSubmit(),
        playScribeVoice: () => match?.sound.playScribeVoice(),
      },
    });
    gloss = (wordId) => loadedSource.gloss.get(wordId) ?? null;
    boot.remove();
    if (loadedSource.fallback) overlay.dataset.deck = "fallback";
    const first = startingProfile(search, loadSkill(AUDIENCE, preset));
    const begin = (choice: PaceCardChoice): void => {
      newMatch(choice);
      if (!doc.hasFocus()) {
        veilMode = "soft";
        veilText.textContent = "Click or press any key to start";
        veil.classList.add("is-soft");
        veil.hidden = false;
      }
    };
    if (first !== null) {
      begin({ profile: first, unknown: false });
      return;
    }
    paceOpen = true;
    void showPaceCard(overlay, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then((choice) => {
      paceOpen = false;
      if (!disposed) begin(choice);
    });
  }).catch(error => {
    if (disposed) return;
    console.error("immortality-cultivation: trial sources did not load", error);
    boot.textContent = "Trial words could not load. Reload to try again.";
  });

  const trial = (): AppTrial | null => {
    const m = match;
    const realm = m?.runner.world.talismans?.realm;
    if (!m || !realm || !trialSources || !realm.waitingSeats.includes(SEAT) || m.runner.hasTrialResult(SEAT)) return null;
    return { seat: SEAT, uid: realm.uid, sheet: buildTrial(realm, m.runner.header.deck, trialSources.vocab, trialSources.passages) };
  };
  const submitTrial = (record: TrialRecord): boolean => match?.trialLearning?.submit(record) ?? false;

  // ── window.__ic (dev builds, or ?debug=1) ──
  const handle: IcHandle = {
    textureAudit: () => debugTools?.textureAudit(renderer.scene, renderer) ?? null,
    debugFxPoolCounts: () => match ? { ...match.scene.fx.debugPoolCounts(), ...match.scene.actors.debugPoolCounts(), ...match.scene.player.debugPoolCounts() } : {},
    get ready() {
      return match !== null && assetsReady;
    },
    state: () => {
      const m = match;
      const now = view.performance.now();
      const base = { ready: m !== null && assetsReady, paceCard: paceOpen, quality, gpu: renderer.info().gpu, qualityHint, deck: source === null ? "loading" : source.fallback ? "fallback" : "vocabulary" };
      if (!m) return base;
      const w = m.runner.world;
      const local = m.runner.local;
      return {
        ...base,
        seed: m.runner.header.seed,
        preset: w.preset,
        profile: m.profile,
        unknown: m.unknown,
        kPm: w.seats[SEAT]?.kPm ?? 0,
        phase: w.phase,
        wave: w.waves.index,
        waves: w.waves.total,
        endedThrough: w.waves.endedThrough,
        tick: w.tick,
        phaseEndsAt: w.phaseEndsAt,
        heart: w.formation.heart,
        heartMax: w.formation.heartMax,
        linhSa: w.economy.wallets[SEAT]?.linhSa ?? 0,
        live: w.beasts.live,
        kills: w.stats.kills,
        words: w.stats.words,
        keys: w.stats.keys,
        grades: [...w.stats.grades],
        casts: { held: w.stats.castsHeld, resolved: w.stats.castsResolved, fizzled: w.stats.castsFizzled, duplicates: w.casts.duplicates },
        banQuyetLive: isBanQuyetLive(w, SEAT),
        locked: w.words.seats[SEAT]?.locked ?? -1,
        player: { x: uToM(local.x), z: uToM(local.z), hp: local.hp, hpMax: local.hpMax, down: local.down },
        deckSize: m.runner.header.deck.length,
        newWordAllowance: m.runner.header.newWordAllowance,
        paused: pausedNow(now),
        loopPaused: loop.paused,
        steps: loop.steps,
        menu: menu.isOpen,
        veil: veilMode,
        countdown: countdownUntil > now,
        panel: quick.panel ?? (menu.isOpen ? "menu" : m.review.isOpen ? "review" : m.results.isOpen ? "results" : m.shopMode.isOpen ? "shop" : null),
        shop: m.shopMode.isOpen,
        imeBanner: ime.shown,
        outcome: m.outcome,
        finished: m.runner.finished,
        lastFinish,
        keysToSim,
        router: { ...router.stats },
        commands: m.runner.log.length,
        learning: { sent: m.learning.queue.sent, blocked: m.learning.queue.blocked, words: m.learning.matchWords().length },
        speed,
        effectPools: { swords: { live: m.scene.fx.swords.live, capacity: m.scene.fx.swords.capacity } },
      };
    },
    send: (command) => {
      const m = match;
      if (!m) return false;
      const before = m.runner.log.length;
      send(command);
      return m.runner.log.length > before;
    },
    action: (name) => router.dispatch(name),
    replayCheck: () => (match ? replayCheck(match.runner) : null),
    replay: () => match?.runner.replay() ?? null,
    trial,
    damageBoss: (amount) => {
      const r = match?.runner;
      return !!r && r.header.devTools === true && r.send({ type: "dev-damage-boss", amount: Math.round(amount) });
    },
    summonBoss: (aheadM = 13.5, boss: BossId = "tuong-lieu") => {
      const r = match?.runner;
      if (!r || r.header.devTools !== true) return false;
      return r.send({ type: "dev-summon-boss", aheadMm: Math.round(aheadM * 1000), boss }) && r.world.waves.bossStarted;
    },
    realmDemo: (kind, tier, talisman) => {
      const r = match?.runner;
      if (!r || r.header.devTools !== true || r.header.mode !== "survival" || r.header.skillMode !== "talisman"
        || !Object.hasOwn(TRIALS, kind)) return null;
      const def = talisman ? TALISMANS[talisman] : Object.values(TALISMANS).find(d => d.tier === tier);
      if (!def || def.tier !== tier) return null;
      const uid = r.world.talismans!.nextUid;
      r.send({ type: "dev-grant-talisman", seat: SEAT, talisman: def.id });
      const held = r.world.talismans!.pouch[SEAT]!.find(p => p.uid === uid);
      if (!held) return null;
      r.send({ type: "dev-next-trial", kind });
      return r.world.words.live[held.wordIndex]!.text || null;
    },
    trialState: () => {
      const current = trial(), realm = match?.runner.world.talismans?.realm;
      return { open: current !== null, kind: current?.sheet.kind ?? null, tier: realm?.tier ?? null,
        sheet: current?.sheet ?? null, typedIndex: realmView?.typedIndex ?? 0 };
    },
    submitTrial,
    hash: () => (match ? { world: hex32(hashWorld(match.runner.world)), local: hex32(hashLocal(match.runner.local)) } : null),
    layout: () => match ? measureUiCoverage(doc, match.runner.world, renderer.project, { survival: matchMode(match.runner.world.header) === "survival", hero: { x: match.scene.player.position.x, z: match.scene.player.position.z } }) : null,
    healthBars: () => {
      if (!match) return null;
      const mesh = renderer.layers.actors.getObjectByName("damaged-beast-health") as InstancedMesh | undefined;
      if (!mesh) return null;
      const health = mesh.geometry.getAttribute("health");
      return { count: mesh.count, visible: mesh.visible, fractions: Array.from({ length: mesh.count }, (_, i) => health.getX(i)) };
    },
    foeBadges: () => {
      const mesh = renderer.layers.actors.getObjectByName("foe-badge-batch") as InstancedMesh | undefined;
      if (!mesh) return null;
      const roles = mesh.geometry.getAttribute("badgeRole");
      return { count: mesh.count, visible: mesh.visible, roles: Array.from({ length: mesh.count }, (_, i) => roles.getX(i)), sizes: [FOE_BADGE_PX.elite, FOE_BADGE_PX.boss] };
    },
    foeSizes: () => (match && debugTools ? debugTools.foeSizes(renderer, match.scene.actors, match.runner.world, match.runner.local) : []),
    frame: () => {
      const m = match;
      if (!m || !debugTools) return null;
      const width = view.innerWidth;
      const height = view.innerHeight;
      const band = height - quyetBand(width, height, settings.textScale);
      const report = debugTools.frameReport(renderer, m.scene.actors, m.runner.world, width, height, band);
      if (m.runner.world.arena !== "open") return report;
      const project = (x: number, z: number): { x: number; y: number } => {
        const out = { x: 0, y: 0, visible: false };
        renderer.project(x, 0, z, out);
        return { x: Math.round(out.x * 10) / 10, y: Math.round(out.y * 10) / 10 };
      };
      const front = OPEN_ARENA.front;
      const points = {
        hero: project(uToM(m.runner.local.x), uToM(m.runner.local.z)),
        formation: project(OPEN_ARENA.hero.xMm / 1000, OPEN_ARENA.hero.zMm / 1000),
        "front-nw": project(front.minXMm / 1000, front.minZMm / 1000),
        "front-ne": project(front.maxXMm / 1000, front.minZMm / 1000),
        "front-sw": project(front.minXMm / 1000, front.maxZMm / 1000),
        "front-se": project(front.maxXMm / 1000, front.maxZMm / 1000),
      };
      const outside = Object.entries(points)
        .filter(([, p]) => p.x < 0 || p.x > width || p.y < 0 || p.y > band)
        .map(([name]) => name);
      return { ...report, points, outside };
    },
    words: () => {
      const m = match;
      const bar = m?.banQuyet.view ?? null;
      if (!m || bar === null) return null;
      const boxes = [...quyetHost.querySelectorAll<HTMLElement>(".ic-bq__cell")].map((cell) => {
        const r = cell.getBoundingClientRect();
        return { text: cell.querySelector(".ic-bq__word")?.textContent ?? "", state: cell.dataset.state ?? "", x: r.left, y: r.top, w: r.width, h: r.height };
      });
      return { live: bar.live, slots: bar.slots, extras: bar.extras, items: bar.items, chanNguyen: bar.chanNguyen, boxes };
    },
    openReview(questions) {
      const m = match;
      if (!m || m.review.isOpen || !questions.length) return false;
      m.questions = questions;
      m.review.open(questions);
      return m.review.isOpen;
    },
    notify: (text, kind) => match?.hud.notify(text, kind),
    review: () => (match?.questions ?? []).map((question) => ({ text: question.text, kind: question.kind, answer: question.answer })),
    events: () => {
      const m = match;
      if (!m) return {};
      const telegraphs: Record<string, { n: number; minMs: number; shape: string }> = {};
      for (const [def, row] of Object.entries(m.tally.telegraphs)) telegraphs[def] = { ...row };
      const values = Object.values(telegraphs).map((row) => row.minMs);
      return { tally: { ...m.tally.types }, casts: { ...m.tally.casts }, telegraphs, telegraphMinMs: values.length > 0 ? Math.min(...values) : null, slowFrames: m.tally.slowFrames, sounds: { ...m.sound.mixer.stats, byBus: { ...m.sound.mixer.stats.byBus } } };
    },
    memory: () => {
      const { memory, programs } = renderer.stage.renderer.info;
      return { geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0 };
    },
    perf: () => {
      const r = renderer.info();
      return {
        frames,
        quality,
        gpu: r.gpu,
        drawCalls: r.drawCalls,
        triangles: r.triangles,
        meanMs: intervals.mean(),
        p95Ms: intervals.percentile(0.95),
        maxMs: intervals.max(),
        cpuMeanMs: cpu.mean(),
        cpuP95Ms: cpu.percentile(0.95),
        keys: keyLatency.length,
        keyLatencyMeanMs: keyLatency.mean(),
        keyLatencyMaxMs: keyLatency.max(),
        casts: castLatency.length,
        castLatencyMeanMs: castLatency.mean(),
        castLatencyMaxMs: castLatency.max(),
        castLatencyP95Ms: castLatency.percentile(0.95),
      };
    },
    world: () => world(),
    local: () => match?.runner.local ?? null,
    setSpeed: (value) => {
      if (dev && Number.isFinite(value) && value > 0) speed = Math.min(16, Math.max(0.25, value));
    },
    restart: () => {
      const m = match;
      if (m) newMatch({ profile: m.profile, unknown: m.unknown });
    },
  };
  if (dev || options.debug === true) view.__ic = handle;

  return {
    trial,
    submitTrial,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      loop.stop();
      view.removeEventListener("keydown", onRouterKey, { capture: true });
      router.dispose();
      disposeMatch();
      realmView?.dispose();
      quick.destroy();
      menu.dispose();
      ime.dispose();
      motion.dispose();
      setSpeechNotice(() => undefined);
      view.removeEventListener("resize", applyInsets);
      view.removeEventListener("blur", onBlur);
      doc.removeEventListener("visibilitychange", onVisibility);
      view.removeEventListener("pagehide", onPageHide);
      view.removeEventListener("pointerdown", onPointerDown, { capture: true });
      canvasHost.removeEventListener("mousemove", onMouseMove);
      canvasHost.removeEventListener("mouseleave", onMouseLeave);
      renderer.dispose();
      overlay.replaceChildren();
      quyetHost.replaceChildren();
      if (view.__ic === handle) delete view.__ic;
    },
  };
}

/** Native buttons whose activation keys are otherwise consumed by the play router. */
export function interceptReveal(results: { skipReveal(): void }, event: KeyboardEvent, action: KeyAction | null, letter: string | null): boolean {
  if (event.isComposing || ["Shift", "Control", "Meta", "Alt"].includes(event.key)) return false;
  results.skipReveal();
  return action !== null || letter !== null || event.code === "Tab";
}

export function interceptHud(doc: Document, event: KeyboardEvent, strip: { close(restore: boolean): void }, action: KeyAction | null = null): boolean {
  if (action === "item-1" || action === "item-2" || action === "item-3") {
    const choice = doc.querySelectorAll<HTMLButtonElement>(".ic-slot4-choice:not([hidden]) button")[Number(action.slice(-1)) - 1];
    if (choice) {
      if (!event.repeat) choice.click();
      return true;
    }
  }
  const active = doc.activeElement as HTMLElement | null;
  if (!active) return false;
  if (event.code === "Escape" && active.closest('[data-ui="shop-strip"]:not([hidden])')) {
    strip.close(true);
    return true;
  }
  if (!active.matches(".ic-change-skill, .ic-slot4-choice button, .ic-shop-handle") || active.closest("[hidden]")) return false;
  if (event.code === "Enter" || event.code === "Space") {
    if (!event.repeat) active.click();
    return true;
  }
  const panel = active.closest(".ic-slot4-choice");
  if (!panel || !event.code.startsWith("Arrow")) return false;
  const buttons = Array.from(panel.querySelectorAll("button"));
  const delta = ["ArrowUp", "ArrowLeft"].includes(event.code) ? -1 : 1;
  buttons[(buttons.findIndex(b => b === active) + delta + buttons.length) % buttons.length]?.focus();
  return true;
}
