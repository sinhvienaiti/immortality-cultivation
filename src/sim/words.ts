import { SOULS, soulCap } from "../content/data/souls";
import { abandonChainWord } from "./word-chain";
import { collectSoul, groundSouls, removeBubble, spawnSoulSeal, stepSouls } from "./souls";
import { OPPOSITES } from "../content/data/bluestone";
import { feelWord } from "./feel";
/**
 * The Bàn Quyết in the sim (canon §6.1–6.4) on kit/typing/session: own first
 * letter (tier 1), no prefixes, edit distance > 1, live-word cap and priority
 * by preset, no word change while typing, 1 s letter rest, Esc keeps errors
 * (`unlockErrors: "keep"`), lock grace. Live only from the wave warning to the
 * wave end and in the boss phase (D42). Deals slot words, Ấn, Tẩy; releases
 * on beast death and when the seat goes down; `word-first-seen` for new words.
 *
 * Layout: a legacy seat owns 8 entries, a talisman seat 12 (seat × stride + j):
 * j 0–4 the five slots (always bound), j 5–6 two Ấn places, j 7 the Tẩy place
 * (bound by dealSeal / dealCleanse, back in `free` when released); j 8–11
 * are fixed pouch triggers in talisman mode. A seat has
 * its own kit session (letters, router, live words; each person sees only
 * their own words, canon §19.1) and its own kit BudgetLedger (cap = min(preset
 * cap; A − 3)). Places go by canon §6.2's priority when several entries wait;
 * an urgent word or the first Ấn takes the place of the lowest-priority word
 * nobody is typing; a full-energy Ultimate may replace the lowest-priority
 * untouched, unlocked skill word. Other skill words never push each other out.
 *
 * Words come, in order: the dim preview shown during the cooldown; for ô 2 and
 * ô 4 this match's new words due to be met again (≥ 45 s apart, canon §6.4,
 * HC8); for ô 4 a fresh new word (waves 1–2, within `newWordAllowance`, not
 * while a typed-answer telegraph charges, not below 90 % accuracy or after a
 * new word took > 1.5 s to start in this wave, and only while two more
 * meetings still fit before wave 4); then the slot's bag at each fallback step
 * (typing/fallback.ts). Bags are kit-picker style shuffled rounds of header
 * deck indexes on `world.rng.words` (no repeat until a round runs out); a bag
 * word whose first letter a pending new word of the match needs is passed
 * over while another fits (a soft reservation: an idle ô 3 word must not hold
 * a letter a re-meeting needs, HC8). A slot leaves the cooldown when Lane 4's
 * `cooldownUntil` passes (rules.ts SLOTS if it is absent); an energy slot
 * (energy.ts; ô 5 in older loadouts) when Chân Nguyên is full.
 *
 * Slot numbers above are the canon's. A four-slot loadout (`skills`) gives each
 * slot the lane of the skill it holds instead (typing/skill-lanes.ts).
 *
 * Events are pushed with the world tick, as sim/events.ts emit does. Wall-clock
 * key times (responseMs) live in `world.wall`, outside hashWorld.
 * Owner: Lane 3.
 */
import { habitWord } from "./habits";
import { counterFoes } from "./foes";
import { breakCardStreak, forgiveCardKey, onCardWord } from "./card-word";
import { FLOW, NEW_WORDS, PACE, PRESETS, SIM, SLOT3_DASH_COOLDOWN_MS, SLOTS, TALISMAN_RULES, matchMode } from "../content/rules";
import { TALISMANS } from "../content/data/talismans";
import { TELEGRAPHS } from "../content/data/telegraphs";
import type {
  BeastRef, BeastState, DeckUse, DeckWord, LiveWord, NodeId, Phase, SimCommand, SimEvent, SlotId, WordGroup, WordReleaseReason, WordSlotKind,
  PouchTalisman, WordsState, World, WorldInit,
} from "../content/types";
import { BudgetLedger } from "../kit/typing/budget";
import { compileDeck } from "../kit/typing/decks";
import { KEY } from "../kit/typing/router";
import { addWord, createSession, dropWord, typeBackspace as kitBackspace, typeLetter, unlock, wordTiming, type TypingSession } from "../kit/typing/session";
import { backCarry, carryReceipt, createCarry, prefixStart, resetCarry, takeCarry, type Alternative, type Carry, type LockSnapshot, type RoutedKey } from "../typing/carry";
import { IC_RULES, kindIndex, type IcKind } from "../typing/config";
import { SOURCE, sourcesFor, fallbackStages, isDeckText, liveWordCap, seatBudget, stageAccepts, type FallbackStage, type FallbackStep } from "../typing/fallback";
import { GRADES, activityFor, eEffX1000, expectedTicks, gradeOf, mqPm } from "../typing/grading";
import { PRACTICE, reviewDebt } from "../typing/practice";
import { remeetTiming, slotPriority, slotWordRules } from "../typing/skill-lanes";
import { meanLengthX10, meaningShown, slotLengths, takesFreshNew, takesRemeetings, type SlotAsk } from "../typing/slots";
import { clearPattern, swordWord } from "./cultivation";
import { clearUltimate, emitCast, nextActionId, prepareUltimate } from "./cast";
import { skillCooldownMs, skillIn } from "../content/data/skill-registry";
import { energyFull, energyWordOpen, isEnergySlot, slotBusyUntil } from "./energy";
import { emit, type EventBody } from "./events";

// WordsState, LiveWord, SeatHeader.flashEX1000 and WallState word times live in content/types.ts (folded in, part A fixes).

/** Five spells, two Seals, one Cleanse; talisman mode adds four pouch places. */
export const ENTRIES_PER_SEAT = (world: Pick<World, "header">): number => world.header.skillMode === "talisman" ? 12 : 8;
export const TALISMAN_ENTRIES = [8, 9, 10, 11] as const;
const SEAL_ENTRIES = [5, 6] as const;
const CLEANSE_ENTRY = 7;
const LIVE_PHASES: ReadonlySet<Phase> = new Set<Phase>(["warning", "wave", "lull", "boss"]);

const ticksOf = (ms: number): number => Math.round((ms * SIM.tickHz) / 1000);
const msOf = (ticks: number): number => Math.round((ticks * 1000) / SIM.tickHz);
const MEET_GAP_TICKS = ticksOf(NEW_WORDS.meetGapMs);
const SLOW_RECOGNIZE_TICKS = ticksOf(NEW_WORDS.slowRecognizeMs);

/** Pushes `body` stamped with the world tick (sim/events.ts emit does the same). */
function out(world: World, body: EventBody): void {
  world.events.push({ ...body, tick: world.tick } as SimEvent);
}

// ── Creating ───────────────────────────────────────────────────────────────

const blankEntry = (index: number, seat: number, j: number): LiveWord => ({
  index,
  seat,
  kind: j < 5 ? "slot" : j < CLEANSE_ENTRY ? "seal" : j === CLEANSE_ENTRY ? "cleanse" : "talisman",
  slot: j < 5 ? ((j + 1) as SlotId) : null,
  beast: null,
  node: null,
  deck: -1,
  wordId: "",
  text: "",
  group: "known",
  assumed: false,
  typed: 0,
  errors: 0,
  firstKeyTick: -1,
  state: "dim",
  until: -1,
  next: -1,
  kitSlot: -1,
  born: -1,
  hint: false,
  jammed: false,
  step: "exact",
  firstLocked: false,
});

export function createWordsState(init: WorldInit): WordsState {
  const deck = init.header.deck;
  const entries = ENTRIES_PER_SEAT(init);
  const seats = Math.max(1, init.seats);
  // The kit deck holds every dealable word once, in header order.
  const deckOf: number[] = [];
  const kitOf = new Array<number>(deck.length).fill(-1);
  const texts = new Set<string>();
  deck.forEach((word, index) => {
    if (!isDeckText(word.text) || texts.has(word.text)) return;
    texts.add(word.text);
    kitOf[index] = deckOf.length;
    deckOf.push(index);
  });
  const kitDeck = compileDeck(deckOf.map((index) => ({ id: deck[index]!.wordId, text: deck[index]!.text, level: 0 })), IC_RULES.words);
  const cap = init.header.souls ? Math.max(...init.header.seats.map(s => soulCap(s.profile.e))) : liveWordCap(init.preset, deck);
  const fallbackProfile = { e: PACE.unknownWpm, a: PACE.defaultAccuracyPm, cv: PACE.defaultCvPm };
  const live: LiveWord[] = [];
  const free: number[] = [];
  const seatWords: WordsState["seats"] = [];
  const sessions: TypingSession[] = [];
  const ledgers: BudgetLedger[] = [];
  const flashE: number[] = [];
  const wpm: number[] = [];
  for (let seat = 0; seat < seats; seat += 1) {
    for (let j = 0; j < entries; j += 1) {
      const index = seat * entries + j;
      const entry = blankEntry(index, seat, j);
      // Survival never needs a Cleanse. Six stream places plus two Seal bindings.
      if (init.header.souls && (j < 5 || j === CLEANSE_ENTRY)) {
        entry.kind = "slot";
        entry.slot = 2;
      }
      live.push(entry);
      if (j >= 5 && j < (init.header.souls ? 7 : 8)) free.push(index);
    }
    seatWords.push({ locked: -1, slots: [-1, ...[0, 1, 2, 3, 4].map((j) => seat * entries + j)], seals: [], cleanse: -1 });

    const header = init.header.seats.find((row) => row.seat === seat) ?? init.header.seats[0];
    const profile = header?.profile ?? fallbackProfile;
    const rules = init.header.souls ? { ...IC_RULES, cooldownTicks: 0, router: { ...IC_RULES.router, softSwitchMaxTyped: 0 } } : IC_RULES;
    sessions.push(createSession(rules, kitDeck, entries));
    const sources = sourcesFor(init.header.skillMode);
    ledgers.push(init.header.souls
      ? new BudgetLedger(seatBudget(soulCap(profile.e)), sources.map(s => s.id === "slot" ? { ...s, cap } : s))
      : new BudgetLedger(seatBudget(cap), sources));
    flashE.push(header?.flashEX1000 ?? eEffX1000(profile));
    wpm.push(profile.e);
  }
  const deckUse: DeckUse[] = [];
  for (let k = 0; k < seats * deck.length; k += 1) deckUse.push({ meetings: 0, lastMeetTick: -1, scored: false, firstSeenTick: -1 });
  return {
    live,
    free,
    seats: seatWords,
    deckUse,
    newUsed: 0,
    letterRest: new Array<number>(26 * seats).fill(0),
    liveCap: cap,
    bags: [],
    sessions,
    ledgers,
    deckOf,
    kitOf,
    bagKeys: [],
    bagNext: [],
    flashE,
    wpm,
    awake: new Array<boolean>(seats).fill(false),
    newPauseWave: new Array<number>(seats).fill(0),
    lastKeyTick: new Array<number>(seats).fill(-1),
    ...(init.header.carry === 1 && !init.header.souls ? { carry: wpm.map(createCarry) } : {}),
  };
}

