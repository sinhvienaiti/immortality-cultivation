import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import recorded from "../../src/audio/pronunciation.json";
import { catalogue } from "../../src/audio/word-bank";
import { COLLECTIONS } from "../../src/app/reward-catalog";
import { OPPOSITES } from "../../src/content/data/bluestone";
import { DRAGON_LINES } from "../../src/content/data/dragon-lines";
import { ECHO_WORDS } from "../../src/content/data/echo-forge";
import { WORD_GARDEN } from "../../src/content/data/garden";
import { GOLDEN_SENTENCES } from "../../src/content/data/golden-sentences";
import { EVENT_RULES } from "../../src/content/data/run-events";
import { PACKS } from "../../src/content/data/runaway";
import { SHOP_V2 } from "../../src/content/data/shop-ranks";
import { TRIAL_DECK_WORDS, TRIAL_LESSONS, TRIAL_TOPIC_WORDS } from "../../src/content/data/trial-set";
import { TRIAL_TEMPLATES } from "../../src/content/data/trial-templates";
import { normalizeLearningEntityId } from "../../src/kit/learning/events";
import { isDeckText } from "../../src/typing/fallback";

const words = Object.keys(recorded);
it("has three existing takes for every word, each no longer than the slower one", () => {
  expect(new Set(words.map(w => w.replace(/[^a-z]/g, "-"))).size).toBe(words.length);
  for (const word of words) {
    const takes = [catalogue[word]![1]!, catalogue[word]![1.1]!, catalogue[word]![1.2]!];
    for (const take of takes) {
      const bytes = readFileSync("public" + take.file);
      expect(bytes.subarray(0, 4).toString(), take.file).toBe("OggS");
      expect(bytes.subarray(0, 64).includes("OpusHead"), take.file).toBe(true);
      expect(take.durationMs, take.file).toBeGreaterThan(0);
    }
    expect(takes[0]!.durationMs).toBeGreaterThan(200);
    expect(takes[0]!.durationMs).toBeLessThan(1100);
    expect(takes[0]!.durationMs).toBeGreaterThan(takes[1]!.durationMs);
    expect(takes[1]!.durationMs).toBeGreaterThan(takes[2]!.durationMs);
  }
});

it("covers deck words, cards, study, garden, golden sentences and built-in word lists", () => {
  // The match, review cards, path recall and garden share the starting deck.
  const need = new Set<string>();
  const add = (text: string) => need.add(text.trim().toLowerCase());
  for (const n of ["001", "002"]) {
    const { entries } = JSON.parse(readFileSync(`../../shared/vocabulary/levels/${n}.json`, "utf8"));
    for (const entry of entries) {
      const text = normalizeLearningEntityId(entry.en);
      if (isDeckText(text)) add(text);
    }
  }
  for (const word of TRIAL_DECK_WORDS) add(word.en);
  for (const lesson of TRIAL_LESSONS) for (const word of lesson.words) add(word.text);
  for (const word of TRIAL_TOPIC_WORDS) add(word.text);
  for (const text of WORD_GARDEN.sample) add(text);
  for (const sentence of GOLDEN_SENTENCES) for (const text of sentence.words) add(text.replace(/[.,?!]+$/, ""));

  for (const [text] of ECHO_WORDS) add(text);
  for (const [text] of Object.values(PACKS).flat()) add(text);
  add(SHOP_V2.word);
  for (const text of EVENT_RULES.treasure) add(text);
  for (const text of Object.values(EVENT_RULES.groups).flat()) add(text);
  for (const text of OPPOSITES) add(text);
  for (const set of COLLECTIONS) for (const text of set.words) add(text);
  const addTokens = (line: string) => {
    for (const text of line.toLowerCase().match(/[a-z]+(?:'[a-z]+)*/g) ?? []) add(text);
  };
  for (const [line] of DRAGON_LINES.flat()) addTokens(line);
  for (const row of TRIAL_TEMPLATES) addTokens(row.text.replace(/\{w2?\}/g, ""));

  expect([...need].filter(text => !Object.hasOwn(recorded, text)).sort()).toEqual([]);
});

it("keeps the Zoey source manifest in sync with the catalogue", () => {
  const sources = JSON.parse(readFileSync("public/assets/immortality-cultivation/audio/words/SOURCES.json", "utf8"));
  expect(Object.keys(sources).sort()).toEqual([...words].sort());
  for (const word of words) {
    const slug = word.replace(/[^a-z]/g, "-");
    expect(sources[word], word).toMatch(new RegExp(`^.+/${slug}-[0-9]+[.]wav$`));
  }
});
