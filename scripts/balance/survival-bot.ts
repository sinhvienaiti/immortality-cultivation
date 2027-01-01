import { PRIORITY_SLOTS, skillIn } from "../../src/content/data/skill-registry";
import { goldenHand } from "./golden-hand";
import { SOULS, SOUL_HAND, soulCost } from "../../src/content/data/souls";
import { areaVictims } from "../../src/sim/combat";
import { canCastVanKiem } from "../../src/sim/van-kiem";
import { isBanQuyetLive } from "../../src/sim/words";
import { visibleSouls } from "../../src/sim/souls";
import { eventHand, type EventPolicy } from "./run-event-hand";
import { withRunEvents } from "../../src/app/run-event-header";
/** S10: deterministic hands and movement over the real survival match. No learning sender. */
import { OPEN_ARENA } from "../../src/content/open-arena";
import { FAN_ARENA } from "../../src/content/fan-arena";
import { dist2, mmToU } from "../../src/sim/fixed";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { registerHooks } from "node:module";
import type { MatchDeps } from "../../src/app/app";
import { KING_HUNT } from "../../src/content/data/hunt";
import { battleId } from "../../src/content/data/bluestone";
import { activityStage, STAGES, THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { TRIAL_DECK_WORDS, TRIAL_LESSONS, TRIAL_TOPIC_WORDS as TRIAL_WORDS } from "../../src/content/data/trial-set";
import { CONSUMABLE_DEFS } from "../../src/content/data/consumables";
import { MECHANISM_DEFS } from "../../src/content/data/mechanisms";
import { TALISMANS } from "../../src/content/data/talismans";
import { CARDS_RULES, CHAN_NGUYEN, CONSUMABLES, PRESETS, SIM, SURVIVAL, TALISMAN_RULES, quantizeOrigin } from "../../src/content/rules";
import type { GradeId, ReplayEntry, SkillMode, CardId, CardOffer, LiveWord, LocalInput, LocalState, MechanismId, PointU, Preset, ReplayHeader, SimCommand, SkillSet, Slot4Choice, World, WordRecord } from "../../src/content/types";
import { HumanTypist, botParams, type BotId, type KeyEvent, type TypistParams } from "../../src/kit/balance/typist";
import { createRng } from "../../src/kit/platform/rng";
import { createLocal, drainLocalCommands, drainLocalEvents, stepLocal } from "../../src/local/index";
import { insideShape } from "../../src/local/zones";
import { hashLocal, hashWorld, hex32 } from "../../src/sim/hash";
import { cardValue } from "../../src/sim/card-effects";
import { paceFor } from "../../src/sim/pace";
import { typedTotal, supportTotal } from "../../src/sim/shares";
import { cardShopPrice, shopOpen, upgradePrice } from "../../src/sim/shop";
import { isEscort, stockModel } from "../../src/sim/shop-ranks";
import { survivalTelegraphDef } from "../../src/sim/survival-strike";
import { inTelegraph } from "../../src/sim/telegraph";
import { beastAt, createWorld, heroPos, step, stepMatch } from "../../src/sim/world";
import { pretendRecords } from "../../src/tinh-tu/sim/lesson";
import { answerRealm, BotTrial, pickupInput, talismanAim, talismanReady, TalismanMeter, type TrialMode } from "./survival-trial";
import { buildDeck, groupForRecord } from "../../src/typing/deck";
import { chooseCamp, type FeelProbe } from "./feel-probe";
import { attackRank, slotRole, ultimateTarget, wardSlot } from "./bot-skills";

// loadMatch lives with the page. Ignore its font-only imports in Node, without a DOM or source edits.
const cssHook = registerHooks({ load: (url, context, nextLoad) => url.endsWith(".css") ? { format: "module", source: "export {};", shortCircuit: true } : nextLoad(url, context) });
const { loadMatch, matchRulesHash } = await import("../../src/app/app");
cssHook.deregister();

export type Policy = "no-type" | "stand" | "mobile";
export const CARD_POLICIES = ["greedy-damage", "sustain-first", "random"] as const;
export type CardPolicy = (typeof CARD_POLICIES)[number] | "none";
export interface SurvivalOptions extends FeelProbe {
  shop?: 2;
  stock?: 2;
  shopWpm?: number;
  shopProbe?: (world:World, local:LocalState)=>void;
  shopper?: import("./shop-policy").Shopper;
  souls?: 1;
  wordChain?: 1;
  soulErrorPm?: number;
  auto?: ReplayHeader["loadout"]["auto"];
  /** Use the trial hand on both sides of a paired measurement. */
  soulTrial?: "type" | "random" | "no-guard";
  battle?: number;
  steer?: (world: World, local: LocalState) => number;
  wpm?: number;
  /** Override only the replay profile. HumanTypist still uses wpm. */
  declaredWpm?: number;
  encounter?: { policy: EventPolicy; previous: readonly string[] };
  path?: ReplayHeader["path"];
  spacedPractice?: boolean;
  xd01?: {
    choose(w: World, fallback?: LiveWord): LiveWord | undefined;
    release(w: World): boolean;
    observe(w: World): void;
  };
  activity?: ReplayHeader["activity"];
  habits?: 1;
  habitOnly?: ReplayHeader["habitOnly"];
  /** A new direction only when a visible tell requires one between ordinary decisions. */
  habitSteer?: (tick: number, pos: PointU, normal: number | undefined) => number | undefined;
  foes?: 2;
  foeOnly?: import("../../src/content/types").FoeRule;
  selectWord?: (world: World, current: LiveWord) => LiveWord;
  /** Replay probe only; omitted in every balance gate. */
  swordKey2?: "twin-pearl";
  arena?: "fan" | "open";
  measureArena?: boolean;
  trialMode?: TrialMode;
  skillMode?: SkillMode;
  botAsHuman?: boolean;
  seats?: 1 | 2;
  /** Capture replay data only for probes, never the production gate matrix. */
  recordLog?: boolean;
  seed: number;
  preset: Preset;
  bot: BotId;
  policy: Policy;
  /** none types pass; omitted uses greedy-damage. No-type only receives an administrative pass. */
  cardPolicy?: CardPolicy;
  slot4?: Slot4Choice;
  /** Four-slot match: what ô 2–5 hold. */
  skills?: SkillSet;
  /** What the page writes into every four-slot match since the lotus rain (22/12/2026); omitted: Ice Meteor Rain's older ticks. */
  iceRain?: "lotus";
  evenHits?: 1;
  hitArea?: 1;
  /** Myriad Swords waits for this many foes within its 17 m, or a boss; omitted: any foe, as for the older ultimate. */
  ultimateFoes?: number;
  /** Full matches stop at 13 minutes. Tests stop at 3,600, even after an early defeat. */
  maxTicks?: number;
  /** Whole-match habit sweep, including slower boss fights. */
  habitSweep?: boolean;
  minTicks?: number;
  /** A second, hash-checked run splits stepMatch to time only the world step. */
  profileStep?: boolean;
}
export interface Checkpoint { tick: number; world: string; local: string }
export interface WaveHp { wave: number; tick: number; hp: number; hpMax: number; pct: number }
export interface WaveTiming { wave: number; maxLive: number; samples: number; meanMs: number; p95Ms: number }
export interface CardAttempt {
  pick: number; openedAt: number; startedAt: number; commandAt: number | null;
  choice: CardId | "pass"; word: string; typed: string; plannedTicks: number;
  keys: number; wrongKeys: number; abandons: number; synthetic: boolean;
}
export interface CardHealingWave {
  wave: number; completed: boolean; healX10000: number; capX10000: number; hitCap: boolean;
}
export interface CardStats {
  policy: CardPolicy; offered: Partial<Record<CardId, number>>; chosen: Partial<Record<CardId, number>>;
  passed: number; syntheticPasses: number; attempts: CardAttempt[]; healing: CardHealingWave[];
}
export interface SurvivalRun {
  arena?: "fan" | "open";
  arenaMetrics?: { spawned: number; walls: number; arrived: number; arrivalTicks: number[]; edges?: { top: number; left: number; right: number } };
  seed: number; preset: Preset; bot: BotId; policy: Policy;
  skillMode?: SkillMode; botAsHuman?: boolean; seats?: 1 | 2;
  trialMode?: TrialMode;
  slotTyping?: TalismanMeter["slotTyping"];
  wardStats?: TalismanMeter["wardStats"];
  slotUnlocks?: { seat: number; slot: number; tick: number; wave: number }[];
  slotGrades?: number[][];
  bossTick?: number | null;
  realTimeMs?: number; trialMs?: number; grades?: GradeId[];
  drops?: number; fires?: number; guaranteeFires?: number; guaranteeDrops?: number; uniqueFires?: number;
  crowdKills?: number; talismanCrowdKills?: number;
  talismanDamage?: number; baseSwordDamage?: number; autoDamage?: number;
  trials?: { tier?: string; quick?: boolean; talisman?: string; wave?: number; live?: number; nearby?: number; targeted?: boolean; hpPct?: number; sampledWpm?: number; readThinkMs?: number; plannedElapsedMs?: number; grade?: GradeId; tick: number; seat: number; uid: number; elapsedMs: number; kind: string; items: number; chars: number; limitMs: number; expectedMs: number; allowedSlips: number; desiredGrade?: GradeId; achievedGrade?: GradeId; score: import("../../src/app/trial-score").TrialScore }[];
  log?: ReplayEntry[]; remoteInputs?: { tick: number; seat: number; input: LocalInput }[]; localHashes?: string[];
  cards: CardStats;
  header: ReplayHeader;
  outcome: "victory" | "defeat" | "timeout";
  endTick: number; simulatedTicks: number; endWave: number; endedThrough: number;
  hp: number; hpMax: number; waveHp: WaveHp[];
  damage: { typed: number; total: number; slot1: number; mechanism: number; consumable: number; formation: number; auto: number; typedBySlot: number[]; seal: number; cleanse: number };
  economy: { earned: number; spent: number; left: number };
  incoming: { bySpecies: Record<string, number>; byDef: Record<string, number>; lethal: { species: string; def: string; tick: number } | null };
  control: { hardTicks: number; foeTicks: number; maxBeastPct: number; worst: { tick: number; serial: number; species: string; age: number; hardTicks: number; mode: string } | null };
  stats: { words: number; keys: number; wrongKeys: number; strayKeys: number; kills: number; maxLive: number; movedTicks: number; releases: number; ultimates: number; rejected: Record<string, number> };
  checkpoints: Checkpoint[];
  timing: WaveTiming[];
}

const pretend = pretendRecords(TRIAL_WORDS, TRIAL_LESSONS);
export const SURVIVAL_RECORDS: readonly WordRecord[] = TRIAL_WORDS.map((word) => {
  const record = pretend.get(word.text) ?? null;
  return { wordId: word.text, text: word.text, level: word.level, group: groupForRecord(record), mastery: record?.mastery ?? 0, recalls: 0 };
});
export const MAX_TICKS = 13 * 60 * SIM.tickHz;

function paceOverride(options: SurvivalOptions) {
  const wpm = options.wpm ?? options.shopWpm;
  const pace = wpm === undefined ? {} : { wpm };
  if (!options.souls && !options.soulTrial) return pace;
  const latency = (SOUL_HAND.reactionMs + SOUL_HAND.switchMs) / 1000;
  const delay = [latency, latency] as const;
  return { ...pace, accuracy: 1 - (options.soulErrorPm ?? SOUL_HAND.errorPm) / 1000, recognize: { known: delay, learning: delay, new: delay } };
}

export function survivalHeader(options: SurvivalOptions): ReplayHeader {
  // CB1 compares an idle reference player, rather than changing the match pace to zero WPM.
  const params = botParams(options.bot === "no-type" ? "standard" : options.bot, paceOverride(options));
  const deps: MatchDeps = {
    ledger: () => ({ remaining: () => 8, take: () => true, snapshot: () => ({ v: 1, entries: [] }) }),
    buildDeck, kPm: (profile) => paceFor(profile).kPm, rulesHash: matchRulesHash,
  };
  const baseHeader = loadMatch({
    ...(options.shop === 2 ? { shop: 2 as const, stock:options.stock } : {}),
    ...(options.souls ? { souls: options.souls } : {}),
    ...(options.wordChain ? { wordChain: options.wordChain } : {}),
    spacedPractice: options.spacedPractice,
    ...(options.skillMode === undefined ? {} : { skillMode: options.skillMode }),
    ...(options.arena ? { arena: options.arena } : {}),
    ...(options.path ? { path: options.path } : {}),
    ...(options.evenHits === 1 ? { evenHits: 1 as const } : {}),
    ...(options.hitArea === 1 ? { hitArea: 1 as const } : {}),
    ...(options.iceRain ? { iceRain: options.iceRain } : {}),
    ...(options.habits === 1 ? { habits: 1 as const, habitOnly: options.habitOnly } : {}),
    ...(options.foes === 2 ? { foes: options.foes, foeOnly: options.foeOnly } : {}),
    ...(options.activity ? { activity: options.activity, spawn: options.activity.id === "king-hunt" ? KING_HUNT.legs[options.activity.leg].spawn : "front" as const, skillMode: "slots" as const } : {}),
    mode: "survival", seed: options.seed, ...(options.battle ? { spawn: "front" as const } : {}),
    stage: options.battle ? STAGES[battleId(options.battle)]! : options.activity ? activityStage(options.activity) : THANH_THACH_AI, preset: options.preset,
    pacing: true, loadout: { ...(options.auto ? { auto: options.auto } : {}), guard: "ward", tamPhap: "kiem-tam", ...(options.slot4 === undefined ? {} : { slot4: options.slot4 }), ...(options.skills === undefined ? {} : { skills: options.skills }) },
    profile: { e: options.declaredWpm ?? params.wpm, a: Math.round(params.accuracy * 1000), cv: Math.round(params.cv * 1000) },
    records: options.battle ? TRIAL_DECK_WORDS.map(({ en, level }) => ({
      wordId: en, text: en, level, group: "new" as const, mastery: 0, recalls: 0,
    })) : SURVIVAL_RECORDS, level: options.battle ? 1 : 2, dueCount: 0, nowMs: 10_000_000,
  }, deps).header;
  const { swordKey2 } = options;
  const header: ReplayHeader = swordKey2 === undefined ? baseHeader : {
    ...baseHeader, swordKey2, rulesHash: matchRulesHash(STAGES[baseHeader.stageId]!, { ...baseHeader, swordKey2 }),
  };
  // Script-only co-op header. The single-seat loadMatch path and rules-hash input stay untouched.
  if(options.seats !== 2) return options.encounter && !options.battle
    ? withRunEvents(header, THANH_THACH_AI, { readJson: () => options.encounter!.previous, writeJson: () => true })
    : header;
  const first=header.seats[0]!;
  return {...header,seats:[{...first,human:true},{...first,seat:1,human:true,profile:{...first.profile},kPm:paceFor({...first.profile}).kPm}]};
}

export function nearby(world: World, x: number, z: number, radius = 3 * SIM.uPerM): number {
  return world.beasts.list.filter((b) => b.alive && (b.x - x) ** 2 + (b.z - z) ** 2 <= radius ** 2).length;
}
const dangerAt = (world: World, x: number, z: number): boolean => world.telegraphs.active.some((t) => !t.cancelled && t.strikeTick >= world.tick && inTelegraph(t, x, z));
const DIRECTIONS = [
  { x: 0, z: -1000, mask: 1 }, { x: 707, z: -707, mask: 9 }, { x: 1000, z: 0, mask: 8 }, { x: 707, z: 707, mask: 10 },
  { x: 0, z: 1000, mask: 2 }, { x: -707, z: 707, mask: 6 }, { x: -1000, z: 0, mask: 4 }, { x: -707, z: -707, mask: 5 },
] as const;

/** Fixed order breaks ties. Score the next half-second and reject directions crossing the field. */
export function mobileArrows(world: World, local: LocalState): number {
  const pos = heroPos(world, local.seat) ?? local;
  if (nearby(world, pos.x, pos.z) < 4 && !dangerAt(world, pos.x, pos.z)) return 0;
  const f = world.stage.field;
  const margin = SIM.uPerM / 2;
  let best = Infinity;
  let mask = 0;
  for (const dir of DIRECTIONS) {
    const x = pos.x + dir.x * 2.5 * SIM.uPerMm;
    const z = pos.z + dir.z * 2.5 * SIM.uPerMm;
    if (x < f.minXMm * SIM.uPerMm + margin || x > f.maxXMm * SIM.uPerMm - margin || z < f.minZMm * SIM.uPerMm + margin || z > f.maxZMm * SIM.uPerMm - margin) continue;
    const score = nearby(world, x, z) * 1000 + (dangerAt(world, x, z) ? 1_000_000 : 0);
    if (score < best) { best = score; mask = dir.mask; }
  }
  return mask;
}

const identity = (word: LiveWord): string => [word.index, word.born, word.wordId, word.kitSlot].join(":");
/** Read the visible ward and tells; estimate recognition and remaining keys without drawing RNG. */
export function defensiveWard(world: World, seat: number, params = botParams("standard")): LiveWord | undefined {
  const pos = heroPos(world, seat)!;
  const word = world.words.live.find((w) => w.seat === seat && wardSlot(world, seat, w.slot) && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing"));
  if (!word) return undefined;
  const familiarity = word.assumed || word.group === "known" ? "known" : word.group === "new" ? "new" : "learning";
  const recognize = params.recognize[familiarity];
  const crowd = world.words.live.filter((w) => w.kitSlot >= 0).length >= params.crowdAt ? 1 - params.crowdDrop : 1;
  const speed = params.wpm * crowd * (1 - Math.min(0.3, params.fatigue * world.tick / 36000));
  const ticks = Math.ceil(SIM.tickHz * ((recognize[0] + recognize[1]) / 2 + Math.max(0, word.text.length - word.typed - 1) * 12 / speed)) + 2;
  return world.telegraphs.active.some((t) => !t.cancelled && t.strikeTick - world.tick >= ticks && inTelegraph(t, pos.x, pos.z)
    && !world.wards.list.some((w) => w.seat === seat && w.charges > 0 && w.untilTick > t.strikeTick)) ? word : undefined;
}
export function chooseWord(world: World, seat: number, params: TypistParams = botParams("standard"), local?: LocalState, noGuard = false): LiveWord | undefined {
  if (world.souls) {
    const bubbles = visibleSouls(world, seat);
    const urgent = world.souls[seat]!.clock + SOUL_HAND.urgentTicks;
    const first = bubbles.find(b => b.typed > 0) ?? [...bubbles].sort((a, b) =>
      Number(b.from === "seal") - Number(a.from === "seal") ||
      Math.min(a.until, urgent) - Math.min(b.until, urgent) || a.text.length - b.text.length ||
      a.until - b.until || a.id - b.id)[0];
    return first && world.words.live[first.word];
  }
  if(world.talismans && local) {
    // 599: unlock the kit first, then upgrade it as soon as its team clock is ready.
    const state = world.talismans, pouch = state.pouch[seat]!;
    const unlocks = (w: LiveWord): number => {
      const p = pouch.find(p => p.wordIndex === w.index);
      return p && !state.slotState[seat]![TALISMAN_RULES.tierSlot[TALISMANS[p.talisman].tier]]!.unlocked ? 1 : 0;
    };
    const ward = defensiveWard(world, seat, params);
    const pos = heroPos(world, seat)!;
    const crowded = nearby(world, pos.x, pos.z) >= 4;
    const rank = (w: LiveWord): number => w.index === ward?.index ? 0 : w.kind === "talisman" || w.kind === "seal" ? 1
      : w.slot === 3 && crowded ? 2 : w.slot === 2 ? 3 : w.slot === 4 ? 4 : w.slot === 1 ? 5 : 99;
    return world.words.live.filter(w=>w.seat===seat && w.kitSlot>=0 && !w.jammed && (w.state==="ready" || w.state==="typing") && rank(w) < 99
      && (w.kind === "slot" && w.slot !== 5 && state.slotState[seat]?.[w.slot!]?.unlocked && world.tick >= (world.skills.seats[seat]!.cooldownUntil[w.slot!] ?? 0)
        || w.kind === "seal" || w.kind === "talisman" && pouch.some(p=>p.wordIndex===w.index && (!p.sealed && talismanReady(world,local,p.talisman)))))
      .sort((a,b)=>unlocks(b)-unlocks(a)
        || rank(a)-rank(b)||a.born-b.born||a.index-b.index)[0];
  }
  const ward = noGuard ? undefined : defensiveWard(world, seat, params);
  if (ward) return ward;
  const pos = heroPos(world, seat)!;
  const crowded = nearby(world, pos.x, pos.z) >= 4;
  const full = world.seats[seat]!.chanNguyenPm >= CHAN_NGUYEN.full * 1000;
  const rank = (w: LiveWord): number => {
    if (w.kind === "seal") return 1;
    const role = slotRole(world, seat, w.slot);
    return role === "energy" && full ? 0 : role === "guard" && crowded && !noGuard ? 2 : role === "attack" ? attackRank(w.slot!, 3) : role === "stream" ? 5 : 99;
  };
  return world.words.live.filter((w) => w.seat === seat && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing") && rank(w) < 99)
    .sort((a, b) => rank(a) - rank(b) || a.born - b.born || a.index - b.index)[0];
}

const MECH_ORDER: readonly MechanismId[] = ["kiem-thung", "loi-phu-tru", "phong-an-vong"];

/** Fixed priority lists are bot heuristics, never changes to the card or balance tables. */
export const DAMAGE_ORDER: readonly CardId[] = [
  "storm-verse", "heaven-splitting-prose", "arcing-qi", "ember-ink", "echo-thread", "qi-circulation",
  "grand-lexicon", "tribulation-conduit", "severing-truth", "flawless-edge", "array-resonance",
  "deep-incantation", "piercing-thread", "tide-crescent", "heaven-seal", "mirror-focus", "scholars-echo",
  "shatter-armor", "glass-meridian", "cull-the-weak", "flowing-qi", "swift-brush", "eternal-flow",
  "wide-sky-volley", "calm-mind", "blood-drinker", "jade-dew", "lotus-ward", "iron-skin", "rest-pavilion",
  "unbroken-barrier", "golden-body-seal", "rhythm-step", "merchants-seal", "formation-gift", "spirit-reserve",
  "binding-lattice", "avarice-incense", "blood-ink",
];
export const SUSTAIN_ORDER: readonly CardId[] = [
  "jade-dew", "blood-drinker", "rest-pavilion", "iron-skin", "lotus-ward", "unbroken-barrier",
  "eternal-flow", "golden-body-seal", "rhythm-step", "calm-mind",
  ...DAMAGE_ORDER.filter(id => !["jade-dew", "blood-drinker", "rest-pavilion", "iron-skin", "lotus-ward",
    "unbroken-barrier", "eternal-flow", "golden-body-seal", "rhythm-step", "calm-mind"].includes(id)),
];

export function chooseCard(offer: CardOffer, policy: CardPolicy, rng: Pick<ReturnType<typeof createRng>["ai"], "int">): CardId | "pass" {
  if (policy === "none") return "pass";
  if (policy === "random") return offer.ids[rng.int(0, offer.ids.length - 1)]!;
  const order = policy === "sustain-first" ? SUSTAIN_ORDER : DAMAGE_ORDER;
  return [...offer.ids].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0]!;
}

/** Card letters stay in this bot-owned buffer. Only a matched whole word enters the sim. */
export class CardHand {
  readonly stats: CardStats;
  private readonly rng;
  private readonly typist;
  private token = "";
  private attempt: CardAttempt | undefined;
  private queue: { at: number; event: KeyEvent }[] = [];
  private readonly idle: boolean;
  constructor(options: SurvivalOptions) {
    this.idle = options.bot === "no-type" || options.policy === "no-type";
    // Neither card decisions nor menu keystrokes advance the combat hand or world streams.
    this.rng = createRng((options.seed ^ 0xca4d_b07) >>> 0).ai;
    this.typist = new HumanTypist(botParams(options.bot, paceOverride(options)), createRng((options.seed ^ 0xca4d_7a9) >>> 0).ai);
    this.stats = { policy: options.cardPolicy ?? "greedy-damage", offered: {}, chosen: {}, passed: 0, syntheticPasses: 0, attempts: [], healing: [] };
  }
  tick(world: World): SimCommand | undefined {
    const offer = world.cardOffer;
    if (!offer) { this.token = ""; return; }
    const token = `${offer.pick}:${offer.renewsThisBreak}`;
    if (token !== this.token) {
      this.token = token;
      for (const id of offer.ids) this.stats.offered[id] = (this.stats.offered[id] ?? 0) + 1;
      const choice = this.idle ? "pass" : chooseCard(offer, this.stats.policy, this.rng);
      const word = choice === "pass" ? "pass" : offer.words[offer.ids.indexOf(choice)]!.text;
      this.attempt = { pick: offer.pick, openedAt: world.tick, startedAt: world.tick + Math.ceil(CARDS_RULES.inputLockMs * SIM.tickHz / 1000),
        commandAt: null, choice, word, typed: "", plannedTicks: 0, keys: 0, wrongKeys: 0, abandons: 0, synthetic: this.idle };
      this.stats.attempts.push(this.attempt);
      this.queue = [];
    }
    const attempt = this.attempt!;
    if (attempt.commandAt !== null) return;
    if (this.idle) {
      if (world.tick - attempt.openedAt < 10 * SIM.tickHz) return;
    } else {
      if (world.tick < attempt.startedAt) return;
      if (this.queue.length === 0) {
        const word = world.header.deck.find(w => w.text === attempt.word);
        const familiarity = word?.group === "known" || word?.assumed || attempt.choice === "pass" ? "known" : "learning";
        const plan = this.typist.word(attempt.word.slice(attempt.typed.length), { familiarity, live: offer.ids.length, minute: world.tick / 3600 });
        attempt.plannedTicks += plan.ticks;
        this.queue = plan.events.map(event => ({ at: world.tick + event.at, event }));
      }
      while (this.queue[0] && this.queue[0].at <= world.tick) {
        const { event } = this.queue.shift()!;
        if (event.kind === "abandon") { attempt.abandons += 1; attempt.typed = ""; break; }
        if (event.kind !== "key") continue;
        attempt.keys += 1;
        // Incorrect letters are rejected locally; their Backspace still costs HumanTypist time.
        if (event.key === attempt.word[attempt.typed.length]) attempt.typed += event.key;
        else attempt.wrongKeys += 1;
      }
      if (attempt.typed !== attempt.word) return;
    }
    attempt.commandAt = world.tick;
    return { type: "card", seat: offer.seat, pick: offer.pick, choice: attempt.choice };
  }
  sampleHealing(world: World, local: LocalState): void {
    const wave = local.survival?.wave ?? 0;
    const row = this.stats.healing.find(row => row.wave === wave);
    if (!row) return;
    row.healX10000 = local.survival?.cards?.healX10000 ?? 0;
    const capPm = cardValue(world, "blood-ink", "healCapPerWaveHpPm", local.seat) || CARDS_RULES.healCapPerWaveHpPm;
    row.capX10000 = local.hpMax * capPm * CARDS_RULES.healingAccumulatorScale / 1000;
    row.hitCap = row.healX10000 === row.capX10000;
  }
}

/** One real shop command at a time, with menu time charged to the HumanTypist. */
export function shopCommand(world: World, seat: number): SimCommand | undefined {
  if (world.cardOffer || !shopOpen(world)) return undefined;
  const money = world.economy.wallets[seat]!.linhSa;
  const stock = world.header.shop === 2 ? stockModel(world, seat).items : undefined;
  // Build the kit in order, then upgrade it in that same order.
  for (const [index, mech] of MECH_ORDER.entries()) {
    const slot = world.mechanisms.slots[index]!;
    if (slot.mech !== null) continue;
    if (stock) {
      const item = stock[index];
      if (item?.state.available && isEscort(item.id)) return { type: "place", seat, slot: index, mech: item.id, offer: item.offer };
    } else if (money >= MECHANISM_DEFS[mech].price) return { type: "place", seat, slot: index, mech };
  }
  for (const index of MECH_ORDER.keys()) {
    const slot = world.mechanisms.slots[index]!;
    if (stock && slot.owner !== undefined && slot.owner !== seat) continue;
    const price = stock ? cardShopPrice(world, seat, upgradePrice(slot)) : upgradePrice(slot);
    if (price > 0 && money >= price) return { type: "upgrade", seat, slot: index };
  }
  if (stock) {
    const item = stock.find(i => i.id === "hoi-xuan-dan" && i.state.available);
    return item && { type: "buy", seat, item: "hoi-xuan-dan", offer: item.offer };
  }
  const slots = world.consumables.seats[seat]!.slots;
  const existing = slots.find((s) => s.item === "hoi-xuan-dan");
  const room = existing ? existing.count < CONSUMABLES.stack : slots.some((s) => s.item === null || s.count === 0);
  if (money >= CONSUMABLE_DEFS["hoi-xuan-dan"].price && room) return { type: "buy", seat, item: "hoi-xuan-dan" };
  return undefined;
}

export function soulHand(world: World, local: LocalState, commands: SimCommand[], lastCast: number[], noGuard = false): void {
  const { seat } = local;
  const state = world.souls![seat]!;
  if (world.tick < state.readyAt || world.tick % SOUL_HAND.considerTicks || !world.beasts.live || !isBanQuyetLive(world, seat)) return;
  const nearFull = state.balance >= SOULS.limit - SOUL_HAND.reserveSpace;
  const origin = quantizeOrigin(local);
  const loadout = world.seats[seat]!.loadout;
  const price = (slot: typeof PRIORITY_SLOTS[number]) => soulCost(skillIn(loadout, slot));
  const candidates = PRIORITY_SLOTS.filter(slot => {
    const skill = skillIn(loadout, slot);
    if (price(slot) > state.balance || world.tick < world.skills.seats[seat]!.cooldownUntil[slot]!) return false;
    if (skill.role === "guard") {
      if (noGuard || world.wards.list.some(w => w.seat === seat && w.charges > 0 && w.untilTick > world.tick)) return false;
      const reactionTicks = Math.ceil(SOUL_HAND.reactionMs * SIM.tickHz / 1000);
      return local.hp * 1000 < local.hpMax * SOUL_HAND.guardHpPm || world.telegraphs.active.some(t =>
        !t.cancelled && world.tick - t.startTick >= reactionTicks && t.strikeTick >= world.tick &&
        t.strikeTick - world.tick <= SOUL_HAND.guardLookaheadTicks && t.source && beastAt(world, t.source)?.boss &&
        inTelegraph(t, origin.x, origin.z));
    }
    const effect = skill.def.effect;
    if (effect.kind === "van-kiem" && !canCastVanKiem(world, seat, origin)) return false;
    const range = "acquireMm" in effect ? effect.acquireMm : "aimRangeMm" in effect ? effect.aimRangeMm :
      "rangeMm" in effect ? effect.rangeMm : SOUL_HAND.fallbackRangeMm;
    const foes = areaVictims(world, origin.x, origin.z, mmToU(range));
    return foes.length >= SOUL_HAND.minFoes || (nearFull && foes.length > 0) ||
      foes.some(b => b.boss || b.general || b.elite !== null);
  });
  const guard = (slot: typeof PRIORITY_SLOTS[number]) => Number(skillIn(loadout, slot).role === "guard");
  const slot = candidates.sort((a, b) => (!nearFull && guard(b) - guard(a)) || price(b) - price(a) || lastCast[a]! - lastCast[b]! || a - b)[0];
  if (slot) commands.push({ type: "soul-cast", seat, slot });
}

/** Optional probe stops only after a completed tick; normal runs keep their full horizon. */
export function runSurvival(options: SurvivalOptions, stopWhen?: (world: World, local: LocalState) => boolean): SurvivalRun {
  if(options.skillMode === "talisman") options={...options,botAsHuman:true};
  const original = survivalHeader(options);
  const header = options.mask ? { ...original, feel: options.mask } : original;
  const world = createWorld(STAGES[header.stageId]!, options.seed, header);
  const sentences = world.souls?.map((_, seat) => goldenHand(options.seed, seat));
  const local = createLocal(0, world.stage, world.gPm, "survival");
  const botSalt = options.bot === "child" ? 11 : options.bot === "fast" ? 17 : 5;
  const typist = new HumanTypist(botParams(options.bot, { ...paceOverride(options), tactics: options.policy === "no-type" ? "none" : "fair" }), createRng((options.seed ^ 0xb07b07 ^ botSalt) >>> 0).ai);
  const randomKeys = options.soulTrial === "random" ? createRng(options.seed).ai : undefined;
  const lastCast = world.souls?.map(() => Array<number>(6).fill(-1));
  const cardHand = new CardHand(options);
  const eventInput = options.encounter && eventHand(options.bot, options.seed, options.encounter.policy, options.wpm);
  const remote=options.seats===2 ? createLocal(1,world.stage,world.gPm,"survival") : undefined;
  const remoteHand=remote ? new HumanTypist(botParams(options.bot,{...(options.souls ? paceOverride(options) : {}), tactics:options.policy==="no-type"?"none":"fair"}),createRng((options.seed^0x5782_7a9)>>>0).ai) : undefined;
  let remoteTarget="", remoteQueue: {at:number;event:KeyEvent}[]=[];
  const trialHands=header.seats.map(s=>new BotTrial(options.seed,options.bot,s.seat,options.trialMode));
  const meter=world.talismans ? new TalismanMeter(world) : undefined;
  const trials: NonNullable<SurvivalRun["trials"]>=[];
  const log: ReplayEntry[]=[];
  const remoteInputs: NonNullable<SurvivalRun["remoteInputs"]>=[];
  let target = "";
  let queue: { at: number; event: KeyEvent }[] = [];
  let menuAt = 0;
  let pendingShop:SimCommand|undefined;
  let movedTicks = 0;
  let releases = 0;
  let ultimates = 0;
  let endTick: number | null = null;
  let endWave = 0;
  let maxBeastPct = 0;
  let worst: SurvivalRun["control"]["worst"] = null;
  const rejected: Record<string, number> = {};
  const waveHp: WaveHp[] = [];
  const checkpoints: Checkpoint[] = [];
  const timings = new Map<number, { samples: number[]; maxLive: number }>();
  const incoming: SurvivalRun["incoming"] = { bySpecies: {}, byDef: {}, lethal: null };
  // Either side of a soul pair can still be fighting at the classic 13-minute cutoff.
  const horizon = world.souls || options.soulTrial ? 30 * 60 * SIM.tickHz : MAX_TICKS;
  const maxTicks = options.habitSweep ? 30 * 60 * SIM.tickHz : Math.min(options.maxTicks ?? horizon, horizon);
  const minTicks = Math.min(options.minTicks ?? 0, maxTicks);
  const mark = (): void => { checkpoints.push({ tick: world.tick, world: hex32(hashWorld(world)), local: hex32(hashLocal(local)) }); };
  const arenaMetrics = { spawned: 0, walls: 0, arrived: 0, arrivalTicks: [] as number[] };
  const openEdges = world.arena === "open" ? { top: 0, left: 0, right: 0 } : undefined;
  const pendingArrivals = new Set<number>();
  while (world.tick < maxTicks && (endTick === null || world.tick < minTicks)) {
    const commands: SimCommand[] = [];
    const inputs: LocalInput[] = [];
    const realm=world.talismans?.realm;
    const closing=realm!==undefined;
    const active = endTick === null && !closing;
    if(realm && options.botAsHuman) {
      const answers=answerRealm(world,trialHands);
      for(const a of answers) {
        const { corrected: _corrected, ...score } = a.score;
        commands.push({type:"trial-result",seat:a.seat,uid:realm.uid,...score,quit:false});
        meter!.trialMs+=a.elapsedMs;
        trials.push({tick:world.tick,seat:a.seat,uid:realm.uid,elapsedMs:a.elapsedMs,kind:realm.kind,tier:realm.tier,quick:realm.quick,talisman:realm.talisman,wave:world.waves.index,live:world.beasts.live,nearby:nearby(world,local.x,local.z),targeted:dangerAt(world,local.x,local.z),hpPct:local.hp*100/local.hpMax,sampledWpm:a.sampledWpm,readThinkMs:a.readThinkMs,plannedElapsedMs:a.plannedElapsedMs,items:a.items,chars:a.chars,limitMs:a.limitMs,expectedMs:a.expectedMs,allowedSlips:a.allowedSlips,score:a.score,...(a.desiredGrade ? {desiredGrade:a.desiredGrade,achievedGrade:a.achievedGrade} : {})});
      }
      target="";queue=[];remoteTarget="";remoteQueue=[];
    }
    const origin = quantizeOrigin(local);
    if (active && world.cardOffer) {
      target = ""; queue = [];
      if (local.arrows) inputs.push({ type: "arrows", mask: 0 });
      const command = cardHand.tick(world);
      if (command) commands.push(command);
    } else if (active) cardHand.tick(world);
    if (active && !world.cardOffer && options.policy === "mobile") {
      const normal = world.tick % 30 === 0 ? options.steer?.(world, local) ?? mobileArrows(world, local) : undefined;
      const mask = options.habitSteer?.(world.tick, local, normal) ?? normal;
      if (mask !== undefined) inputs.push({ type: "arrows", mask });
    }
    if(active && meter && options.policy!=="no-type" && !world.cardOffer && world.tick%30===0) {
      const pickup=pickupInput(world,local); if(pickup) inputs.push(pickup);
      else if(local.moveTarget) inputs.push({type:"move-to",point:{x:local.x,z:local.z}});
    }
    const eventTyping = active && eventInput?.(world, commands);
    if (eventTyping) { target = ""; queue = []; }
    if (active && !eventTyping && options.policy !== "no-type" && !world.cardOffer) {
      if (options.shopper && shopOpen(world) && world.tick < menuAt) options.shopper.openTicks++;
      if (shopOpen(world) && world.tick >= menuAt) {
        const shopper=options.shopper;
        const command=pendingShop ?? (shopper ? shopper.choose(world,local) : shopCommand(world,0));
        if(command){
          if(shopper && !pendingShop && shopper.delay){
            pendingShop=command;
            menuAt=world.tick+shopper.delay;
          } else {
            pendingShop=undefined;
            commands.push(command);
            menuAt=world.tick+typist.lookAway();
          }
          if(shopper) {
            shopper.charge(menuAt-world.tick);
            shopper.openTicks++;
          }
        }
      }
      const stock = world.consumables.seats[0]!;
      const pill = stock.slots.findIndex((s) => s.item === "hoi-xuan-dan" && s.count > 0);
      if (options.shopper) {
        const use = options.shopper.use(world, local, origin);
        if (use) commands.push(use);
      } else if (pill >= 0 && local.hp <= local.hpMax * 0.75 && local.healLeft === 0 && world.tick >= stock.cooldownUntil && !local.down) commands.push({ type: "consumable", seat: 0, slot: pill, origin, aim: null });
      if (world.casts.prepared[0] && world.seats[0]!.chanNguyenPm >= CHAN_NGUYEN.full * 1000 && (options.xd01?.release(world) ?? true) && ultimateTarget(world, 0, origin, options.ultimateFoes)) {
        commands.push({ type: "ultimate", seat: 0, origin, aim: null }); ultimates += 1;
      }
      let word = world.words.live.find((w) => identity(w) === target && w.kitSlot >= 0 && !w.jammed && (w.state === "ready" || w.state === "typing"));
      const noGuard = options.soulTrial === "no-guard";
      if (lastCast) soulHand(world, local, commands, lastCast[0]!, noGuard);
      const ward = world.talismans || world.souls || noGuard ? undefined : defensiveWard(world, 0, typist.params);
      if (ward && ward !== word) { word = ward; target = identity(ward); queue = []; }
      if (!word) {
        word = chooseWord(world, 0, typist.params, local, noGuard);
        if (options.xd01) word = options.xd01.choose(world, word);
        if (word && options.selectWord) word = options.selectWord(world, word);
        target = word ? identity(word) : "";
        queue = [];
      }
      if (randomKeys) {
        if (world.tick % Math.round(12 * SIM.tickHz / typist.params.wpm) === 0 && visibleSouls(world, 0).length)
          commands.push({ type: "key", seat: 0, letter: randomKeys.int(0, 25), ms: Math.floor(world.tick * 1000 / SIM.tickHz), origin, aim: null });
      } else if (sentences?.[0]?.(world, origin, commands)) {
        queue = [];
        target = "";
      } else if (word && world.tick >= menuAt && (!world.souls || visibleSouls(world, 0).length)) {
        const router = world.words.sessions[0]!.router;
        if (queue.length === 0) {
          const familiarity = word.assumed || word.group === "known" ? "known" : word.group === "new" ? "new" : "learning";
          queue = typist.word(word.text.slice(word.typed), { familiarity, live: world.words.live.filter((w) => w.kitSlot >= 0).length, minute: world.tick / 3600 }).events.map((event) => ({ at: world.tick + event.at, event }));
        }
        const next = queue[0];
        if (next && next.at <= world.tick) {
          if (router.lock >= 0 && router.lock !== word.kitSlot) {
            commands.push({ type: "release", seat: 0 }); releases += 1;
          } else {
            queue.shift();
            if (next.event.kind === "abandon") {
              commands.push({ type: "release", seat: 0 }); releases += 1; target = ""; queue = [];
            } else if (next.event.kind === "key") {
              const letter = next.event.correct ? word.text.charCodeAt(word.typed) - 97 : next.event.key.charCodeAt(0) - 97;
              if (Number.isInteger(letter) && letter >= 0 && letter < 26) { meter?.recordKey(word); commands.push({ type: "key", seat: 0, letter, ms: Math.floor(world.tick * 1000 / SIM.tickHz), origin, aim: world.talismans?.pouch[0]?.some(p=>p.wordIndex===word.index) ? talismanAim(world,local,world.talismans.pouch[0]!.find(p=>p.wordIndex===word.index)!.talisman) : null }); }
            }
            // Wrong keys never enter this router: preserve their delay, skip their Backspace.
          }
        }
      }
    }
    if (active && world.phase === "prep" && !pendingShop && (!options.shopper || world.tick>=menuAt)) commands.push({ type: "start" });
    if (active && !eventTyping && !world.cardOffer && world.phase === "break" && PRESETS[world.preset].breakMs === "enter" && !commands.some((c) => c.type === "place" || c.type === "upgrade" || c.type === "buy")) commands.push({ type: "continue" });
    const remoteIn:LocalInput[]=[];
    if(remote && active && world.cardOffer){remoteTarget="";remoteQueue=[];if(remote.arrows) remoteIn.push({type:"arrows",mask:0});}
    if(remote && remoteHand && active && options.policy!=="no-type" && !world.cardOffer) {
      if(world.tick%30===0) {
        if(options.policy==="mobile") remoteIn.push({type:"arrows",mask:mobileArrows(world,remote)});
        const pickup=pickupInput(world,remote); if(pickup) remoteIn.push(pickup);
        else if(remote.moveTarget) remoteIn.push({type:"move-to",point:{x:remote.x,z:remote.z}});
      }
      if (lastCast) soulHand(world, remote, commands, lastCast[1]!);
      let word=world.words.live.find(w=>w.seat===1 && identity(w)===remoteTarget && w.kitSlot>=0 && !w.jammed && (w.state==="ready" || w.state==="typing"));
      if(!word){word=chooseWord(world,1,remoteHand.params,remote);remoteTarget=word?identity(word):"";remoteQueue=[];}
      if (sentences?.[1]?.(world, quantizeOrigin(remote), commands)) {
        remoteQueue = [];
        remoteTarget = "";
      } else if(word && (!world.souls || visibleSouls(world, 1).length)){
        if(!remoteQueue.length) remoteQueue=remoteHand.word(word.text.slice(word.typed),{familiarity:word.assumed||word.group==="known"?"known":word.group==="new"?"new":"learning",live:world.words.live.filter(w=>w.seat===1 && w.kitSlot>=0).length,minute:world.tick/3600}).events.map(event=>({at:world.tick+event.at,event}));
        const next=remoteQueue[0];
        if(next && next.at<=world.tick){
          const lock=world.words.sessions[1]!.router.lock;
          if(lock>=0 && lock!==word.kitSlot) commands.push({type:"release",seat:1});
          else {remoteQueue.shift();if(next.event.kind==="abandon"){commands.push({type:"release",seat:1});remoteTarget="";remoteQueue=[];}
          else if(next.event.kind==="key"){const letter=next.event.correct?word.text.charCodeAt(word.typed)-97:next.event.key.charCodeAt(0)-97;
            if(Number.isInteger(letter)&&letter>=0&&letter<26) { meter?.recordKey(word); commands.push({type:"key",seat:1,letter,ms:Math.floor(world.tick*1000/SIM.tickHz),origin:quantizeOrigin(remote),aim:world.talismans?.pouch[1]?.some(p=>p.wordIndex===word.index)?talismanAim(world,remote,world.talismans.pouch[1]!.find(p=>p.wordIndex===word.index)!.talisman):null});}}}
        }
      }
    }
    const wave = world.waves.index;
    // readWorld pays telegraphs first, then hero-strike events. Keep their source before cleanup/reuse.
    const last = world.events.lastTick();
    const sources = last.flatMap((event) => {
      if (event.type !== "telegraph" || event.stage !== "strike" || event.id <= local.lastStrikeSeen || !insideShape(event, Math.round(local.x / 60), Math.round(local.z / 60))) return [];
      const strike = survivalTelegraphDef(event.def).strike;
      if (strike.playerHp <= 0 && (strike.hpMaxPm ?? 0) <= 0 && strike.knockMm <= 0) return [];
      const beast = event.source ? world.beasts.list[event.source.slot] : undefined;
      return [{ species: beast?.serial === event.source?.serial ? beast!.species : event.def, def: event.def }];
    });
    for (const event of last) if (event.type === "hero-strike" && event.seat === local.seat) sources.push({ species: event.species, def: "hero-strike:" + event.kind });
    let elapsed = 0;
    meter?.beforeStep();
    let remoteOwn:SimCommand[]=[];
    if(remote){
      if(options.recordLog) for(const input of remoteIn) remoteInputs.push({tick:world.tick,seat:1,input});
      stepLocal(remote,world,remoteIn,closing);
      remoteOwn=drainLocalCommands(remote);
      drainLocalEvents(remote);
    }
    if (world.feel) chooseCamp(world, commands);
    const startMs = options.clock ? performance.now() : 0;
    if (options.profileStep || remote) {
      stepLocal(local, world, inputs, closing);
      const own = [...remoteOwn,...drainLocalCommands(local)];
      const fed = closing
        ? [...commands.filter(c=>c.type==="trial-result"),...own.filter(c=>c.type==="card-shield"),...own.filter(c=>c.type!=="card-shield")]
        : [...own.filter(c => c.type === "card-shield"), ...commands, ...own.filter(c => c.type !== "card-shield")];
      if(options.recordLog){
        for(const input of inputs) log.push({tick:world.tick,local:input});
        for(const command of fed) log.push({tick:world.tick,command});
      }
      const start = options.profileStep ? performance.now() : 0;
      step(world, fed);
      elapsed = options.profileStep ? performance.now() - start : 0;
    } else stepMatch(world, local, inputs, commands, options.recordLog ? log : undefined);
    options.clock?.(performance.now()-startMs);
    if (active) {
      if (local.arrows) movedTicks += 1;
      const row = timings.get(wave) ?? { samples: [], maxLive: 0 };
      if (options.profileStep) row.samples.push(elapsed);
      row.maxLive = Math.max(row.maxLive, world.beasts.live); timings.set(wave, row);
      for (const b of world.beasts.list) if (b.hardTicks > 0) {
        const age = Math.max(1, world.tick - b.bornAt);
        const value = b.hardTicks * 100 / age;
        if (value > maxBeastPct) {
          maxBeastPct = value;
          worst = { tick: world.tick, serial: b.serial, species: b.species, age, hardTicks: b.hardTicks, mode: b.mode };
        }
      }
    }
    options.xd01?.observe(world);
    cardHand.sampleHealing(world, local);
    for (const event of world.events.drain()) {
      if (lastCast && event.type === "soul-spend") lastCast[event.seat]![event.slot] = event.tick;
      if (options.measureArena && event.type === "spawn") {
        arenaMetrics.spawned += 1;
        pendingArrivals.add(event.beast.serial);
        if (openEdges) {
          let source: "top" | "left" | "right" = "top", best = Number.MAX_SAFE_INTEGER;
          for (const edge of ["top", "left", "right"] as const) for (const p of OPEN_ARENA.play.spawns[edge]) {
            const d = dist2(Math.round(event.x * 1000), Math.round(event.z * 1000), p.xMm, p.zMm);
            if (d < best) { best = d; source = edge; }
          }
          openEdges[source] += 1;
        }
        const radius = FAN_ARENA.radiusMm - 2000;
        if (world.arena === "fan" && dist2(Math.round(event.x * 1000), Math.round(event.z * 1000), FAN_ARENA.apex.xMm, FAN_ARENA.apex.zMm) < radius * radius) arenaMetrics.walls += 1;
      }
      if (event.type === "realm-close") for (const trial of trials) if (trial.uid === event.uid && trial.grade === undefined) trial.grade = event.grade;
      if (event.type === "wave-start") cardHand.stats.healing.push({ wave: event.wave, completed: false, healX10000: 0,
        capX10000: local.hpMax * CARDS_RULES.healCapPerWaveHpPm * CARDS_RULES.healingAccumulatorScale / 1000, hitCap: false });
      if (event.type === "wave-end") {
        const row = cardHand.stats.healing.find(row => row.wave === event.wave);
        if (row) row.completed = true;
      }
      if (event.type === "card-pick") cardHand.stats.chosen[event.id] = (cardHand.stats.chosen[event.id] ?? 0) + 1;
      if (event.type === "card-pass") {
        cardHand.stats.passed += 1;
        if (cardHand.stats.attempts.at(-1)?.synthetic) cardHand.stats.syntheticPasses += 1;
      }
      if (event.type === "wave-end") waveHp.push({ wave: event.wave, tick: world.tick, hp: local.hp, hpMax: local.hpMax, pct: local.hp * 100 / local.hpMax });
      if (event.type === "rejected") { const key = event.command + ":" + event.reason; rejected[key] = (rejected[key] ?? 0) + 1; }
    }
    if (options.measureArena) for (const beast of world.beasts.list) {
      if (!pendingArrivals.has(beast.serial)) continue;
      if (!beast.alive) { pendingArrivals.delete(beast.serial); continue; }
      if (world.heroes!.some(hero => dist2(beast.x, beast.z, hero.x, hero.z) <= mmToU(2000) * mmToU(2000))) {
        arenaMetrics.arrived += 1;
        arenaMetrics.arrivalTicks.push(world.tick - beast.bornAt);
        pendingArrivals.delete(beast.serial);
      }
    }
    let hitIndex = 0;
    for (const event of drainLocalEvents(local)) if (event.type === "player-hit") {
      const source = sources[hitIndex++];
      if (!source || event.amount <= 0) continue;
      incoming.bySpecies[source.species] = (incoming.bySpecies[source.species] ?? 0) + event.amount;
      incoming.byDef[source.def] = (incoming.byDef[source.def] ?? 0) + event.amount;
      if (local.down && local.hp === 0) incoming.lethal = { ...source, tick: event.tick };
    }
    if (endTick === null && (world.phase === "victory" || world.phase === "defeat")) { endTick = world.tick; endWave = world.waves.index; }
    options.shopProbe?.(world, local);
    if (!options.shopProbe && !options.habitSweep && (!options.soulTrial || options.recordLog) && world.tick % 600 === 0) mark();
    if (stopWhen?.(world, local)) break;
  }
  if (!options.shopProbe && checkpoints.at(-1)?.tick !== world.tick) mark();
  const typed = typedTotal(world.shares);
  const timing = [...timings].map(([wave, row]) => {
    row.samples.sort((a, b) => a - b);
    return { wave, maxLive: row.maxLive, samples: row.samples.length, meanMs: row.samples.length ? row.samples.reduce((a, b) => a + b, 0) / row.samples.length : 0, p95Ms: row.samples[Math.max(0, Math.ceil(row.samples.length * 0.95) - 1)] ?? 0 };
  });
  return {
    ...(options.arena ? { arena: options.arena } : {}),
    ...(options.measureArena ? { arenaMetrics: { ...arenaMetrics, ...(openEdges ? { edges: openEdges } : {}) } } : {}),
    ...(options.skillMode===undefined?{}:{skillMode:options.skillMode}),
    ...(options.botAsHuman===undefined?{}:{botAsHuman:options.botAsHuman}),
    ...(options.seats===undefined?{}:{seats:options.seats}),
    ...(meter ? {skillMode:options.skillMode,botAsHuman:true,...(options.seats===undefined?{}:{seats:options.seats}),
      ...(options.trialMode ? {trialMode:options.trialMode} : {}),
      slotTyping:meter.slotTyping,wardStats:meter.wardStats,slotUnlocks:meter.slotUnlocks,bossTick:meter.bossTick,slotGrades:world.talismans!.slotState.map(seat=>seat.map(slot=>slot.grades.length)),
      realTimeMs:(endTick??world.tick)*1000/SIM.tickHz+meter.trialMs,trialMs:meter.trialMs,grades:meter.grades,
      drops:meter.drops,fires:meter.fires,guaranteeFires:meter.guaranteeFires,guaranteeDrops:meter.guaranteeDrops.size,uniqueFires:meter.firedUids.size,
      crowdKills:meter.crowdKills,talismanCrowdKills:meter.talismanCrowdKills,talismanDamage:meter.talismanDamage,baseSwordDamage:meter.baseSwordDamage,autoDamage:meter.autoDamage,trials} : {}),
    ...(options.recordLog?{log,remoteInputs,localHashes:[hex32(hashLocal(local)),...(remote?[hex32(hashLocal(remote))]:[])]}:{}),
    seed: options.seed, preset: options.preset, bot: options.bot, policy: options.policy, cards: cardHand.stats, header,
    outcome: world.phase === "victory" ? "victory" : world.phase === "defeat" ? "defeat" : "timeout",
    endTick: endTick ?? world.tick, simulatedTicks: world.tick, endWave: endTick === null ? world.waves.index : endWave, endedThrough: world.waves.endedThrough,
    hp: local.hp, hpMax: local.hpMax, waveHp,
    damage: { typed, total: typed + supportTotal(world.shares) + world.shares.auto, slot1: world.shares.typedBySlot[1]!, mechanism: world.shares.mechanism, consumable: world.shares.consumable, formation: world.shares.formation, auto: world.shares.auto, typedBySlot: world.shares.typedBySlot.slice(), seal: world.shares.seal, cleanse: world.shares.cleanse },
    economy: { earned: world.stats.linhSaEarned, spent: world.stats.linhSaSpent, left: world.economy.wallets[0]!.linhSa }, incoming,
    control: { hardTicks: world.stats.hardControlTicks, foeTicks: world.stats.foeTicks, maxBeastPct, worst },
    stats: { words: world.stats.words, keys: world.stats.keys, wrongKeys: world.stats.wrongKeys, strayKeys: world.stats.strayKeys, kills: world.stats.kills, maxLive: world.stats.maxLive, movedTicks, releases, ultimates, rejected }, checkpoints, timing,
  };
}

/** Rebuild both local layers from logged commands and seat-specific inputs; the sim receives integers only. */
export function rebuildSurvival(run: SurvivalRun, observe?: (world: World, local: LocalState) => void): Checkpoint {
  if(!run.log) throw new Error("recordLog is required for a bot rebuild");
  const world=createWorld(STAGES[run.header.stageId]!,run.seed,run.header);
  const locals=run.header.seats.map(s=>createLocal(s.seat,world.stage,world.gPm,"survival"));
  let next=0,remoteNext=0;
  while(world.tick<run.simulatedTicks){
    const commands:SimCommand[]=[],inputs:LocalInput[]=[];
    while(next<run.log.length && run.log[next]!.tick===world.tick){const e=run.log[next++]!;if("command" in e) commands.push(e.command);else inputs.push(e.local);}
    const closing=world.talismans?.realm!==undefined;
    for(const local of [...locals].reverse()){
      const own:LocalInput[]=local.seat===0?inputs:[];
      if(local.seat!==0) while(remoteNext<(run.remoteInputs?.length??0) && run.remoteInputs![remoteNext]!.tick===world.tick) own.push(run.remoteInputs![remoteNext++]!.input);
      stepLocal(local,world,own,closing);drainLocalCommands(local);drainLocalEvents(local);
    }
    const at = world.tick;
    step(world, commands);
    observe?.(world, locals[0]!);
    world.events.drain();
    if(world.tick===at) throw new Error("Replay stalled before all trial results");
  }
  const hashes=locals.map(l=>hex32(hashLocal(l)));
  if(JSON.stringify(hashes)!==JSON.stringify(run.localHashes)) throw new Error("Co-op local hashes differ");
  return {tick:world.tick,world:hex32(hashWorld(world)),local:hashes[0]!};
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const options = JSON.parse(process.argv[2] ?? '{"seed":1,"preset":"balanced","bot":"standard","policy":"stand"}') as SurvivalOptions;
  process.stdout.write(JSON.stringify(runSurvival(options)) + "\n");
}