// ── Reading ────────────────────────────────────────────────────────────────

/** The live beast `ref` points to, or null (a local beastAt: world.ts imports this file). */
export function liveBeast(world: World, ref: BeastRef): BeastState | null {
  const beast = world.beasts.list[ref.slot];
  return beast !== undefined && beast.alive && !beast.freed && beast.serial === ref.serial ? beast : null;
}

const sameBeast = (a: BeastRef | null, b: BeastRef): boolean => a !== null && a.slot === b.slot && a.serial === b.serial;

/** The Bàn Quyết takes letters for this seat now. */
export function isBanQuyetLive(world: World, seat: number): boolean {
  if (world.cardOffer || (world.souls && world.phase === "lull") || !LIVE_PHASES.has(world.phase)) return false;
  const state = world.seats[seat];
  if (state === undefined) return false;
  return !(state.downUntil >= 0 && world.tick < state.downUntil);
}

/** The wave the Bàn Quyết's words belong to: the coming one during its warning (WaveState.index moves when the wave begins). */
export function wordsWave(world: World): number {
  return world.phase === "warning" ? world.waves.index + 1 : world.waves.index;
}

/** The entry of `slot` (1–5) for `seat`. */
export function slotEntry(world: World, seat: number, slot: SlotId): LiveWord | null {
  const index = world.words.seats[seat]?.slots[slot] ?? -1;
  return index >= 0 ? (world.words.live[index] ?? null) : null;
}

/** This match's use of header deck word `deck` by `seat`. */
export function deckUseOf(world: World, seat: number, deck: number): DeckUse {
  return world.words.deckUse[seat * world.header.deck.length + deck]!;
}

const entryJ = (world: World, entry: LiveWord): number => entry.index - entry.seat * ENTRIES_PER_SEAT(world);
const kitKind = (entry: LiveWord): IcKind => (entry.kind === "talisman" ? "slot" : entry.kind === "cleanse" ? "urgent" : entry.kind === "seal" ? "seal" : "slot");
const sourceOf = (entry: LiveWord): number => (entry.kind === "cleanse" ? SOURCE.urgent : entry.kind === "seal" ? SOURCE.seal : entry.kind === "talisman" ? SOURCE.talisman : SOURCE.slot);
/** stats.baseWordUses index: slots 1–5, Seal 6, Cleanse 7, talisman 8. */
const baseUseIndex = (entry: LiveWord): number => (entry.kind === "slot" ? entry.slot! : entry.kind === "seal" ? 6 : entry.kind === "talisman" ? 8 : 7);
const isLive = (entry: LiveWord): boolean => entry.kitSlot >= 0;
const isTalismanEntry = (world: World, entry: LiveWord): boolean => world.talismans !== undefined && entry.kind === "talisman";
const slotUnlocked = (world: World, seat: number, slot: SlotId): boolean =>
  !world.talismans || (slot !== 5 && world.talismans.slotState[seat]?.[slot]?.unlocked === true);
const talismanFor = (world: World, entry: LiveWord): PouchTalisman | undefined =>
  world.talismans?.pouch[entry.seat]?.find(item => item.wordIndex === entry.index);

function talismanDim(world: World, item: PouchTalisman): boolean {
  const state = world.talismans!;
  return item.sealed || item.readyPending || world.tick < (TALISMANS[item.talisman].quick ? state.quickCooldownUntil : state.realmCooldownUntil);
}

function askOf(world: World, entry: LiveWord): SlotAsk {
  const loadout = world.seats[entry.seat]?.loadout;
  return { kind: entry.kind === "talisman" ? "slot" : entry.kind, slot: entry.kind === "talisman" ? 2 : entry.slot, preset: world.preset, wpm: world.words.wpm[entry.seat] ?? PACE.unknownWpm, wave: wordsWave(world),
    ...(loadout?.skills !== undefined && entry.kind === "slot" ? { rule: slotWordRules(loadout)[entry.slot!] } : {}) };
}

/** A charging telegraph with a typed answer: no new word on any slot (canon §10.6). */
function typedAnswerCharging(world: World): boolean {
  const active = world.telegraphs?.active ?? [];
  return active.some((telegraph) => !telegraph.cancelled && telegraph.strikeTick > world.tick && TELEGRAPHS[telegraph.def]?.typedAnswer === true);
}

/** A wave's clock at the seat's pace (canon §23.3: plan times × 1 / k), ticks. */
function waveTicks(world: World, seat: number, wave: number): number {
  const def = world.stage.waves?.[wave - 1];
  if (def === undefined) return 0;
  const kPm = Math.max(1, world.seats[seat]?.kPm ?? 1000);
  return ticksOf(Math.floor((def.durationMs * 1000) / kPm));
}

/** A timed break in ticks; a break that waits for Enter counts 0 (the player may go on at once). */
function breakTicksAtLeast(world: World): number {
  const row = PRESETS[world.preset].breakMs;
  if (row === "enter") return 0;
  return ticksOf(world.stage.kind === "grand" && world.preset === "balanced" ? FLOW.grandBreakMs : row);
}

/**
 * Ticks until wave `NEW_WORDS.meetBeforeWave` begins at the nominal schedule:
 * the running wave's clock, then each break, warning and wave clock (a wave
 * may run longer, never shorter: a lower bound). −1 when there is no such wave.
 */
export function ticksToMeetDeadline(world: World, seat: number): number {
  const last = NEW_WORDS.meetBeforeWave;
  if ((world.stage.waves?.length ?? 0) < last) return -1;
  const wave = wordsWave(world);
  if (wave >= last) return 0;
  let left = 0;
  if (world.phase === "warning") left += Math.max(0, world.phaseEndsAt - world.tick) + waveTicks(world, seat, wave);
  else if (world.phase === "wave") left += Math.max(0, world.waves.startedAt + waveTicks(world, seat, wave) - world.tick);
  const between = breakTicksAtLeast(world) + ticksOf(FLOW.warningMs);
  for (let next = wave + 1; next < last; next += 1) left += between + waveTicks(world, seat, next);
  return left + between;
}

/** Ticks two more meetings of a fresh word need: each ≥ 45 s after the last, plus one ô 2 cooldown to come round (canon §6.4, HC8). */
// Re-meeting cadence deliberately does not follow TALISMAN_RULES.slotCooldownPm.
const REMEET_SPAN_TICKS = (NEW_WORDS.meetings - 1) * ticksOf(NEW_WORDS.meetGapMs + SLOTS[2].cooldownMs);
/** Re-meetings counted on before the deadline: one per ô 4 cooldown (ô 2 and ô 4 together come round at least that often). */
const REMEET_EVERY_TICKS = ticksOf(SLOTS[4].cooldownMs);
/** The two clocks above for this seat: the picked skills' own in a four-slot match. */
function remeetTicks(world: World, seat: number): { readonly span: number; readonly every: number } {
  const loadout = world.seats[seat]?.loadout;
  if (loadout?.skills === undefined) return { span: REMEET_SPAN_TICKS, every: REMEET_EVERY_TICKS };
  const timing = remeetTiming(loadout, world.survival !== undefined);
  return { span: ticksOf(timing.spanMs), every: ticksOf(timing.everyMs) };
}

/** Meetings this match's new words met 1–2 times still need (HC8). */
function pendingMeetings(world: World, seat: number): number {
  let pending = 0;
  world.header.deck.forEach((word, index) => {
    if (word.group !== "new") return;
    const meetings = deckUseOf(world, seat, index).meetings;
    if (meetings >= 1 && meetings < NEW_WORDS.meetings) pending += NEW_WORDS.meetings - meetings;
  });
  return pending;
}

/** Ô 4 may bring a fresh new word to this seat now (canon §6.4, §10.6). */
function freshNewAllowed(world: World, seat: number): boolean {
  const w = world.words;
  if (w.newUsed >= world.newWordAllowance) return false;
  if (world.header.spacedPractice) {
    if (wordsWave(world) !== 1 || world.tick > ticksOf(PRACTICE.lastIntroMs)) return false;
    for (const [i, word] of world.header.deck.entries()) {
      if (word.group !== "new") continue;
      const first = deckUseOf(world, seat, i).firstSeenTick;
      if (first >= 0 && world.tick - first < ticksOf(PRACTICE.gapMs)) return false;
    }
  }
  if (w.newPauseWave[seat] === wordsWave(world)) return false;
  const stats = w.sessions[seat]!.stats;
  const right = stats.keys - stats.errors - stats.strays;
  if (stats.keys > 0 && right * 1000 < NEW_WORDS.lowAccuracyPm * stats.keys) return false;
  // HC8: a word met now must still meet twice more before wave 4, after the meetings already owed.
  const deadline = ticksToMeetDeadline(world, seat);
  if (deadline >= 0) {
    const timing = remeetTicks(world, seat);
    if (deadline < timing.span) return false;
    if (pendingMeetings(world, seat) + NEW_WORDS.meetings - 1 > Math.floor(deadline / timing.every)) return false;
  }
  return !typedAnswerCharging(world);
}

/**
 * First letters (bit per letter) of this match's new words still to be met:
 * those met 1–2 times, and in waves 1–2 the unmet ones while the allowance
 * lasts. Other words pass over them while another word fits (HC8).
 */
function reservedLetters(world: World, seat: number): number {
  const w = world.words;
  const freshOpen = wordsWave(world) <= NEW_WORDS.slot4LastWave && w.newUsed < world.newWordAllowance
    && (!world.header.spacedPractice || world.tick <= ticksOf(PRACTICE.lastIntroMs));
  let mask = 0;
  world.header.deck.forEach((word, index) => {
    if (word.group !== "new" || w.kitOf[index]! < 0) return;
    const meetings = deckUseOf(world, seat, index).meetings;
    if ((meetings >= 1 && meetings < NEW_WORDS.meetings) || (meetings === 0 && freshOpen)) mask |= 1 << (word.text.charCodeAt(0) - 97);
  });
  return mask;
}

