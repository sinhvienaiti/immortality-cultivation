import { describe, expect, it } from "vitest";
import type { DeckWord, ReplayHeader, TalismanTier, TrialKind, World } from "../../src/content/types";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createWorld, step, applyCommand } from "../../src/sim/world";
import { drawTrial, drawTrialWord, TRIAL_SEED_SALT } from "../../src/sim/realm";
import { LOOT_SEED_SALT } from "../../src/sim/talismans";
import { CARDS_SEED_SALT } from "../../src/sim/cards";
import { HASH_SKIP, hashedFloats } from "../../src/sim/hash";
import { gradeTrial } from "../../src/sim/realm";
import { testHeader } from "../local/fakes";
import { queue, result, setup } from "./realm-fixture";
import { coldDeck } from "../typing/world-fixture";

export const word = (text: string, group: DeckWord["group"] = "known", assumed = false): DeckWord => ({ wordId: text, text, group, assumed, mastery: 70, recalls: 3 });
function world(over: Partial<ReplayHeader> = {}): World {
  const h = testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck(), ...over });
  return createWorld(stage, h.seed, h);
}
function wanted(kind: TrialKind, tier: TalismanTier = "mortal", over: Partial<ReplayHeader> = {}, prepare?: (w: World) => void) {
  for (let seed = 1; seed < 100; seed++) {
    const w = world({ ...over, seed }); prepare?.(w); const d = drawTrial(w, tier, false);
    if (d?.kind === kind) return { w, d };
  }
  throw new Error("no seed for " + kind);
}

