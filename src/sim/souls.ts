/** Classic trial. Bubble time advances only while this seat can type. */
import { createChain, finishChainWord } from "./word-chain";
import { stepGolden } from "./golden";
import { SOULS, soulCap } from "../content/data/souls";
import type { BeastState, LiveWord, PointU, SoulBubble, SoulSeat, World } from "../content/types";
import { emit } from "./events";
import { dealSoulWord, isBanQuyetLive, releaseWord, wordsWave } from "./words";

export function createSoulSeat(wpm: number, wordChain?: 1): SoulSeat {
  return { ...(wordChain ? { chain: createChain(wpm) } : {}), cap: soulCap(wpm), bubbles: [], drops: [], lastKillWave: -1, clock: 0, refillAt: 0, nextId: 1, balance: SOULS.initial,
    readyAt: 0, lastWordId: "", streak: 0, golden: null, swallowUntil: 0, usedSentences: [], nextGoldenAt: SOULS.golden.gapTicks, bossTicks: 0 };
}

export function visibleSouls(world: World, seat: number): readonly SoulBubble[] {
  return world.souls && isBanQuyetLive(world, seat) ? world.souls[seat]?.bubbles ?? [] : [];
}

export function removeBubble(world: World, entry: LiveWord): void {
  const state = world.souls![entry.seat]!;
  const i = state.bubbles.findIndex(b => b.word === entry.index);
  if (i >= 0) state.bubbles.splice(i, 1);
}

export function collectSoul(world: World, entry: LiveWord, errors: number): void {
  const seat = entry.seat;
  const state = world.souls![seat]!;
  const bubble = state.bubbles.find(b => b.word === entry.index)!;
  state.lastWordId = entry.wordId;
  state.streak = errors === 0 ? state.streak + 1 : 0;
  const reward = SOULS.byLength[entry.text.length]!;
  const gain = Math.min(SOULS.limit - state.balance, reward);
  state.balance += gain;
  if (state.chain && state.balance === SOULS.limit) state.chain.energyRemainder = 0;
  emit(world, { type: "soul-word", seat, id: bubble.id, wordId: entry.wordId, gain });
  emit(world, { type: "soul-gain", seat, amount: gain, balance: state.balance });
  if (state.chain) finishChainWord(world, seat, bubble, errors);
}

// At capacity only a Seal can displace an untouched word.
// Choose the replacement before dropping anything: a thin deck simply waits.
function spawn(world: World, seat: number, seal?: LiveWord, at?: PointU): boolean {
  const state = world.souls![seat]!;
  let victim: LiveWord | undefined;
  if (state.bubbles.length >= state.cap) {
    if (!seal) return false;
    const bubble = state.bubbles.find(b => b.from === "sky" && !world.words.live[b.word]!.firstLocked)
      ?? state.bubbles.find(b => b.from === "ground" && !world.words.live[b.word]!.firstLocked);
    if (!bubble) return false;
    victim = world.words.live[bubble.word]!;
  }
  const entry = seal ?? world.words.live.find(e => e.seat === seat && e.kind === "slot" && e.kitSlot < 0);
  if (!entry || !dealSoulWord(world, entry, victim)) return false;
  const born = state.clock;
  const until = born + SOULS.lifetime + SOULS.extraTicks * Math.max(0, entry.text.length - SOULS.extraAfter);
  state.bubbles.push({ id: state.nextId++, word: entry.index, text: entry.text, born, until,
    from: seal ? "seal" : at ? "ground" : "sky", ...(at ? { at } : {}),
    ...(entry.beast ? { beast: entry.beast } : {}), typed: 0 });
  return true;
}

export function spawnSoulSeal(world: World, entry: LiveWord): boolean {
  return isBanQuyetLive(world, entry.seat) && spawn(world, entry.seat, entry);
}

function useDrops(world: World, seat: number, state: SoulSeat): void {
  const drops = state.drops;
  while (drops.length && drops[drops.length - 1]!.until <= state.clock) drops.pop();
  while (drops.length && state.bubbles.length < state.cap) {
    if (!spawn(world, seat, undefined, drops[0]!.at)) break;
    drops.shift();
  }
}

export function groundSouls(world: World, beast: BeastState): void {
  for (const [seat, state] of world.souls!.entries()) {
    if (!isBanQuyetLive(world, seat)) continue;
    state.lastKillWave = wordsWave(world);
    state.drops.push({ at: { x: beast.x, z: beast.z }, serial: beast.serial, until: state.clock + SOULS.dropTicks });
    state.drops.sort((a, b) => b.until - a.until || b.serial - a.serial);
    useDrops(world, seat, state);
    if (state.drops.length > SOULS.dropLimit) state.drops.pop();
  }
}

export function stepSouls(world: World): void {
  for (const [seat, state] of world.souls!.entries()) {
    world.words.awake[seat] = isBanQuyetLive(world, seat);
    if (!world.words.awake[seat]) continue;
    state.clock++;
    stepGolden(world, seat, state);
    for (let i = state.bubbles.length - 1; i >= 0; i--) {
      const bubble = state.bubbles[i]!;
      if (bubble.typed > 0) {
        bubble.until++;
        continue;
      }
      if (state.clock >= bubble.until) releaseWord(world, bubble.word, "released");
    }
    if (state.drops.length) useDrops(world, seat, state);
    if (state.clock < state.refillAt) continue;
    const floor = state.lastKillWave === wordsWave(world) ? SOULS.skyAfterKill : SOULS.skyBeforeKill;
    if (!state.drops.length && state.bubbles.length < floor) spawn(world, seat);
    state.refillAt = state.clock + SOULS.refillTicks;
  }
}
