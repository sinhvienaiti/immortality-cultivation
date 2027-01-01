import { expect, it } from "vitest";
import { createGarden } from "../../src/app/garden";
import { exportBook, flushBook, importBook, readBook, rememberBook, saveReview, type ReviewWord } from "../../src/app/garden-book";
import { createLearning } from "../../src/app/learning";
import { answerPattern, wordBookModel } from "../../src/app/word-book-model";
import { SAVE } from "../../src/content/rules";
import type { World } from "../../src/content/types";
import { createNewWordLedger } from "../../src/typing/new-word-ledger";

import { now, cold, memory } from "./word-book-model-fixture";

const start = Date.UTC(2026, 11, 21);

it("uses real review dates, filters the list and recommends only due words", () => {
  const book: ReviewWord[] = [
    { ...cold, last: now - 1, seenAt: now - 1, wrote: true, repeated: true, due: now + 1 },
    { ...cold, wordId: "new", text: "new", vi: "mới", seenAt: start },
    { ...cold, wordId: "day", text: "day", vi: "ngày", last: start - 1, seenAt: start - 1, wrote: true, due: now },
    { ...cold, wordId: "rain", text: "rain", vi: "mưa", missed: true, seenAt: now, mistakes: 1 },
    { ...cold, wordId: "snow", text: "snow", vi: "tuyết", missed: true, seenAt: now, last: now, wrote: false,
      pattern: { kind: "neighbor", position: 2 } },
  ];
  const result = wordBookModel(book, now, { shelf: "Growing", initial: "R", search: "MƯ" });
  expect(result.entries.map(w => w.text)).toEqual(["rain"]);
  expect(result.entries[0]).toMatchObject({ lastSeen: now, mistakes: 1, pattern: null });
  expect(result.entries[0]?.advice).toBe("No details yet. Check the spelling.");
  expect(result.week).toEqual({ start, seen: 4, reviewed: 2, written: 1 });
  expect(result.counts).toEqual({ New: 1, Growing: 3, Known: 1 });
  expect(result.reviewNow.map(w => w.text)).toEqual(["rain", "snow", "day"]);
  expect(result.reviewNow[1]?.reason).toBe("You hit a key near letter 3.");
  expect(result.reviewNow.every(w => /^[^.]+\.$/.test(w.reason))).toBe(true);
  expect(wordBookModel(book, now + 1, { search: "OLD" }).entries[0]?.shelf).toBe("Growing");
  expect(wordBookModel([book[0]!], now).reviewNow).toEqual([]);
  expect(wordBookModel([], now).week).toBeNull();
  expect(wordBookModel([book[2]!], now).week).toBeNull();
});

it("requires two successful recalls a full interval apart and reopens on a later mistake", async () => {
  const store = memory(), day = 86_400_000;
  const answer = (last: number) => saveReview([{ ...cold, last, wrote: true, due: last + day }], store);
  expect(answer(now - day)).toBe(true);
  expect(wordBookModel(readBook(store), now - 1).entries[0]?.shelf).toBe("Growing");
  expect(answer(now)).toBe(true);
  expect(await flushBook(store)).toBe(true);
  expect(wordBookModel(readBook(store), now).entries[0]?.shelf).toBe("Known");
  const late = { ...cold, count: 1, errors: 1, seenAt: now + 1, isNew: false, wasDue: false,
    sloppy: false, hintUsed: false, wave: 1 };
  expect(rememberBook([{ ...cold, kind: "mistyped" }], [late], store)).toBe(true);
  expect(await flushBook(store)).toBe(true);
  expect(readBook(store)[0]).toMatchObject({ last: now, missed: true, due: 0 });
});

it("preserves legacy rows and rejects unsafe, unrelated or ambiguous sentences", async () => {
  const store = memory(), target = memory();
  const old = { ...cold, missed: true, last: now, wrote: false, extra: 3 };
  store.writeJson(SAVE.prefix + "garden-book", { v: 1, words: [old] });
  expect(readBook(store)).toEqual([old]);
  const result = wordBookModel(readBook(store), now);
  expect(result.entries[0]).toMatchObject({ lastSeen: now, mistakes: null, pattern: null });
  expect(result.week).toBeNull();
  for (const sentence of ["A cold gun.", "A cold <script>", "Cold and cold.", "This is warm."]) {
    expect(wordBookModel([{ ...old, sentence }], now).entries[0]?.sentence).toBe("The water is cold.");
  }
  const text = exportBook(store);
  expect(importBook(text, target)).toBe(true);
  expect(await flushBook(target)).toBe(true);
  expect(exportBook(target)).toBe(text);
});

