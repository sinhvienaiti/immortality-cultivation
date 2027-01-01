import { describe, expect, it, vi } from "vitest";
import {
  createLearning, createLearningQueue, isRightRecall, learnAheadWords, learningRuleProblems, loadDeckSource, parseLookup, recordsFrom, reviewQuestions,
  typedWordEvent, wordBookEntries, type IcLearningEvent, type MatchWord, type ReviewQuestion,
} from "../../src/app/learning";
import type { DeckWord, SimEvent, World } from "../../src/content/types";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";
import { TRIAL_DECK_WORDS as TRIAL_WORDS } from "../../src/content/data/trial-set";

/** canon §17, D17, D43, §6.4: learning events, dry-run drafts, the queue guard, Thẻ Ôn and Sổ Từ. */

const deck: DeckWord[] = [
  { wordId: "sun", text: "sun", group: "known", mastery: 0, recalls: 0, assumed: true },
  { wordId: "moon", text: "moon", group: "known", mastery: 0, recalls: 0, assumed: true },
  { wordId: "river", text: "river", group: "new", mastery: 0, recalls: 0, assumed: false },
  { wordId: "garden", text: "garden", group: "new", mastery: 0, recalls: 0, assumed: false },
  { wordId: "stone", text: "stone", group: "due", mastery: 50, recalls: 1, assumed: false },
];
const world = { header: { deck } } as unknown as World;
const GLOSS: Record<string, { vi: string; ipa: string }> = {
  sun: { vi: "mặt trời", ipa: "/sʌn/" },
  moon: { vi: "mặt trăng", ipa: "/mun/" },
  river: { vi: "con sông", ipa: "/ˈɹɪvɚ/" },
  garden: { vi: "khu vườn", ipa: "/ˈɡɑɹdən/" },
  stone: { vi: "hòn đá", ipa: "/stoʊn/" },
};
const gloss = (id: string) => GLOSS[id] ?? null;

const complete = (wordId: string, options: Partial<Extract<SimEvent, { type: "word-complete" }>> = {}): SimEvent => ({
  type: "word-complete", tick: 100, seat: 0, word: 0, wordId, text: wordId, grade: "perfect", errors: 0, keyTicks: 30, responseMs: 900,
  activity: "typing-skill", scored: true, hintUsed: false, channel: "typing", ...options,
});

describe("learning events of typed words (canon §17)", () => {
  it("builds one scored event per word with activity, hintUsed, channel; later completions stay local", () => {
    const sent: IcLearningEvent[] = [];
    const session = createLearning({ dryRun: false, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 1_000, send: (event) => sent.push(event), gloss });
    session.onEvents([complete("sun", { hintUsed: true }), complete("sun", { scored: false, errors: 2, grade: "sloppy" }), complete("stone", { activity: "typing-elite", errors: 1, grade: "ok" })], world);
    expect(sent).toHaveLength(0);
    session.onEvents([{ type: "wave-end", tick: 200, wave: 1 }], world);
    expect(sent.map((event) => [event.entityId, event.activityType, event.result, event.hintUsed, event.channel])).toEqual([
      ["sun", "typing-skill", "correct", true, "typing"],
      ["stone", "typing-elite", "wrong", false, "typing"],
    ]);
    expect(sent.every((event) => event.gameId === "immortality-cultivation" && event.dryRun === undefined && event.bot === undefined)).toBe(true);
    expect(learningRuleProblems(sent, { queued: true })).toEqual([]);
    const sun = session.matchWords().find((word) => word.wordId === "sun")!;
    expect(sun).toMatchObject({ count: 2, sloppy: true, hintUsed: true, errors: 2 });
  });

  it("maps a word-complete's activity and hint as the sim reports them (typing-boss, a fizzled Cast's word too)", () => {
    const event = typedWordEvent(complete("river", { activity: "typing-boss", hintUsed: true, responseMs: 1234.6 }) as Extract<SimEvent, { type: "word-complete" }>, "2026-10-25T00:00:00.000Z");
    expect(event).toMatchObject({ activityType: "typing-boss", hintUsed: true, responseMs: 1235, channel: "typing", expectedAnswer: "river", result: "correct" });
  });
});