const letterBit = (world: World, deck: number): number => 1 << (world.header.deck[deck]!.text.charCodeAt(0) - 97);

/** The seat's locked live word index, or −1. */
function lockedIndex(world: World, seat: number): number {
  const session = world.words.sessions[seat]!;
  return session.router.lock >= 0 ? session.words.owner[session.router.lock]! : -1;
}

function wallTimes(world: World): { first: number[]; last: number[] } {
  const wall = world.wall;
  wall.wordFirstMs ??= [];
  wall.wordLastMs ??= [];
  return { first: wall.wordFirstMs, last: wall.wordLastMs };
}

// ── Bags ───────────────────────────────────────────────────────────────────

function shuffleFrom(order: number[], from: number, world: World): void {
  const rng = world.rng.words;
  for (let index = order.length - 1; index > from; index -= 1) {
    const other = rng.int(from, index);
    const value = order[index]!;
    order[index] = order[other]!;
    order[other] = value;
  }
  // Stable within each shuffled group. No change to slot, first-letter or rescue checks.
  if (world.stage.battle) {
    const topic = (i: number) => Number(OPPOSITES.has(world.header.deck[i]!.text));
    order.splice(from, order.length - from, ...order.slice(from).sort((a, b) => topic(b) - topic(a)));
  }
}

/** The bag of (seat, ask, stage): every non-new deck word the stage accepts, in deck order until its first shuffle. */
function bagFor(world: World, seat: number, ask: SlotAsk, stage: FallbackStage): number {
  const w = world.words;
  const key = seat + "|" + ask.kind + "|" + (ask.slot ?? 0) + "|" + stage.step + "|" + stage.lengths[0] + "-" + stage.lengths[1];
  const found = w.bagKeys.indexOf(key);
  if (found >= 0) return found;
  const order: number[] = [];
  world.header.deck.forEach((word, index) => {
    if (w.kitOf[index]! >= 0 && word.group !== "new" && stageAccepts(stage, ask, word, 0)) order.push(index);
  });
  w.bagKeys.push(key);
  w.bags.push(order);
  w.bagNext.push(order.length);
  return w.bags.length - 1;
}

/** Marks `deck` dealt in bag `b` (it moves to the dealt part, the rest keeps its order). */
function markDealt(world: World, b: number, deck: number): void {
  const w = world.words;
  const order = w.bags[b]!;
  const next = w.bagNext[b]!;
  const at = next < order.length ? order.indexOf(deck, next) : -1;
  if (at < 0) return;
  for (let k = at; k > next; k -= 1) order[k] = order[k - 1]!;
  order[next] = deck;
  w.bagNext[b] = next + 1;
}

/**
 * kit picker's rounds over bag `b`: the first word `claim` accepts (≤ picker.tries
 * tries) that `prefer` likes, else the first one it accepts, or −1.
 */
function pickFromBag(world: World, b: number, open: (deck: number) => boolean, claim: (deck: number) => boolean, prefer: (deck: number) => boolean, rank?: (deck: number) => number): number {
  const w = world.words;
  const order = w.bags[b]!;
  const size = order.length;
  if (size === 0) return -1;
  if (w.bagNext[b]! >= size) {
    shuffleFrom(order, 0, world);
    w.bagNext[b] = 0;
  }
  const tries = IC_RULES.picker.tries;
  let tried = 0;
  let second = -1;
  let from = w.bagNext[b]!;
  for (let round = 0; round < 2 && from < size && tried < tries; round += 1) {
    if (round === 1) {
      if (second >= 0) break;
      // Nothing left in this round fits now: the rest opens the next round, the dealt words reshuffled behind it.
      const next = w.bagNext[b]!;
      const rotated = [...order.slice(next), ...order.slice(0, next)];
      for (let k = 0; k < size; k += 1) order[k] = rotated[k]!;
      from = size - next;
      shuffleFrom(order, from, world);
      w.bagNext[b] = 0;
    }
    if (rank) {
      // Keep the seeded shuffle for ties. Never move a dealt word back into the current round.
      const remaining = order.slice(from).sort((a, b) => rank(a) - rank(b));
      order.splice(from, remaining.length, ...remaining);
    }
    for (let at = from; at < size && tried < tries; at += 1) {
      const deck = order[at]!;
      if (!open(deck)) continue;
      tried += 1;
      if (!claim(deck)) continue;
      if (!prefer(deck)) {
        if (second < 0) second = deck;
        continue;
      }
      markDealt(world, b, deck);
      return deck;
    }
  }
  if (second >= 0) markDealt(world, b, second);
  return second;
}

// ── Dealing ────────────────────────────────────────────────────────────────

interface Choice {
  readonly deck: number;
  readonly step: FallbackStep;
}

/** A new word of this match met before, due again (≥ 45 s since the last meeting, fewer than 3 meetings). */
function remeetDue(world: World, seat: number, deck: number, atTick: number): boolean {
  const use = deckUseOf(world, seat, deck);
  return use.meetings >= 1 && use.meetings < NEW_WORDS.meetings && atTick - use.lastMeetTick >= MEET_GAP_TICKS;
}

/** New words due to be met again: those with more meetings still to come first (they need more time), then the oldest meeting. */
function remeetCandidates(world: World, seat: number, ask: SlotAsk, atTick: number): number[] {
  if (!takesRemeetings(ask)) return [];
  const [lo, hi] = fallbackStages(ask)[1]!.lengths;
  const out: number[] = [];
  world.header.deck.forEach((word, index) => {
    if (word.group === "new" && world.words.kitOf[index]! >= 0 && word.text.length >= lo && word.text.length <= hi && remeetDue(world, seat, index, atTick)) out.push(index);
  });
  return out.sort((a, b) => {
    const ua = deckUseOf(world, seat, a);
    const ub = deckUseOf(world, seat, b);
    return ua.meetings - ub.meetings || ua.lastMeetTick - ub.lastMeetTick || a - b;
  });
}

/** Fresh new words for ô 4, those of the exact length first. */
function freshCandidates(world: World, seat: number, ask: SlotAsk): number[] {
  if (!takesFreshNew(ask) || !freshNewAllowed(world, seat)) return [];
  const [elo, ehi] = slotLengths(ask);
  const [lo, hi] = fallbackStages(ask)[1]!.lengths;
  const exact: number[] = [];
  const wide: number[] = [];
  world.header.deck.forEach((word, index) => {
    if (word.group !== "new" || world.words.kitOf[index]! < 0 || deckUseOf(world, seat, index).meetings > 0) return;
    const length = word.text.length;
    if (length >= elo && length <= ehi) exact.push(index);
    else if (length >= lo && length <= hi) wide.push(index);
  });
  return [...exact, ...wide];
}

/** The step a non-new word fits the ask at now, or null. */
function stepFor(world: World, seat: number, ask: SlotAsk, deck: number): FallbackStage | null {
  const word = world.header.deck[deck]!;
  if (word.group === "new") return null;
  for (const stage of fallbackStages(ask)) if (stageAccepts(stage, ask, word, deckUseOf(world, seat, deck).meetings)) return stage;
  return null;
}

function repaymentTarget(world: World, seat: number, ask: SlotAsk): number {
  const debt = world.words.reviewDebt?.[seat] ?? 0;
  if (debt > 0) return Math.max(3, Math.floor((meanLengthX10(ask.wpm) - debt) / 10));
  // Keep room for long reviews by favouring shorter words in time-critical lanes.
  if (world.header.spacedPractice?.length && ask.wpm < PRACTICE.balanceBelowWpm
      && (ask.kind !== "slot" || ask.rule?.folded)) return Math.floor(meanLengthX10(ask.wpm) / 10);
  return 0;
}

/** The word to show dim while `entry` cools down (canon §6.2): a best guess, dealt first when the slot is ready if it still fits. */
function peekNext(world: World, entry: LiveWord): number {
  if (isTalismanEntry(world, entry)) return entry.next;
  // An energy slot shows its word only once Chân Nguyên is full (canon §6.3).
  if (isEnergySlot(world, entry.seat, entry.slot)) return -1;
  const seat = entry.seat;
  const ask = askOf(world, entry);
  const until = entry.until >= 0 ? entry.until : world.tick;
  const remeet = remeetCandidates(world, seat, ask, until);
  if (remeet.length > 0) return remeet[0]!;
  const fresh = freshCandidates(world, seat, ask);
  if (fresh.length > 0) return fresh[0]!;
  const reserved = reservedLetters(world, seat);
  const target = repaymentTarget(world, seat, ask);
  for (const stage of fallbackStages(ask)) {
    const b = bagFor(world, seat, ask, stage);
    const order = world.words.bags[b]!;
    const next = world.words.bagNext[b]!;
    if (next >= order.length) continue;
    for (let at = next; at < order.length; at += 1) {
      const deck = order[at]!;
      if (target && world.header.deck[deck]!.text.length > target) continue;
      if ((reserved & letterBit(world, deck)) === 0) return deck;
    }
    return !target ? order[next]! : -1;
  }
  return -1;
}

/** Apply the recorded preference to words already visible as well as future deals. */
export function setLearnMeaning(world: World, seat: number, enabled: boolean): void {
  if (!world.seats[seat]) return;
  (world.words.learnMeaning ??= [])[seat] = enabled;
  for (const entry of world.words.live) {
    if (entry.seat !== seat || entry.kitSlot < 0 || entry.deck < 0) continue;
    entry.hint = enabled || meaningShown(world.preset, world.header.deck[entry.deck]!, deckUseOf(world, seat, entry.deck).meetings);
  }
}

