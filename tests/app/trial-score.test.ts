import { describe, expect, it } from "vitest";
import { scoreTrial } from "../../src/app/trial-score";
import type { TrialSheet } from "../../src/app/trial-build";
const sheet = (kind: TrialSheet["kind"], answers = ["cat", "dog"]): TrialSheet => ({ kind, limitMs: 10000, expectedMs: 6000, allowedSlips: 1,
  items: kind === "scripture" ? [{ prompt: answers.join(" "), answer: answers.join(" ") }] : answers.map(answer => ({ prompt: "Type the word.", answer })) });
const keys = (s: string) => [...s];
describe("T5 key scoring", () => {
  it("scores scripture correct keystrokes and speed in integer bps", () => {
    expect(scoreTrial(sheet("scripture"), keys("cat dog"), 6000)).toMatchObject({ accBps: 10000, speedBps: 10000, slips: 0, questionErrors: 0, timedOut: false });
    expect(scoreTrial(sheet("scripture"), keys("cat dig"), 5000)).toMatchObject({ accBps: 8571, speedBps: 12000, slips: 1 });
  });
  it("lets Backspace repair a word before space; committed errors persist", () => {
    const s = sheet("scripture");
    expect(scoreTrial(s, [...keys("cax"), "Backspace", ...keys("t dog")], 6000)).toMatchObject({ slips: 0, accBps: 10000 });
    expect(scoreTrial(s, [...keys("cax "), "Backspace", ...keys("dog")], 6000).slips).toBeGreaterThan(0);
    expect(scoreTrial(s, keys("cxx dog"), 6000).slips).toBe(1);
  });
  it.each(["mend", "question", "truth"] as const)("%s accuracy counts final matching positions, accepts Backspace and auto-advances correct answers", kind => {
    expect(scoreTrial(sheet(kind), keys("catdog"), 6000)).toMatchObject({ accBps: 10000, questionErrors: 0, slips: 0 });
    expect(scoreTrial(sheet(kind), [...keys("cax"), "Backspace", ...keys("t"), "Enter", ...keys("dog")], 6000)).toMatchObject({ accBps: 10000, slips: 0 });
    expect(scoreTrial(sheet(kind), [...keys("cow"), "Enter", ...keys("dog")], 6000)).toMatchObject({ accBps: 6666, slips: 1, questionErrors: 1 });
  });
  it("counts final matching characters separately from corrected keys and penalizes omitted words", () => {
    expect(scoreTrial(sheet("scripture"), [...keys("cax"), "Backspace", ...keys("t dog")], 6000)).toMatchObject({ accBps: 10000, slips: 0 });
    expect(scoreTrial(sheet("scripture"), keys("cat"), 10000)).toMatchObject({ slips: 1, timedOut: true });
    expect(scoreTrial(sheet("scripture"), [], 10000)).toMatchObject({ accBps: 0, slips: 2, timedOut: true });
  });
  it("commits choices only after a whole choice; wrong choice counts once", () => {
    const s: TrialSheet = { ...sheet("question", ["cat"]), items: [{ prompt: "Choose.", answer: "cat", choices: ["cat", "dog", "ant", "bird"] }] };
    expect(scoreTrial(s, ["c"], 1000)).toMatchObject({accBps: 3333, slips: 1});
    expect(scoreTrial(s, keys("cat"), 1000)).toMatchObject({ accBps: 10000, slips: 0 });
    expect(scoreTrial(s, keys("dog"), 1000)).toMatchObject({ accBps: 0, slips: 1, questionErrors: 1 });
    expect(scoreTrial(s, ["x", "Backspace", "c", "a", "t"], 1000).slips).toBe(0);
  });
  it("marks incomplete and boundary timeout, clamps zero elapsed speed, hashes key framing", () => {
    expect(scoreTrial(sheet("question"), keys("cat"), 10000)).toMatchObject({ timedOut: true, questionErrors: 1, slips: 1 });
    expect(scoreTrial(sheet("question"), keys("catdog"), 9999).timedOut).toBe(false);
    const a = scoreTrial(sheet("question"), [], 0); expect(Number.isSafeInteger(a.speedBps)).toBe(true); expect(a.keysDigest).toMatch(/^[0-9a-f]{8}$/);
    expect(a.keysDigest).toBe(scoreTrial(sheet("question"), [], 0).keysDigest);
    expect(scoreTrial(sheet("question"), ["ab", "c"], 1).keysDigest).not.toBe(scoreTrial(sheet("question"), ["a", "bc"], 1).keysDigest);
  });
});

describe("T7 scripture long words", () => {
  it("counts correct 8+ letter tokens across the real sentence, including non-target tokens", () => {
    const s: TrialSheet = { ...sheet("scripture", ["cat mountain boundary dog"]) , items: [{ prompt: "Copy.", answer: "cat mountain boundary dog", targets: [{ wordId: "cat", tokenIndex: 0 }] }] };
    expect(scoreTrial(s, keys("cat mountain boundary dog"), 6000).longWordsCorrect).toBe(2);
    expect(scoreTrial(s, keys("cat mountaix boundary dog"), 6000).longWordsCorrect).toBe(1);
    expect(scoreTrial(s, [...keys("cat mountaix"), "Backspace", ...keys("n boundary dog")], 6000).longWordsCorrect).toBe(2);
    expect(scoreTrial(s, keys("cat mountain"), 6000).longWordsCorrect).toBe(1);
  });
  it("does not serialize zero or count long answers outside scripture", () => {
    expect(scoreTrial(sheet("scripture"), keys("cat dog"), 6000)).not.toHaveProperty("longWordsCorrect");
    expect(scoreTrial(sheet("scripture", ["mountain"]), keys("mountaix"), 6000)).not.toHaveProperty("longWordsCorrect");
    expect(scoreTrial(sheet("question", ["mountain"]), keys("mountain"), 6000)).not.toHaveProperty("longWordsCorrect");
    expect(scoreTrial(sheet("scripture", ["friends. mountain."]), keys("friends. mountain."), 6000).longWordsCorrect).toBe(1);
  });
});