describe("Học trước and Thẻ Ôn events (canon §17, D17)", () => {
  it("sends exactly one hinted review-card for a picked card through the real queue", () => {
    const sent: IcLearningEvent[] = [];
    const ledger = createNewWordLedger({ v: 1, entries: [] });
    const saved = vi.fn();
    const session = createLearning({ dryRun: false, ledger, now: () => 5_000, send: (event) => sent.push(event), onLedgerChange: saved });
    session.onEvents([{ type: "word-first-seen", tick: 100, seat: 0, wordId: "river", channel: "card" }], world);
    expect(sent).toEqual([]);
    expect(saved).toHaveBeenCalledExactlyOnceWith(ledger);
    session.flush();
    session.flush();
    session.dispose();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ entityId: "river", userAnswer: "river", activityType: "review-card", channel: "card", hintUsed: true, result: "correct" });
    expect(sent[0]?.dryRun).toBeUndefined();
    expect(sent[0]?.bot).toBeUndefined();
    expect(isRightRecall(sent[0]?.activityType, sent[0]?.result, sent[0]?.hintUsed)).toBe(false);
    expect(learningRuleProblems(sent, { queued: true })).toEqual([]);
    expect(session.queue.sent).toBe(1);
    expect(session.queue.blocked).toBe(0);
  });

  it("Học trước is review-card with hintUsed true, never a right recall; it goes through the ledger", () => {
    const sent: IcLearningEvent[] = [];
    const ledger = createNewWordLedger({ v: 1, entries: [] });
    const saved = vi.fn();
    const session = createLearning({ dryRun: false, ledger, now: () => 5_000, send: (event) => sent.push(event), onLedgerChange: saved });
    const event = session.learnAhead({ wordId: "river", text: "river" }, true, 2000, "river");
    expect(event).toMatchObject({ activityType: "review-card", hintUsed: true, result: "correct", userAnswer: "river" });
    expect(isRightRecall(event.activityType, event.result, event.hintUsed)).toBe(false);
    expect(ledger.snapshot().entries).toEqual([{ wordId: "river", firstSeenMs: 5_000, channel: "learn-ahead" }]);
    expect(saved).toHaveBeenCalledTimes(1);
    // The sim's word-first-seen of the same word takes nothing more.
    session.onEvents([{ type: "word-first-seen", tick: 3, seat: 0, wordId: "river", channel: "learn-ahead" }], world);
    expect(saved).toHaveBeenCalledTimes(1);
    session.flush();
    expect(learningRuleProblems(sent, { learnAhead: new Set(["river"]), queued: true })).toEqual([]);
    expect(learningRuleProblems([{ ...event, hintUsed: false }], { learnAhead: new Set(["river"]) })).toEqual(["river: Học trước without hintUsed"]);
  });

  it("takes a new word met in ô 4 on word-first-seen with the app's clock", () => {
    const ledger = createNewWordLedger({ v: 1, entries: [] });
    const session = createLearning({ dryRun: true, ledger, now: () => 77 });
    session.onEvents([{ type: "word-first-seen", tick: 10, seat: 0, wordId: "garden", channel: "slot4" }], world);
    expect(ledger.snapshot().entries).toEqual([{ wordId: "garden", firstSeenMs: 77, channel: "slot4" }]);
  });

  it("Thẻ Ôn answers are listening, review-card or meaning-recall, with no hint: right ones are recalls", () => {
    const session = createLearning({ dryRun: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 0, gloss });
    const base = { wordId: "stone", text: "stone", vi: "hòn đá", ipa: "", choices: [], answer: 0 };
    const kinds = (["listening", "meaning-type", "meaning-pick"] as const).map((kind) => session.review({ ...base, kind }, true, 800, "stone"));
    expect(kinds.map((event) => event.activityType)).toEqual(["listening", "review-card", "meaning-recall"]);
    expect(kinds.every((event) => event.hintUsed === false && isRightRecall(event.activityType, event.result, event.hintUsed))).toBe(true);
  });
});

