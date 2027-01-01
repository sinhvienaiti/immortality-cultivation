import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPassages, loadWords, PASSAGE_LEVELS, parsePassages, parseWords } from "../../src/scripture/data/load";
import { breakRows } from "../../src/scripture/ui/line";

const shared = (path: string) => JSON.parse(readFileSync(resolve(__dirname, "../../../../shared", path), "utf8")) as unknown;
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("scripture texts on disk", () => {
  it("every passage of the library can be typed on a plain keyboard", () => {
    for (let level = 1; level <= PASSAGE_LEVELS; level += 1) {
      const passages = parsePassages(shared("typing-texts/levels/" + String(level).padStart(3, "0") + ".json"));
      expect(passages).toHaveLength(15);
      for (const passage of passages) for (const word of passage.words) expect(word).toMatch(/^[\x21-\x7e]+$/);
    }
  });
  it("word levels give plain single words", () => {
    for (const level of ["001", "050", "100"]) {
      const words = parseWords(shared("vocabulary/levels/" + level + ".json"));
      expect(words.length).toBeGreaterThan(50);
      for (const word of words) expect(word).toMatch(/^[a-z]+$/);
    }
  });
  it("falls back to the built-in text, and asks again later", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fetch = vi.fn(async () => { throw new Error("offline"); });
    vi.stubGlobal("fetch", fetch);
    expect(await loadPassages(3)).toMatchObject({ offline: true });
    expect((await loadWords(3)).items.length).toBeGreaterThan(50);
    await loadPassages(3);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe("row breaking", () => {
  const size = (text: string) => text.length * 10;
  it("keeps every word once, in order, inside both limits", () => {
    const words = "the quick brown fox jumps over the lazy dog and runs far away from here".split(" ");
    for (const [chars, width] of [[20, 9999], [62, 150], [5, 9999]] as const) {
      const rows = breakRows(words, chars, width, size);
      expect(rows.flatMap((row) => words.slice(row.first, row.last + 1))).toEqual(words);
      for (const row of rows) {
        const text = words.slice(row.first, row.last + 1).join(" ");
        expect(text.length <= chars && size(text) <= width || row.first === row.last).toBe(true);
      }
    }
    expect(breakRows([], 10, 10, size)).toEqual([]);
  });
});
