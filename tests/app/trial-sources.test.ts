import { describe, expect, it, vi } from "vitest";
import { loadTrialSources } from "../../src/app/trial-sources";
it("loads fake versioned vocabulary, POS, lookup and /typing-texts/ sources", async () => {
  const data: Record<string, unknown> = {
    "/vocabulary/index.json": { version: 7, levels: [{ level: 1, file: "levels/001.json" }] },
    "/typing-texts/index.json": { version: 9, levels: [{ level: 1, file: "levels/001.json" }] },
    "/vocabulary/levels/001.json": { entries: [{ id: "a", en: "apple", vi: "táo", ipa: "" }] },
    "/typing-texts/levels/001.json": { passages: [{ id: "p", targetWords: ["apple"], text: "I see an apple." }] },
    "/vocabulary/lookup.json": { entries: { apple: 1 } },
    "/vocabulary/parts-of-speech/index.json": { categories: [{ id: "noun", tokens: ["apple"] }] },
  };
  const fetchJson = vi.fn(async (url: string): Promise<unknown> => { if (!(url in data)) throw new Error(url); return data[url]; });
  const r = await loadTrialSources([1, 2], fetchJson);
  expect(r.versions).toEqual({ vocabulary: 7, typingTexts: 9 }); expect(r.passages).toHaveLength(1);
  expect(r.vocab.entries[0]!.vi).toBe("táo"); expect(r.vocab.lookup.apple).toBe(1); expect(r.vocab.partsOfSpeech?.apple).toEqual(["noun"]);
  expect(fetchJson).toHaveBeenCalledWith("/typing-texts/levels/001.json");
});
describe("optional source fallbacks", () => {
  it("keeps vocabulary usable when passages and POS are missing", async () => {
    const r = await loadTrialSources([1], async url => {
      if (url === "/vocabulary/index.json") return { version: 1, levels: [{ level: 1, file: "levels/001.json" }] };
      if (url === "/vocabulary/levels/001.json") return { entries: [{ id: "a", en: "apple", vi: "táo" }] };
      if (url === "/vocabulary/lookup.json") return { entries: { apple: 1 } };
      throw new Error("missing");
    });
    expect(r.passages).toEqual([]); expect(r.versions.typingTexts).toBeNull(); expect(r.vocab.entries).toHaveLength(1);
  });
});