describe("dry run and the queue (canon §17.2, D43)", () => {
  it("a dry-run session builds drafts by the same rules and never sends", () => {
    const send = vi.fn();
    const session = createLearning({ dryRun: true, bot: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 0, send });
    session.onEvents([{ type: "phase", tick: 0, phase: "warning", wave: 2, endsAtTick: 300 }, complete("sun"), { type: "wave-end", tick: 9, wave: 2 }], world);
    session.learnAhead({ wordId: "river", text: "river" }, true, 1, "river");
    session.flush();
    session.dispose();
    expect(send).not.toHaveBeenCalled();
    expect(session.drafts).toHaveLength(2);
    expect(session.drafts.every((event) => event.dryRun === true && event.bot === true)).toBe(true);
    expect(session.drafts[0]).toMatchObject({ entityId: "sun", wave: 2 });
    expect(session.queue.blocked).toBe(0);
  });

  it("the queue refuses and logs any bot or dry-run event", () => {
    const sent: IcLearningEvent[] = [];
    const log = vi.fn();
    const queue = createLearningQueue((event) => sent.push(event), log);
    const human = typedWordEvent(complete("sun") as Extract<SimEvent, { type: "word-complete" }>, "2026-10-25T00:00:00.000Z");
    expect(queue.push(human)).toBe(true);
    expect(queue.push({ ...human, dryRun: true })).toBe(false);
    expect(queue.push({ ...human, bot: true })).toBe(false);
    expect(sent).toEqual([human]);
    expect(queue.blocked).toBe(2);
    expect(log).toHaveBeenCalledTimes(2);
    expect(learningRuleProblems([{ ...human, bot: true }], { queued: true })).toEqual(["sun: a bot event in the queue"]);
  });

  it("a bot session that forgets dry run still never reaches the portal", () => {
    const send = vi.fn();
    const log = vi.fn();
    const session = createLearning({ dryRun: false, bot: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 0, send, log });
    session.onEvents([complete("sun"), { type: "victory", tick: 5, stars: 3 }], world);
    expect(send).not.toHaveBeenCalled();
    // T6 / D43: even a misconfigured bot remains a draft before the queue boundary.
    expect(session.drafts).toHaveLength(1);
    expect(session.drafts[0]).toMatchObject({ entityId: "sun", bot: true, dryRun: true });
    expect(session.queue.blocked).toBe(0);
    expect(session.queue.sent).toBe(0);
    expect(log).not.toHaveBeenCalled();
  });

  it("flags a second scored typing event of one word and unknown activity types (HC7 checker)", () => {
    const one = typedWordEvent(complete("sun") as Extract<SimEvent, { type: "word-complete" }>, "2026-10-25T00:00:00.000Z");
    expect(learningRuleProblems([one, one])).toEqual(["sun: a second scored typing event this match"]);
    expect(learningRuleProblems([{ ...one, activityType: "typing" }])).toEqual(["sun: unknown activityType typing"]);
  });
});

