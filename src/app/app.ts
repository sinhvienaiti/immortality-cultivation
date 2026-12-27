import { SOULS, isSoulAuto } from "../content/data/souls";
import { withRunEvents } from "./run-event-header";
import { runEventInput, runEventHintKind } from "./run-event-input";
import { feelMask } from "../sim/feel";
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
 * URL flags: ?q=low|medium|high|ultra, ?macHigh=0, ?msaa=2, ?seed=, ?preset=, ?wpm=, ?motion=,
 * ?review=0, ?speech=0, ?guard=ward (the dash was removed 23/11), ?tam=kiem-tam|tich-kiem,
 * ?mode=survival (open arena, front spawns), ?arena=fan|open, ?spawn=front|ring,
 * ?mode=survival&skills=talisman (opt-in skill tables), ?four=id,id,id,id (what ô 2–5 hold, never saved),
 * ?path=sword|sigil (this match only), ?speed=N (dev builds only; rules unchanged), ?debug=1 → window.__ic.
 * Owner: step 0 / integration (LANES.md).
 */
import { footerText, summarizeBoss, summarizeWave, type WaveCardPresenter } from "../ui/wave-card";
import { OPEN_ARENA } from "../content/open-arena";
import { Matrix4, Vector3, type InstancedMesh } from "three";
import { createSoundHooks, type SoundHooks } from "../audio/hooks";
import { interfaceSettings } from "./interface-settings";
import { BOSS_ASSETS, CODE_BOSSES, type BossPresentationId } from "../content/boss-assets";
import { DEFAULT_SKILLS, equippedSkills } from "../content/data/skill-registry";
import { matchRulesHash } from "../content/match-rules";
export { matchRulesHash } from "../content/match-rules";
import { passLesson } from "./pass-lesson";
import { BLUESTONE, availableBattle, battleId, passVocabulary } from "../content/data/bluestone";
import { BORROWED_V1, type Threshold } from "../content/data/short-modes";
import { rememberDay } from "./short-records";
import { journeySummary, showPath } from "../ui/path-screen";
import { createPaths } from "./paths";
import { pathSkills } from "../content/data/paths";
import { saveReplay } from "./replay-store";
import type { openGarden } from "./garden";
import { cultivationHost } from "./tribulation";
import { trackEffort } from "./mastery";
import { rememberBook } from "./garden-book";
import { createHunt, huntMatchId, type HuntResult } from "./hunt";
import type { HuntLeg } from "../content/data/hunt";
import { openShortSession, shortLoadout, type ShortSession } from "./short-session";
import { STAGES, nextBattle, activityStage, selectMode, type ModeId } from "../content/data/stage-m0a";
import { TALISMANS, TRIALS } from "../content/data/talismans";
import { AUDIO, DEFAULT_TIER, GAME_ID, NEW_WORDS, PRESETS, QUALITY_IDS, SIM, TT_BUDGETS, matchMode, type KeyAction } from "../content/rules";
import type { BossId,
  BeastRef,
  CultivationPath,
  DeckWord,
  TalismanId, TalismanTier, TrialKind,
  GuardChoice,
  Loadout,
  LocalState,
  MatchMode,
  PointU,
  Preset,
  PrioritySlot,
  Quality,
  Replay,
  ReplayHeader,
  SeatProfile,
  SkillId,
  SkillMode,
  SkillSet,
  SimCommand,
  SimEvent,
  StageDef,
  TamPhapId,
  World,
  WordRecord,
} from "../content/types";
import { createRng } from "../kit/platform/rng";
import { setSpeechNotice, speakEnglish } from "../kit/speech/speech";
import { playerPos } from "../local/index";
import { uToM } from "../sim/fixed";
import { hashLocal, hashWorld, hex32 } from "../sim/hash";
import { paceFor } from "../sim/pace";
import { swallowingGolden, visibleGolden } from "../sim/golden";
import { isBanQuyetLive } from "../sim/words";
import { PRACTICE, practiceLengths, rememberMistakes } from "../typing/practice";
import { buildDeck } from "../typing/deck";
import { liveWordCap } from "../typing/fallback";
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
import { quyetBand, quyetTop, viewInsets } from "../ui/screen-zones";
import { createShopMode, type ShopModePresenter } from "../ui/shop-mode";
import { createShopStrip } from "../ui/shop-strip";
import { createSkillLoadout, newSkillLines } from "../ui/skill-loadout";
import { createSlot4Choice } from "../ui/slot4-choice";
import { resolveTheme, setTheme } from "../ui/theme/tokens";
import { applySkin, BTN_SLICE, el, watchMotion } from "../ui/skin";
import type { RunCardsPanel } from "../ui/run-cards";
import type { Renderer3D } from "../view/renderer";
import { createRenderer } from "../view/renderer";
import type { GreyBoxView } from "../view/stage";
import { bossWarmup } from "../view/boss-warmup";
import { beginSceneWarmup } from "../view/prewarm";
import { backstage } from "../view/backstage";
import type { FrameInfo, Presenter } from "./contracts";
import { percentile, SampleRing } from "./metrics";
import type { FoeSize, FrameReport } from "./debug";
import type { RealmOfInsight } from "../ui/realm-of-insight";
import { createRealmTimeout } from "./realm-timeout";
import { buildTrial, type TrialSheet } from "./trial-build";
import { createTrialLearning, type TrialLearning, type TrialRecord } from "./trial-learning";
import { loadTrialSources, type TrialSources } from "./trial-sources";
import { createInputRouter, type InputRouter, type KeyPanel, type PointerPick } from "./input-router";
import { createLearning, loadDeckSource, wordBookEntries, type MatchWord, type WordBookEntry, type DeckSource, type GlossOf, type LearningSession, type ReviewQuestion } from "./learning";
import { createLoop, type LoopTiming } from "./loop";
import { createMatchRunner, replayCheck, type MatchRunner, type ReplayCheck } from "./match";
import { showPaceCard, type PaceCardChoice } from "./pace-card";
import { watchRewards } from "./progress-screens";
import { progressPanels, type ProgressPanel } from "../ui/progress-panels";
import { openBattle } from "./reward-battle";
import { resumeRewards, saveWarning } from "./reward-journal";
import { collectSkills, summarizeMatch } from "./progress";
import { loadSettings, saveFinishedMatch, saveNewWords } from "./save";
import { FOUR_SKILLS_LIVE, defaultLoadout, loadoutAccepted, markViewed, parseSkillSet, pickSkill, skillSetOf, type LoadoutV1 } from "./skill-loadout";
import { PRESET_IDS, commitProgress, loadKey, loadSkill, openLoadout, saveKey, type KeyStore, type SettingsV1 } from "./storage";
import { profileAt, profileOfSkill, PaceMeter, finishMatch, flashFloorFor, paceUpdateAfterWave1, readPaceMemory, startingProfile } from "./typing-pace";

// ── Match loading (canon §6.4, §17.1, §23.2) ────────────────────────────────

/** Prep can offer this temporary four-slot kit. Only an explicit pick changes the match request. */
export function pathTrial(path: CultivationPath | undefined, loadout: Loadout) {
  if (!path) return undefined;
  const required = path === "sword" ? "attack" : "energy";
  if (equippedSkills(loadout).some(entry => entry.role === required)) return undefined;
  return { required, suggested: path === "sword" ? DEFAULT_SKILLS[0] : DEFAULT_SKILLS[3], four: DEFAULT_SKILLS } as const;
}

/** Everything a match needs from outside the sim. */
export interface MatchRequest {
  readonly souls?: 1;
  readonly carry?: 1;
  readonly path?: CultivationPath;
  readonly devTools?: boolean;
  readonly arena?: "fan" | "open";
  readonly spawn?: "front" | "ring";
  readonly mode?: MatchMode;
  readonly activity?: ReplayHeader["activity"];
  readonly spacedPractice?: boolean;
  readonly mistakes?: Iterable<string>;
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
  /** The page asks for it in every four-slot match (22/12/2026); left out of the header when absent, as for older replays. */
  readonly iceRain?: "lotus";
  readonly habits?: 1;
  readonly shop?: 2;
  readonly stock?: 2;
  readonly evenHits?: 1;
  readonly hitArea?: 1;
  readonly foes?: 2;
  readonly habitOnly?: ReplayHeader["habitOnly"];
  readonly foeOnly?: ReplayHeader["foeOnly"];
}

function habitOptions(request: MatchRequest): Pick<ReplayHeader, "habits" | "habitOnly"> {
  if (request.habits !== 1 || request.mode !== "survival" || request.arena !== "open" ||
      request.skillMode === "talisman" || request.activity || request.path) return {};
  return { habits: 1, ...(request.habitOnly ? { habitOnly: request.habitOnly } : {}) };
}

function foeOptions(request: MatchRequest): Pick<ReplayHeader, "foes" | "foeOnly"> {
  if (request.foes !== 2 || request.mode !== "survival" || request.arena !== "open") return {};
  return { foes: 2, ...(request.foeOnly ? { foeOnly: request.foeOnly } : {}) };
}

