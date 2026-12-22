/** Ticket 600b: measure keys separately from HP; preserve the real grading rules. */
import { describe, expect, it } from "vitest";
import { BotTrial, TalismanMeter } from "../../scripts/balance/survival-trial";
import { slotTypingShares, trialFailure } from "../../scripts/balance/survival-600b";
import { runSurvival } from "../../scripts/balance/survival-bot";
import { setup, queue } from "./realm-fixture";
import { emit } from "../../src/sim/events";
import { drawTrial, gradeTrial } from "../../src/sim/realm";
import { TALISMAN_RULES } from "../../src/content/rules";
import { GRADES, TRIALS } from "../../src/content/data/talismans";
import { applyBacklash } from "../../src/sim/talismans";
import { msToTicks } from "../../src/sim/fixed";

it("counts the final key once, wrong letters too, and only resolved typed casts as uses", () => {
  const w = setup(), meter = new TalismanMeter(w);
  const word = w.words.live.find(w => w.slot === 1)!;
  emit(w, { type: "word-progress", seat: 0, word: word.index, typed: 1, result: "lock", letter: 0 });
  emit(w, { type: "word-progress", seat: 0, word: word.index, typed: 1, result: "wrong", letter: 1 });
  emit(w, { type: "word-progress", seat: 0, word: word.index, typed: 0, result: "back", letter: -1 });
  emit(w, { type: "word-complete", seat: 0, word: word.index, wordId: word.wordId, text: word.text, grade: "good", errors: 1, keyTicks: 20, responseMs: 333, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing" });
  meter.recordKey(word); meter.recordKey(word); meter.recordKey(word);
  const cast = { type: "cast" as const, seat: 0, slot: 1 as const, actionId: 10, wordId: word.wordId, origin: { x: 0, z: 0 } };
  emit(w, { ...cast, state: "held" }); emit(w, { ...cast, state: "resolved" }); emit(w, { ...cast, state: "resolved" });
  expect(meter.slotTyping.keys[1]).toBe(3);
  meter.recordKey(word); // A forgiven key may emit no word-progress event.
  expect(meter.slotTyping.keys[1]).toBe(4);
  expect(meter.slotTyping.uses[1]).toBe(1);
  expect(slotTypingShares([1, 2, 3, 4])).toEqual([10, 20, 30, 40]);
  expect(slotTypingShares([1, 2, 3, 4]).reduce((a, b) => a + b, 0)).toBe(100);
});
it("slot 3 has real words, keys and successful uses, and its r16 stabs deal HP (seed 1)", () => {
  const r = runSurvival({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman" });
  expect(r.slotTyping!.keys[3]).toBeGreaterThan(0);
  expect(r.slotTyping!.uses[3]).toBeGreaterThan(0);
  // Sword Ward r16 (20/12/2026): the ward still deals nothing, its three sword stabs do.
  expect(r.damage.typedBySlot[3]).toBeGreaterThan(0);
  expect(slotTypingShares(r.slotTyping!.keys.slice(1,5)).reduce((a,b)=>a+b,0)).toBeCloseTo(100,10);
}, 20000);
it("separates error failures from timeout and overlap without relabelling low accuracy", () => {
  expect(trialFailure({ timedOut: false, slips: 1 }, 0)).toBe("errors");
  expect(trialFailure({ timedOut: true, slips: 1 }, 0)).toBe("both");
  expect(trialFailure({ timedOut: true, slips: 0 }, 0)).toBe("timeout");
  expect(trialFailure({ timedOut: false, slips: 0 }, 0)).toBe("none");
});
it("a standard 35 WPM answer can fail the zero-slip question rule without timing out", () => {
  const sheet = { kind: "truth" as const, items: [{ prompt: "", answer: "water" }], expectedMs: 5557, limitMs: 8891, allowedSlips: 0 };
  const answers = Array.from({ length: 20 }, (_, i) => new BotTrial(i + 1, "standard").answer(sheet, []));
  const failed = answers.find(a => a.score.slips > 0 && !a.score.timedOut)!;
  expect(failed).toBeDefined();
  expect(gradeTrial([{ type: "trial-result", uid: 1, seat: 0, ...failed.score, quit: false }], { kind: "truth", tier: "mortal", allowedSlips: 0 }).grade).toBe("backlash");
  expect(failed.sampledWpm).toBeGreaterThan(20);
  expect(failed.readThinkMs).toBe(3500);
});
describe("600b player rules stay pinned", () => {
  it("keeps deadlines, 614-approved slips, rank thresholds and pouch limits", () => {
    expect(TALISMAN_RULES.trial.limitPm).toBe(1600); expect(TALISMAN_RULES.quick.maxMs).toBe(12000);
    expect(TALISMAN_RULES.pouch.max).toBe(3);
    expect(Object.values(TRIALS).map(t => Object.values(t.tiers).map(t => t.slips))).toEqual([[1, 2, 3], [0, 1, 1], [0, 1, 1], [1, 1, 1]]);
    expect(Object.values(GRADES).map(g => [g.accBps, g.speedBps, g.needsZeroQuestionErrors])).toEqual([[9800,11500,true],[9500,9500,false],[9000,7500,false],[0,0,false],[0,0,false]]);
    const w = setup();
    for (let i = 0; i < 20; i++) {
      const t = drawTrial(w, "mortal", true)!;
      expect(t.limitMs).toBe(Math.min(12000, Math.floor(t.expectedMs * 1600 / 1000)));
    }
  });
  it("preserves the inherited 600 seal clock and second-failure dissolution", () => {
    const w = setup(), uid = queue(w); applyBacklash(w, 0, uid);
    // 600 already changed this shared clock to 36 s; 600b must not silently change it.
    expect(w.talismans!.pouch[0]![0]!.sealedUntil).toBe(w.tick + msToTicks(36000));
    applyBacklash(w, 0, uid); expect(w.talismans!.pouch[0]).toHaveLength(0);
  });
});
