import { describe, expect, it } from "vitest";
import { buildTrial, type TrialSheet } from "../../src/app/trial-build";
import { scoreItems, scoreTrial, trialKeysDigest } from "../../src/app/trial-score";
import { createLearning, createLearningQueue, isRightRecall, learningRuleProblems, trialEvents, type IcLearningEvent } from "../../src/app/learning";
import { createTrialLearning, type TrialRecord } from "../../src/app/trial-learning";
import { createRealmTimeout } from "../../src/app/realm-timeout";
import { loadTrialSources } from "../../src/app/trial-sources";
import { createMatchRunner, officialCheck, rebuild, replayCheck } from "../../src/app/match";
import type { DeckWord, Replay, TrialKey } from "../../src/content/types";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { testHeader } from "../local/fakes";
import type { TalismanRealm, TrialKind, TalismanTier } from "../../src/content/types";
const realm = (kind: TrialKind, tier: TalismanTier, over: Partial<TalismanRealm> = {}): TalismanRealm => ({
  ownerSeat: 0, uid: 1, talisman: "cloudpiercer", openTick: 0, quick: false, aim: null, origin: { x: 0, z: 0 }, kind, tier,
  forceTypedQuestion: false, wordIdx: [0], seedForView: 575, sentenceWords: 6, expectedMs: 6000,
  limitMs: 10000, trialLimitMs: 10000, allowedSlips: 1, results: {}, waitingSeats: [0], ...over,
});

const deck: DeckWord[] = ["apple", "bread", "cloud", "dance"].map(text => ({ wordId: text, text, group: "known", mastery: 70, recalls: 3, assumed: false }));
const keys = (text: string, start = 0): TrialKey[] => [...text].map((key, i) => ({ key, atMs: start + (i + 1) * 100 }));
const marks = { uid: 7, seat: 0, occurredAt: "2026-11-25T00:00:00.000Z", dryRun: false, bot: false, wave: 1 };
const sheet = (kind: TrialSheet["kind"], choices = false): TrialSheet => ({ kind, limitMs: 10000, expectedMs: 6000, allowedSlips: 1,
  encounteredWordIds: deck.map(w => w.wordId), items: [{ wordId: "apple", prompt: "Type.", answer: "apple", hintVi: "táo", ...(choices ? { choices: ["apple", "bread", "cloud", "dance"] } : {}) }] });
const session = (bot = false) => {
  const queued: IcLearningEvent[] = [];
  const learning = createLearning({ dryRun: false, bot, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 1_000_000, send: e => queued.push(e), log: () => {} });
  return { learning, queued };
};
function fixture(localSeat = 0, botSeat = false) {
  const runner = createMatchRunner(testHeader({ mode: "survival", skillMode: "talisman", deck, seats: [0, 1].map(seat => ({ ...testHeader().seats[0]!, seat, human: !(botSeat && seat === localSeat) })) }));
  runner.world.talismans!.realm = realm("question", "mortal", { uid: 7, waitingSeats: [0, 1] });
  const s = session();
  const trial = createTrialLearning({ runner, learning: s.learning, localSeat, versions: { vocabulary: 12, typingTexts: 34 } });
  const record = (text: string, seat = localSeat): Extract<TrialRecord, { bot: false }> => ({ seat, uid: 7, bot: false, sheet: sheet("question"), keys: keys(text), elapsedMs: 1000 });
  return { runner, trial, record, ...s };
}