describe("T5 trial stream", () => {
  it("separates salts, reproduces draws and never repeats a kind in 1000 opens", () => {
    expect(new Set([TRIAL_SEED_SALT, LOOT_SEED_SALT, CARDS_SEED_SALT]).size).toBe(3);
    const a = world(), b = world(); let previous: TrialKind | undefined;
    for (let i = 0; i < 1000; i++) {
      const x = drawTrial(a, "mortal", false)!; expect(x).toEqual(drawTrial(b, "mortal", false));
      expect(x.kind).not.toBe(previous); previous = x.kind;
    }
    expect(a.talismans!.rng.state).toBe(b.talismans!.rng.state);
    expect(hashedFloats(a, HASH_SKIP)).toEqual([]);
  });
  it("trial draws are independent of loot, cards and word stream consumption", () => {
    const a = world(), b = world();
    for (let i = 0; i < 200; i++) { a.talismans!.rng.next(); a.cards!.rng.next(); a.rng.words.next(); }
    expect(drawTrial(a, "spirit", false)).toEqual(drawTrial(b, "spirit", false));
  });
  it("draws groups 50/35/15 over 10000 draws, including weak and assumed", () => {
    const deck = [word("apple", "due"), word("berry", "weak"), word("cloud", "learning"), word("dance", "known"), word("earth", "new", true), word("fresh", "new")];
    const w = world({ seed: 575, deck }); const counts = [0, 0, 0];
    for (let i = 0; i < 10000; i++) {
      const n = drawTrialWord(w.talismans!, deck, [0, 1, 2, 3, 4]);
      counts[n! < 2 ? 0 : n === 2 ? 1 : 2]!++;
    }
    counts.forEach((n, i) => expect(Math.abs(n / 100 - [50, 35, 15][i]!)).toBeLessThan(2));
    console.log("575 groups", counts);
  });
  it("excludes unseen new words and respects two uses when the pool is sufficient", () => {
    const deck = Array.from({ length: 120 }, (_, i) => word("word" + String.fromCharCode(97 + i % 26, 97 + Math.floor(i / 26)), i % 4 === 0 ? "new" : "due"));
    const w = world({ deck });
    for (let i = 0; i < 10; i++) {
      const d = drawTrial(w, "heaven", false)!;
      d.wordIdx.forEach(n => expect(deck[n]!.group).not.toBe("new"));
    }
    expect(Math.max(...Object.values(w.talismans!.trialWordUses))).toBeLessThanOrEqual(2);
  });
  it("weights learn questions and mend twice", () => {
    const w = world({ preset: "learn" }); const counts = { scripture: 0, mend: 0, question: 0, truth: 0 };
    for (let i = 0; i < 10000; i++) { delete w.talismans!.lastTrialKind; counts[drawTrial(w, "mortal", false)!.kind]++; }
    expect(counts.mend / counts.scripture).toBeGreaterThan(1.8);
    expect(counts.question / counts.truth).toBeGreaterThan(1.8);
  });
  it("falls to other groups, widens truth length with anchors, then permits repeat debt", () => {
    const deck = [word("orchards", "learning")]; const { w, d } = wanted("truth", "mortal", { deck });
    expect(d.wordIdx).toEqual([0]);
    const next = drawTrial(w, "heaven", true)!; expect(next.wordIdx.length).toBe(1);
    drawTrial(w, "heaven", true); expect(w.talismans!.trialWordUses[0]).toBe(3);
  });
  it("exhausts remaining groups before truth widening, then widens before repetition debt", () => {
    const deck = [word("apple", "due"), word("bread", "learning"), word("orchards", "known")];
    const available = wanted("truth", "mortal", { deck }, w => { w.talismans!.trialWordUses[0] = 2; }).d;
    expect(available.wordIdx).toEqual([1, 2]);
    const repeated = wanted("truth", "mortal", { deck }, w => { w.talismans!.trialWordUses[0] = 2; w.talismans!.trialWordUses[1] = 2; }).d;
    expect(repeated.wordIdx[0]).toBe(2); expect(repeated.wordIdx).toHaveLength(2);
  });
  it("keeps native truth letter ranges while enough words are available", () => {
    const deck = ["book", "bird", "apple", "bread", "flower", "garden", "harbor", "dragon", "orchards"].map(t => word(t));
    for (const tier of ["mortal", "spirit", "heaven"] as const) {
      const d = wanted("truth", tier, { deck }).d;
      const [min, max] = { mortal: [4, 5], spirit: [5, 6], heaven: [6, 6] }[tier];
      expect(d.wordIdx).toHaveLength({ mortal: 2, spirit: 3, heaven: 4 }[tier]);
      d.wordIdx.forEach(i => { expect(deck[i]!.text.length).toBeGreaterThanOrEqual(min!); expect(deck[i]!.text.length).toBeLessThanOrEqual(max!); });
    }
  });
  it("uses fewer distinct targets, falls to question for unshufflable words, and uses slot-one encounters last", () => {
    const w = world({ deck: [word("aaaa")] });
    const d = drawTrial(w, "heaven", true)!; expect(d.kind).toBe("question"); expect(d.wordIdx).toEqual([0]);
    const empty = world({ deck: [word("alpha", "new")] }); expect(drawTrial(empty, "mortal", false)).toBeUndefined();
    empty.talismans!.slot1Seen.push(0);
    const fallback = drawTrial(empty, "mortal", false)!; expect(fallback.kind).toBe("question"); expect(fallback.wordIdx).toEqual([0]);
    expect(drawTrial(world({ deck: [word("apple", "new", true)] }), "mortal", false)!.wordIdx.every(n => n === 0)).toBe(true);
  });
  it.each([25, 35, 60])("calculates profile time without rounding 12000/E early at E=%i", e => {
    const seats = [{ ...testHeader().seats[0]!, human: true, profile: { e, a: 950, cv: 250 } }];
    for (const tier of ["mortal", "spirit", "heaven"] as const) {
      const { d } = wanted("scripture", tier, { seats });
      const expected = Math.floor(d.sentenceWords * 6 * 12000 / e) + 2000;
      expect(d.expectedMs).toBe(expected); expect(d.limitMs).toBe(Math.floor(expected * 1600 / 1000));
      expect(d.limitMs).toBeLessThanOrEqual(28000); expect(d.sentenceWords).toBeGreaterThanOrEqual(4);
      const { d: q } = wanted("question", tier, { seats });
      const chars = q.wordIdx.reduce((n, i) => n + coldDeck()[i]!.text.length + 1, 0);
      expect(q.expectedMs).toBe(Math.floor(chars * 12000 / e) + 2000 + 1500 * q.wordIdx.length);
      expect(q.limitMs).toBe(Math.min(28000, Math.floor(q.expectedMs * 1600 / 1000)));
    }
  });
  it("shrinks scripture below 25 WPM; team uses shared header deck and slowest starting human", () => {
    const first = testHeader().seats[0]!;
    const seats = [60, 20, 5].map((e, seat) => ({ ...first, seat, human: seat < 2, profile: { e, a: 950, cv: 250 } }));
    const { w, d } = wanted("scripture", "heaven", { seats, preset: "relax" });
    expect(d.sentenceWords).toBe(4); expect(d.allowedSlips).toBe(4); expect(w.talismans!.trialE).toBe(20);
    Object.assign(w.seats[1]!.profile, { e: 80 }); expect(w.talismans!.trialE).toBe(20);
    expect(d.wordIdx.every(i => i >= 0 && i < w.header.deck.length)).toBe(true);
    expect(gradeTrial([result(1, 0, { slips: d.allowedSlips })], d).grade).not.toBe("backlash");
  });
  it("applies the slow 600-permille reduction even before a 28-second cap is needed", () => {
    const seats = [{ ...testHeader().seats[0]!, profile: { e: 24, a: 950, cv: 250 } }];
    const d = wanted("scripture", "mortal", { seats }).d;
    expect(d.sentenceWords).toBe(4); expect(d.expectedMs).toBe(14000); expect(d.limitMs).toBe(22400);
  });
  it("opens real realms, copies timing, and keeps hashed state integer after close", () => {
    const w = setup(); const uid = queue(w); step(w); const r = w.talismans!.realm!;
    expect(r.wordIdx.length).toBeGreaterThan(0); expect(r.trialLimitMs).toBe(r.limitMs);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]); step(w, [result(uid)]);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
  });
  it("records completed slot-one words through the command path", () => {
    const w = setup(); const entry = w.words.live.find(x => x.slot === 1 && x.seat === 0)!; const index = entry.deck;
    for (const c of entry.text) applyCommand(w, { type: "key", seat: 0, letter: c.charCodeAt(0) - 97, ms: 0, origin: { x: 0, z: 0 }, aim: null });
    expect(w.talismans!.slot1Seen).toContain(index);
  });
});