describe("Thẻ Ôn questions and Sổ Từ (canon §17)", () => {
  const word = (wordId: string, options: Partial<MatchWord> = {}): MatchWord => ({ wordId, text: wordId, isNew: false, wasDue: false, wave: 2, count: 1, sloppy: false, hintUsed: false, errors: 0, ...options });

  it("asks ≤ 3 words of the wave: Ẩu, then typed with the meaning shown, then new; kinds rotate", () => {
    const words = [word("sun"), word("river", { isNew: true }), word("moon", { hintUsed: true }), word("stone", { sloppy: true }), word("garden", { wave: 1, sloppy: true })];
    const questions = reviewQuestions(words, 2, gloss, 0, deck.map((item) => item.wordId));
    expect(questions.map((question) => question.wordId)).toEqual(["stone", "moon", "river"]);
    expect(questions.map((question) => question.kind)).toEqual(["listening", "meaning-type", "meaning-pick"]);
    const pick = questions[2]!;
    expect(pick.choices).toHaveLength(3);
    expect(pick.choices[pick.answer]).toBe("con sông");
    expect(new Set(pick.choices).size).toBe(3);
    expect(reviewQuestions(words, 2, gloss, 1).map((question) => question.kind)).toEqual(["meaning-type", "meaning-pick", "listening"]);
  });

  it("asks a word with no meaning only by ear, and continues the rotation across breaks", () => {
    const session = createLearning({ dryRun: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 0, gloss });
    session.onEvents([{ type: "wave-start", tick: 0, wave: 1, waves: 6, gates: ["A"] }, complete("sun", { grade: "sloppy", errors: 2 }), complete("moon", { hintUsed: true })], world);
    expect(session.reviewQuestions(1).map((question) => question.kind)).toEqual(["listening", "meaning-type"]);
    session.onEvents([{ type: "wave-start", tick: 0, wave: 2, waves: 6, gates: ["A"] }, complete("stone", { grade: "sloppy", errors: 3 })], world);
    expect(session.reviewQuestions(2).map((question) => question.kind)).toEqual(["meaning-pick"]);
    expect(reviewQuestions([word("zzz", { sloppy: true })], 2, gloss, 1).map((question) => question.kind)).toEqual(["listening"]);
  });

  it("spreads 3,000 seeded picks across positions and turns without triples across breaks", () => {
    function run(seed: number, redraw = false) {
      const session = createLearning({ dryRun: true, ledger: createNewWordLedger({ v: 1, entries: [] }), now: () => 0, gloss });
      const match = { header: { deck, seed } } as unknown as World;
      const picks: { turn: number; index: number; q: ReviewQuestion }[] = [];
      let turn = 0;
      // Four breaks (3, 2, 2, 2 questions) put picks at indices 2, 0 and 1.
      for (let wave = 1; wave <= 40; wave++) {
        const words = deck.slice(0, wave % 4 === 1 ? 3 : 2);
        session.onEvents([{ type: "wave-start", tick: wave, wave, waves: 40, gates: ["A"] },
          ...words.map(w => complete(w.wordId, { hintUsed: true, scored: false }))], match);
        const list = session.reviewQuestions(wave);
        list.forEach((q, index) => {
          if (q.kind !== "meaning-pick") return;
          session.reviewShown(q);
          if (redraw) session.reviewShown(q);
          picks.push({ turn, index, q });
        });
        turn += list.length;
      }
      return picks;
    }
    const counts = [0, 0, 0];
    const byIndex = counts.map(() => [0, 0, 0]);
    const orders = new Set<string>();
    let covariance = 0, turns = 0, answers = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const picks = run(seed);
      expect(picks).toHaveLength(30);
      expect(run(seed, true)).toEqual(picks);
      for (const [i, { turn, index, q }] of picks.entries()) {
        const a = q.answer;
        if (picks[i - 1]?.q.answer === a) expect(picks[i - 2]?.q.answer).not.toBe(a);
        expect(q.choices[a]).toBe(q.vi);
        if (q.wordId === "sun") orders.add(q.choices.filter(v => v !== q.vi).join("|"));
        counts[a]!++;
        byIndex[index]![a]!++;
        covariance += (turn - 44.5) * (a - 1);
        turns += (turn - 44.5) ** 2;
        answers += (a - 1) ** 2;
      }
    }
    expect(orders.size).toBe(2);
    for (const row of [counts, ...byIndex]) {
      const total = row.reduce((sum, n) => sum + n);
      for (const n of row) {
        expect(n / total).toBeGreaterThanOrEqual(0.30);
        expect(n / total).toBeLessThanOrEqual(0.37);
      }
    }
    expect(Math.abs(covariance / Math.sqrt(turns * answers))).toBeLessThan(0.05);
  });

  it("falls back to typing when two distinct wrong meanings are unavailable", () => {
    const [q] = reviewQuestions([word("sun", { sloppy: true })], 2, gloss, 2, ["moon", "moon", "zzz"]);
    expect(q).toMatchObject({ kind: "meaning-type", choices: [] });
  });

  it("Sổ Từ lists new, mistyped, then due words, each once", () => {
    const entries = wordBookEntries([word("river", { isNew: true, errors: 1 }), word("sun", { errors: 1 }), word("stone", { wasDue: true }), word("moon")], gloss);
    expect(entries.map((entry) => [entry.wordId, entry.kind])).toEqual([["river", "new"], ["sun", "mistyped"], ["stone", "due"]]);
    expect(entries[0]).toMatchObject({ vi: "con sông", ipa: "/ˈɹɪvɚ/" });
  });

  it("Học trước offers the deck's new words in deck order with their gloss", () => {
    expect(learnAheadWords(deck, gloss)).toEqual([
      { wordId: "river", text: "river", vi: "con sông", ipa: "/ˈɹɪvɚ/" },
      { wordId: "garden", text: "garden", vi: "khu vườn", ipa: "/ˈɡɑɹdən/" },
    ]);
  });
});