describe("T6 trial learning", () => {
  it("T7 sends the real scripture long-word count through the existing score spread", () => {
    const f = fixture();
    Object.assign(f.runner.world.talismans!.realm!, { kind: "scripture" });
    const s: TrialSheet = { ...sheet("scripture"), items: [{ prompt: "Copy.", answer: "apple mountain boundary", targets: [{ wordId: "apple", tokenIndex: 0 }] }] };
    expect(f.trial.submit({ ...f.record("apple mountain boundary"), sheet: s })).toBe(true);
    expect(f.runner.log[0]).toMatchObject({ command: { type: "trial-result", longWordsCorrect: 2 } });
    expect(f.runner.replay().trialKeys![0]!.keys).toEqual(keys("apple mountain boundary"));
  });
  it.each([
    ["mend", false, "typing-skill", true], ["truth", false, "typing-skill", true],
    ["question", false, "review-card", false], ["question", true, "meaning-recall", false],
  ] as const)("maps %s choice=%s to %s with hint=%s", (kind, choice, activityType, hintUsed) => {
    const s = sheet(kind, choice); const events = trialEvents(s, scoreItems(s, keys("apple")), marks);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ channel: "trial", activityType, hintUsed, result: "correct", uid: 7, itemIndex: 0, responseMs: 500 });
    expect(isRightRecall(activityType, "correct", hintUsed)).toBe(kind === "question");
  });
  it("scores only scripture targets, repaired before space; each target has a distinct learning item index", () => {
    const s: TrialSheet = { ...sheet("scripture"), items: [{ prompt: "Copy.", answer: "An apple and bread.", targets: [{ wordId: "apple", tokenIndex: 1 }, { wordId: "bread", tokenIndex: 3 }] }] };
    const input = [...keys("An applx"), { key: "Backspace", atMs: 900 }, ...keys("e and breax.", 900)];
    const scored = scoreItems(s, input);
    expect(scored).toEqual([{ itemIndex: 0, wordId: "apple", correct: true, responseMs: 800 }, { itemIndex: 1, wordId: "bread", correct: false, responseMs: 600 }]);
    const events = trialEvents(s, scored, marks);
    expect(events.map(e => e.entityId)).toEqual(["apple", "bread"]);
    expect(events.map(e => e.result)).toEqual(["correct", "wrong"]);
    expect(events.every(e => e.activityType === "typing-skill" && !e.hintUsed)).toBe(true);
    expect(learningRuleProblems(events)).toEqual([]);
  });
  it("shares T5 grading semantics, preserves old string inputs and hashes only key names", () => {
    const s = sheet("mend"); const input = [...keys("applx"), { key: "Backspace", atMs: 600 }, { key: "e", atMs: 700 }];
    expect(scoreItems(s, input)[0]).toMatchObject({ correct: true, responseMs: 700 });
    expect(scoreTrial(s, input, 1000)).toEqual(scoreTrial(s, input.map(k => k.key), 1000));
    expect(trialKeysDigest(input)).toBe(trialKeysDigest(input.map(k => ({ ...k, atMs: k.atMs + 500 }))));
    expect(trialKeysDigest(["ab", "c"])).not.toBe(trialKeysDigest(["a", "bc"]));
    expect(scoreItems(s, keys("breadEnter"))).toEqual([]);
    expect(scoreItems(s, [...keys("bread"), { key: "Enter", atMs: 600 }])[0]?.correct).toBe(false);
  });
  it("emits no unanswered or new-word event, including fabricated bot answers", () => {
    const s = sheet("question");
    expect(scoreItems(s, [])).toEqual([]);
    expect(trialEvents({ ...s, encounteredWordIds: [] }, [{ itemIndex: 0, wordId: "apple", correct: true, responseMs: 1 }], marks)).toEqual([]);
    const fresh = deck.map(w => ({ ...w, group: "new" as const }));
    const built = buildTrial(realm("mend", "mortal", { wordIdx: [0] }), fresh, { entries: [], lookup: {} }, []);
    expect(trialEvents(built, scoreItems(built, keys("apple")), marks)).toEqual([]);
  });
  it("HC7 exempts only trial, catches duplicate trial items and retains existing failures", () => {
    const e = trialEvents(sheet("mend"), scoreItems(sheet("mend"), keys("apple")), marks)[0]!;
    const typed: IcLearningEvent = { ...e, channel: "typing" };
    expect(learningRuleProblems([typed, e])).toEqual([]);
    expect(learningRuleProblems([e, typed])).toEqual([]);
    expect(learningRuleProblems([typed, typed])).toContain("apple: a second scored typing event this match");
    expect(learningRuleProblems([e, e])).toContain("apple: duplicate trial item 7:0");
    expect(learningRuleProblems([{ ...e, uid: 8 }, e])).toEqual([]);
    expect(learningRuleProblems([{ ...typed, channel: "voice" }, typed])).not.toEqual([]);
  });
  it("queues local human answers only on realm-close, once, and keeps each seat's answers separate", () => {
    for (const localSeat of [0, 1]) {
      const f = fixture(localSeat);
      expect(f.trial.submit({ ...f.record("apple"), keys: localSeat ? [...keys("bread"), { key: "Enter", atMs: 600 }] : keys("apple") })).toBe(true);
      expect(f.queued).toEqual([]);
      f.trial.onEvents([{ type: "realm-close", tick: 1, uid: 99, ownerSeat: 0, grade: "adept", accBps: 0, speedBps: 0 }]);
      expect(f.queued).toEqual([]);
      const close = { type: "realm-close" as const, tick: 1, uid: 7, ownerSeat: 0, grade: "adept" as const, accBps: 0, speedBps: 0 };
      f.trial.onEvents([close, close]);
      expect(f.queued).toHaveLength(1);
      expect(f.queued[0]).toMatchObject({ seat: localSeat, result: localSeat ? "wrong" : "correct" });
      expect(learningRuleProblems(f.queued, { queued: true })).toEqual([]);
    }
  });
  it("rejects remote, stale and duplicate submissions without replay side effects", () => {
    const f = fixture();
    expect(f.trial.submit(f.record("apple", 1))).toBe(false);
    expect(f.trial.submit({ ...f.record("apple"), uid: 9 })).toBe(false);
    expect(f.runner.replay().trialKeys).toBeUndefined();
    expect(f.trial.submit(f.record("apple"))).toBe(true);
    expect(f.trial.submit(f.record("apple"))).toBe(false);
    expect(f.runner.replay().trialKeys).toHaveLength(1);
  });
  it("bots are always drafts, even without dryRun in session options; queue refuses them", () => {
    const f = fixture(); const s = sheet("question");
    expect(f.trial.submit({ seat: 1, uid: 7, bot: true, sheet: s, answers: scoreItems(s, keys("apple")), elapsedMs: 1000 })).toBe(true);
    f.learning.flush();
    expect(f.queued).toEqual([]); expect(f.learning.queue.blocked).toBe(0);
    expect(f.learning.drafts[0]).toMatchObject({ bot: true, dryRun: true, channel: "trial" });
    const blocked: IcLearningEvent[] = [];
    const q = createLearningQueue(e => blocked.push(e), () => {});
    expect(q.push(f.learning.drafts[0]!)).toBe(false); expect(q.blocked).toBe(1); expect(blocked).toEqual([]);
    expect(f.runner.log).toEqual([]);
    const bot = fixture(0, true);
    expect(bot.trial.submit(bot.record("apple"))).toBe(false);
    const botSession = session(true);
    botSession.learning.trial({ ...f.record("apple"), bot: false }, deck);
    botSession.learning.flush();
    expect(botSession.queued).toEqual([]); expect(botSession.learning.drafts[0]).toMatchObject({ bot: true, dryRun: true });
  });
  it("app timeouts record empty keys and no unanswered events with the common digest", () => {
    const f = fixture();
    expect(f.trial.timeout({ type: "trial-result", seat: 0, uid: 7, accBps: 0, speedBps: 0, questionErrors: 0, slips: 0, timedOut: true, quit: false, keysDigest: "00000000" })).toBe(true);
    expect(f.runner.replay().trialKeys?.[0]?.keys).toEqual([]);
    expect(f.runner.log[0]).toMatchObject({ command: { keysDigest: trialKeysDigest([]), timedOut: true } });
    f.trial.onEvents([{ type: "realm-close", tick: 1, uid: 7, ownerSeat: 0, grade: "backlash", accBps: 0, speedBps: 0 }]);
    expect(f.queued).toEqual([]);
  });
  it("trial-keys survive JSON export, match result digest and cannot mutate runner state", () => {
    const f = fixture(); const r = f.record("apple"); expect(f.trial.submit(r)).toBe(true);
    const replay = JSON.parse(JSON.stringify(f.runner.replay())) as Replay;
    expect(replay.trialKeys?.[0]).toMatchObject({ seat: 0, uid: 7, vocabVersion: 12, textsVersion: 34, keys: r.keys });
    expect(f.runner.log[0]).toMatchObject({ command: { keysDigest: trialKeysDigest(replay.trialKeys![0]!.keys) } });
    (r.keys as TrialKey[]).push({ key: "x", atMs: 9999 });
    expect(f.runner.replay().trialKeys![0]!.keys).toHaveLength(5);
  });
  it("recordTrialKeys leaves log, world/local hashes, tail, officialCheck, rebuild and replayCheck unchanged", () => {
    const runner = createMatchRunner(testHeader());
    for (let i = 0; i < 600; i++) runner.tick();
    const before = { hashes: runner.hashes(), replay: runner.replay(), check: replayCheck(runner), official: officialCheck(runner) };
    runner.recordTrialKeys({ seat: 0, uid: 7, keys: keys("apple"), vocabVersion: 1, textsVersion: null });
    expect(runner.hashes()).toEqual(before.hashes); expect(runner.log).toEqual(before.replay.body); expect(runner.tail).toEqual(before.replay.tail);
    expect(replayCheck(runner)).toEqual(before.check); expect(officialCheck(runner)).toEqual(before.official);
    expect(rebuild(runner.header, runner.replay().body, runner.world.tick, runner.localStepped).hashes()).toEqual(before.hashes);
    const copy = runner.replay(); (copy.trialKeys![0]!.keys as TrialKey[]).push({ key: "x", atMs: 999 });
    expect(runner.replay().trialKeys![0]!.keys).toHaveLength(5);
  });
  it("flushes through the real closing tick only after the other human has a result", () => {
    const f = fixture();
    expect(f.trial.submit(f.record("apple"))).toBe(true);
    f.runner.tick(); f.trial.onEvents(f.runner.drain());
    expect(f.runner.world.talismans?.realm).toBeDefined(); expect(f.queued).toEqual([]);
    const score = scoreTrial(sheet("question"), keys("apple"), 1000);
    expect(f.runner.send({ type: "trial-result", seat: 1, uid: 7, ...score, quit: false })).toBe(true);
    f.runner.tick();
    const events = f.runner.drain();
    expect(events.some(e => e.type === "realm-close")).toBe(true);
    f.trial.onEvents(events);
    expect(f.queued).toHaveLength(1);
    expect(f.queued[0]).toMatchObject({ seat: 0, entityId: "apple", channel: "trial" });
    expect(f.learning.queue.blocked).toBe(0);
  });
  it("the app timeout path uses empty keys for both seats without inventing answers", () => {
    const f = fixture(); const timeout = createRealmTimeout();
    timeout.update(f.runner.world, 0, f.trial.timeout, f.runner.hasTrialResult);
    timeout.update(f.runner.world, 12000, f.trial.timeout, f.runner.hasTrialResult);
    expect(f.runner.replay().trialKeys?.map(r => r.keys)).toEqual([[], []]);
    f.runner.tick(); f.trial.onEvents(f.runner.drain());
    expect(f.queued).toEqual([]); expect(f.learning.drafts).toEqual([]);
  });
  it("uses per-item elapsed key times and excludes unfinished questions on Escape", () => {
    const s: TrialSheet = { ...sheet("question"), items: [...sheet("question").items, { wordId: "bread", prompt: "Type.", answer: "bread" }] };
    expect(scoreItems(s, keys("applebread"))).toEqual([
      { itemIndex: 0, wordId: "apple", correct: true, responseMs: 500 },
      { itemIndex: 1, wordId: "bread", correct: true, responseMs: 500 },
    ]);
    expect(scoreItems(s, [...keys("applebr"), { key: "Escape", atMs: 900 }])).toHaveLength(1);
  });
  it("persists the loaded index versions rather than a hard-coded release number", async () => {
    const sources = await loadTrialSources([1], async url => {
      if (url === "/vocabulary/index.json") return { version: 17, levels: [] };
      if (url === "/typing-texts/index.json") return { version: 29, levels: [] };
      if (url === "/vocabulary/lookup.json") return { entries: {} };
      return { categories: [] };
    });
    const f = fixture();
    const trial = createTrialLearning({ runner: f.runner, learning: f.learning, localSeat: 0, versions: sources.versions });
    trial.submit(f.record("apple"));
    expect(f.runner.replay().trialKeys?.[0]).toMatchObject({ vocabVersion: 17, textsVersion: 29 });
  });

});