it("recognizes a neighbor, a distant substitution and letter order without guessing incomplete data", () => {
  expect(answerPattern("cold", "cild")).toEqual({ kind: "neighbor", position: 1 });
  expect(answerPattern("cold", "cald")).toEqual({ kind: "spelling", position: 1 });
  expect(answerPattern("cold", "clod")).toEqual({ kind: "spelling", position: 1 });
  expect(answerPattern("cold", "col")).toEqual({ kind: "spelling", position: 3 });
  expect(answerPattern("cold", "")).toBeUndefined();
  expect(answerPattern("cold", "xx")).toBeUndefined();
});

it("stores the first garden answer as a pattern, never the typed string or a correction", async () => {
  const store = memory();
  const garden = createGarden({ source: { records: [{ ...cold, level: 1, group: "weak", mastery: 1, recalls: 0 }],
    gloss: new Map([["cold", { vi: "lạnh", ipa: "" }]]), fallback: false, dueCount: 1 },
    store, now: () => now, wpm: 40, recent: [], send: () => {} });
  garden.submit("cold");
  garden.submit("cild");
  garden.submit("cold");
  expect(await flushBook(store)).toBe(true);
  expect(readBook(store)).toMatchObject([{ missed: true, mistakes: 1, seenAt: now, pattern: { position: 1, kind: "neighbor" } }]);
  expect([...store.data.values()].join("")).not.toContain("cild");
});

it("uses only the matching seat and slot for a combat mistake", async () => {
  const store = memory();
  const session = createLearning({ dryRun: false, ledger: createNewWordLedger({ v: 1, entries: [] }),
    now: () => now, gloss: () => ({ vi: "lạnh", ipa: "" }), send: () => {} });
  const wrong = { type: "word-progress", seat: 0, word: 1, typed: 1, result: "wrong", letter: 8, tick: 1 } as const;
  session.onEvents([wrong, { ...wrong, seat: 1, letter: 0 }, { ...wrong, word: 2, letter: 0 },
    { type: "word-complete", tick: 2, seat: 0, word: 1, errors: 1, wordId: "cold", text: "cold",
      grade: "ok", keyTicks: 10, responseMs: 300, activity: "typing-skill", scored: false, hintUsed: false, channel: "typing" }],
    { header: { deck: [] } } as unknown as World);
  expect(rememberBook(session.wordBook(), session.matchWords(), store)).toBe(true);
  expect(await flushBook(store)).toBe(true);
  expect(readBook(store)).toMatchObject([{ mistakes: 1, pattern: { position: 1, kind: "neighbor" } }]);
});

it("renders single-word examples without leaking a second template slot", () => {
  const words = Array.from("abcdefghijklmnopqrstuvwxyz", letter => ({ ...cold, text: letter + "air" }));
  for (const row of wordBookModel(words, now).entries) {
    expect(row.sentence).not.toMatch(/[{}]/);
    expect(row.sentence).toContain(row.text);
  }
});

it("keeps an intervening recall when an earlier slip is reported at match end", async () => {
  const store = memory();
  const session = createLearning({ dryRun: false, ledger: createNewWordLedger({ v: 1, entries: [] }),
    now: () => time, gloss: () => ({ vi: "lạnh", ipa: "" }), send: () => {} });
  let time = now - 2;
  session.learnAhead(cold, false, 100, "cild");
  expect(saveReview([{ ...cold, wrote: true, last: now - 1, due: now + 100 }], store)).toBe(true);
  time = now;
  session.learnAhead(cold, true, 100, "cold");
  expect(rememberBook(session.wordBook(), session.matchWords(), store)).toBe(true);
  expect(await flushBook(store)).toBe(true);
  expect(readBook(store)[0]).toMatchObject({ last: now - 1, missed: false, seenAt: now, mistakes: 1, due: now + 100 });
  expect(wordBookModel(readBook(store), now).reviewNow).toEqual([]);
});

it("does not invent a zero for a card that was only shown", () => {
  const store = memory();
  const shown = { ...cold, count: 0, errors: 0, seenAt: now, isNew: true, wasDue: false,
    sloppy: false, hintUsed: true, wave: 1 };
  expect(rememberBook([{ ...cold, kind: "new" }], [shown], store)).toBe(true);
  expect(wordBookModel(readBook(store), now).entries[0]?.mistakes).toBeNull();
});