/** A soul reserves a new-word place until first lock, but never spends it on display. */
export function dealSoulWord(world: World, entry: LiveWord, victim?: LiveWord): boolean {
  const w = world.words;
  const seat = entry.seat;
  const session = w.sessions[seat]!;
  const { minLen, maxLen, groups } = SOULS.stream;
  const key = seat + "|souls";
  let b = w.bagKeys.indexOf(key);
  if (b < 0) {
    b = w.bags.length;
    const pool = w.deckOf.filter(index => {
      const word = world.header.deck[index]!;
      return groups.includes(word.group) && word.text.length >= minLen && word.text.length <= maxLen;
    });
    w.bagKeys.push(key);
    w.bags.push(pool);
    w.bagNext.push(pool.length);
  }
  let reserved = w.newUsed;
  for (const row of w.live) if (row !== victim && isLive(row) && row.group === "new" && !row.firstLocked) reserved++;
  const practice = world.header.spacedPractice;
  const open = (deck: number) => {
    const word = world.header.deck[deck]!;
    if (practice && word.group === "new") {
      const use = deckUseOf(world, seat, deck);
      if (!use.meetings && (reserved > w.newUsed || !freshNewAllowed(world, seat))) return false;
      if (use.meetings && world.tick - use.lastMeetTick < MEET_GAP_TICKS) return false;
    }
    if (world.souls![seat]!.golden?.text[0]!.toLowerCase() === word.text[0]) return false;
    return session.letters.owner[word.text.charCodeAt(0) - 97] === -1 && (word.group !== "new"
      || deckUseOf(world, seat, deck).meetings > 0 || (entry.kind !== "seal" && reserved < world.newWordAllowance));
  };
  const free = session.letters.free(world.tick, 0);
  const claim = (deck: number) => session.letters.claim(session.deck, session.words, w.kitOf[deck]!,
    kindIndex(kitKind(entry)), world.tick, 0, -1, free) === 1;
  // Due returns must not wait for the entire shuffled bag to turn over.
  let chosen = -1;
  if (practice) {
    const pool = w.bags[b]!;
    const due = pool.filter(i => world.header.deck[i]!.group === "new" && remeetDue(world, seat, i, world.tick));
    due.sort((a, b) => deckUseOf(world, seat, a).lastMeetTick - deckUseOf(world, seat, b).lastMeetTick);
    chosen = due.find(i => open(i) && claim(i)) ?? -1;
  }
  const rank = practice && ((i: number) => {
    const times = deckUseOf(world, seat, i).meetings;
    const word = world.header.deck[i]!;
    if (!times && word.group === "new") return -3;
    if (!times && practice.includes(i)) return -2;
    if (!times && word.group === "due") return -1;
    return times;
  });
  if (chosen < 0) chosen = pickFromBag(world, b, open, claim,
    i => !practice || deckUseOf(world, seat, i).meetings < PRACTICE.repeatLimit, rank);
  if (chosen < 0) return false;
  if (victim) {
    dropLive(world, victim, "replaced");
    victim.state = "dim";
  }
  return goLive(world, entry, chosen, "exact", -1);
}

function recordMeeting(world: World, seat: number, deck: number): boolean {
  const w = world.words;
  const word = world.header.deck[deck]!;
  if (world.cards && !world.cards.seenWords.some((seen) => seen.seat === seat && seen.wordId === word.wordId)) {
    world.cards.seenWords.push({ seat, wordId: word.wordId });
  }
  const use = deckUseOf(world, seat, deck);
  if (world.header.spacedPractice) {
    const debt = w.reviewDebt ??= [];
    debt[seat] = reviewDebt(debt[seat] ?? 0, w.wpm[seat]!, word.text.length, world.header.spacedPractice?.includes(deck) === true);
  }
  use.meetings += 1;
  use.lastMeetTick = world.tick;
  const first = word.group === "new" && use.meetings === 1;
  if (first) {
    use.firstSeenTick = world.tick;
    w.newUsed += 1;
  }
  return first;
}

/** Puts header deck word `deck` live on `entry`. */
function goLive(world: World, entry: LiveWord, deck: number, step: FallbackStep, bag: number): boolean {
  const w = world.words;
  const seat = entry.seat;
  const session = w.sessions[seat]!;
  const ledger = w.ledgers[seat]!;
  const source = sourceOf(entry);
  if (!ledger.canAdd(source)) return false;
  const kitSlot = addWord(session, w.kitOf[deck]!, kindIndex(kitKind(entry)), 1, world.tick, entry.index);
  if (kitSlot < 0) return false;
  ledger.add(source);
  if (bag >= 0) markDealt(world, bag, deck);
  const word = world.header.deck[deck]!;
  const use = deckUseOf(world, seat, deck);
  const first = world.souls ? word.group === "new" && use.meetings === 0 : recordMeeting(world, seat, deck);
  entry.deck = deck;
  entry.wordId = word.wordId;
  entry.text = word.text;
  // A new word met again is shown and counted as "đang học" (canon §6.3).
  entry.group = word.group === "new" && !first ? "learning" : word.group;
  entry.assumed = word.assumed;
  entry.typed = 0;
  entry.errors = 0;
  entry.firstKeyTick = -1;
  entry.state = "ready";
  entry.until = -1;
  entry.next = -1;
  entry.kitSlot = kitSlot;
  entry.born = world.tick;
  entry.hint = w.learnMeaning?.[seat] === true || meaningShown(world.preset, word, use.meetings);
  entry.jammed = false;
  entry.step = step;
  entry.firstLocked = false;
  const wall = wallTimes(world);
  wall.first[entry.index] = -1;
  wall.last[entry.index] = -1;
  if (word.assumed) world.stats.baseWordUses[baseUseIndex(entry)] = (world.stats.baseWordUses[baseUseIndex(entry)] ?? 0) + 1;
  if (ledger.total > world.stats.maxLiveWords) world.stats.maxLiveWords = ledger.total;
  out(world, {
    type: "word-assigned", seat, word: entry.index, kind: entry.kind, slot: entry.slot, wordId: word.wordId, text: word.text, group: entry.group,
    assumed: word.assumed, beast: entry.beast, node: entry.node,
  });
  if (first && !world.souls) out(world, { type: "word-first-seen", seat, wordId: word.wordId, channel: "slot4" });
  return true;
}

function replaceWord(world: World, victim: LiveWord): void {
  const keep = victim.deck;
  dropLive(world, victim, "replaced");
  victim.state = "waiting";
  victim.next = keep;
}

/** Only displace a ready skill once its replacement has a legal word. */
function tryDeal(world: World, entry: LiveWord, victim?: LiveWord): boolean {
  if (isTalismanEntry(world, entry)) return dealTalismanWord(world, entry.seat, entry.index);
  const w = world.words;
  const seat = entry.seat;
  const session = w.sessions[seat]!;
  const ask = askOf(world, entry);
  const free = session.letters.free(world.tick, 0);
  const kind = kindIndex(kitKind(entry));
  const kitDeck = session.deck;
  const target = repaymentTarget(world, seat, ask);
  const open = (deck: number): boolean => session.letters.tierOf(kitDeck, session.words, kitDeck.letters[kitDeck.start[w.kitOf[deck]!]!]!, -1, kind, world.tick, 0, free) === 1;
  const claim = (deck: number): boolean => session.letters.claim(kitDeck, session.words, w.kitOf[deck]!, kind, world.tick, 0, -1, free) === 1;
  let blockedByLetters = false;

  function deal(deck: number, step: FallbackStep, bag: number) {
    if (victim) replaceWord(world, victim);
    return goLive(world, entry, deck, step, bag);
  }

  const practice = world.header.spacedPractice;
  const underLimit = (deck: number) => deckUseOf(world, seat, deck).meetings < PRACTICE.repeatLimit;
  // 1. The preview shown while it cooled down.
  const preview = entry.next;
  entry.next = -1;
  if (preview >= 0 && w.kitOf[preview]! >= 0
      && (!target || world.header.deck[preview]!.group === "new" || world.header.deck[preview]!.text.length <= target)) {
    const word = world.header.deck[preview]!;
    let step: FallbackStep | null = null;
    let bag = -1;
    if (word.group === "new") {
      const meetings = deckUseOf(world, seat, preview).meetings;
      if (meetings === 0 ? freshCandidates(world, seat, ask).includes(preview) : remeetCandidates(world, seat, ask, world.tick).includes(preview)) step = "exact";
    } else {
      const stage = stepFor(world, seat, ask, preview);
      if (stage !== null) {
        step = stage.step;
        bag = bagFor(world, seat, ask, stage);
      }
    }
    if (step !== null && (!practice || (underLimit(preview) && (word.group === "new"
        || remeetCandidates(world, seat, ask, world.tick).length === 0)))) {
      if (claim(preview)) return deal(preview, step, bag);
      blockedByLetters = true;
    }
  }

  // 2. New words of this match due again (ô 2, ô 4), then 3. a fresh new word (ô 4).
  for (const list of [remeetCandidates(world, seat, ask, world.tick), freshCandidates(world, seat, ask)]) {
    let tried = 0;
    for (const deck of list) {
      if (tried >= IC_RULES.picker.tries) break;
      if (!open(deck)) {
        blockedByLetters = true;
        continue;
      }
      tried += 1;
      if (claim(deck)) return deal(deck, "exact", -1);
      blockedByLetters = true;
    }
  }

  // 4. The slot's bags, step by step (canon §6.2), passing over letters pending new words need.
  const reserved = reservedLetters(world, seat);
  const prefer = (deck: number): boolean => (reserved & letterBit(world, deck)) === 0;
  // Exhausting the practice budget for one word opens the ordinary fallback stages.
  // A tiny deck can still cast immediately once every legal alternative is exhausted.
  const rank = practice && ((deck: number) => {
    const meetings = deckUseOf(world, seat, deck).meetings;
    if (target) return Math.max(0, world.header.deck[deck]!.text.length - target) * 100 + meetings;
    if (meetings === 0 && practice.includes(deck)) return -1;
    // At low E prefer a shorter spelling among equally practised alternatives.
    return meetings * 10 + (ask.wpm < PRACTICE.balanceBelowWpm ? world.header.deck[deck]!.text.length : 0);
  });
  const stages = fallbackStages(ask);
  for (let pass = 0; pass < (practice ? 2 : 1); pass++) {
    const eligible = practice && pass === 0 ? (deck: number) => underLimit(deck) && open(deck) : open;
    for (const stage of stages) {
      const b = bagFor(world, seat, ask, stage);
      if (w.bags[b]!.length === 0) continue;
      const deck = pickFromBag(world, b, eligible, claim, prefer, rank);
      if (deck >= 0) return deal(deck, stage.step, -1);
      blockedByLetters = true;
    }
  }

  // 5. Nghẽn: the entry waits dim.
  if (!entry.jammed) {
    entry.jammed = true;
    world.stats.fallbackJams += 1;
    if (blockedByLetters) world.stats.firstLetterJams += 1;
  }
  return false;
}

