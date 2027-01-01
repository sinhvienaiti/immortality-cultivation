import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { flushBook, importBook, readBook, usable } from "../../src/app/garden-book";
import { wordBookModel } from "../../src/app/word-book-model";
import { cpuMs, reference, idleMs } from "../perf";
import { now, cold, memory } from "./word-book-model-fixture";

it("builds 500 rows within 4 ms and keeps longer books intact", async () => {
  const vocab = new Map<string, string>();
  for (let level = 1; level <= 40 && vocab.size < 3000; level++) {
    const file = "../../shared/vocabulary/levels/" + String(level).padStart(3, "0") + ".json";
    if (!existsSync(file)) break;
    for (const { en, vi } of JSON.parse(readFileSync(file, "utf8")).entries) {
      if (usable({ wordId: en, text: en, vi })) vocab.set(en, vi);
    }
  }
  const count = vocab.size;
  for (let i = 0; vocab.size < 3000; i++) {
    const suffix = [i % 26, Math.floor(i / 26) % 26, Math.floor(i / 676)].map(n => String.fromCharCode(97 + n)).join("");
    vocab.set("word" + suffix, "lạnh");
  }
  const words = [...vocab].slice(0, 3000).map(([text, vi], i) => ({ ...cold, text, vi, wordId: text,
    seenAt: now - i, sentence: 'I wrote "' + text + '" today.', missed: i % 3 === 1 }));
  const book = words.slice(0, 500);
  for (const search of ["", "a"]) {
    const filter = { search };
    for (let i = 0; i < 10; i++) wordBookModel(book, now, filter);
    const unit = reference();
    const times: number[] = [];
    for (let i = 0; i < 100; i++) {
      const t = cpuMs();
      const model = wordBookModel(book, now, filter);
      times.push(cpuMs() - t);
      expect(model.counts.Growing + model.counts.New).toBe(500);
      if (!search) expect(model.entries).toHaveLength(500);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b) / times.length;
    console.log("xg11 500 words, ms", { realWords: Math.min(count, book.length), search, unit, mean, p95: times[94], max: times[99] });
    expect(mean / unit).toBeLessThanOrEqual(4 / idleMs);
    expect(times[94]! / unit).toBeLessThanOrEqual(4 / idleMs);
  }
  const store = memory();
  expect(importBook(JSON.stringify({ v: 1, words }), store)).toBe(true);
  expect(await flushBook(store)).toBe(true);
  expect(wordBookModel(readBook(store), now).entries).toHaveLength(3000);
});
