import { describe, expect, it } from "vitest";
import type { TalismanRealm, TrialKind, TalismanTier, DeckWord } from "../../src/content/types";
import { buildTrial, splitSentences, type TrialVocabulary } from "../../src/app/trial-build";
import { TRIAL_TEMPLATES } from "../../src/content/data/trial-templates";
const texts = ["apple", "bread", "cloud", "dance", "earth", "flower", "garden", "harbor"];
const deck: DeckWord[] = texts.map(text => ({ wordId: text, text, group: "known", mastery: 70, recalls: 3, assumed: false }));
const vocab: TrialVocabulary = { entries: texts.map(en => ({ id: en, en, vi: "nghĩa " + en })), lookup: { apple: 1, bread: 1, cloud: 1, dance: 1, earth: 1, flower: 1, garden: 1, harbor: 1, beard: 1 }, partsOfSpeech: { apple: ["noun"] } };
export function realm(kind: TrialKind = "question", tier: TalismanTier = "mortal", over: Partial<TalismanRealm> = {}): TalismanRealm {
  const n = { mortal: 2, spirit: 3, heaven: 4 }[tier];
  return { ownerSeat: 0, uid: 1, talisman: "cloudpiercer", openTick: 0, quick: false, aim: null, origin: { x: 0, z: 0 }, kind, tier,
    forceTypedQuestion: false, wordIdx: kind === "scripture" ? [0, 1] : Array.from({ length: n }, (_, i) => i), seedForView: 575, sentenceWords: 6,
    expectedMs: 11111, limitMs: 17777, trialLimitMs: 17777, allowedSlips: 1, results: {}, waitingSeats: [0], ...over };
}
describe("T5 pure trial sheets", () => {
  for (const kind of ["scripture", "mend", "question", "truth"] as const) for (const tier of ["mortal", "spirit", "heaven"] as const) {
    it(`${kind} ${tier}: deterministic items, English prompts, timing copied from realm`, () => {
      const r = realm(kind, tier); const sheet = buildTrial(r, deck, vocab, []);
      expect(sheet).toEqual(buildTrial(r, deck, vocab, []));
      expect(sheet.items).toHaveLength(kind === "scripture" ? 1 : { mortal: 2, spirit: 3, heaven: 4 }[tier]);
      expect(sheet).toMatchObject({ kind, limitMs: r.limitMs, expectedMs: r.expectedMs, allowedSlips: r.allowedSlips });
      sheet.items.forEach(x => { expect(x.answer.length).toBeGreaterThan(0); expect(x.prompt).not.toMatch(/[àáảãạăâđêôơư]/i); });
      if (kind === "scripture") {
        const answer = sheet.items[0]!.answer;
        expect(answer.split(/\s+/)).toHaveLength(6); expect(answer.toLowerCase()).toContain("apple"); expect(answer.toLowerCase()).toContain("bread");
      }
      if (kind === "mend") sheet.items.forEach(x => { expect(x.prompt).toContain("____"); expect(x.hintVi).toBeTruthy(); });
    });
  }
  it("has about 200 original templates, including POS labels and exact short neutral fallbacks", () => {
    expect(TRIAL_TEMPLATES.length).toBeGreaterThanOrEqual(190); expect(TRIAL_TEMPLATES.length).toBeLessThan(230);
    expect(new Set(TRIAL_TEMPLATES.map(t => t.text)).size).toBe(TRIAL_TEMPLATES.length);
    for (let n = 4; n <= 10; n++) {
      const sheet = buildTrial(realm("scripture", "mortal", { sentenceWords: n, wordIdx: [0] }), deck, vocab, []);
      expect(sheet.items[0]!.answer.split(/\s+/)).toHaveLength(n);
    }
  });
  it("selects the shortest sufficient passage sentence and joins short sentences with whole-word matching", () => {
    const passages = [{ id: "p", targetWords: ["apple"], text: "Pineapple trees grow. We share an apple today. We share an apple after lunch today." }];
    const a = buildTrial(realm("scripture", "mortal", { sentenceWords: 5, wordIdx: [0] }), deck, vocab, passages);
    expect(a.items[0]!.answer).toBe("We share an apple today.");
    const b = buildTrial(realm("scripture", "mortal", { sentenceWords: 6 }), deck, vocab, [{ id: "b", targetWords: [], text: "Apple trees grow. Bread tastes good." }]);
    expect(b.items[0]!.answer).toBe("Apple trees grow. Bread tastes good.");
    const mend = buildTrial(realm("mend", "mortal", { wordIdx: [0] }), deck, vocab, passages);
    expect(mend.items[0]!.prompt).toContain("____"); expect(mend.items[0]!.prompt).not.toContain("Pineapple");
  });
  it("splits abbreviations and quoted . ! ? sentences", () => {
    expect(splitSentences('Dr. May says, "Write apple!" Mr. Lee nods. Try e.g. bread? Mrs. Hill smiles.')).toEqual([
      'Dr. May says, "Write apple!"', "Mr. Lee nods.", "Try e.g. bread?", "Mrs. Hill smiles.",
    ]);
  });
  it("uses distinct initials from encountered distractors, else falls to typed meaning", () => {
    let choices = 0;
    for (let seed = 1; seed <= 80; seed++) {
      const s = buildTrial(realm("question", "heaven", { seedForView: seed }), deck, vocab, []);
      for (const x of s.items) if (x.choices) {
        choices++; expect(x.choices).toHaveLength(4); expect(new Set(x.choices.map(c => c[0])).size).toBe(4); expect(x.choices).toContain(x.answer);
      }
    }
    expect(choices).toBeGreaterThan(0);
    const limited = deck.map((d, i) => ({ ...d, group: i === 0 ? "known" as const : "new" as const }));
    const s = buildTrial(realm("question", "mortal", { wordIdx: [0] }), limited, vocab, []);
    expect(s.items[0]!.choices).toBeUndefined();
    const assumedNew = limited.map(d => d.group === "new" ? { ...d, assumed: true } : d);
    expect(buildTrial(realm("question", "mortal", { wordIdx: [0] }), assumedNew, vocab, []).items[0]!.choices).toBeUndefined();
  });
  it("scrambles away from answers and lookup words, anchors 7-8 letters, retries pathological RNG", () => {
    for (let seed = 0; seed < 80; seed++) {
      const s = buildTrial(realm("truth", "heaven", { wordIdx: [1, 6, 7], seedForView: seed }), deck, vocab, []);
      s.items.forEach(x => {
        const shuffled = x.prompt.split(": ").at(-1)!;
        expect(shuffled).not.toBe(x.answer); expect(vocab.lookup[shuffled]).toBeUndefined();
        expect([...shuffled].sort()).toEqual([...x.answer].sort());
        if (x.answer.length >= 7) { expect(shuffled[0]).toBe(x.answer[0]); expect(shuffled.at(-1)).toBe(x.answer.at(-1)); }
      });
    }
    const repeated = [{ ...deck[0]!, text: "aab", wordId: "aab" }];
    expect(buildTrial(realm("truth", "mortal", { wordIdx: [0] }), repeated, { entries: [], lookup: { aba: 1 } }, []).items[0]!.prompt).toContain("baa");
  });
});

it("T6 identifies the target words/tokens without turning sentence filler or new words into learning targets", () => {
  const s = buildTrial(realm("scripture"), deck, vocab, []);
  const row = s.items[0]!;
  expect(row.targets?.map(t => t.wordId)).toEqual(["apple", "bread"]);
  for (const target of row.targets ?? []) expect(row.answer.split(/\s+/)[target.tokenIndex]?.toLowerCase()).toContain(target.wordId);
  expect(s.encounteredWordIds).toEqual(texts);
  const fresh = deck.map((w, i) => ({ ...w, group: i ? "new" as const : "known" as const }));
  expect(buildTrial(realm("question", "mortal", { wordIdx: [0] }), fresh, vocab, []).items[0]?.wordId).toBe("apple");
  expect(buildTrial(realm("question", "mortal", { wordIdx: [0] }), fresh, vocab, []).encounteredWordIds).toEqual(["apple"]);
});