/** Entries of a seat in canon §6.2 priority: Tẩy, the first Ấn, ô 3, ô 1, ô 2, ô 5, ô 4 (Học: ô 4 before ô 5), the second Ấn; four-slot matches rank by lane (skill-lanes.ts). */
function priorityList(world: World, seat: number): number[] {
  const words = world.words.seats[seat]!;
  const slot = (n: SlotId): number => words.slots[n]!;
  if (world.talismans) {
    const pouch = world.talismans.pouch[seat]!;
    const spells = ([3, 1, 2, 4] as const).filter(n => slotUnlocked(world, seat, n)).map(slot);
    return [words.cleanse, ...words.seals.slice(0, 1), ...spells, ...words.seals.slice(1), ...pouch.map(item => item.wordIndex).sort((a, b) => a - b)].filter(n => n >= 0);
  }
  const list: number[] = [];
  if (words.cleanse >= 0) list.push(words.cleanse);
  if (words.seals.length > 0) list.push(words.seals[0]!);
  const loadout = world.seats[seat]?.loadout;
  if (loadout?.skills !== undefined) {
    list.push(...slotPriority(loadout, world.preset).map(slot), ...words.seals.slice(1));
    return list;
  }
  list.push(slot(3), slot(1), slot(2));
  if (world.preset === "learn") list.push(slot(4), slot(5));
  else list.push(slot(5), slot(4));
  for (const seal of words.seals.slice(1)) list.push(seal);
  return list;
}

/** Fills within the cap; urgent words may replace lower priorities, a full Ultimate only untouched, unlocked skills. */
function allocate(world: World, seat: number): void {
  if (world.souls) return;
  const w = world.words;
  if (!w.awake[seat]) return;
  const ledger = w.ledgers[seat]!;
  const list = priorityList(world, seat);
  const locked = lockedIndex(world, seat);
  for (let p = 0; p < list.length; p += 1) {
    const entry = w.live[list[p]!]!;
    if (entry.state !== "waiting") continue;
    if (ledger.total >= ledger.budget.total) {
      const urgent = entry.kind === "cleanse" || (entry.kind === "seal" && w.seats[seat]!.seals[0] === entry.index);
      const ultimate = !world.talismans && entry.kind === "slot" && isEnergySlot(world, seat, entry.slot) && energyWordOpen(world, seat, entry.slot!);
      if (!urgent && !ultimate) continue;
      let victim = -1;
      for (let q = list.length - 1; q > (ultimate ? -1 : p); q -= 1) {
        const other = w.live[list[q]!]!;
        if (ultimate && (other.kind !== "slot" || isEnergySlot(world, seat, other.slot))) continue;
        if (isLive(other) && other.typed === 0 && other.index !== locked) {
          victim = other.index;
          break;
        }
      }
      if (victim < 0) continue;
      const loser = w.live[victim]!;
      // A small activity deck may have no legal ultimate word for the entire wave.
      if (ultimate && (world.header.activity || world.stage.battle)) {
        tryDeal(world, entry, loser);
        continue;
      }
      replaceWord(world, loser);
    }
    tryDeal(world, entry);
  }
}

// ── Releasing ──────────────────────────────────────────────────────────────

/** Takes a live word out of the seat's session: its letter rests 1 s, a lock on it goes, the ledger gets the place back. */
export function dropLive(world: World, entry: LiveWord, reason: WordReleaseReason): void {
  if (!isLive(entry)) return;
  const w = world.words;
  const seat = entry.seat;
  const session = w.sessions[seat]!;
  const letter = session.deck.letters[session.deck.start[session.words.word[entry.kitSlot]!]!]!;
  const carry = w.carry?.[seat];
  const lost = carry && reason !== "done" && session.router.lock === entry.kitSlot && entry.typed > 0;
  if (lost) resetCarry(carry, entry.text.slice(entry.typed));
  if (carry) {
    if (carry.alternative?.b === entry.index) delete carry.alternative;
    for (const key of carry.held) if (key.target === entry.index) key.target = -1;
    for (const key of carry.alternative?.prefix ?? []) if (key.target === entry.index) key.target = -1;
    for (const key of carry.correction?.held ?? []) if (key.target === entry.index) key.target = -1;
  }
  if (world.souls) removeBubble(world, entry);
  dropWord(session, entry.kitSlot, world.tick);
  w.ledgers[seat]!.remove(sourceOf(entry));
  w.letterRest[seat * 26 + letter] = session.letters.freeAt[letter]!;
  entry.kitSlot = -1;
  entry.typed = 0;
  entry.errors = 0;
  entry.firstKeyTick = -1;
  entry.born = -1;
  w.seats[seat]!.locked = lockedIndex(world, seat);
  out(world, { type: "word-released", seat, word: entry.index, reason });
}

/** An Ấn or Tẩy place goes back to `free`; the beast or node forgets it. */
function unbind(world: World, entry: LiveWord): void {
  const w = world.words;
  const words = w.seats[entry.seat]!;
  if (entry.kind === "seal") {
    const at = words.seals.indexOf(entry.index);
    if (at >= 0) words.seals.splice(at, 1);
    const beast = entry.beast !== null ? liveBeast(world, entry.beast) : null;
    if (beast !== null && beast.seal === entry.index) beast.seal = -1;
  } else if (entry.kind === "cleanse") {
    if (words.cleanse === entry.index) words.cleanse = -1;
    const node = world.formation?.nodes.find((item) => item.id === entry.node);
    if (node !== undefined && node.cleanse === entry.index) node.cleanse = -1;
  } else return;
  entry.beast = null;
  entry.node = null;
  entry.deck = -1;
  entry.wordId = "";
  entry.text = "";
  entry.state = "dim";
  entry.until = -1;
  entry.next = -1;
  entry.jammed = false;
  if (!w.free.includes(entry.index)) w.free.push(entry.index);
}

export function releaseWord(world: World, word: number, reason: WordReleaseReason): void {
  const entry = world.words.live[word];
  if (entry === undefined) return;
  dropLive(world, entry, reason);
  if (entry.kind !== "slot") unbind(world, entry);
  else if (entry.state === "ready" || entry.state === "typing") entry.state = world.words.awake[entry.seat] ? "waiting" : "dim";
  allocate(world, entry.seat);
}

/** The Bàn Quyết of `seat` stops (phase or down): live words leave (a word being typed as with Esc), entries dim; bindings stay. */
function sleepSeat(world: World, seat: number, reason: WordReleaseReason): void {
  clearUltimate(world, seat);
  const w = world.words;
  const entries = ENTRIES_PER_SEAT(world);
  // Save the suffix before an earlier drop changes the seat's mirrored lock.
  const carry = w.carry?.[seat];
  const locked = w.live[w.seats[seat]!.locked];
  if (carry) resetCarry(carry, locked && locked.typed > 0 ? locked.text.slice(locked.typed) : carry.rest);
  unlock(w.sessions[seat]!);
  for (let j = 0; j < entries; j += 1) {
    const entry = w.live[seat * entries + j]!;
    const keep = isTalismanEntry(world, entry) ? (isLive(entry) ? entry.deck : entry.next) : -1;
    dropLive(world, entry, reason);
    if (entry.state !== "held") entry.state = "dim";
    entry.next = keep;
    if (isTalismanEntry(world, entry)) entry.until = Math.max(entry.until, world.tick + IC_RULES.cooldownTicks);
  }
  w.seats[seat]!.locked = -1;
  w.awake[seat] = false;
}

/** The Bàn Quyết of `seat` comes alive: slots out of cooldown and bound Ấn, Tẩy wait for words. */
function wakeSeat(world: World, seat: number): void {
  const w = world.words;
  w.awake[seat] = true;
  const entries = ENTRIES_PER_SEAT(world);
  for (let j = 0; j < entries; j += 1) {
    const entry = w.live[seat * entries + j]!;
    if (entry.state !== "dim") continue;
    if (isTalismanEntry(world, entry)) continue; // syncTalismanWords restores only bound pouch uids.
    if (entry.kind === "slot") {
      if (!slotUnlocked(world, seat, entry.slot!)) continue;
      const energy = isEnergySlot(world, seat, entry.slot);
      const ready = energy ? energyWordOpen(world, seat, entry.slot!) : !(entry.until > world.tick);
      entry.state = ready ? "waiting" : "cooldown";
      if (energy) entry.until = -1;
      if (!ready) entry.next = peekNext(world, entry);
    } else if (entry.beast !== null || entry.node !== null) entry.state = "waiting";
  }
}

// ── Casts coming back ──────────────────────────────────────────────────────

/** Cooldown end of a slot after a resolved Cast: Lane 4's `cooldownUntil` when it set one, else rules.ts SLOTS (the skill's own in a four-slot match); −1 for an energy slot. */
function cooldownEnd(world: World, seat: number, slot: SlotId): number {
  if (isEnergySlot(world, seat, slot)) return -1;
  const lane4 = world.skills?.seats?.[seat]?.cooldownUntil?.[slot];
  if (typeof lane4 === "number" && lane4 >= world.tick) return lane4;
  const loadout = world.seats[seat]?.loadout;
  if (loadout?.skills !== undefined) return world.tick + ticksOf(skillCooldownMs(skillIn(loadout, slot), world.survival !== undefined));
  const ms = slot === 3 && loadout?.guard === "dash" ? SLOT3_DASH_COOLDOWN_MS : SLOTS[slot].cooldownMs;
  const scaledMs = world.talismans && (slot === 2 || slot === 3 || slot === 4) ? Math.floor(ms * TALISMAN_RULES.slotCooldownPm[slot] / 1000) : ms;
  return world.tick + ticksOf(scaledMs);
}