describe("the match's word source (canon §17.1, §25)", () => {
  const entries = [
    { id: "1", en: "Sun", vi: "mặt trời", ipa: "/sʌn/", level: 1 },
    { id: "2", en: "sun", vi: "dup", ipa: "", level: 1 },
    { id: "3", en: "ice cream", vi: "kem", ipa: "", level: 1 },
    { id: "4", en: "river", vi: "con sông", ipa: "", level: 2 },
    { id: "5", en: "sex", vi: "x", ipa: "", level: 2 },
    { id: "6", en: "gun", vi: "súng", ipa: "", level: 2 },
  ];

  it("reads lookup answers in each shape: mastery, due by date, right recalls only without a hint", () => {
    const now = Date.parse("2026-10-25T00:00:00Z");
    const records = parseLookup(
      {
        items: [
          { entityId: "River", mastery: 55, nextReviewAt: "2026-10-24T00:00:00Z", recentAnswers: [{ activityType: "listening", result: "correct" }, { activityType: "review-card", result: "correct", hintUsed: true }] },
          { wordKey: "sun", mastery: 120 },
        ],
      },
      now,
    );
    expect(records.get("river")).toEqual({ mastery: 55, due: true, recalls: 1 });
    expect(records.get("sun")).toEqual({ mastery: 100, due: false, recalls: 0 });
    expect(parseLookup({ records: { moon: { mastery: 80 } } }, now).get("moon")).toEqual({ mastery: 80, due: false, recalls: 0 });
  });

  it("turns vocabulary into deck records: a–z words, first spelling, blocked words out, groups by record", () => {
    const core = new Map([["river", { mastery: 50, due: false, recalls: 1 }]]);
    const adult = recordsFrom(entries, core);
    expect(adult.records.map((record) => [record.wordId, record.group, record.level])).toEqual([["sun", "new", 1], ["river", "learning", 2], ["gun", "new", 2]]);
    expect(adult.gloss.get("sun")).toEqual({ vi: "mặt trời", ipa: "/sʌn/" });
    expect(recordsFrom(entries, core, true).records.map((record) => record.wordId)).toEqual(["sun", "river"]);
  });

  it("is a cold start without a portal, and falls back to the labelled set without vocabulary", async () => {
    const cold = await loadDeckSource(2, { loadEntries: async () => entries, lookup: async () => Promise.reject(new Error("no-portal")), nowMs: 0 });
    expect(cold.fallback).toBe(false);
    expect(cold.records.every((record) => record.group === "new")).toBe(true);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fallback = await loadDeckSource(1, { loadEntries: async () => Promise.reject(new Error("404")), nowMs: 0 });
    warn.mockRestore();
    expect(fallback.fallback).toBe(true);
    expect(fallback.records).toHaveLength(TRIAL_WORDS.length);
    expect(fallback.records.filter((record) => record.level === 1)).toHaveLength(48);
    expect(fallback.gloss.get("good")?.vi).toBe("tốt; hay");
  });
});


describe("Always meaning reaches the simulation and learning events", () => {
  it("marks every active word and reports a shown meaning as hintUsed", async () => {
    const { makeWorld, key } = await import("../typing/world-fixture");
    const { stepWords, typeKey } = await import("../../src/sim/words");
    const { applyCommand } = await import("../../src/sim/world");
    const { banQuyetView } = await import("../../src/ui/ban-quyet");
    const fx = makeWorld({ phase: "wave" });
    stepWords(fx.world);
    applyCommand(fx.world, { type: "learn-meaning", seat: 0, enabled: true });
    const active = fx.world.words.live.filter(e => e.kitSlot >= 0);
    expect(active.length).toBeGreaterThan(0);
    expect(active.every(e => e.hint)).toBe(true);
    const view = banQuyetView(fx.world, 0, () => ({ vi: "nghĩa tiếng Việt", ipa: "" }), true);
    expect(view.slots.filter(c => c.state === "ready").every(c => c.note === "nghĩa tiếng Việt")).toBe(true);
    const entry = active[0]!;
    for (const letter of entry.text) typeKey(fx.world, key(fx.world, letter));
    const event = fx.of("word-complete")[0]!;
    expect(event).toBeDefined();
    expect(typedWordEvent(event, "2026-12-08T00:00:00Z").hintUsed).toBe(true);
  });

  it("applies Always before dealing and restores preset hints when switched Off", async () => {
    const { makeWorld } = await import("../typing/world-fixture");
    const { stepWords } = await import("../../src/sim/words");
    const { applyCommand } = await import("../../src/sim/world");
    const baseline = makeWorld({ phase: "wave" }).world;
    const enabled = makeWorld({ phase: "wave" }).world;
    applyCommand(enabled, { type: "learn-meaning", seat: 0, enabled: true });
    stepWords(baseline);
    stepWords(enabled);
    expect(enabled.words.live.filter(e => e.kitSlot >= 0).every(e => e.hint)).toBe(true);
    applyCommand(enabled, { type: "learn-meaning", seat: 0, enabled: false });
    expect(enabled.words.live).toEqual(baseline.words.live);
  });
});


it("replays Learning changes through the match runner", async () => {
  const { createMatchRunner, replayCheck } = await import("../../src/app/match");
  const { THANH_THACH_AI } = await import("../../src/content/data/stage-m0a");
  const { makeWorld } = await import("../typing/world-fixture");
  const header = { ...makeWorld().world.header, stageId: THANH_THACH_AI.id };
  const runner = createMatchRunner(header, THANH_THACH_AI);
  runner.send({ type: "learn-meaning", seat: 0, enabled: true });
  runner.send({ type: "start" });
  for (let k = 0; k < 10; k++) runner.tick();
  expect(runner.world.words.live.filter(e => e.kitSlot >= 0).every(e => e.hint)).toBe(true);
  runner.send({ type: "learn-meaning", seat: 0, enabled: false });
  runner.tick();
  expect(replayCheck(runner).same).toBe(true);
});
