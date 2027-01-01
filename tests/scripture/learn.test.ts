import { afterEach, describe, expect, it, vi } from "vitest";
import { RngStream } from "../../src/kit/platform/rng";
import type { Glosses } from "../../src/scripture/data/gloss";
import { learningEvents, Learning, QUEUE_KEY } from "../../src/scripture/learn";
import { REVIEW } from "../../src/scripture/rules";
import { Engine } from "../../src/scripture/sim/engine";
import { baseForms, findSpans } from "../../src/scripture/sim/gloss";
import { dueWords, noteOutcomes, outcomes, reviewPage, reviewShare, type ReviewDeck } from "../../src/scripture/sim/review";
import { textIdOf } from "../../src/scripture/sim/texts";
import { freshSave, kindOf, noteWords, upgrade } from "../../src/scripture/store";
// The portal's own parser, from the parent repo.
import { parseLearningMessage } from "../../../../shared/learning/message-contract.mjs";

const DAY = 86_400_000;
const typed = (words: string, keys: string): Engine => {
  const engine = new Engine({ seed: 1, mode: "words", size: 1, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: words.split(" ") });
  let t = 0;
  for (const c of keys) engine.input(c === "<" ? { k: "back", t: (t += 100) } : { k: "char", c, t: (t += 100) });
  return engine;
};
const glossesOf = (words: string, keys: readonly string[]): Glosses => ({
  spans: findSpans(words.split(" "), (key) => keys.includes(key)),
  entries: new Map(keys.map((en) => [en, { id: en, en, vi: "nghĩa", ipa: "" }])),
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("scripture meanings", () => {
  it("finds words, phrases before words, and regular forms", () => {
    const keys = ["ice", "ice cream", "help", "carry", "make", "stop", "she"];
    const spans = findSpans('She helped, carried "ice cream" and ice, cream; stopped making.'.split(" "), (key) => keys.includes(key));
    expect(spans.map((span) => span && span.key + (span.exact ? "" : "~"))).toEqual(["she", "help~", "carry~", "ice cream", "ice cream", null, "ice", null, "stop~", "make~"]);
    expect(spans[3]).toBe(spans[4]);
    expect(spans[3]).toMatchObject({ from: 3, to: 4 });
  });
  it("does not cut words that only look like a form", () => {
    for (const word of ["this", "his", "glass", "bus", "red", "sing"]) expect(baseForms(word), word).toEqual([]);
  });
});

describe("scripture review", () => {
  it("counts a word as clean only when every try was", () => {
    expect([...outcomes(typed("Good day, good day end", "Good dax<y, goox day ").words)]).toEqual([["good", false], ["day", false]]);
  });
  it("brings slipped words back at once and lets clean ones wait longer and longer", () => {
    let deck: ReviewDeck = noteOutcomes({}, new Map([["brush", false], ["ink", true]]), 1000);
    expect(dueWords(deck, 1000)).toEqual(["brush"]);
    let now = 1000;
    for (const days of REVIEW.days) {
      deck = noteOutcomes(deck, new Map([["brush", true]]), now);
      // Clean again before its day changes nothing.
      expect(noteOutcomes(deck, new Map([["brush", true]]), now)).toEqual(deck);
      expect(dueWords(deck, now + days * DAY - 1)).toEqual([]);
      now += days * DAY;
      expect(dueWords(deck, now)).toEqual(["brush"]);
    }
    expect(noteOutcomes(deck, new Map([["brush", true]]), now)).toEqual({});
    expect(noteOutcomes(deck, new Map([["brush", false]]), now).brush).toEqual({ step: 0, due: now, wrong: 2 });
  });
  it("keeps the most slipped words when the list is full", () => {
    const many = new Map(Array.from({ length: REVIEW.keep + 20 }, (_, i) => ["w" + "abcdefghij"[i % 10] + "abcdefghij"[Math.floor(i / 10) % 10] + "abcdefghij"[Math.floor(i / 100)], false] as const));
    const first = noteOutcomes({}, new Map([["often", false]]), 1);
    const deck = noteOutcomes(noteOutcomes(first, new Map([["often", false]]), 2), many, 3);
    expect(Object.keys(deck)).toHaveLength(REVIEW.keep);
    expect(dueWords(deck, 3)[0]).toBe("often");
  });
  it("writes each due word twice and fills a short page with fresh words", () => {
    const pool = ["ink", "tea", "hill", "rain", "snow", "path"];
    const page = reviewPage(["brush", "ink"], pool, new RngStream(4));
    expect(page).toHaveLength(REVIEW.minWords);
    for (const word of ["brush", "ink"]) expect(page.filter((w) => w === word)).toHaveLength(2);
    expect(reviewShare(2)).toBe(0.2);
    expect(reviewShare(0)).toBe(0);
    expect(reviewShare(99)).toBe(1);
    expect(reviewPage(Array.from({ length: 40 }, (_, i) => "w" + i), pool, new RngStream(4))).toHaveLength(2 * REVIEW.words);
    expect(reviewPage(["brush"], pool, new RngStream(9))).toEqual(reviewPage(["brush"], pool, new RngStream(9)));
  });
  it("is kept in the save, with the player's own text", () => {
    const save = freshSave();
    noteWords(save, new Map([["brush", false]]), 5);
    save.text = "my own text";
    save.options.mode = "custom";
    expect(upgrade(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(upgrade({ v: 1, options: { mode: "custom" } })!.options.mode).toBe("time");
    expect(upgrade({ v: 1, options: { mode: "review", meaning: "x", volume: 3 }, review: { "<b>": {}, ink: { step: -1 } } })).toMatchObject({ options: { mode: "review", meaning: "always", volume: 75 }, review: { ink: { step: 0, due: 0, wrong: 1 } } });
    expect([kindOf("review", 20), kindOf("custom", 9), kindOf("time", 60)]).toEqual(["review", "custom", "time:60"]);
    expect(textIdOf(["a", "b"])).toBe(textIdOf(["a", "b"]));
    expect(textIdOf(["a", "b"])).not.toBe(textIdOf(["a", "c"]));
  });
});

describe("scripture learning events", () => {
  const text = "ice cream helped ink ink tea";
  const events = () => learningEvents(typed(text, "ice cream helped inj<k ink te").words, glossesOf(text, ["ice cream", "help", "ink", "tea"]), new Set([1]), "2027-01-01T00:00:00.000Z");

  it("sends each finished dictionary word once, its first try, with the hint told", () => {
    expect(events().map((e) => [e.entityId, e.result, e.hintUsed])).toEqual([["ice cream", "correct", true], ["ink", "wrong", false]]);
    expect(events()[0]!.responseMs).toBe(800);
  });
  it("is accepted by the portal's own parser", () => {
    for (const event of events()) expect(parseLearningMessage({ type: "typing-game:learning:v1:attempt", requestId: "r-1", event })).toMatchObject({ event: { gameId: "immortality-cultivation" } });
  });
  it("queues in its own slot when alone, with one write for the whole page", () => {
    const data = new Map<string, string>();
    const setItem = vi.fn((key: string, value: string) => { data.set(key, value); });
    vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem, removeItem: (key: string) => data.delete(key), key: () => null, length: 0 });
    const learning = new Learning();
    learning.send(events());
    learning.send(events());
    expect(JSON.parse(data.get(QUEUE_KEY)!)).toHaveLength(4);
    expect(setItem.mock.calls.filter(([key]) => key === QUEUE_KEY)).toHaveLength(2);
    learning.dispose();
  });
  it("inside the portal: sends at once and asks which words are due", async () => {
    const posted: { type: string; requestId: string; query?: unknown }[] = [];
    let hear: (event: unknown) => void = () => undefined;
    const parent = { postMessage: (message: { type: string; requestId: string }) => { posted.push(message); } };
    vi.stubGlobal("window", { parent, addEventListener: (_: string, f: typeof hear) => { hear = f; }, removeEventListener: () => undefined, setTimeout, clearTimeout });
    const learning = new Learning();
    learning.send(events());
    expect(posted.map((message) => message.type)).toEqual(Array(2).fill("typing-game:learning:v1:attempt"));
    const due = learning.due();
    const ask = posted.at(-1)!;
    expect(() => parseLearningMessage(ask)).not.toThrow();
    hear({ source: parent, origin: "https://typing-game.local", data: { type: "typing-game:learning:v1:query-result", requestId: ask.requestId, result: { items: [{ entityId: "brush" }, { entityId: "ice cream" }, { entityId: 4 }, null] } } });
    expect(await due).toEqual(["brush"]);
    learning.dispose();
  });
});