/** cast.ts calls this when a slot's Cast is held, resolved or fizzled (Ấn, Tẩy places were freed at completion). */
export function onCastSettled(world: World, cast: { readonly seat: number; readonly slot: SlotId | "seal" | "cleanse"; readonly heldUntil: number }, outcome: "held" | "resolved" | "fizzled"): void {
  if (world.souls || typeof cast.slot !== "number") return;
  if (!slotUnlocked(world, cast.seat, cast.slot)) return;
  const entry = slotEntry(world, cast.seat, cast.slot);
  if (entry === null) return;
  const awake = world.words.awake[cast.seat] === true;
  if (outcome === "held") {
    entry.state = "held";
    entry.until = cast.heldUntil;
    return;
  }
  // Fizzled: the slot takes its next word at once, no cooldown (canon §6.1).
  entry.until = outcome === "resolved" ? cooldownEnd(world, cast.seat, cast.slot) : -1;
  if (!awake) {
    entry.state = "dim";
    return;
  }
  const ready = outcome === "fizzled" || (isEnergySlot(world, cast.seat, cast.slot) ? energyFull(world, cast.seat) && slotBusyUntil(world, cast.seat, cast.slot) === 0 : entry.until <= world.tick);
  if (ready) {
    entry.state = "waiting";
    allocate(world, cast.seat);
  } else {
    entry.state = "cooldown";
    entry.next = peekNext(world, entry);
  }
}

// ── Keys ───────────────────────────────────────────────────────────────────

/** Copies the session's numbers of a live word onto its entry (readers read LiveWord only). */
function sync(world: World, entry: LiveWord): void {
  if (!isLive(entry)) return;
  const session = world.words.sessions[entry.seat]!;
  entry.typed = session.words.typed[entry.kitSlot]!;
  const bubble = world.souls?.[entry.seat]?.bubbles.find(b => b.word === entry.index);
  if (bubble) bubble.typed = entry.typed;
  entry.errors = session.words.errors[entry.kitSlot]!;
  entry.firstKeyTick = session.words.firstTick[entry.kitSlot]!;
  entry.state = entry.typed > 0 || session.router.lock === entry.kitSlot ? "typing" : "ready";
}

const entryOfKitSlot = (world: World, seat: number, kitSlot: number): LiveWord | null =>
  kitSlot >= 0 ? (world.words.live[world.words.sessions[seat]!.words.owner[kitSlot]!] ?? null) : null;

function snapshotLock(world: World, a: LiveWord): LockSnapshot {
  const w = world.words, slots = w.sessions[a.seat]!.words, wall = wallTimes(world);
  return {
    a: a.index,
    firstLocked: a.firstLocked, firstTick: slots.firstTick[a.kitSlot]!, lastTick: slots.lastTick[a.kitSlot]!,
    touched: slots.touched[a.kitSlot]!, pauseWave: w.newPauseWave[a.seat]!,
    firstMs: String(wall.first[a.index]), lastMs: String(wall.last[a.index]),
  };
}

function finishedB(world: World, alt: Alternative): boolean {
  return alt.prefix.length + alt.shared.length === world.words.live[alt.b]!.text.length;
}

function overdue(world: World, alt: Alternative, carry: Carry): boolean {
  return (world.tick - alt.shared.at(-1)!.tick) * 1_000_000 > carry.limitUs * SIM.tickHz;
}

/** Undo a tentative lock without rewinding other seats or combat. */
function restoreLock(world: World, seat: number, saved: LockSnapshot, replayedKeys: number): void {
  const w = world.words, a = w.live[saved.a]!, session = w.sessions[seat]!, slots = session.words;
  const wall = wallTimes(world);
  unlock(session);
  session.stats.locks--;
  session.stats.keys -= replayedKeys;
  world.stats.keys -= replayedKeys;
  slots.firstTick[a.kitSlot] = saved.firstTick;
  slots.lastTick[a.kitSlot] = saved.lastTick;
  slots.touched[a.kitSlot] = saved.touched;
  a.firstLocked = saved.firstLocked;
  w.newPauseWave[seat] = saved.pauseWave;
  wall.first[a.index] = Number(saved.firstMs);
  wall.last[a.index] = Number(saved.lastMs);
  sync(world, a);
  w.seats[seat]!.locked = -1;
  out(world, { type: "word-progress", seat, word: a.index, typed: 0, result: "back", letter: -1 });
}

function chooseB(world: World, seat: number, carry: Carry, alt: Alternative): void {
  const last = alt.shared.at(-1)!;
  resetCarry(carry);
  restoreLock(world, seat, alt, alt.shared.length);
  // Only the last stroke can cast. Preserve its actual aim even on a timeout.
  for (const key of [...alt.prefix, ...alt.shared]) {
    scoreLetter(world, { type: "key", seat, letter: key.letter, ms: Number(key.ms), origin: last.origin, aim: last.aim },
      key.tick, key.previous);
  }
}

/** The optional carry rule also uses the replayed key.ms for sub-tick gaps. */
export function typeKey(world: World, command: RoutedKey): void {
  const w = world.words;
  const seat = command.seat;
  const letter = command.letter;
  const session = w.sessions[seat];
  if (session === undefined || !Number.isInteger(letter) || letter < 0 || letter > 25) return;
  const carry = w.carry?.[seat];
  if (carry) {
    const receipt = command[carryReceipt];
    if (receipt) {
      receipt.state = carry;
      if (world.talismans) {
        receipt.trials = world.talismans;
        receipt.deck = world.header.deck;
      }
    }
    if (command.carryEnded === 1) {
      const resume = command.carryResume;
      resetCarry(carry, resume?.rest);
      if (resume) {
        carry.lastUs = resume.lastUs;
        carry.limitUs = resume.limitUs;
      }
    }
    const live = w.awake[seat] && isBanQuyetLive(world, seat);
    let alt = live ? carry.alternative : undefined;
    let missA = false;
    if (alt) {
      const a = w.live[alt.a]!, b = w.live[alt.b]!;
      const matchesA = a.text.charCodeAt(a.typed) === letter + 97;
      const matchesB = b.text.charCodeAt(alt.prefix.length + alt.shared.length) === letter + 97;
      if (finishedB(world, alt) && (!matchesA || overdue(world, alt, carry))) {
        // The new key still belongs to the next word.
        chooseB(world, seat, carry, alt);
        alt = undefined;
      } else if (!matchesA || !matchesB) {
        if (matchesB) chooseB(world, seat, carry, alt);
        else missA = !matchesA;
        alt = undefined;
      }
    }
    const previous = w.lastKeyTick[seat]!;
    const target = carry.rest || carry.held.length ? entryOfKitSlot(world, seat, session.letters.owner[letter]!) : null;
    const rest = carry.rest;
    const gap = Math.round(command.ms * 1000) - carry.lastUs;
    const inTime = gap >= 0 && gap <= carry.limitUs;
    if (takeCarry(carry, letter, command.ms, world.tick, previous, target?.index)) {
      w.lastKeyTick[seat] = world.tick;
      world.wall.lastKeyMs[seat] = command.ms;
      return;
    }
    // Until the next key, Backspace can return a mistaken lock to the unfinished tail.
    let tentative = inTime && rest && target && live ? snapshotLock(world, target) : undefined;
    if (carry.held.length && live) {
      const { start, alternative } = prefixStart(carry, letter, w.live, target);
      if (target && alternative) {
        alt = { ...(tentative ?? snapshotLock(world, target)), b: alternative.index, prefix: carry.held.slice(start), shared: [] };
      } else {
        const first = carry.held[start];
        if (first && inTime && rest) tentative = snapshotLock(world, w.live[first.target]!);
        for (let i = start; i < carry.held.length; i++) {
          const held = carry.held[i]!;
          scoreLetter(world, { ...command, letter: held.letter, ms: Number(held.ms) }, held.tick, held.previous);
        }
      }
    }
    const result = scoreLetter(world, command, world.tick, previous, missA);
    // A mistyped tail letter may itself start a word. In that case Backspace
    // must both undo the soft lock and restore the tail at its old cursor.
    const correction = inTime && rest && (result === KEY.forgiven || result === KEY.stray || result === KEY.lock || result === KEY.advance)
      ? { rest, held: carry.held.slice(), lock: tentative } : undefined;
    if (alt && (result === KEY.lock || result === KEY.advance)) {
      resetCarry(carry);
      alt.shared.push({ letter, tick: world.tick, previous, ms: String(command.ms), origin: command.origin, aim: command.aim });
      carry.alternative = alt;
    } else if (inTime && result === KEY.forgiven) carry.rest = rest;
    else resetCarry(carry);
    if (correction) carry.correction = correction;
    if (receipt) receipt.locked = w.live[w.seats[seat]!.locked];
    return;
  }
  scoreLetter(world, command, world.tick, w.lastKeyTick[seat]!);
}

// A key rejected by both readings is a miss on A even if it starts a third word.
// Hide just that switch for this synchronous kit call.
function missLocked(session: TypingSession, letter: number, tick: number) {
  const owner = session.letters.owner, saved = owner[letter]!;
  owner[letter] = -1;
  try { return typeLetter(session, letter, tick); }
  finally { owner[letter] = saved; }
}

