import { DRAGON as D } from "../../content/data/dragon-lines";
import type { LivingHeader } from "../../content/data/living";
import { U_PER_M, mulDiv } from "../fixed";
import { begin, end, letter, miss, session, shuffle, type Session } from "./common";

type Line = readonly [string, string];
type Scale = { word: string; slot: number; backAt: number };
type DragonEvent =
  | { type: "meaning"; vi: string }
  | { type: "scales" }
  | { type: "drop"; slot: number; ordered: boolean; hp: number }
  | { type: "regrow"; slot: number; hp: number }
  | { type: "sever"; sentence: string };
export interface Dragon extends Session<DragonEvent> {
  lines: Line[];
  line: number;
  revealAt: number;
  scales: Scale[];
  next: number;
  lock: number;
  hp: number;
}

export function createDragon(header: LivingHeader): Dragon {
  const s = session<DragonEvent>(header, "word-dragon");
  if (header.activity.id !== "word-dragon") throw Error("wrong activity");
  const counts = D.counts[header.activity.band];
  const lines: Line[] = [];
  D.lines.forEach((pool, i) => {
    const final = i === 2;
    const bag: Line[] = final ? pool.slice(0, -1) : pool.slice();
    lines.push(...shuffle(s.rng.words, bag).slice(0, counts[i]! - Number(final)));
  });
  lines.sort((a, b) => a[0].split(" ").length - b[0].split(" ").length);
  lines.push(D.lines[2].at(-1)!);
  const dragon: Dragon = { ...s, lines, line: 0, revealAt: 0, scales: [], next: 0, lock: -1, hp: 0 };
  preview(dragon);
  return dragon;
}

function preview(s: Dragon): void {
  s.revealAt = s.tick + D.preview;
  s.scales = [];
  s.next = 0;
  s.events.push({ type: "meaning", vi: s.lines[s.line]![1] });
}

function reveal(s: Dragon): void {
  const words = s.lines[s.line]![0].toLowerCase().match(/[a-z]+/g)!;
  const slots = shuffle(s.rng.words, words.map((_, i) => i));
  if (slots.every((v, i) => v === i)) slots.push(slots.shift()!);
  s.scales = words.map((word, i) => ({ word, slot: slots[i]!, backAt: 0 }));
  s.hp = words.length;
  s.events.push({ type: "scales" });
}

// Head = -1. All scales follow the same track with fixed phase offsets.
export function dragonPoint(tick: number, slot = -1) {
  const period = D.loop.length * D.segment;
  const t = (tick + period - (slot + 1) * D.spacing) % period;
  const i = Math.floor(t / D.segment);
  const a = D.loop[i]!, b = D.loop[(i + 1) % D.loop.length]!;
  const axis = (k: 0 | 1) => a[k] * U_PER_M + mulDiv((b[k] - a[k]) * U_PER_M, t % D.segment, D.segment);
  return { x: axis(0), z: axis(1) - D.centerDepth * U_PER_M };
}

// Logical order breaks ties even when the physical slots are shuffled.
export function availableScales(s: Dragon): number[] {
  const indices: number[] = [];
  const expected = s.scales[s.next]!;
  if (expected?.backAt) {
    const same = s.scales.findIndex((r,i) => i > s.next && !r.backAt && r.word === expected.word);
    if (same >= 0) indices.push(same);
  }
  for (let i = s.next; i < s.scales.length; i++) {
    const scale = s.scales[i]!;
    if (!scale.backAt && !indices.some(j => s.scales[j]!.word[0] === scale.word[0])) indices.push(i);
  }
  return indices;
}

function typeScale(s: Dragon, key: string): void {
  if (s.lock < 0) {
    const choices = availableScales(s);
    const target = choices.find(i => s.scales[i]!.word[0] === key);
    if (target === undefined) return miss(s, s.scales[s.next]!.word, "typing");
    if (choices.length > 1) s.decisions++;
    s.lock = target;
  }
  const scale = s.scales[s.lock]!;
  if (scale.word[s.typed.length] !== key) return miss(s, scale.word, "typing");
  s.typed += key;
  if (s.typed !== scale.word) return;
  // Transfer the regrowing physical slot to the later occurrence. The
  // visible slot drops now, the original regrow tick and HP stay intact.
  const expected = s.scales[s.next]!;
  const ordered = scale.word === expected.word;
  if (ordered && s.lock !== s.next) {
    s.scales[s.next] = scale;
    s.scales[s.lock] = expected;
  }
  s.typed = "";
  s.lock = -1;
  s.events.push({ type: "drop", slot: scale.slot, ordered, hp: --s.hp });
  if (!ordered) {
    scale.backAt = s.tick + D.regrow;
    return miss(s, scale.word, "order");
  }
  s.completed++;
  if (++s.next === s.scales.length) {
    s.events.push({ type: "sever", sentence: s.lines[s.line]![0] });
    if (++s.line === s.lines.length) end(s, true);
    else preview(s);
  }
}

export function stepDragon(s: Dragon, key = ""): void {
  if (!begin(s)) return;
  if (s.tick === s.revealAt) reveal(s);
  for (const scale of s.scales) {
    if (scale.backAt === s.tick) {
      scale.backAt = 0;
      s.events.push({ type: "regrow", slot: scale.slot, hp: ++s.hp });
    }
  }
  if (key === "Escape") { s.lock = -1; s.typed = ""; }
  else if (s.scales.length && letter(key)) typeScale(s, letter(key));
  if (s.tick >= D.limit && s.result === "playing") {
    if (s.scales.length) miss(s, s.scales[s.next]!.word, "timeout");
    end(s, false);
  }
}
