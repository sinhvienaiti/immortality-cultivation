/** Sentence cursor and deadline are independent of the kit word session. */
import { GOLDEN_SENTENCES } from "../content/data/golden-sentences";
import { SOULS } from "../content/data/souls";
import type { GoldenBubble, SoulSeat, World } from "../content/types";
import { emitCast, nextActionId } from "./cast";
import { areaVictims, damageBeast, pRefOf } from "./combat";
import { advanceChain } from "./word-chain";
import { emit } from "./events";
import { mToU, mulDiv, TICK_HZ } from "./fixed";
import { isBanQuyetLive } from "./words";

const rule = SOULS.golden;
const punctuation = /[',.?]/;

export function swallowingGolden(world: World, seat: number): boolean {
  const state = world.souls?.[seat];
  return !!state && state.clock < state.swallowUntil && isBanQuyetLive(world, seat);
}

export function visibleGolden(world: World, seat: number): GoldenBubble | null {
  return world.souls && isBanQuyetLive(world, seat) ? world.souls[seat]?.golden ?? null : null;
}

/** Only original initials, accepted input and individually earned hints are public. */
export function maskedGolden(g: Pick<GoldenBubble, "text" | "hidden" | "typed" | "misses">): string {
  let word = 0;
  return g.text.split("").map((ch, i) => {
    if (ch === " ") word++;
    return i > 0 && g.text[i - 1] !== " " && /[a-z]/i.test(ch) && g.hidden.includes(word)
      && i >= g.typed && (g.misses[i] ?? 0) < rule.revealAt ? "·" : ch;
  }).join("");
}

export function goldenTicks(text: string, wpm: number): number {
  // Five keystrokes per standard word. Spaces count, automatic punctuation does not.
  const keys = text.replace(/[',.?]/g, "").length;
  return rule.baseTicks + mulDiv(keys * 12 * TICK_HZ, rule.timePm, Math.max(1, wpm) * 1000);
}

export function startGoldenClock(world: World, seat: number): void {
  const state = world.souls![seat]!;
  const g = state.golden;
  if (g && g.until < 0 && world.words.seats[seat]!.locked < 0) g.until = state.clock + g.total;
}

export function stepGolden(world: World, seat: number, state: SoulSeat): void {
  state.bossTicks = world.phase === "boss" ? state.bossTicks + 1 : 0;
  const active = state.golden;
  if (active) {
    startGoldenClock(world, seat);
    if (active.until >= 0 && state.clock >= active.until) {
      if (active.typed > 0) state.swallowUntil = state.clock + rule.graceTicks;
      state.golden = null;
      emit(world, { type: "golden-gone", seat, id: active.id });
    }
    return;
  }
  if (state.clock < state.nextGoldenAt || state.streak < rule.streak ||
      (state.bossTicks > 0 && state.bossTicks <= rule.bossQuietTicks)) return;
  const wpm = world.words.wpm[seat]!;
  const used = new Set(world.souls!.flatMap(s => s.usedSentences));
  const initials = new Set(state.bubbles.map(b => b.text[0]!.toLowerCase()));
  const pool = GOLDEN_SENTENCES.filter(s => (wpm > SOULS.thresholds[0] || s.level === "A1") &&
    !used.has(s.id) && !initials.has(s.words[0]![0]!.toLowerCase()));
  if (!pool.length) return;
  const row = pool[world.rng.words.int(0, pool.length - 1)]!;
  const { id, hidden } = row;
  const text = row.words.join(" ");
  const total = goldenTicks(text, wpm);
  const until = world.words.seats[seat]!.locked < 0 ? state.clock + total : -1;
  state.golden = { id, text, hidden, total, until, typed: 0, misses: new Array<number>(text.length).fill(0), hiddenErrors: 0,
    hiddenStart: -1, hiddenTicks: -1, lastKeyAt: state.clock };
  state.usedSentences.push(id);
  state.streak = 0;
  state.nextGoldenAt = state.clock + rule.gapTicks;
  emit(world, { type: "golden-open", seat, id, text, hidden, until, total });
}

function finish(world: World, seat: number, g: GoldenBubble): void {
  const state = world.souls![seat]!;
  const remaining = g.until - state.clock;
  const swift = remaining * 1000 >= g.total * rule.swiftPm && !g.misses.some(n => n >= rule.revealAt);
  const gain = Math.min(SOULS.limit - state.balance, swift ? rule.swiftGain : rule.clearGain);
  state.balance += gain;
  if (state.chain && state.balance === SOULS.limit) state.chain.energyRemainder = 0;
  state.golden = null;
  const { x, z } = world.heroes![seat]!;
  const radiusU = swift ? mToU(rule.radiusM) : 0;
  emit(world, { type: "golden-done", seat, id: g.id, tier: swift ? "Swift" : "Clear", gain, x, z, radiusU,
    hiddenErrors: g.hiddenErrors, hiddenTicks: g.hiddenTicks, elapsedTicks: g.total - remaining });
  emit(world, { type: "soul-gain", seat, amount: gain, balance: state.balance });
  if (state.chain) advanceChain(world, seat, "golden");
  if (swift) {
    const power = pRefOf(world);
    for (const beast of areaVictims(world, x, z, radiusU)) {
      damageBeast(world, beast, power, "typed", { seat, source: "slot1", grade: "good", factorPm: rule.damagePm });
    }
  } else {
    emitCast(world, { seat, slot: 1, actionId: nextActionId(world, seat), tick: world.tick,
      wordId: "golden-" + g.id, channel: "typing", quality: "good", origin: { x, z }, aim: null,
      state: "held", heldUntil: -1, target: null, node: null });
  }
}

export function typeGolden(world: World, seat: number, key: number | " "): boolean {
  if (swallowingGolden(world, seat)) return true;
  const g = visibleGolden(world, seat);
  if (!g || g.until < 0 || world.words.seats[seat]!.locked >= 0) return false;
  if (key !== " " && (!Number.isInteger(key) || key < 0 || key > 25)) return false;
  const ch = key === " " ? key : String.fromCharCode(97 + key);
  if (!g.typed && ch !== g.text[0]!.toLowerCase()) return false;
  let i = g.typed;
  // A missing space is accepted only together with the next correct initial.
  if (ch !== " " && g.text[i] === " " && g.text[i + 1]?.toLowerCase() === ch) i++;
  const id = g.id;
  if (g.text[i]!.toLowerCase() !== ch) {
    const hidden = g.text[i] !== " " && i > 0 && g.text[i - 1] !== " " && g.hidden.includes(g.text.slice(0, i).split(" ").length - 1);
    if (hidden) g.hiddenErrors++;
    const reveal = hidden && ++g.misses[i]! === rule.revealAt;
    emit(world, { type: "golden-progress", seat, id, typed: i, result: reveal ? "reveal" : "wrong" });
    return true;
  }
  const clock = world.souls![seat]!.clock;
  // The previous accepted key is the space (or the preceding letter if omitted).
  // Stop at the first completion so later edits cannot charge the sentence tail.
  const inBlank = ch !== " " && g.hidden.includes(g.text.slice(0, i).split(" ").length - 1);
  if (inBlank && g.hiddenStart < 0) g.hiddenStart = i === 0 ? g.until - g.total : g.lastKeyAt;
  g.lastKeyAt = clock;
  g.typed = i + 1;
  while (g.typed < g.text.length && punctuation.test(g.text[g.typed]!)) g.typed++;
  if (inBlank && g.hiddenTicks < 0 && (g.typed === g.text.length || g.text[g.typed] === " ")) {
    g.hiddenTicks = clock - g.hiddenStart;
  }
  emit(world, { type: "golden-progress", seat, id, typed: g.typed, result: "right" });
  if (g.typed === g.text.length) finish(world, seat, g);
  return true;
}

export function editGolden(world: World, seat: number, release: boolean): boolean {
  const g = visibleGolden(world, seat);
  if (!g?.typed) return false;
  if (release) g.typed = 0;
  else {
    do { g.typed--; } while (g.typed > 0 && punctuation.test(g.text[g.typed]!));
  }
  emit(world, { type: "golden-progress", seat, id: g.id, typed: g.typed, result: "back" });
  return true;
}