function scoreLetter(world: World, command: RoutedKey, tick: number, previousKey: number, missA = false) {
  const w = world.words;
  const { seat, letter } = command;
  const session = w.sessions[seat]!;
  if (world.wall.lastKeyMs[seat] !== undefined) world.wall.lastKeyMs[seat] = command.ms;
  if (!w.awake[seat] || !isBanQuyetLive(world, seat)) {
    out(world, { type: "word-progress", seat, word: -1, typed: 0, result: "asleep", letter });
    return;
  }
  world.stats.keys += 1;
  w.lastKeyTick[seat] = tick;
  const before = entryOfKitSlot(world, seat, session.router.lock);
  const { result, slot } = missA ? missLocked(session, letter, tick) : typeLetter(session, letter, tick);
  let forgiven = false;
  const entry = entryOfKitSlot(world, seat, slot);
  const wall = wallTimes(world);
  switch (result) {
    case KEY.forgiven:
      break;
    case KEY.done:
      if (entry !== null) complete(world, entry, command);
      break;
    case KEY.wrong:
      if (forgiveCardKey(world, seat)) {
        forgiven = true;
        session.words.errors[slot] = Math.max(0, session.words.errors[slot]! - 1);
        session.stats.errors = Math.max(0, session.stats.errors - 1);
        if (entry) sync(world, entry);
        break;
      }
      breakCardStreak(world, seat);
      if (world.souls) world.souls[seat]!.streak = 0;
      world.stats.wrongKeys += 1;
      if (entry !== null) {
        sync(world, entry);
        out(world, { type: "word-progress", seat, word: entry.index, typed: entry.typed, result: "wrong", letter });
      }
      break;
    case KEY.lock:
    case KEY.switch:
    case KEY.advance: {
      if (result === KEY.switch && before !== null) {
        // The soft switch: the first word goes back to untyped, unpunished.
        sync(world, before);
        wall.first[before.index] = -1;
        wall.last[before.index] = -1;
        out(world, { type: "word-progress", seat, word: before.index, typed: 0, result: "back", letter });
      }
      if (entry === null) break;
      sync(world, entry);
      if (result !== KEY.advance) {
        const chain = world.souls?.[seat]?.chain;
        if (chain) chain.firstClock = world.souls![seat]!.clock;
        wall.first[entry.index] = command.ms;
        if (!entry.firstLocked) {
          entry.firstLocked = true;
          if (world.souls && recordMeeting(world, seat, entry.deck)) {
            out(world, { type: "word-first-seen", seat, wordId: entry.wordId, channel: "slot4" });
          }
          // A fresh new word slow to start keeps further new words away this wave (canon §6.4): the pause before
          // its first key, counted from the seat's previous key or from when it appeared, whichever is later.
          if (entry.group === "new" && tick - Math.max(entry.born, previousKey) > SLOW_RECOGNIZE_TICKS) w.newPauseWave[seat] = wordsWave(world);
        }
      }
      wall.last[entry.index] = command.ms;
      out(world, { type: "word-progress", seat, word: entry.index, typed: entry.typed, result: result === KEY.advance ? "advance" : "lock", letter });
      break;
    }
    default:
      // A stray key (tier-2 pairs never open: a pair key is a stray too).
      session.router.group = -1;
      if (forgiveCardKey(world, seat)) {
        forgiven = true;
        session.stats.strays = Math.max(0, session.stats.strays - 1);
        break;
      }
      breakCardStreak(world, seat);
      if (world.souls) world.souls[seat]!.streak = 0;
      world.stats.strayKeys += 1;
      out(world, { type: "word-progress", seat, word: -1, typed: 0, result: "stray", letter });
  }
  w.seats[seat]!.locked = lockedIndex(world, seat);
  return forgiven ? KEY.forgiven : result;
}

/** A finished word: grade, learning flags, out of the session, then exactly one Cast (canon §6.1). */
function complete(world: World, entry: LiveWord, command: Extract<SimCommand, { type: "key" }>): void {
  const w = world.words;
  const seat = entry.seat;
  const session = w.sessions[seat]!;
  const timing = wordTiming(session, entry.kitSlot, world.tick);
  const grade = gradeOf({ errors: timing.errors, letters: timing.len, keyTicks: timing.typing, expectedTicks: expectedTicks(timing.len, w.flashE[seat]!) });
  world.stats.words += 1;
  const gradeIndex = GRADES.indexOf(grade);
  world.stats.grades[gradeIndex] = (world.stats.grades[gradeIndex] ?? 0) + 1;
  const use = deckUseOf(world, seat, entry.deck);
  const scored = !use.scored;
  use.scored = true;
  const wall = wallTimes(world);
  const firstMs = wall.first[entry.index] ?? -1;
  const responseMs = firstMs >= 0 && command.ms >= firstMs ? command.ms - firstMs : msOf(timing.typing);
  const beast = entry.beast !== null ? liveBeast(world, entry.beast) : null;
  out(world, { type: "grade", seat, word: entry.index, grade, mqPm: mqPm(grade) });
  const completed = {
    tick: world.tick, type: "word-complete" as const, seat, word: entry.index, wordId: entry.wordId, text: entry.text, grade, errors: timing.errors, keyTicks: timing.typing,
    responseMs, activity: activityFor(entry.kind, beast?.boss === true), scored, hintUsed: entry.hint, channel: "typing" as const,
    ...(world.cards ? { slot: world.souls ? 2 as const : entry.kind === "slot" ? entry.slot : null, wrongKeys: timing.errors } : {}),
  };
  out(world, completed);
  if (world.runEvents && seat === 0 && /^[a-z]+$/.test(entry.text)) world.runEvents.lastWord = entry.text;
  if (world.feel) feelWord(world, timing.errors, entry.slot);
  if (world.header.foes === 2) counterFoes(world, entry);
  if (world.header.habits === 1) habitWord(world, entry);
  const talisman = isTalismanEntry(world, entry) ? talismanFor(world, entry) : undefined;
  if (entry.kind === "talisman") {
    if (!talisman) return;
    // Card counters need the completed word, but no combat action or lastAction is allocated.
    // The card hook still classifies eligible words by numeric spell slot.
    onCardWord(world, { ...completed, slot: 2 }, -1);
    onTalismanWord(world, seat, talisman.uid, command.aim);
    wall.first[entry.index] = -1;
    wall.last[entry.index] = -1;
    return;
  }
  const actionId = nextActionId(world, seat);
  if (world.souls) collectSoul(world, entry, timing.errors);
  const card = onCardWord(world, completed, actionId);
  const wordId = entry.wordId;
  const target = entry.beast;
  const node = entry.node;
  const castSlot = entry.kind === "slot" ? (world.souls ? 1 : entry.slot!) : entry.kind;
  dropLive(world, entry, "done");
  wall.first[entry.index] = -1;
  wall.last[entry.index] = -1;
  if (entry.kind === "slot") {
    entry.state = world.souls ? "dim" : "held";
    entry.until = -1;
  } else unbind(world, entry);
  if (world.header.path === "sword") swordWord(world, seat, castSlot, actionId, timing.errors);
  const submit = typeof castSlot === "number" && isEnergySlot(world, seat, castSlot) ? prepareUltimate : emitCast;
  submit(world, {
    seat,
    slot: castSlot,
    actionId,
    ...(card ? { card } : {}),
    wordId,
    tick: world.tick,
    channel: "typing",
    quality: grade,
    origin: command.origin,
    aim: command.aim,
    state: "held",
    heldUntil: -1,
    target,
    node,
  });
  if (castSlot === "seal" || castSlot === "cleanse") allocate(world, seat);
}

/** Backspace: one letter back on the locked word (errors stay). */
export function typeBackspace(world: World, seat: number, ms?: number): void {
  const w = world.words;
  const session = w.sessions[seat];
  if (session === undefined || !w.awake[seat] || !isBanQuyetLive(world, seat)) return;
  const before = entryOfKitSlot(world, seat, session.router.lock);
  const carry = w.carry?.[seat];
  if (carry?.correction) {
    const { lock } = carry.correction;
    if (backCarry(carry, ms)) {
      delete carry.alternative;
      // Count the typo once. The recovered prefix belongs back in the tail.
      if (lock && before?.index === lock.a) restoreLock(world, seat, lock, before.typed - 1);
      return;
    }
  } else if (carry?.alternative) {
    const alt = carry.alternative;
    alt.shared.pop();
    if (!alt.shared.length) {
      carry.held.push(...alt.prefix);
      delete carry.alternative;
      restoreLock(world, seat, alt, 0);
      return;
    }
  } else if (carry && backCarry(carry, ms)) return;
  if (!kitBackspace(session)) return;
  if (before !== null) {
    sync(world, before);
    if (!before.typed) abandonChainWord(world, before);
    out(world, { type: "word-progress", seat, word: before.index, typed: before.typed, result: "back", letter: -1 });
  }
  w.seats[seat]!.locked = lockedIndex(world, seat);
}

/** Esc while locked: drop typed letters, keep the error count (D19). */
export function releaseLock(world: World, seat: number, player = false): void {
  const w = world.words;
  const session = w.sessions[seat];
  if (session === undefined) return;
  const before = entryOfKitSlot(world, seat, session.router.lock);
  // openCardOffer sets cardOffer before releasing the locks. Esc never does.
  const carry = w.carry?.[seat];
  if (carry) resetCarry(carry, world.cardOffer && before && before.typed > 0 ? before.text.slice(before.typed) : "");
  if (!unlock(session)) return;
  w.seats[seat]!.locked = -1;
  if (before === null) return;
  sync(world, before);
  if (player && isBanQuyetLive(world, seat)) abandonChainWord(world, before);
  const wall = wallTimes(world);
  wall.first[before.index] = -1;
  wall.last[before.index] = -1;
  out(world, { type: "word-progress", seat, word: before.index, typed: 0, result: "back", letter: -1 });
}

// ── Dealing on request (Lane 4, Lane 5) ────────────────────────────────────

/** Remove a trigger from the router while retaining its exact dim preview. */
function dimTalismanWord(world: World, entry: LiveWord): void {
  if (isLive(entry)) {
    entry.next = entry.deck;
    dropLive(world, entry, "released");
    entry.until = world.tick + IC_RULES.cooldownTicks;
  }
  entry.state = "dim";
}

/** A uid leaves the pouch; release both its letter and its fixed pouch binding. */
export function releaseTalismanWord(world: World, wordIndex: number): void {
  const entry = world.words.live[wordIndex];
  if (!entry || !isTalismanEntry(world, entry)) return;
  dimTalismanWord(world, entry);
  releaseWord(world, wordIndex, "released");
  entry.next = -1;
  entry.deck = -1;
  entry.text = "";
  entry.wordId = "";
}

/** T4 hook: T3 reports completion once and waits dim until an explicit cooldown/open. */
export function onTalismanWord(world: World, seat: number, uid: number, aim: import("../content/types").PointU | null = null): void {
  const item = world.talismans?.pouch[seat]?.find(p => p.uid === uid);
  if (!item || item.readyPending || talismanDim(world, item)) return;
  item.readyPending = true;
  dimTalismanWord(world, world.words.live[item.wordIndex]!);
  emit(world, { type: "talisman-ready", seat, uid });
  if (world.cardOffer) { item.readyPending = false; return; }
  world.talismans!.pendingOpens.push({ seat, uid, aim: aim === null ? null : { x: aim.x, z: aim.z } });
}

/** Team cooldown/seal state is authoritative; dim words never remain in the kit session. */
export function syncTalismanWords(world: World, onlySeat?: number): void {
  const state = world.talismans;
  if (!state) return;
  for (let seat = 0; seat < state.pouch.length; seat += 1) {
    if (onlySeat !== undefined && seat !== onlySeat) continue;
    for (const item of state.pouch[seat]!) {
      if (item.sealed && world.tick >= item.sealedUntil) item.sealed = false;
      const entry = world.words.live[item.wordIndex]!;
      if (!world.words.awake[seat] || !isBanQuyetLive(world, seat) || talismanDim(world, item)) {
        dimTalismanWord(world, entry);
        if (world.words.awake[seat] && isBanQuyetLive(world, seat) && entry.next < 0) dealTalismanWord(world, seat, entry.index);
      }
      else if (!isLive(entry) && world.tick >= entry.until) entry.state = "waiting";
    }
  }
}