/** The lane functions match loading uses; tests and bots pass their own. */
export interface MatchDeps {
  readonly ledger: () => NewWordLedger;
  readonly buildDeck: typeof buildDeck;
  readonly kPm: (profile: SeatProfile) => number;
  readonly rulesHash: typeof matchRulesHash;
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

/** canon §23.2 header, field order fixed (it is hashed by the replay tools). */
export function createReplayHeader(request: MatchRequest, deck: readonly DeckWord[], allowance: number, kPm: number, rulesHash: string): ReplayHeader {
  if (request.arena && request.mode !== "survival") throw new Error("match: arena " + request.arena + " needs survival");
  if (request.skillMode === "talisman" && request.mode !== "survival") throw new Error("match: skillMode talisman needs survival");
  if (request.souls && (request.mode !== "survival" || request.stage.battle || request.path || request.activity || request.foes ||
      request.foeOnly || request.skillMode === "talisman" || !request.loadout.skills || !Number.isSafeInteger(request.profile.e) ||
      (request.loadout.auto !== undefined && !isSoulAuto(request.loadout.auto)))) throw new Error("match: incompatible souls");
  const profile = { e: request.profile.e, a: request.profile.a, cv: request.profile.cv };
  return {
    v: 1,
    gameId: GAME_ID,
    rulesHash,
    seed: request.seed >>> 0,
    ...(request.activity ? { activity: request.activity } : {}),
    stageId: request.stage.id,
    preset: request.preset,
    pacing: request.pacing,
    seats: [request.flashEX1000 === undefined ? { seat: 0, profile, kPm } : { seat: 0, profile, kPm, flashEX1000: request.flashEX1000 }],
    deck: deck.map((word) => ({ wordId: word.wordId, text: word.text, group: word.group, mastery: word.mastery, recalls: word.recalls, assumed: word.assumed })),
    newWordAllowance: allowance,
    loadout: {
      ...(request.souls ? { auto: request.loadout.auto ?? SOULS.auto } : {}),
      guard: request.loadout.guard,
      tamPhap: request.loadout.tamPhap,
      ...(request.loadout.slot4 !== undefined ? { slot4: request.loadout.slot4 } : {}),
      ...(request.loadout.skills !== undefined ? { skills: request.loadout.skills } : {}),
    },
    ...(request.mode === "survival" ? { mode: request.mode } : {}),
    ...(request.skillMode === "talisman" ? { skillMode: request.skillMode } : {}),
    ...(request.arena ? { arena: request.arena } : {}),
    ...(request.arena === "open" && request.spawn ? { spawn: request.spawn } : {}),
    ...(request.souls ? { souls: request.souls } : {}),
    ...(request.carry === 1 && !request.souls ? { carry: 1 } : {}),
    ...(request.devTools === true ? { devTools: true } : {}),
    ...(request.path ? { path: request.path } : {}),
    ...foeOptions(request),
    ...habitOptions(request),
    ...(request.shop === 2 ? { shop: 2 as const, ...(request.stock === 2 ? { stock: 2 as const } : {}) } : {}),
    ...(request.evenHits === 1 ? { evenHits: 1 as const } : {}),
    ...(request.hitArea === 1 ? { hitArea: 1 as const } : {}),
    ...(request.iceRain !== undefined ? { iceRain: request.iceRain } : {}),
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
  const allowance = request.activity ? 0 : newWordAllowance(ledger.remaining(request.nowMs), request.dueCount);
  const rng = createRng((request.seed ^ DECK_SEED_SALT) >>> 0);
  // Ordinary Survival has no short-mode activity in its replay.
  const practice = !request.souls && !request.stage.battle && request.spacedPractice !== false && request.mode === "survival" && !request.activity
    && !request.path && request.skillMode !== "talisman" && request.loadout.skills !== undefined;
  const retry = new Set(practice ? request.mistakes : undefined);
  if (practice) for (const record of request.records) if (record.retry) retry.add(record.wordId);
  const deck = practice
    ? deps.buildDeck(request.records, request.level, Math.min(allowance, PRACTICE.perMatch), rng.words, {
        practice: { lengths: practiceLengths(request.loadout, request.profile.e, request.preset), retry },
      })
    : deps.buildDeck(request.stage.battle ? passVocabulary(request.records) : request.records, request.level, allowance, rng.words);
  const spacedPractice = practice
    ? deck.flatMap((word, index) => word.group !== "new" && retry.has(word.wordId) ? [index] : [])
    : undefined;
  const header = createReplayHeader(request, deck, allowance, deps.kPm(request.profile), deps.rulesHash(request.stage, {
    ...(request.path ? { path: request.path } : {}),
    ...(request.souls ? { souls: request.souls } : {}),
    ...(spacedPractice ? { spacedPractice } : {}),
    ...(request.activity ? { activity: request.activity, spawn: request.spawn, loadout: request.loadout } : {}),
    mode: request.mode, skillMode: request.skillMode,
    ...(request.arena ? { arena: request.arena } : {}),
    ...(request.loadout.skills !== undefined ? { fourSkills: true } : {}),
    ...foeOptions(request),
    ...habitOptions(request),
    ...(request.shop === 2 ? { shop: 2 as const, ...(request.stock === 2 ? { stock: 2 as const } : {}) } : {}),
    ...(request.evenHits === 1 ? { evenHits: 1 as const } : {}),
    ...(request.hitArea === 1 ? { hitArea: 1 as const } : {}),
    ...(request.iceRain !== undefined ? { iceRain: request.iceRain } : {}),
  }));
  return { header: spacedPractice ? { ...header, spacedPractice } : header, ledger };
}

// ── Options (URL flags) and the default tier ────────────────────────────────

export function createPageSession() {
  return { mistakes: new Map<string, number>(), streak: createDefeatStreak(), restReminder: createRestReminder() };
}

export interface AppOptions {
  readonly shop?: 2;
  readonly stock?: 2;
  readonly souls?: 1;
  readonly auto?: Loadout["auto"];
  readonly page?: ReturnType<typeof createPageSession>;
  readonly onRetry?: () => void;
  readonly onHome?: () => void;
  readonly pace?: PaceCardChoice;
  readonly onPace?: (choice: PaceCardChoice) => void;
  readonly carry?: 1;
  readonly path?: CultivationPath;
  readonly events?: true;
  readonly feel?: number;
  readonly habits?: 1;
  readonly foes?: 2;
  readonly pauseArt?: boolean;
  readonly btnArt?: boolean;
  /** xm93 art on the prep slot-4 panel: on by default (xa136); ?slot4Art=0 shows the old CSS panel. */
  readonly slot4Art?: boolean;
  /** Survival defaults to the open field; ?arena=fan|open overrides it. */
  readonly arena?: "fan" | "open";
  /** Open survival defaults to front; ?spawn=ring restores perimeter spawns. */
  readonly spawn?: "front" | "ring";
  /** ?mode=survival: opt in; absent keeps legacy heart mode. */
  readonly mode?: ModeId;
  /** ?spacedPractice=0 preserves the pre-practice deck and deals. */
  readonly spacedPractice?: boolean;
  readonly battle?: number;
  readonly practiceKing?: HuntLeg;
  readonly threshold?: Threshold;
  /** ?mode=survival&skills=talisman: opt in; absent keeps legacy slots. */
  readonly skillMode?: SkillMode;
  /** ?q=: the tier; else the settings' one; else by GPU (canon §20.1). */
  readonly quality?: Quality;
  readonly macHigh?: boolean;
  readonly msaa?: 2;
  readonly seed?: number;
  readonly preset?: Preset;
  /** ?review=0: no Thẻ Ôn in the breaks (canon §17: optional). */
  readonly review?: boolean;
  /** ?speech=0: no pronunciation (browser TTS of the word in learning panels). */
  readonly speech?: boolean;
  readonly guard?: GuardChoice;
  readonly tamPhap?: TamPhapId;
  /** ?four=id,id,id,id: what ô 2–5 hold, without touching the saved choice (skill-loadout.ts FOUR_SKILLS_LIVE). */
  readonly four?: SkillSet;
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
  const path = pick("path", ["sword", "sigil"] as const);
  const four = parseSkillSet(params.get("four"));
  const activity = selectMode(params.get("mode"), dev);
  if (activity.rules === "study") return { mode: activity.id, speech: params.get("speech") !== "0" };
  const fixed = activity.goal || activity.hunt || activity.paths;
  const chapter = activity.id === BLUESTONE;
  const mode = activity.id === "heart" ? undefined : activity.id;
  const arena = fixed || chapter ? "open" : activity.arena ? pick("arena", ["fan", "open"] as const) ?? activity.arena : undefined;
  return {
    ...(chapter ? { path: "sword" as const, battle: pick("battle", ["1","2","3","4","5","6"] as const) ? number("battle") : undefined } :
      path && !(mode && params.get("skills") === "talisman") ? { path } : {}),
    ...(dev && mode === "survival" && params.get("skills") !== "talisman" && params.get("events") === "1" ? { events: true as const } : {}),
    ...(dev && mode === "survival" && params.get("souls") === "1" && !path && params.get("foes") !== "2" &&
      params.get("skills") !== "talisman" ? { souls: 1 as const, auto: pick("auto", SOULS.autos) } : {}),
    ...(dev && params.get("carry") === "1" ? { carry: 1 as const } : {}),
    ...(params.get("shop") === "2" ? { shop: 2 as const, ...(params.get("stock") === "2" ? { stock: 2 as const } : {}) } : {}),
    ...(dev && params.get("feel") === "2" ? { feel: feelMask(params.get("off")) } : {}),
    quality: pick("q", QUALITY_IDS),
    ...(params.get("macHigh") === "0" ? { macHigh: false } : {}),
    ...(params.get("msaa") === "2" ? { msaa: 2 as const } : {}),
    mode,
    ...(activity.id === "survival" && params.get("spacedPractice") === "0" ? { spacedPractice: false } : {}),
    ...(mode === "daily-trial" ? { threshold: params.get("threshold") === "75" ? 75 : 80 } : {}),
    ...(arena ? { arena } : {}),
    ...(dev && activity.id === "survival" && !path && arena === "open" && params.get("skills") !== "talisman" && params.get("habits") === "1" ? { habits: 1 as const } : {}),
    ...(activity.id === "survival" && arena === "open" && params.get("foes") === "2" ? { foes: 2 as const } : {}),
    ...(arena === "open" ? { spawn: fixed || chapter ? "front" : pick("spawn", ["front", "ring"] as const) ?? activity.spawn } : {}),
    skillMode: !chapter && !fixed && activity.rules === "survival" && params.get("skills") === "talisman" ? "talisman" : undefined,
    seed: mode === "daily-trial" || seed === undefined || seed < 0 ? undefined : Math.floor(seed) >>> 0,
    preset: pick("preset", PRESET_IDS),
    review: !fixed && params.get("review") !== "0",
    speech: params.get("speech") !== "0",
    guard: pick("guard", GUARDS),
    tamPhap: pick("tam", TAM_PHAPS),
    ...(mode === "king-hunt" && ["1", "2"].includes(params.get("practice") ?? "")
      ? { practiceKing: params.get("practice") === "1" ? 0 : 1 } : {}),
    ...(mode === "king-hunt" || mode === "daily-trial" || (mode === "twin-tide" && params.get("borrow") === "1")
      ? { four: BORROWED_V1 } : four !== undefined && params.get("skills") !== "talisman" ? { four } : {}),
    speed: dev && speed !== undefined && speed > 0 ? Math.min(16, Math.max(0.25, speed)) : undefined,
    debug: params.get("debug") === "1",
    ...(params.get("pauseArt") === "1" ? { pauseArt: true } : {}),
    ...(params.get("btnArt") === "1" ? { btnArt: true } : {}),
    slot4Art: params.get("slot4Art") !== "0",
    ...(params.get("debug") === "1" && liveCap !== undefined && Number.isInteger(liveCap) && liveCap >= 1 && liveCap <= 2000 ? { liveCap } : {}),
    boss: chapter || activity.hunt || activity.paths ? undefined : pick("boss", [...Object.keys(BOSS_ASSETS), ...CODE_BOSSES] as BossPresentationId[]),
  };
}

/** canon §20.1 first-run tier: High on a discrete GPU, High on a strong Apple chip, Medium on the rest, Low otherwise (software renderers included). */
export function tierForGpu(gpu: string, macHigh = true): Quality {
  const name = gpu.toLowerCase();
  if (name.includes("apple")) {
    const chip = macHigh && /apple m(\d+)(?: (pro|max|ultra))?/i.exec(gpu);
    return chip && (Number(chip[1]) >= 2 || chip[2]) ? "high" : DEFAULT_TIER.apple;
  }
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
export function overBudget(quality: Quality, intervalsMs: TimingSamples, cpuMs: TimingSamples, loweredMs = 0): boolean {
  if (quality === "ultra" && loweredMs < DEFAULT_TIER.suggestAfterMs) return false;
  if (intervalsMs.length < 60) return false;
  const p95 = timingPercentile(intervalsMs, 0.95);
  const median = timingPercentile(intervalsMs, 0.5);
  return timingPercentile(cpuMs, 0.95) > TT_BUDGETS[quality].cpuP95Us / 1000 || p95 > 1.5 * median;
}

export function lowerTier(quality: Quality): Quality {
  return quality === "ultra" ? "high" : quality === "high" ? "medium" : "low";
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
  readonly runaway?: Promise<ReturnType<typeof import("./runaway-dev").startRunaway> | undefined>;
  readonly cultivation?: ReturnType<typeof cultivationHost>;
  readonly paths?: ReturnType<typeof createPaths>;
  readonly garden?: ReturnType<typeof openGarden>;
  readonly hunt?: ReturnType<typeof createHunt>;
  readonly huntResult?: HuntResult & { lastHit?: string; unfinished?: string };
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

/**
 * What the skill views add to the scene's effects (skills3-ingame B6), read here only when present:
 * `frameCamera` may move the camera right after `updateCamera` (which sets it afresh each frame);
 * `releaseUnused` drops the views of skills the player tried in prep and took out again; false: not all of them yet.
 */
interface SkillFxHooks {
  frameCamera?: GreyBoxView["fx"]["frameCamera"];
  releaseUnused?(world: World): boolean;
}
const skillHooks = (scene: GreyBoxView): SkillFxHooks => scene.fx as GreyBoxView["fx"] & SkillFxHooks;

/** One match and everything that reads it; rebuilt on "chơi lại". */
interface Match {
  readonly lesson?: ReturnType<typeof passLesson>;
  readonly effort: ReturnType<typeof trackEffort>;
  readonly usedSkills: Set<string>;
  readonly matchId: string;
  readonly battle: ReturnType<typeof openBattle>;
  readonly waveCard: WaveCardPresenter;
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
  /** The four-slot picker; null in matches without `skills` (they keep slot4Choice). */
  readonly skillLoadout: ReturnType<typeof createSkillLoadout> | null;
  readonly slot4Choice: ReturnType<typeof createSlot4Choice> | null;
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

/** Preview due entries without changing the learning session or its records. */
export function demoBookEntries(devTools: boolean | undefined, words: readonly MatchWord[], gloss: GlossOf, due: number): WordBookEntry[] | null {
  if (devTools !== true || !Number.isInteger(due) || due < 0) return null;
  let remaining = due;
  const preview = words.map(word => {
    if (!remaining || word.isNew || word.errors !== 0 || word.sloppy) return word;
    remaining--;
    return { ...word, wasDue: true };
  });
  return remaining ? null : wordBookEntries(preview, gloss);
}

/** `window.__ic` (M0A_PLAN §6.9; Lane 7's scenarios). Scenario controls include send, action, setSpeed, restart, openReview and notify. */
export interface IcHandle {
  resultsBookDemo?(due: number): boolean;
  textureAudit(): ReturnType<typeof import("./debug").textureAudit> | null;
  debugFxPoolCounts(): Record<string, { live: number; capacity: number; kind: string }>;
  waveCardDemo(which: number | "boss" | null): boolean;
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
  if (import.meta.env.DEV && !given && new URLSearchParams(search).get("mode") === "runaway-words") {
    let closed = false;
    const runaway = import("./runaway-dev").then(m => closed ? undefined : m.startRunaway(doc,options.seed ?? randomSeed()));
    return { runaway, trial: () => null, submitTrial: () => false,
      dispose() { closed = true; void runaway.then(r => r?.dispose()); } };
  }
  const selected = selectMode(options.mode, dev);
  if (selected.rules === "study") {
    const profile = options.pace?.profile ?? startingProfile(search, loadSkill(AUDIENCE, loadSettings().preset ?? "balanced"));
    const garden = import("./garden").then(m => m.openGarden(profile?.e ?? 25, VOCAB_LEVEL));
    return { garden, trial: () => null, submitTrial: () => false, dispose: () => { void garden.then(g => g.dispose(), () => {}); } };
  }
  const activity = selected;
  const fixed = activity.goal || activity.hunt || activity.paths;
  const chapter = activity.id === BLUESTONE;
  // Bluestone is dev-only but its six battles still need normal progression.
  const sampleMode = activity.hidden && !chapter;
  const arena = fixed || chapter ? activity.arena : options.arena ?? activity.arena;
  const daily = activity.id === "daily-trial";
  const borrowed = daily || !!activity.hunt;
  let session: ShortSession | undefined;
  let huntResult: App["huntResult"];
  let lastHit: string | undefined;
  let stage = chapter ? STAGES[battleId(availableBattle(loadKey("save").value.unlocks, options.battle))]! : activity.stage;
  const { streak, mistakes, restReminder } = options.page ?? createPageSession();
  // Fetch selected code alongside renderer setup and words, before the existing battle warmup.
  const sceneCode = import("../view/stage");
  const panelsCode = import("../ui/match-panels");
  const resultsCode = import("../ui/results");
  const runCardsCode = import("../ui/run-cards");
  let bossJob: ReturnType<typeof bossWarmup> | undefined;
  let bossId: BossId | undefined;
  let playableAt = Infinity;
  let waitingForBoss = false;
  let settings: SettingsV1 = loadSettings();
  let preset = resolvePreset(settings.preset, options.preset);
  let speed = options.speed ?? 1;
  const trackJourney = speed === 1 && !((dev || import.meta.env.MODE === "xa212") && options.debug);
  const hunt = activity.hunt ? createHunt(trackJourney ? undefined : null) : undefined;
  let pathScreen: ReturnType<typeof showPath> | undefined;
  let pagePace = options.pace;
  function rememberPace(choice: PaceCardChoice) {
    pagePace = choice;
    options.onPace?.(choice);
    return choice;
  }
  const paths = activity.paths ? createPaths({ dryRun: !trackJourney, onChoose: startRoom }) : undefined;
  function startRoom() {
    pathScreen?.dispose();
    pathScreen = undefined;
    const profile = startingProfile(search, loadSkill(AUDIENCE, preset));
    const last = readPaceMemory().lastPick;
    if (pagePace) newMatch(pagePace);
    else if (profile) newMatch({ profile, unknown: false });
    else if (last) newMatch(rememberPace({ profile: profileAt(last), unknown: false }));
    else toPaceCard();
  }
  let leaving = false;
  function goHome() {
    if (!options.onHome) return toPaceCard();
    if (!paths) return options.onHome();
    if (leaving) return;
    leaving = true;
    const timer = view!.setTimeout(leave, 1000);
    function leave() {
      if (disposed || !leaving) return;
      leaving = false;
      view!.clearTimeout(timer);
      options.onHome?.();
    }
    void paths.flushed().then(leave, leave);
  }
  function openPath() {
    if (!paths || disposed) return;
    loop.setPaused(true);
    disposeMatch();
    veil.hidden = true;
    veilMode = "none";
    pathScreen = showPath(overlay!, paths, goHome, startRoom, options.onRetry ?? goHome, trialSources?.passages);
  }
  if (paths?.resumable) preset = paths.checkpoint!.preset;
  let practice = options.practiceKing;
  if (hunt && practice !== undefined) preset = "relax";

  // ── Skin, renderer, persistent DOM ──
  const selectedSkin = () => resolveTheme(settings.skin, loadKey("save").value.path);
  applySkin(doc, settings.textScale, selectedSkin());
  installStyle(doc);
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
  const renderer: Renderer3D = createRenderer(canvasHost, asked ?? "low", options.msaa);
  let quality: Quality = asked ?? tierForGpu(renderer.info().gpu, options.macHigh);
  if (quality !== renderer.quality) renderer.setQuality(quality);
  const applyInsets = (): void => renderer.setViewInsets(viewInsets(view.innerWidth, view.innerHeight, settings.textScale));
  applyInsets();
  view.addEventListener("resize", applyInsets);

  const boot = el(doc, "div", "ic-panel ic-boot", "Loading words…");
  let loadStage = "Loading words", loadStart = view.performance.now();
  const progress = (stage: string): void => { loadStage = stage; };
  const updateBoot = (): void => {
    if (!boot.isConnected || boot.dataset.failed) return;
    const text = loadStage + " · " + ((view.performance.now() - loadStart) / 1000).toFixed(1) + " s";
    if (boot.textContent !== text) boot.textContent = text;
  };
  function failedLoad(error: unknown) {
    if (disposed) return;
    console.warn("Game load failed", error);
    loop.setPaused(true);
    disposeMatch();
    boot.dataset.failed = "true";
    boot.style.pointerEvents = "auto";
    const retry = el(doc, "button", "ic-btn", "Try again");
    const back = el(doc, "button", "ic-btn", "Esc · Back");
    // A failed dynamic import remains cached for the lifetime of this document.
    retry.onclick = () => view!.location.reload();
    back.onclick = goHome;
    boot.replaceChildren(el(doc, "p", "", "Could not load this mode."), retry, back);
    overlay!.append(boot);
    retry.focus();
  }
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
  const spacedPractice = activity.id === "survival" && options.spacedPractice !== false;
  let refresh = 0;
  const cultivation = cultivationHost(() => ({ source, recent: match?.learning.matchWords() ?? [], wpm: match?.profile.e ?? 25 }));
  let trialSources: TrialSources | null = null;
  let realmView: RealmOfInsight | null = null;
  let matchPanels: typeof import("../ui/match-panels") | null = null;
  let resultsApi: typeof import("../ui/results") | null = null;
  let createRunCardsFn: typeof import("../ui/run-cards").createRunCards | null = null;
  let createGreyBoxView: typeof import("../view/stage").createGreyBoxView | null = null;
  let debugTools: typeof import("./debug") | null = null;
  let gloss: GlossOf = () => null;
  let match: Match | null = null;
  let pendingWarning = false;
  const shared = interfaceSettings(doc, () => settings, motion, () => match?.sound);
  const { uiAudio } = shared;
  const soundTails = new Map<SoundHooks, number>();
  const panels = progressPanels(doc, () => uiAudio.onSound("ui-skill-ready"));
  let pinned: import("./goals").GoalPlan | undefined;
  let gifts: ReturnType<typeof watchRewards> | undefined;
  let lastTyping = -Infinity;
  function showProgress(page: ProgressPanel) {
    const root = doc.querySelector<HTMLElement>(".ic-results:not([hidden])");
    if (!root) return;
    const focus = doc.activeElement as HTMLElement;
    void panels.show(page, root, () => {
      (root.contains(focus) ? focus : root.querySelector("button"))?.focus({ preventScroll: true });
    }, pinned);
  }
  function leaveResults(next: () => void) {
    if (panels.busy) return;
    if (!gifts) return next();
    const root = doc.querySelector<HTMLElement>(".ic-results:not([hidden])");
    if (!root) return next();
    const pending = gifts;
    gifts = undefined;
    void panels.show("rewards", root, next, undefined, pending);
  }
  let bookDemoDue = 0;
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
  let ultraLoweredMs: number | null = null;
  const restEveryMs = 30 * 60_000;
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
  /** The player's four slots: the saved ones, or a copy of `?four=` that lives as long as the page. */
  let picks: LoadoutV1 | null = null;
  /** A loadout changed in prep: its scene is warmed once, when the picker closes or prep ends. */
  let loadoutDirty = false;
  /** A skill taken out in prep was still on screen when the scene was warmed: its view goes as soon as it can. */
  let releasePending = false;
  /** "New skill: …" waits for the loading screen to go. */
  let newSkillNotice = "";

  const world = (): World | null => match?.runner.world ?? null;
  const finished = (): boolean => match === null || match.runner.finished;
  const liveNow = (): boolean => {
    const w = world();
    return w !== null && !finished() && !w.talismans?.realm && LIVE_PHASES.has(w.phase);
  };

  const prepareBattle = (runner: Match["runner"], warm: () => Promise<void>): void => {
    assetsReady = false;
    overlay.append(boot);
    updateBoot();
    void warm().catch((error: unknown) => console.warn("Battle prewarm failed", error)).then(() => {
      if (match?.runner !== runner || disposed) return;
      // Present the full scene before exposing the interactive frame.
      renderer.render(0);
      assetsReady = true;
      if (runner.header.activity && runner.world.phase === "prep") runner.send({ type: "start" });
      boot.remove();
    }).catch(error => { if (match?.runner === runner) failedLoad(error); });
  };

  // ── Commands: into the world at once, logged with their tick (match.ts) ──
  const send = (command: SimCommand): void => {
    const m = match;
    // A pick is only state and file loads, so it also counts while an earlier one is still being warmed.
    if (!m || (!assetsReady && command.type !== "loadout")) return;
    const castBefore = command.type === "key" ? (m.runner.world.casts.lastAction[SEAT] ?? -1) : 0;
    if (!m.runner.send(command)) return;
    if (command.type === "soul-cast") m.banQuyet.attempt?.(command.slot);
    if (command.type === "loadout" && m.runner.world.phase === "prep") {
      // Constructing a battle view can stall the book for hundreds of ms.
      // warmLoadout will prepare just the final four when the book closes.
      loadoutDirty = true;
      if (!m.skillLoadout?.isOpen) void m.scene.fx.preload?.(m.runner.world)?.catch((error: unknown) => console.warn("Battle assets preload failed", error));
    }
    if (command.type !== "key") return;
    keysToSim += 1;
    const at = router.stats.lastLetterAt > 0 ? router.stats.lastLetterAt : view.performance.now();
    pendingKeys.push(at);
    // This key's last letter made a Cast: the stroke leaving the Bàn Quyết is drawn next frame (canon §20.2).
    if ((m.runner.world.casts.lastAction[SEAT] ?? -1) !== castBefore) pendingCasts.push(at);
  };

  /** Prepares the scene for the picked skills, once: not per pick, and never while the picker is open. */
  const warmLoadout = (m: Match): void => {
    if (!loadoutDirty || !assetsReady || m.outcome !== null) return;
    const w = m.runner.world;
    if (w.phase === "prep" && (m.skillLoadout?.isOpen || m.slot4Choice?.isOpen)) return;
    loadoutDirty = false;
    // The skills taken out go first, so the scene is warmed as the fight will see it.
    releasePending = skillHooks(m.scene).releaseUnused?.(w) === false;
    loadStart = view!.performance.now();
    progress("Loading skills");
    const warm = beginSceneWarmup(renderer, false, progress, openingLife.signal);
    if (warm) prepareBattle(m.runner, () => Promise.all([m.scene.fx.preload?.(w), m.sound.preloadSkills?.(w)])
      .catch((error: unknown) => console.warn("Battle assets preload failed", error)).then(warm));
  };
  /** The four-slot picker's choice: sent, checked against the sim, and only then kept and saved. */
  const pickLoadout = (slot: PrioritySlot, id: SkillId): boolean => {
    const m = match;
    const held = m?.runner.world.seats[SEAT]?.loadout;
    if (borrowed || paths || !m || held === undefined || picks === null) return false;
    const next = pickSkill(picks, slot, id);
    if (next === picks) return true;
    send({ type: "loadout", seat: SEAT, guard: held.guard, tamPhap: held.tamPhap, skills: skillSetOf(next) });
    if (!loadoutAccepted(next, m.runner.world, SEAT)) return false;
    keepLoadout(next);
    return true;
  };
  /** `?four=` never touches the saved choice. */
  const keepLoadout = (next: LoadoutV1): void => {
    if (next === picks) return;
    picks = next;
    if (!borrowed && !paths && options.four === undefined) saveKey("loadout", next);
  };

  // ── Pointer: ground point and beast under the cursor ──
  const ray = { near: new Vector3(), dir: new Vector3() };
  const mouse = { x: 0, y: 0, in: false };
  /**
   * The play camera of this frame, before a skill moved it (`frameCamera`). A mouse that has not moved since
   * still points where the player aimed it, so its aim reads this pose; the first move goes back to the camera on screen.
   */
  const play = { position: new Vector3(), matrixWorld: new Matrix4(), projectionMatrixInverse: new Matrix4(), moved: false, mouseStill: false };
  const groundAt = (clientX: number, clientY: number, aim = false): PointU | null => {
    const rect = renderer.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const camera = aim && play.moved && play.mouseStill ? play : renderer.camera;
    ray.near.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1, 0.5)
      .applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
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
    play.mouseStill = false;
  };
  const onMouseLeave = (): void => {
    mouse.in = false;
  };
  // The boss load during battle gives most of its frame time back while the player is busy.
  let busyAt = -Infinity;
  const onBusy = (): void => { busyAt = view.performance.now(); };
  const BUSY_EVENTS = ["keydown", "pointermove", "pointerdown", "wheel"] as const, busyOptions = { capture: true, passive: true };
  for (const type of BUSY_EVENTS) view.addEventListener(type, onBusy, busyOptions);
  backstage.player = () => assetsReady && (view.performance.now() - busyAt < 250 || quick.blocking || activePanel() !== null ||
    !!match?.slot4Choice?.isOpen || doc.querySelector(".ic-shop-handle[aria-expanded='true']") !== null);
  canvasHost.addEventListener("mousemove", onMouseMove);
  canvasHost.addEventListener("mouseleave", onMouseLeave);

  // ── Panels and the key router (canon §5.1) ──
  const menu = createMenu(overlay, {
    onSound: id => uiAudio.onSound(id === "ui-panel-close" && quick.isOpen ? "ui-panel-open" : id),
    settings: (): MenuSettings => ({ keymap: settings.keymap, souls: !!world()?.souls }),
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
    if (quick.blocking || panels.busy || pathScreen || paceOpen) return;
    // The king loads in mid-match: Escape must open Pause then, never throw the match away.
    if ((!match || (!assetsReady && match.runner.world.phase === "prep")) && event.key === "Escape" && !event.isComposing && options.onHome) {
      event.preventDefault();
      if (!event.repeat) goHome();
      return;
    }
    if (boot.dataset.failed) return;
    const now = view!.performance.now();
    const letter = !event.ctrlKey && !event.metaKey && !event.altKey && /^[a-z]$/i.test(event.key);
    if (match?.results.isOpen && letter && /^[gr]$/i.test(event.key) && !event.isComposing &&
        !event.repeat && now - lastTyping >= 1000) {
      event.preventDefault();
      event.stopImmediatePropagation();
      match.results.skipReveal();
      showProgress(event.key.toLowerCase() === "g" ? "goals" : "realm");
      return;
    }
    if (letter || event.isComposing || event.key === "Backspace") lastTyping = now;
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
    readSettings: () => ({ ...settings, preset, quality }),
    souls: () => !!world()?.souls,
    onKeys: keymap => changeSettings({keymap}),
    blocked: () => paceOpen || !!pathScreen || panels.busy,
    onPace: paceFromMenu,
    onDifficulty: restartOnDifficulty,
    onLetterDeparture: effect => match?.sound.playLetterEffect(effect),
    onBack: () => { loop.setPaused(true); menu.open(1); },
    getValues: () => shared.values(quality),
    onChange: (id, value) => changeSettings(quickPatch(id, value)),
    onPreview: shared.preview,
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

  // A pointer can reach the same pause and confirmed retreat as Escape.
  const pause = el(doc, "button", "kit-qs__corner ic-mode-pause");
  pause.title = "Pause";
  pause.setAttribute("aria-label", "Pause");
  const icon = el(doc, "img");
  icon.alt = "";
  icon.src = (import.meta.env.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/scenes/quit-home.webp";
  pause.append(icon);
  pause.onclick = () => {
    if (paceOpen || quick.blocking || activePanel() || !match || finished()) return;
    countdownUntil = 0;
    countdownNode.hidden = true;
    match.shopMode.close();
    router.releaseArrows();
    loop.setPaused(true);
    menu.open();
  };
  quick.root?.querySelector(".kit-qs__bar")?.prepend(pause);

  const activePanel = (): KeyPanel | null => {
    if (menu.isOpen) return menu;
    const m = match;
    if (!m) return null;
    if (m.review.isOpen) return m.review;
    if (m.results.isOpen) return m.results;
    if (m.skillLoadout?.isOpen) return m.skillLoadout;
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

  const encounters = runEventInput(world, send, () => settings.keymap);
  const intercept = (event: KeyboardEvent, action: KeyAction | null, letter: string | null): boolean => {
    if (match?.results.revealing) return interceptReveal(match.results, event, action, letter);
    // The speed card listens on its own (pace-card.ts); nothing types or acts under it.
    if (quick.blocking || paceOpen) return true;
    if (match?.runCards.isOpen && !menu.isOpen && !encounters.merchant.isOpen && match.runCards.handleKey(event)) return true;
    const modal = menu.isOpen ? ".ic-menu" : match?.review.isOpen ? ".ic-lpanel" : match?.results.isOpen ? ".ic-results" : match?.shopMode.isOpen ? ".ic-shopmode" : match?.skillLoadout?.isOpen ? ".ic-loadout" : null;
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
    if (action === "escape" && countdownUntil > view.performance.now()) {
      countdownUntil = 0;
      menu.open();
      return true;
    }
    if (countdownUntil > view.performance.now()) return true;
    return !modal && !finished() && encounters.combat(action, letter, event.repeat);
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
        cards: () => menu.isOpen ? null : encounters.merchant.isOpen ? encounters.merchant : match?.runCards ?? null,
        shop: () => match?.shopMode ?? null,
        canShop: () => {
          const w = world();
          return w !== null && !w.cardOffer && !finished() && (w.phase === "prep" || w.phase === "break");
        },
        testSkill: () => world()?.header.testSkill,
        souls: () => !!world()?.souls,
        banQuyetLive: () => {
          const w = world();
          return w !== null && !finished() && isBanQuyetLive(w, SEAT);
        },
        goldenLocked: () => { const w = world(); return !!w && (visibleGolden(w, SEAT)?.typed ?? 0) > 0; },
        goldenGrace: () => { const w = world(); return !!w && swallowingGolden(w, SEAT); },
        locked: () => (world()?.words.seats[SEAT]?.locked ?? -1) >= 0,
        origin: () => (match ? playerPos(match.runner.local) : { x: 0, z: 0 }),
        aim: () => (mouse.in ? groundAt(mouse.x, mouse.y, true) : null),
        enterCommand: () => {
          const w = world();
          if (w === null || finished() || match?.skillLoadout?.isOpen) return null;
          if (w.phase === "prep") return { type: "start" };
          if (w.phase === "break" && PRESETS[w.preset].breakMs === "enter") return { type: "continue" };
          return null;
        },
        fallback: (action) => {
          if (action !== "escape" || finished() || match?.results.isOpen) return false;
          if (match?.skillLoadout?.isOpen) { match.skillLoadout.close(); return true; }
          if (match?.slot4Choice?.isOpen) { match.slot4Choice.close(); return true; }
          match?.shopMode.close();
          loop.setPaused(true);
          menu.open();
          return true;
        },
        onImeSign: () => ime.show(),
        pointer: { element: canvasHost, pick },
      },
    );
  // Created before any speed card: its listener runs first, so a card's keys never reach the match.
  let router = makeRouter();

  // Read the latest path at screen boundaries only. A late decode may never repaint a match.
  function syncSkin() {
    return setTheme(doc, selectedSkin(), { reducedMotion: reduced(), allowed: () => !match && !disposed });
  }

  // ── Settings (menu → `.settings`) ──
  function changeSettings(patch: Partial<SettingsV1>): void {
    if (patch.skin !== undefined && match) return;
    settings = { ...settings, ...patch };
    shared.apply(patch);
    if (patch.skin !== undefined) void syncSkin();
    if (patch.learnMeaning !== undefined) match?.runner.send({ type: "learn-meaning", seat: SEAT, enabled: settings.learnMeaning });
    match?.sound.setLevels(settings);
    for (const sound of soundTails.keys()) sound.setLevels(settings);
    if (patch.quality) {
      quality = patch.quality;
      renderer.setQuality(quality);
      qualityHint = "";
      const url = new URL(view!.location.href);
      if (url.searchParams.has("q")) { url.searchParams.set("q", quality); view!.history.replaceState(null, "", url); }
    }
    if (patch.textScale !== undefined) {
      applyInsets();
    }
    if (patch.keySounds !== undefined) {
      match?.sound.setBusMuted("typing", !settings.keySounds);
    }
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
    return !assetsReady || quick.blocking || menu.isOpen || paceOpen || veilMode === "focus" || countdownUntil > now || m.review.isOpen || m.results.isOpen || (m.skillLoadout?.isOpen ?? false);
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
    practice = undefined;
    newMatch({ profile: m.profile, unknown: m.unknown });
    match?.hud.notify("Restart on " + PRESET_LABELS[next], "info");
  }

  // The arena and hero do not depend on typing speed. Keep the same presenters
  // and loading watcher when the player chooses a pace, without starting a sim.
  const openingLife = new AbortController();
  let damageWords: import("../view/damage-numbers").WordLayout | null = null;
  function openScene(runner: Pick<Match["runner"], "stage"> & { header: { readonly souls?: 1 } }) {
    if (!createGreyBoxView) throw new Error("Stage module has not loaded");
    progress("Loading arena");
    const warm = beginSceneWarmup(renderer, false, progress, openingLife.signal);
    const scene = createGreyBoxView(renderer, { stage: runner.stage, souls: runner.header.souls === 1, seat: SEAT, reduced, overlay: overlay!, damageNumbers: () => settings.damageNumbers, numberScale: () => settings.textScale / 100, numberWords: () => damageWords, moteTarget: () => match?.hud.linhSaAnchor() ?? null });
    return { scene, warm };
  }
  let opening: ReturnType<typeof openScene> | null = null;

  function newMatch(choice: PaceCardChoice): void {
    if (paths?.resumable && paths.checkpoint?.phase !== "battle") return;
    bookDemoDue = 0;
    if (disposed || source === null || createGreyBoxView === null || matchPanels === null
      || resultsApi === null || createRunCardsFn === null) return;
    disposeMatch();
    if (doc.documentElement.dataset.theme !== selectedSkin()) {
      // A skin changed while this one loads makes it report false: try again with the newest choice.
      void syncSkin().then(() => { if (!match && !disposed) newMatch(choice); });
      return;
    }
    loadStart = view!.performance.now();
    // Talisman matches always play the older kit.
    // `?four=` starts a page-long copy: picks in it last across restarts and are never saved.
    if (borrowed || (!fixed && !chapter && options.skillMode === "talisman")) picks = null;
    else if (options.four !== undefined) picks ??= options.four.reduce((save, id, index) => pickSkill(save, (index + 2) as PrioritySlot, id), defaultLoadout());
    else picks = FOUR_SKILLS_LIVE ? openLoadout() : null;
    let skills = borrowed ? BORROWED_V1 : picks === null ? undefined : skillSetOf(picks);
    const journey = paths?.start({ runId: randomSeed().toString(36) + "-" + randomSeed().toString(36),
      seed: options.seed ?? randomSeed(), preset, skills: pathSkills(skills) ? skills : BORROWED_V1 });
    if (journey) {
      stage = activityStage(journey.activity);
      skills = journey.run.skills;
      preset = journey.run.preset;
      if (journey.previous) choice = { profile: journey.previous.header.seats[0]!.profile, unknown: journey.previous.unknown };
      pagePace ??= choice;
    }
    const now = Date.now();
    const leg = hunt?.start({ runId: randomSeed().toString(36) + "-" + randomSeed().toString(36),
      seed: options.seed ?? randomSeed(), preset, ...choice, practice, pacing: settings.pacing,
      flashEX1000: flashFloorFor(choice.profile, readPaceMemory()) },
      options.seed !== undefined && options.seed !== hunt.checkpoint?.seed);
    if (leg) {
      huntResult = undefined;
      lastHit = undefined;
      choice = { profile: leg.run.profile, unknown: leg.run.unknown };
      stage = activityStage(leg.activity);
    }
    if (activity.goal) {
      const lastDay = daily ? loadKey("save").value.short?.lastDay ?? 0 : 0;
      session = openShortSession(activity, now, lastDay, options.threshold ?? 80, options.seed ?? randomSeed(),
        randomSeed().toString(36) + "-" + randomSeed().toString(36), session);
      stage = activityStage(session!.activity);
    }
    loadoutDirty = false;
    releasePending = false;
    newSkillNotice = paths || picks === null ? "" : newSkillLines(picks).join(". ");
    const loadout: Loadout = journey ? shortLoadout(journey.run.skills) : borrowed ? shortLoadout() : { guard: options.guard ?? "ward", tamPhap: options.tamPhap ?? "kiem-tam", ...(skills !== undefined ? { skills } : {}) };
    const loaded = journey?.previous ? { header: { ...journey.previous.header, activity: journey.activity },
      ledger: defaultMatchDeps().ledger() } : loadMatch({
      mode: activity.rules, evenHits: 1, hitArea: 1,
      ...(options.shop === 2 ? { shop: 2 as const, ...(options.stock === 2 ? { stock: 2 as const } : {}) } : {}),
      ...(dev && activity.id === "survival" && options.souls ? { souls: options.souls } : {}),
      spacedPractice, mistakes: mistakes.keys(),
      skillMode: fixed || chapter ? "slots" : options.skillMode,
      activity: journey?.activity ?? leg?.activity ?? session?.activity,
      path: chapter ? "sword" : options.path,
      ...(dev && options.habits === 1 ? { habits: 1 as const } : {}),
      ...(activity.id === "survival" && arena === "open" && options.foes === 2 ? { foes: 2 as const } : {}),
      ...(skills !== undefined ? { iceRain: "lotus" as const } : {}),
      ...(dev && options.carry === 1 ? { carry: 1 as const } : {}),
      ...((dev || import.meta.env.MODE === "xa212") && options.debug === true ? { devTools: true } : {}),
      ...(arena ? { arena } : {}),
      ...(arena === "open" ? { spawn: leg?.spawn ?? (session || journey || chapter ? activity.spawn : options.spawn ?? activity.spawn) } : {}),
      seed: journey?.seed ?? leg?.seed ?? session?.seed ?? (typeof activity.seed === "number" ? activity.seed : options.seed ?? randomSeed()),
      stage,
      preset,
      pacing: leg?.run.pacing ?? settings.pacing,
      loadout: dev && activity.id === "survival" && options.souls && options.auto ? { ...loadout, auto: options.auto } : loadout,
      profile: choice.profile,
      records: source.records,
      level: VOCAB_LEVEL,
      dueCount: source.dueCount,
      nowMs: now,
      flashEX1000: leg?.run.flashEX1000 ?? flashFloorFor(choice.profile, readPaceMemory()),
    }, leg?.run.measuredK === undefined ? undefined : { ...defaultMatchDeps(), kPm: () => leg.run.measuredK! });
    const base = dev && options.events && activity.id === "survival" ? withRunEvents(loaded.header, stage) : loaded.header;
    const configured = dev && options.feel && skills && !journey?.previous
      ? { ...base, feel: options.feel } : base;
    const header = dev && activity.id === "survival" && configured.mode === "survival"
      ? { ...configured, testSkill: "nhu-lai" as const } : configured;
    const runner = createMatchRunner(header, stage);
    paths?.pin(header, choice.unknown);
    const trial = runner.header.activity;
    if (trial?.id === "daily-trial" && !trial.practiceOnly && speed === 1 && !runner.header.devTools) {
      void commitProgress(save => rememberDay(save, trial.day));
    }
    if (settings.learnMeaning) runner.send({ type: "learn-meaning", seat: SEAT, enabled: true });
    // Debug pressure fixtures intentionally do not alter canonical rules or replay headers.
    if (options.debug === true && options.liveCap !== undefined && Number.isInteger(options.liveCap) && options.liveCap >= 1 && options.liveCap <= 2000) {
      Object.assign(runner.world, { liveCap: options.liveCap });
    }
    const ledger = loaded.ledger;
    const learning = createLearning({ dryRun: chapter && source.fallback, ledger,
      scoreWord: paths && journey ? id => paths.score(journey.activity, id) : hunt && leg ? id => hunt.score(leg.activity, id) : undefined, now: () => Date.now(), gloss, onLedgerChange: (taken) => saveNewWords(taken.snapshot()) });
    const trialLearning = trialSources ? createTrialLearning({ runner, learning, localSeat: SEAT, versions: trialSources.versions }) : null;
    const { scene, warm } = opening ?? openScene(runner);
    opening = null;
    assetsReady = warm === null;
    scene.actors.setBossModel(chapter || hunt || paths ? undefined : options.boss);
    const fxReady = warm ? scene.fx.preload?.(runner.world) : undefined;
    const highlight = (index: number): void => scene.stage.highlightSlot(index);
    const sound = createSoundHooks({ deferBoss: !!warm, seat: SEAT, voices: quality === "low" ? AUDIO.voicesLow : AUDIO.voices, keySounds: settings.keySounds, levels: settings, reduced });
    const keymap = () => settings.keymap;
    damageWords = null;
    const banQuyet = matchPanels.createBanQuyet(quyetHost!, SEAT, { testSkill: header.testSkill, onWordLayout: layout => { damageWords = layout; }, keymap, gloss, initialLoadout: loadout,
      soul: runner.world.header.souls ? {
        scene: renderer.scene, camera: renderer.camera, project: renderer.project, locate: scene.actors.locate, gl: renderer.stage.renderer, quality,
        body: serial => scene.actors.crowd.bodyOf(serial),
        blocked: () => !!match?.shopMode.isOpen || !!scene.fx.skillCamera?.showing || runner.finished,
        hero: () => scene.player.position,
      } : undefined,
      learnMeaning: () => settings.learnMeaning,
      typingFx: () => settings.typingFx,
      wordStyle: () => settings.highContrastWords ? "classic" : settings.wordStyle,
      letterEffect: () => settings.letterEffect,
      livingText: () => settings.highContrastWords ? "still" : settings.livingText,
      letterTattoo: () => settings.highContrastWords ? "none" : settings.letterTattoo,
      onLetterDeparture: effect => sound.playLetterEffect(effect),
      hintsPaused: () => loop.paused || pausedNow(view!.performance.now()) || !!runner.world.talismans?.realm || doc.hidden ||
        !!doc.querySelector(".kit-qs__corner[aria-expanded='true'], .kit-qs__count:not([hidden])"),
      keepouts: world => protectedFieldRects(world, renderer.project, { survival: matchMode(world.header) === "survival", hero: { x: scene.player.position.x, z: scene.player.position.z } }) });
    const hud = matchPanels.createHud(overlay!, SEAT, () => sound.playUi("ui-notify"), { hudMode: () => settings.hud });
    if (pendingWarning) {
      hud.notify(saveWarning, "warn");
      pendingWarning = false;
    }
    const runCards = createRunCardsFn(overlay!, send, { seat: SEAT, world: () => runner.world, gloss, speak, reduced, wordStyle: () => settings.wordStyle,
      onTyping: wrong => sound.typedCardLetter(wrong) });
    const foeBadges = createFoeBadges(renderer.layers.actors, {
      project: renderer.project, locate: scene.actors.locate,
      bottom: () => scene.fx.skillCamera?.showing ? scene.fx.skillCamera.bottom : Infinity,
      viewport: () => ({ width: view!.innerWidth, height: view!.innerHeight }),
    });
    const waveCard = matchPanels.createWaveCard(overlay!, { keymap, stage, project: renderer.project,
      // Use the router's live enterCommand, but never activate a covering panel on a stale click.
      enter: () => {
        if (match?.runner !== runner || loop.paused || pausedNow(view!.performance.now()) || runner.world.cardOffer ||
            match.shopMode.isOpen || runCards.isOpen || encounters.merchant.isOpen || realmView?.isOpen) return;
        router.dispatch("enter");
      },
      camp: reward => { if (!pausedNow(view!.performance.now())) send({ type: "camp", seat: SEAT, reward }); },
    });
    // Shop transactions already sound on success or rejection in the next frame.
    const shopSend = (command: SimCommand) => { uiAudio.claim(); send(command); };
    const closePicker = (): void => { skillLoadout?.close(); slot4Choice?.close(); };
    const shopMode = createShopMode(overlay!, shopSend, SEAT, { keymap, onOpen: (): void => { closePicker(); shopStrip.close(); }, onCursor: highlight, onSound: uiAudio.onSound });
    const closeShops = (): void => { shopMode.close(); shopStrip.close(); };
    const skillLoadout = paths || skills === undefined ? null : createSkillLoadout(overlay!, {
      save: () => picks ?? defaultLoadout(),
      onPick: pickLoadout,
      // Prep lasts 20 s: the loop stops at once, before another tick.
      onOpen: (): void => { closeShops(); router.releaseArrows(); newSkillNotice = ""; loop.setPaused(true); },
      onClose: (): void => { if (picks !== null) keepLoadout(markViewed(picks)); },
    });
    const slot4Choice = paths || skillLoadout !== null ? null : createSlot4Choice(overlay!, send, SEAT, { keymap, onOpen: closeShops, art: options.slot4Art !== false });
    const shopStrip = createShopStrip(overlay!, shopSend, SEAT, { keymap, mode: shopMode, onOpen: closePicker, onCursor: highlight });
    const review = createReviewCard(overlay!, send, SEAT, { learning, speak, keymap, onSound: uiAudio.onSound });
    pinned = undefined;
    gifts = undefined;
    const results = resultsApi.createResults(overlay!, { keymap, seat: SEAT, learning: () => {
      const words = learning.matchWords();
      const preview = bookDemoDue > 0 ? demoBookEntries(runner.header.devTools, words, gloss, bookDemoDue) : null;
      return { words, book: preview ?? learning.wordBook() };
    }, speak, onProgress: showProgress, onAgain: () => leaveResults(paths?.resumable ? openPath : again),
      continuing: () => !!paths?.resumable && paths.checkpoint?.phase !== "battle",
      journey: () => runner.header.souls ? "Trial match" : paths?.result && paths.result.route.length === 3 ? journeySummary(paths.result) : undefined,
      onMenu: () => leaveResults(goHome), reduced,
      suggestLower: () => runner.header.souls ? null : hunt ? (hunt.suggestPractice ? "relax" : null) : streak.suggest(stage.id, preset),
      onLower: next => leaveResults(() => {
        if (hunt && leg && next === "relax") {
          practice = leg.activity.leg;
          preset = "relax";
          newMatch(choice);
        } else restartOnDifficulty(next);
      }),
      replay: () => match?.runner.replay() ?? null,
      onSound: id => { uiAudio.onSound(id); resultsCueUntil = view!.performance.now() + RESULTS_CUE_MS; } });
    const ui: Presenter[] = [sound, foeBadges, banQuyet, hud, waveCard, shopStrip, shopMode, ...(skillLoadout ? [skillLoadout] : slot4Choice ? [slot4Choice] : []), review, results, runCards];
    const training = leg?.run.practice !== undefined || (trial?.id === "daily-trial" && trial.practiceOnly);
    const goalSource = sampleMode ? "sample" : speed !== 1 || options.debug || training ? "test" : "live";
    match = {
      matchId: now.toString(36) + "-" + randomSeed().toString(36) + "-" + randomSeed().toString(36),
      battle: runner.header.souls ? undefined : openBattle(runner.header, runner.world.stage, SEAT, now, gloss, goalSource, source.fallback),
      lesson: stage.battle ? passLesson(stage.battle) : undefined,
      effort: trackEffort(SEAT, runner.world.stage.boss),
      usedSkills: new Set(),
      waveCard,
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
      shopMode, shopStrip, skillLoadout, slot4Choice,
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
    ultraLoweredMs = null;
    if (quality === "ultra") qualityHint = "";
    renderer.resetMatchResolution();
    let skillsAudio: Promise<void> | undefined;
    if (warm) {
      // AudioContext creation and the initial fetch burst need a separate
      // loading task. Leave all events queued for the normal frame.
      pendingAudio = sound;
      skillsAudio = new Promise<void>(resolve => view!.setTimeout(resolve, 0)).then(() => {
        if (pendingAudio !== sound || match?.runner !== runner || disposed) return;
        pendingAudio = null;
        sound.onEvents([], runner.world);
        return sound.preloadSkills?.(runner.world);
      });
    }
    if (warm) prepareBattle(runner, () => Promise.all([fxReady, skillsAudio, banQuyet.soulReady])
      .catch((error: unknown) => console.warn("Battle assets preload failed", error)).then(warm));
    else if (fixed) runner.send({ type: "start" });
  }

  // Every stage has at most one scheduled king, at the end of the last lull.
  // The review command can override it. Finish a running snapshot before retiring its rig.
  function prepareKing(m: Match, id: BossId) {
    if (bossJob && bossId === id) return bossJob;
    const previous = bossJob;
    previous?.cancel();
    bossId = id;
    const job = bossWarmup(async () => {
      try {
        if (previous) await previous.promote();
        if (match !== m || disposed) return;
        const audio = m.sound.preloadBoss?.();
        await m.scene.actors.preloadBoss?.(m.runner.world, id);
        if (match !== m || disposed) return;
        await Promise.all([audio, beginSceneWarmup(renderer, true, undefined, openingLife.signal)?.()]);
        if (match === m) view!.performance.mark("boss-warm");
      } catch (error) { console.warn("Boss preload failed", error); }
    }, () => assetsReady && match === m);
    bossJob = job;
    return job;
  }

  function waitForKing(m: Match, id: BossId): boolean {
    if (waitingForBoss) return true;
    const job = prepareKing(m, id);
    if (job.settled) return false;
    waitingForBoss = backstage.urgent = true;
    progress("Loading boss");
    loadStart = view!.performance.now();
    prepareBattle(m.runner, () => job.promote().finally(() => {
      if (match === m) waitingForBoss = false;
    }));
    return true;
  }

  function disposeMatch(): void {
    bossJob?.cancel(); bossJob = undefined; bossId = undefined; playableAt = Infinity; waitingForBoss = false;
    backstage.reset();
    realmView?.reset();
    quyetHost!.style.visibility = "";
    const old = match;
    if (!old) return;
    match = null;
    cameraMatch = null; // No further camera frame runs while the pace card is open.
    old.learning.dispose();
    // A Results cue started this teardown: its mixer closes when the cue ends, not mid-sound.
    const tail = resultsCueUntil - view!.performance.now();
    resultsCueUntil = 0;
    for (const presenter of old.ui) {
      if (presenter === old.sound && tail > 0 && !disposed) {
        soundTails.set(old.sound, view!.setTimeout(() => {
          soundTails.delete(old.sound);
          presenter.dispose();
        }, tail));
      } else presenter.dispose();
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
  function finish(m: Match, outcome: Outcome, stars = 0): void {
    if (m.outcome !== null) return;
    m.outcome = outcome;
    const w = m.runner.world;
    if (!w.souls) streak.record(stage.id, outcome);
    m.scene.actors.clearFx();
    m.scene.clear(outcome === "victory");
    m.sound.clear(outcome === "victory" ? m.runner.world.tick - 1 : undefined);
    m.learning.flush();
    if (m.runner.header.spacedPractice) {
      rememberMistakes(mistakes, m.learning.matchWords());
      // Refresh while results are open. An unavailable portal must not erase a warm profile.
      const revision = ++refresh;
      void loadDeckSource(VOCAB_LEVEL).then(next => {
        if (disposed || revision !== refresh || next.fallback || !next.records.some(row => row.group !== "new")) return;
        source = next;
        gloss = id => next.gloss.get(id) ?? null;
      });
    }
    if (m.review.isOpen) m.review.close();
    m.shopMode.close();
    const unsaved = () => m.hud.notify("Progress not saved. Free some space.", "warn");
    const stats = { outcome, words: m.meter.words, wpm: Math.round(m.meter.wpm * 10) / 10, tick: w.tick };
    if (w.souls) {
      // Keep the learning ledger and book, without grading or rewarding a Classic match.
      saveNewWords(m.ledger.snapshot());
      if (speed === 1 && !w.header.devTools && !rememberBook(m.learning.wordBook(), m.learning.matchWords())) unsaved();
      m.measured = false;
      lastFinish = { ...stats, measured: false };
      return;
    }
    const formation = w.formation;
    const safety = outcome === "victory" && formation.heartMax > 0 ? formation.heart / formation.heartMax : 0;
    // A dev run at another world speed (`?speed=`) measures wall time against a faster world: it never updates `.skill`.
    const sample = speed === 1 ? m.meter.sample(outcome === "victory" ? "won" : outcome === "defeat" ? "lost" : "quit", w.stats, safety) : null;
    const done = finishMatch(sample, { audience: AUDIENCE, mode: w.preset, nowMs: Date.now() });
    m.measured = done.accepted;
    if (m.unknown && done.accepted) {
      const measured = profileOfSkill(done.profile);
      if (measured) rememberPace({ profile: measured, unknown: false });
    }
    saveNewWords(m.ledger.snapshot());
    const ticket = m.battle?.close(outcome);
    pinned = ticket?.goals.plan;
    const a = w.header.activity;
    if (hunt && a?.id === "king-hunt") {
      const result = hunt.finish(a, outcome);
      const unfinished = w.words.live[w.words.seats[SEAT]!.locked]?.text;
      if (result) huntResult = { ...result, lastHit: outcome === "defeat" ? lastHit : undefined, unfinished };
    }
    if (paths && a?.id === "hidden-paths") {
      const summary = summarizeMatch(w, activity, SEAT, outcome, stars, m.usedSkills, a.runId + ":" + a.room, Date.now());
      const words = m.learning.matchWords();
      const before = loadKey("save").value;
      const accepted = paths.finish(a, summary, m.runner.pathScore!.waves, words, ticket);
      if (accepted) gifts = watchRewards(before, paths.flushed());
      if (accepted && speed === 1 && !w.header.devTools) {
        if (!rememberBook(m.learning.wordBook(), words)) unsaved();
        void paths.flushed().then(ok => {
          if (ok) return saveReplay(summary.id, m.runner.replay());
          m.hud.notify(saveWarning, "warn");
        }, () => m.hud.notify(saveWarning, "warn"));
      }
    } else if (speed === 1 && !w.header.devTools && !sampleMode) {
      if (!rememberBook(m.learning.wordBook(), m.learning.matchWords())) unsaved();
      const now = Math.max(0, Date.now() || 0);
      const id = a?.id === "king-hunt" ? huntMatchId(a) : a?.runId ?? m.matchId;
      const summary = summarizeMatch(w, activity, SEAT, outcome, stars, m.usedSkills, id, now, m.runner.score?.result(outcome, w.waves.endedThrough));
      const record = huntResult ? { ...summary, hunt: { passed: huntResult.passed, bonus: huntResult.bonus,
        practice: huntResult.practice } } : summary;
      const effort = activity.reward === "harvest" && ticket && w.seats[SEAT]?.human
        ? m.effort.finish(!!w.boss.defeated || (outcome === "victory" && !!w.stage.boss)) : undefined;
      const before = loadKey("save").value;
      const saving = saveFinishedMatch(effort ? { ...record, effort } : record, m.runner, undefined, ticket)
        .catch(() => ({ progress: false, replay: false }));
      gifts = watchRewards(before, saving.then(result => result.progress));
      cultivation.watch(saving);
      void saving.then(saved => {
        if (!saved.progress) m.hud.notify(saveWarning, "warn");
      });
    }
    lastFinish = { ...stats, measured: done.accepted };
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
    if (action === "title") return goHome();
    countdownUntil = 0;
    menu.close();
    retreat();
  }

  /** Quit and Results share one teardown and one speed card. */
  function toPaceCard(): void {
    if (paceOpen || disposed || (paths?.resumable && paths.checkpoint?.phase !== "battle")) return;
    paceOpen = true;
    session = undefined;
    loop.setPaused(true);
    match?.results.hide();
    match?.learning.flush();
    disposeMatch();
    void syncSkin();
    countdownUntil = 0;
    veilMode = "none";
    veil.hidden = true;
    void showPaceCard(overlay!, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then(choice => {
      paceOpen = false;
      if (disposed) return;
      if (choice) newMatch(rememberPace(choice));
      else options.onHome?.();
    }).catch(failedLoad);
  }

  /** Results → Enter advances a won chapter battle, otherwise retries the current stage. */
  function again(): void {
    const m = match;
    if (!m) return;
    const next = m.outcome === "victory" ? nextBattle(m.runner.stage) : undefined;
    if (next) stage = next;
    const measured = startingProfile(search, loadSkill(AUDIENCE, preset));
    newMatch(pagePace ?? (measured !== null ? { profile: measured, unknown: false } : { profile: m.profile, unknown: m.unknown }));
  }

  /** Pause menu → Tốc độ gõ: another speed plays the stage again with it; the same one goes back to the game. */
  function paceFromMenu(): void {
    const m = match;
    if (!m) return;
    paceOpen = true;
    void showPaceCard(overlay!, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then((choice) => {
      paceOpen = false;
      if (disposed || match !== m) return;
      if (!choice) {
        loop.setPaused(true);
        menu.open(1);
        return;
      }
      rememberPace(choice);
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
        case "run-event": {
          const hint = encounters.hint(event, now);
          if (hint) m.hud.notify(hint, runEventHintKind(event, settings.hud));
          break;
        }
        case "card-offer":
          m.shopMode.close();
          router.releaseArrows();
          break;
        case "wave-end":
          // Thẻ Ôn a moment later: letters still in flight from the wave's last word never answer it.
          if (!fixed && options.review !== false) {
            m.reviewWave = event.wave;
            m.reviewAt = now + REVIEW_DELAY_MS;
          }
          // canon §6.5, D41: the first match of an unknown profile re-measures k from wave 1, applied from wave 2.
          if (!w.souls && event.wave === 1 && m.unknown && !m.paceSent) {
            m.paceSent = true;
            const update = paceUpdateAfterWave1(m.wave1, SEAT, m.profile, w.stats, profile => {
              rememberPace({ profile, unknown: false });
              return paceFor(profile).kPm;
            });
            if (update !== null) {
              send(update);
              if (w.header.activity?.id === "king-hunt") hunt?.measure(w.header.activity, update.kPm);
              m.hud.notify("Wave 1 typing speed: " + Math.round(m.wave1.wpm) + " WPM", "info");
            }
          }
          break;
        case "victory":
          // The survival results panel ranks remaining player HP, not the formation.
          finish(m, "victory", activity.rules === "survival"
            ? resultsApi!.starsFor(m.runner.local.hp, m.runner.local.hpMax) : event.stars);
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
    if (encounters.merchant.isOpen || m.runner.world.talismans?.realm || m.reviewAt < 0 || now < m.reviewAt || quick.blocking || menu.isOpen || paceOpen || veilMode === "focus" || m.shopMode.isOpen || m.runner.world.cardOffer) return;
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
      // drain() appends local hits after the world defeat. Read both before settling the match.
      if (hunt && event.type === "player-hit" && event.amount > 0 && !event.blocked) lastHit = event.attack;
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
  const info = { paused: false, dt: 0, worldDt: 0, alpha: 0, now: 0, local: null as unknown as LocalState };
  const frameInfo = info as FrameInfo;
  let cameraMatch: Match | null = null;
  let cameraTick = -1;
  let cameraPrevX = 0, cameraPrevZ = 0, cameraX = 0, cameraZ = 0;
  // updateCamera consumes these synchronously and retains only its own derived state.
  const cameraFollow = { x: 0, z: 0 };
  // Live collection. In the talisman layout the panel spans the canvas, only the floating cells carry words.
  const wordCells = quyetHost.getElementsByClassName?.("ic-bq__cell");
  const shotFrame = { dt: 0, stopped: false, hero: cameraFollow, width: 0, height: 0, bottom: 0 };
  const cameraBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  const cameraStatus = {
    arena: undefined as "open" | undefined,
    enabled: false, reducedMotion: false, followReset: false,
    follow: null as typeof cameraFollow | null,
    bounds: cameraBounds,
  };
  const realmTimeout = createRealmTimeout();

  /** A skill may lower the camera for its shot; the pose before it stays for a mouse that has not moved. */
  function moveSkillCamera(m: Match, w: World, alpha: number, timing: LoopTiming): void {
    // Ordinary fields reset only the transform. Give the borrowed lens and fog back before a refit or mouse snapshot.
    m.scene.fx.skillCamera?.restore();
    renderer.updateCamera(timing.dt, cameraStatus);
    const hooks = skillHooks(m.scene);
    if (hooks.frameCamera === undefined) { play.moved = false; return; }
    const camera = renderer.camera;
    camera.updateMatrixWorld();
    play.position.copy(camera.position);
    play.matrixWorld.copy(camera.matrixWorld);
    play.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    if (m.scene.fx.skillCamera?.busy) {
      shotFrame.dt = timing.dt;
      shotFrame.stopped = pausedNow(timing.now) || m.runner.finished;
      shotFrame.width = view!.innerWidth;
      shotFrame.height = view!.innerHeight;
      const bottom = shotFrame.height - (renderer.viewInsets?.bottom ?? 0);
      shotFrame.bottom = Math.min(bottom, quyetTop(doc, bottom));
      if (w.header.skillMode === "talisman" && w.talismans && wordCells) {
        shotFrame.bottom = bottom;
        for (let i = 0; i < wordCells.length; i++) {
          const cell = wordCells[i] as HTMLElement;
          if (cell.hidden || cell.dataset.unlocked === "false") continue;
          const top = parseFloat(cell.style.top);
          if (Number.isFinite(top)) shotFrame.bottom = Math.min(shotFrame.bottom, top);
        }
      }
    }
    hooks.frameCamera(camera, w, alpha, shotFrame);
    camera.updateMatrixWorld();
    const moved = !camera.matrixWorld.equals(play.matrixWorld) || !camera.projectionMatrixInverse.equals(play.projectionMatrixInverse);
    if (moved && !play.moved) play.mouseStill = true;
    play.moved = moved;
  }

  function frame(timing: LoopTiming): void {
    const started = view!.performance.now();
    updateBoot();
    const m = match;
    if (lastFrameAt > 0) intervals.push(timing.now - lastFrameAt);
    lastFrameAt = timing.now;
    frames += 1;
    if (!m) {
      if (!opening) renderer.render(timing.dt, 0, false, false);
      return;
    }
    if (pendingAudio === m.sound) return;
    const w = m.runner.world;
    if (releasePending && !loadoutDirty) releasePending = skillHooks(m.scene).releaseUnused?.(w) === false;
    warmLoadout(m);
    if (newSkillNotice !== "" && assetsReady && w.phase === "prep") {
      m.hud.notify(newSkillNotice, "good");
      newSkillNotice = "";
    }
    // Leave the first playable frame and initial input clear. No idle work in prep or warning.
    if (assetsReady && w.phase === "wave" && !pausedNow(timing.now) && w.stage.boss && !bossJob) {
      if (playableAt === Infinity) playableAt = timing.now + 250;
      if (timing.now >= playableAt) prepareKing(m, w.stage.boss).schedule();
    }
    backstage.urgent = waitingForBoss || w.phase === "lull" || w.waves.index >= w.waves.total ||
      (w.phase === "warning" && w.waves.index + 1 >= w.waves.total);
    if (bossJob && !bossJob.urgent && backstage.urgent) void bossJob.promote();
    // A dev summon skips the lull. Keep its events queued until the first complete pose.
    if (w.header.devTools && w.waves.bossStarted && !w.waves.lullStarted && assetsReady && !m.runner.finished) {
      const beast = w.beasts.list.find(b => b.alive && b.boss);
      if (beast) waitForKing(m, beast.species as BossId);
    }
    if (waitingForBoss) { loop.setPaused(true); return; }
    realmTimeout.update(w, timing.now, command => m.trialLearning ? m.trialLearning.timeout(command) : m.runner.send(command), m.runner.hasTrialResult);
    const events = m.runner.drain();
    observe(m, events);
    m.learning.onEvents(events, w);
    m.trialLearning?.onEvents(events);
    collectSkills(m.usedSkills, events, SEAT);
    m.battle?.collect(events);
    m.effort.observe(events);
    m.meter.onEvents(events);
    if (!m.paceSent) m.wave1.onEvents(events);
    follow(m, events, timing.now);
    const reminder = w.runEvents && encounters.reminder(timing.now);
    if (reminder) m.hud.notify(encounters.text(reminder)!, runEventHintKind(reminder, settings.hud), true);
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
    cameraFollow.x = cameraPrevX + (cameraX - cameraPrevX) * alpha;
    cameraFollow.z = cameraPrevZ + (cameraZ - cameraPrevZ) * alpha;
    cameraStatus.follow = survival ? cameraFollow : null;
    cameraStatus.followReset = cameraReset;
    cameraBounds.minX = field.minXMm / 1000;
    cameraBounds.maxX = field.maxXMm / 1000;
    cameraBounds.minZ = field.minZMm / 1000;
    cameraBounds.maxZ = field.maxZMm / 1000;
    moveSkillCamera(m, w, alpha, timing);
    const live = match === m;
    const presenters = m.outcome === null ? m.presenters : m.ui;
    const playOut = m.outcome !== null && m.scene.fx.playingOut;
    // Even an empty FX event pass creates missing battle views. Defer that
    // poll alongside preload during paused prep, never drop a real event.
    const browsing = loadoutDirty && w.phase === "prep" && m.skillLoadout?.isOpen && events.length === 0;
    for (const presenter of presenters) {
      if (browsing && presenter === m.scene.fx) continue;
      presenter.onEvents(events, w);
    }
    info.paused = pausedNow(timing.now);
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
    if (assetsReady) renderer.render(timing.dt, m.scene.fx.castCost, w.waves.index === 0,
      quality !== "ultra" || (live && !info.paused && liveNow()));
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
      if (quality === "ultra" && ultraLoweredMs !== null) ultraLoweredMs += timing.dt * 1000;
      restReminder.add(timing.dt * 1000);
    }
    if (restReminder.take(m.runner.world.phase)) {
      const minutes = Math.floor(restReminder.playedMs / restEveryMs) * 30;
      m.hud.notify(`You have played for ${minutes} minutes. Rest your eyes and hands.`, "soft");
    }
    if (quality === "ultra" && renderer.ultraLowered && ultraLoweredMs === null) {
      ultraLoweredMs = 0;
      m.hud.notify("Resolution lowered to keep the game smooth", "soft");
    }
    if (qualityHint === "" && quality !== "low" && playMs >= DEFAULT_TIER.suggestAfterMs && overBudget(quality, intervals, cpu, ultraLoweredMs ?? 0)) {
      qualityHint = lowerTier(quality);
      m.hud.notify(quality === "ultra" ? "Game running slowly: try High in Graphics settings" : "Game slow? Lower the graphics quality in Settings.", "soft");
    }
  }

  const loop = createLoop({
    step: () => {
      if (!assetsReady || !match) return;
      const w = match.runner.world;
      // Check each simulation tick, including catch-up ticks in a single frame.
      if (w.phase === "lull" && w.stage.boss && w.tick + 1 >= w.phaseEndsAt && waitForKing(match, w.stage.boss)) return;
      const tick = w.tick;
      match.runner.tick();
      if (match.lesson && w.tick !== tick) {
        const hint = match.lesson.observe(w.events.lastTick(), match.runner.local, w.seats[SEAT]!.loadout);
        if (hint) match.hud.notify(hint, "info");
      }
    },
    frame,
    worldDt: (dt, now) => match?.outcome != null ? dt : match ? (realmWorldDt(match.runner, dt) ?? match.scene.worldDt(dt, now)) : dt,
    speed: () => speed,
  });

  // ── Boot: deck source, speed, the first match ──
  view.focus();
  loop.setPaused(true);
  // Check the zero-new-word pool before opening the pace card. The seed only shuffles it.
  async function matchSource(): Promise<DeckSource> {
    const loaded = await loadDeckSource(VOCAB_LEVEL, paths ? { excludeMature: true } : {});
    if (!fixed) return loaded;
    const usable = (source: DeckSource) => {
      const deck = buildDeck(source.records, VOCAB_LEVEL, 0, createRng(1).words);
      return liveWordCap(preset, deck) >= 2;
    };
    if (usable(loaded)) return loaded;
    const fallback = await loadDeckSource(VOCAB_LEVEL, { loadEntries: async () => [] });
    if (!usable(fallback)) throw new Error("Pack unavailable");
    return fallback;
  }

  loop.start();
  void Promise.all([
    matchSource(),
    paths ? loadTrialSources([VOCAB_LEVEL, VOCAB_LEVEL + 1]).catch(() => null) :
    !fixed && !chapter && options.skillMode === "talisman" ? loadTrialSources([Math.max(1, VOCAB_LEVEL - 1), VOCAB_LEVEL, VOCAB_LEVEL + 1]) : Promise.resolve(null),
    !fixed && !chapter && options.skillMode === "talisman" ? import("../ui/realm-of-insight").then(async module => ({
      assets: await module.loadRealmAssets(), create: module.createRealmOfInsight,
    })) : Promise.resolve(null),
    dev || options.debug === true ? import("./debug").then(module => { debugTools = module; }) : Promise.resolve(),
    sceneCode,
    panelsCode,
    resultsCode,
    runCardsCode, syncSkin(),
    resumeRewards().then(ok => { pendingWarning = !ok; }),
  ]).then(([loadedSource, loadedTrialSources, realmModule, , sceneModule, panelsModule, resultsModule, runCardsModule]) => {
    if (disposed) return;
    source = loadedSource;
    createGreyBoxView = sceneModule.createGreyBoxView;
    matchPanels = panelsModule;
    resultsApi = resultsModule;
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
    paths?.setSource(loadedSource);
    const phase = paths?.checkpoint?.phase;
    if (phase && phase !== "battle" && (phase !== "done" || paths?.checkpoint?.outcome === "victory")) return openPath();
    const checkpoint = hunt?.checkpoint;
    const resume = checkpoint?.preset === preset && checkpoint.practice === practice &&
      (options.seed === undefined || options.seed === checkpoint.seed);
    const first = paths?.resumeProfile ?? (resume ? checkpoint.profile : startingProfile(search, loadSkill(AUDIENCE, preset)));
    const begin = (choice: PaceCardChoice): void => {
      newMatch(choice);
      if (!doc.hasFocus()) {
        veilMode = "soft";
        veilText.textContent = "Click or press any key to start";
        veil.classList.add("is-soft");
        veil.hidden = false;
      }
    };
    if (options.pace && !resume && !paths?.resumeProfile) return begin(options.pace);
    if (first !== null) {
      begin({ profile: first, unknown: resume && checkpoint.unknown });
      return;
    }
    paceOpen = true;
    opening = openScene({ header: { souls: dev && activity.id === "survival" ? options.souls : undefined }, stage: arena ? { ...stage, arena } : stage });
    void showPaceCard(overlay, { skill: loadSkill(AUDIENCE, preset), lastPick: readPaceMemory().lastPick, blocked: () => quick.blocking }).then((choice) => {
      paceOpen = false;
      if (disposed) return;
      if (choice) begin(rememberPace(choice));
      else options.onHome?.();
    }).catch(failedLoad);
  }).catch(failedLoad);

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
        ...(m.runner.score ? { activity: m.runner.score.activity, waveCounts: m.runner.score.waves,
          result: m.outcome && m.runner.score.result(m.outcome, w.waves.endedThrough) } : {}),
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
        panel: quick.panel ?? (menu.isOpen ? "menu" : m.review.isOpen ? "review" : m.results.isOpen ? "results" : m.shopMode.isOpen ? "shop" : m.skillLoadout?.isOpen ? "skills" : null),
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
    waveCardDemo: which => {
      if (!match) return false;
      const { stage, preset } = match.runner.world;
      const next = which === null ? null : which === "boss" ? summarizeBoss(stage) : summarizeWave(stage, which);
      if (which !== null && !next) return false;
      match.waveCard.preview(next, which === "boss"
        ? footerText({ phase: "lull", tick: 0, phaseEndsAt: 12 * SIM.tickHz, preset }, settings.keymap)
        : undefined);
      return true;
    },
    ...(dev && options.debug === true ? {
      resultsBookDemo(due: number) {
        if (!match || match.results.view !== null ||
          !demoBookEntries(match.runner.header.devTools, match.learning.matchWords(), gloss, due)) return false;
        bookDemoDue = due;
        return true;
      },
    } : {}),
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
    cultivation, paths, hunt, get huntResult() { return huntResult; },
    trial,
    submitTrial,
    dispose(): void {
      if (disposed) return;
      disposed = true;
      pathScreen?.dispose();
      paths?.dispose();
      panels.dispose();
      shared.dispose();
      for (const [sound, timer] of soundTails) {
        view.clearTimeout(timer);
        sound.dispose();
      }
      soundTails.clear();
      loop.stop();
      openingLife.abort();
      opening?.scene.dispose();
      view.removeEventListener("keydown", onRouterKey, { capture: true });
      router.dispose();
      disposeMatch();
      realmView?.dispose();
      quick.destroy();
      menu.dispose();
      ime.dispose();
      setSpeechNotice(() => undefined);
      view.removeEventListener("resize", applyInsets);
      view.removeEventListener("blur", onBlur);
      doc.removeEventListener("visibilitychange", onVisibility);
      view.removeEventListener("pagehide", onPageHide);
      view.removeEventListener("pointerdown", onPointerDown, { capture: true });
      for (const type of BUSY_EVENTS) view.removeEventListener(type, onBusy, busyOptions);
      backstage.player = () => false;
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
