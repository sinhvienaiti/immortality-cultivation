import { SOULS, WORD_CHAIN as rule } from "../content/data/souls";
import { PACE, SIM } from "../content/rules";
import type { LiveWord, SoulBubble, WordChain, World } from "../content/types";
import { emit } from "./events";
import { mulDiv } from "./fixed";

const marks = rule.milestones;
const last = marks[marks.length - 1]!;
const rhythm = rule.rhythm;

export function createChain(wpm: number): WordChain {
  return { count: 0, longest: 0, held: 0, next: marks[0].at, paidThrough: 0, energyRemainder: 0, damagePm: 0,
    lastError: false, shield: false, steady: false, ratioPm: 0, baselineMilliWpm: wpm * 1000,
    firstClock: 0, sinceReward: 0, speeds: [] };
}

function setCount(c: WordChain, count: number): void {
  c.count = count;
  c.longest = Math.max(c.longest, count);
  c.held = 0;
  c.damagePm = 0;
  for (const row of marks) {
    if (row.at > count) {
      c.next = row.at;
      return;
    }
    c.held = row.at;
    c.damagePm = row.damagePm;
  }
  c.held += Math.floor((count - last.at) / rule.repeat) * rule.repeat;
  c.next = c.held + rule.repeat;
}

function grant(world: World, seat: number, amount: number) {
  const s = world.souls![seat]!;
  const chain = s.chain!;
  // Store fractions as integers. Skill costs and the bank stay in whole souls.
  const space = (SOULS.limit - s.balance) * rule.energyScale - chain.energyRemainder;
  const units = Math.min(amount, space);
  const total = chain.energyRemainder + units;
  const gain = Math.floor(total / rule.energyScale);
  chain.energyRemainder = total % rule.energyScale;
  s.balance += gain;
  if (gain) emit(world, { type: "soul-gain", seat, amount: gain, balance: s.balance });
  return { units, gain };
}

export function advanceChain(world: World, seat: number, kind: "word" | "golden"): void {
  const c = world.souls![seat]!.chain!;
  const from = c.count, to = from + rule[kind];
  c.lastError = false;
  emit(world, { type: "chain-up", seat, from, to });
  while (c.next <= to) {
    const at = c.next;
    setCount(c, at);
    const first = at > c.paidThrough;
    const reward = marks.find(row => row.at === at) ?? last;
    const bonus = grant(world, seat, first ? reward.energy : 0);
    c.paidThrough = Math.max(at, c.paidThrough);
    emit(world, { type: "chain-milestone", seat, at, first, ...bonus, damagePm: c.damagePm });
  }
  c.count = to;
  c.longest = Math.max(c.longest, to);
}

function miss(world: World, seat: number): void {
  const c = world.souls![seat]!.chain!;
  const from = c.count;
  if (c.shield) {
    c.shield = false;
    // Protect this word only. It still counts for the consecutive-error rule.
    c.lastError = true;
    emit(world, { type: "chain-shield-used", seat, count: from });
    return;
  }
  // Below 10 there is no lower paid tier. Reaching zero re-arms every milestone.
  const lower = c.held > last.at ? c.held - rule.repeat : marks.filter(row => row.at < c.held).at(-1)?.at ?? 0;
  const to = c.lastError ? 0 : lower;
  setCount(c, to);
  c.lastError = true;
  if (!to) c.paidThrough = 0;
  if (from) emit(world, { type: to ? "chain-drop" : "chain-reset", seat, from, to });
}

/** The bubble, not its reusable slot or its dictionary word, owns the debit. */
export function abandonChainWord(world: World, entry: LiveWord): void {
  const s = world.souls?.[entry.seat];
  if (!s?.chain || !entry.errors) return;
  const b = s.bubbles.find(bubble => bubble.word === entry.index);
  if (!b || b.chainDebited) return;
  b.chainDebited = true;
  miss(world, entry.seat);
}

/** Inverse of expectedTicks, in thousandths of a word/minute. */
export function wordSpeed(letters: number, keyTicks: number): number {
  return mulDiv(PACE.perCharS * (letters - 1) * SIM.tickHz, 1_000_000, PACE.dPm * Math.max(1, keyTicks));
}

function medianSorted(samples: number[]): number {
  const mid = samples.length >> 1;
  return samples.length % 2 ? samples[mid]! : Math.floor((samples[mid - 1]! + samples[mid]!) / 2);
}

function recordSpeed(world: World, seat: number, speed: number): void {
  const c = world.souls![seat]!.chain!;
  const samples = c.speeds;
  samples.push(speed);
  const n = rhythm.history + rhythm.window;
  if (samples.length > n) samples.shift();
  const baseline = samples.length < n ? world.words.wpm[seat]! * 1000 : medianSorted(samples.slice(0, rhythm.history).sort((a, b) => a - b));
  const recent = samples.slice(-rhythm.window).sort((a, b) => a - b);
  const pace = medianSorted(recent);
  c.baselineMilliWpm = baseline;
  c.ratioPm = baseline > 0 ? mulDiv(pace, 1000, baseline) : 0;
  const steady = baseline > 0 && recent.length === rhythm.window &&
    pace * 1000 >= rhythm.medianPm * baseline && recent[0]! * 1000 >= rhythm.floorPm * baseline;
  if (steady !== c.steady) {
    c.steady = steady;
    emit(world, { type: steady ? "rhythm-start" : "rhythm-end", seat, ratioPm: c.ratioPm });
  }
  // A qualifying window pays once. No word in it can fund the next award.
  if (++c.sinceReward >= rhythm.window && steady) {
    c.sinceReward = 0;
    c.shield = true;
    const bonus = grant(world, seat, rhythm.energy);
    emit(world, { type: "rhythm-reward", seat, ...bonus });
  }
}

export function finishChainWord(world: World, seat: number, b: SoulBubble, errors: number): void {
  const s = world.souls![seat]!;
  if (!b.chainDebited) {
    if (errors) miss(world, seat);
    else advanceChain(world, seat, "word");
  }
  // Resolve the word before awarding protection for the next one.
  recordSpeed(world, seat, wordSpeed(b.text.length, s.clock - s.chain!.firstClock));
}