/** HC1 short trigger, via the existing word RNG/bags and tier-1 open/claim checks. */
export function dealTalismanWord(world: World, seat: number, wordIndex: number): boolean {
  const entry = world.words.live[wordIndex];
  if (!entry || entry.seat !== seat || !isTalismanEntry(world, entry) || !world.words.awake[seat]) return false;
  const item = talismanFor(world, entry);
  if (!item || world.tick < entry.until) return false;
  const previewOnly = entry.state === "dim" && talismanDim(world, item);
  if (!previewOnly && (entry.state !== "waiting" || talismanDim(world, item))) return false;
  if (previewOnly && entry.next >= 0) return true;
  const w = world.words;
  const session = w.sessions[seat]!;
  const deck = session.deck;
  const free = session.letters.free(world.tick, 0);
  const kind = kindIndex("slot");
  const eligible = (index: number): boolean => {
    const word = world.header.deck[index]!;
    return w.kitOf[index]! >= 0 && word.text.length >= TALISMAN_RULES.pouch.wordMinLetters && word.text.length <= TALISMAN_RULES.pouch.wordMaxLetters
      && (word.group !== "new" || deckUseOf(world, seat, index).meetings > 0);
  };
  const open = (index: number): boolean => eligible(index) && session.letters.tierOf(deck, session.words, deck.letters[deck.start[w.kitOf[index]!]!]!, -1, kind, world.tick, 0, free) === 1;
  const claim = (index: number): boolean => session.letters.claim(deck, session.words, w.kitOf[index]!, kind, world.tick, 0, -1, free) === 1;
  const preview = entry.next;
  if (preview >= 0 && open(preview) && claim(preview) && goLive(world, entry, preview, "exact", -1)) return true;
  const key = seat + "|talisman";
  let b = w.bagKeys.indexOf(key);
  const freshBag = b < 0;
  if (b < 0) { b = w.bags.length; w.bagKeys.push(key); w.bags.push([]); w.bagNext.push(0); }
  // A short new word may join the same bag only after its first real meeting.
  const order = w.bags[b]!;
  world.header.deck.forEach((_, index) => { if (eligible(index) && !order.includes(index)) order.push(index); });
  if (freshBag) w.bagNext[b] = order.length; // The first round shuffles on the existing words stream.
  const chosen = pickFromBag(world, b, open, claim, () => true);
  if (chosen >= 0 && previewOnly) { entry.next = chosen; return true; }
  if (chosen >= 0 && goLive(world, entry, chosen, "exact", -1)) return true;
  if (!entry.jammed) { entry.jammed = true; world.stats.fallbackJams += 1; world.stats.firstLetterJams += 1; }
  return false;
}

/** A slot is ready again (cooldown over, Chân Nguyên full for an energy slot): deal its word. Idempotent; the step finds ready slots by itself too. */
export function dealSlotWord(world: World, seat: number, slot: SlotId): void {
  if (!slotUnlocked(world, seat, slot)) return;
  const entry = slotEntry(world, seat, slot);
  if (entry === null || entry.state !== "cooldown") return;
  entry.state = "waiting";
  allocate(world, seat);
}

/** A free Ấn or Tẩy place of the seat, bound to its target. */
function bindPlace(world: World, seat: number, kind: WordSlotKind, places: readonly number[]): LiveWord | null {
  const w = world.words;
  const entries = ENTRIES_PER_SEAT(world);
  for (const j of places) {
    const index = seat * entries + j;
    const at = w.free.indexOf(index);
    if (at < 0) continue;
    w.free.splice(at, 1);
    const entry = w.live[index]!;
    entry.kind = kind;
    entry.state = w.awake[seat] ? "waiting" : "dim";
    entry.jammed = false;
    entry.next = -1;
    return entry;
  }
  return null;
}

/** An Ấn on an elite, general or boss (never a new word): its word index, or −1 when the seat has 2 Ấn or the beast is gone. */
export function dealSeal(world: World, seat: number, beast: BeastRef): number {
  const w = world.words;
  const words = w.seats[seat];
  const target = liveBeast(world, beast);
  if (words === undefined || target === null) return -1;
  for (const index of words.seals) if (sameBeast(w.live[index]!.beast, beast)) return index;
  const entry = bindPlace(world, seat, "seal", SEAL_ENTRIES);
  if (entry === null) return -1;
  entry.beast = { slot: target.slot, serial: target.serial };
  entry.node = null;
  words.seals.push(entry.index);
  if (world.souls && !spawnSoulSeal(world, entry)) {
    unbind(world, entry);
    return -1;
  }
  target.seal = entry.index;
  allocate(world, seat);
  return entry.index;
}

/** Tẩy on a captured node: its word index, or −1 when the seat already has one for another node. */
export function dealCleanse(world: World, seat: number, node: NodeId): number {
  if (matchMode(world.header) === "survival") return -1;
  const w = world.words;
  const words = w.seats[seat];
  if (words === undefined) return -1;
  if (words.cleanse >= 0) return w.live[words.cleanse]!.node === node ? words.cleanse : -1;
  const entry = bindPlace(world, seat, "cleanse", [CLEANSE_ENTRY]);
  if (entry === null) return -1;
  entry.node = node;
  entry.beast = null;
  words.cleanse = entry.index;
  const state = world.formation?.nodes.find((item) => item.id === node);
  if (state !== undefined) state.cleanse = entry.index;
  allocate(world, seat);
  return entry.index;
}

// ── Other commands ─────────────────────────────────────────────────────────

/**
 * Học trước typed one of this match's new words in prep (the `learn-ahead`
 * command; Lane 4 pays its Linh Sa): its first meeting, through the ledger
 * (`word-first-seen` channel "learn-ahead", canon §6.4). A wrong answer is a
 * meeting too (the word, IPA and meaning were on screen). CHANGE REQUEST
 * (Lane 2): world.ts applyCommand "learn-ahead" calls this before paying.
 */
export function onLearnAhead(world: World, command: Extract<SimCommand, { type: "learn-ahead" }>): void {
  if (world.phase !== "prep" || world.words.sessions[command.seat] === undefined) return;
  const deck = world.header.deck.findIndex((word) => word.wordId === command.wordId && word.group === "new");
  if (deck < 0) return;
  const use = deckUseOf(world, command.seat, deck);
  if (use.meetings > 0 || world.words.newUsed >= world.newWordAllowance) return;
  use.meetings = 1;
  use.lastMeetTick = world.tick;
  use.firstSeenTick = world.tick;
  world.words.newUsed += 1;
  out(world, { type: "word-first-seen", seat: command.seat, wordId: command.wordId, channel: "learn-ahead" });
}

// ── The step and cleanup ───────────────────────────────────────────────────

/** Wakes or sleeps each seat's Bàn Quyết, ends cooldowns, fills places by priority. */
export function stepWords(world: World): void {
  if (world.souls) return stepSouls(world);
  const w = world.words;
  for (let seat = 0; seat < w.sessions.length; seat += 1) {
    if (!isBanQuyetLive(world, seat)) {
      if (w.awake[seat]) sleepSeat(world, seat, LIVE_PHASES.has(world.phase) ? "down" : "phase");
      continue;
    }
    if (!w.awake[seat]) wakeSeat(world, seat);
    if (world.talismans) syncTalismanWords(world, seat);
    const carry = w.carry?.[seat], alt = carry?.alternative;
    if (carry && alt && finishedB(world, alt) && overdue(world, alt, carry)) chooseB(world, seat, carry, alt);
    for (const slot of [1, 2, 3, 4, 5] as const) {
      if (!slotUnlocked(world, seat, slot)) continue;
      const entry = slotEntry(world, seat, slot)!;
      if (entry.state !== "cooldown") continue;
      if (isEnergySlot(world, seat, slot) ? energyWordOpen(world, seat, slot) : entry.until >= 0 && world.tick >= entry.until) entry.state = "waiting";
    }
    allocate(world, seat);
  }
}

/** Cleanup: release the Ấn of a dead beast; a soft target on it goes. */
export function onBeastGone(world: World, beast: BeastState, drops?: BeastState[]): void {
  const w = world.words;
  const ref = { slot: beast.slot, serial: beast.serial };
  for (let seat = 0; seat < w.seats.length; seat += 1) {
    for (const index of [...w.seats[seat]!.seals]) if (sameBeast(w.live[index]!.beast, ref)) releaseWord(world, index, "target-gone");
    const state = world.seats[seat];
    if (state !== undefined && state.softTarget !== null && sameBeast(state.softTarget, ref)) state.softTarget = null;
  }
  if (world.souls && beast.killedBy !== null) {
    if (drops) drops.push(beast);
    else groundSouls(world, beast);
  }
}

/** The seat went down: release its typing (as Esc) and dim the bar. */
export function onSeatDown(world: World, seat: number): void {
  clearPattern(world, seat, "down");
  clearUltimate(world, seat);
  if (world.souls) return releaseLock(world, seat);
  if (world.words.awake[seat]) sleepSeat(world, seat, "down");
}

/** Live word indexes of a seat in entry order (UI, bots). */
export function liveWords(world: World, seat: number): LiveWord[] {
  if (world.souls && !isBanQuyetLive(world, seat)) return [];
  return world.words.live.filter((entry) => entry.seat === seat && isLive(entry));
}

/** The deck word a live or dim entry shows (its word, or the dim preview while it cools down). */
export function shownWord(world: World, entry: LiveWord): DeckWord | null {
  const deck = isLive(entry) || entry.state === "held" ? entry.deck : entry.next;
  return deck >= 0 ? (world.header.deck[deck] ?? null) : null;
}

/** Words of `group` met this match by `seat` (reports, HC8). */
export function metWords(world: World, seat: number, group: WordGroup): { readonly wordId: string; readonly meetings: number }[] {
  return world.header.deck.flatMap((word, index) => (word.group === group && deckUseOf(world, seat, index).meetings > 0 ? [{ wordId: word.wordId, meetings: deckUseOf(world, seat, index).meetings }] : []));
}

/** Entry position inside its seat (0–7, or 0–11 in talisman mode). */
export const entryPosition = entryJ;
