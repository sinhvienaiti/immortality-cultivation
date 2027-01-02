import { describe, expect, it } from "vitest";
import { RngStream } from "../../src/kit/platform/rng";
import type { Glosses } from "../../src/scripture/data/gloss";
import { learningEvents } from "../../src/scripture/learn";
import { IDLE_MS, SPECIAL } from "../../src/scripture/rules";
import { Engine, letterState, type EngineConfig, type EngineEvent } from "../../src/scripture/sim/engine";
import { findSpans } from "../../src/scripture/sim/gloss";
import { clozePage, findPage, orderPage, sentencesOf } from "../../src/scripture/sim/special";
import { bare, dressWords } from "../../src/scripture/sim/texts";
import { freshSave, kindOf, practiceOf, practicesOf, recordRun } from "../../src/scripture/store";
import { kindName } from "../../src/scripture/ui/history";
import { pieces } from "../../src/scripture/ui/reader";

const make = (words: string, over: Partial<EngineConfig> = {}) =>
  new Engine({ seed: 1, mode: "words", size: 1, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: words === "" ? [] : words.split(" "), ...over });
/** "<" Backspace, ">" hint, "!" end. */
function type(engine: Engine, keys: string): EngineEvent[] {
  const events: EngineEvent[] = [];
  let t = 0;
  for (const c of keys) {
    t += 100;
    events.push(...engine.input(c === "<" ? { k: "back", t } : c === ">" ? { k: "hint", t } : c === "!" ? { k: "end", t } : { k: "char", c, t }));
  }
  return events;
}
const endOf = (events: readonly EngineEvent[]) => (events.find((event) => event.type === "end") as Extract<EngineEvent, { type: "end" }> | undefined)?.summary;

describe("scripture: stop at a mistake", () => {
  it("at the letter: a wrong key counts and writes nothing", () => {
    const engine = make("the cat", { stop: "letter" });
    type(engine, "tx");
    expect(engine.words[0]!.typed).toBe("t");
    expect(engine.held).toBe(true);
    type(engine, "h ");
    expect([engine.index, engine.held]).toEqual([0, true]);
    const run = endOf(type(engine, "e cat"))!;
    expect(run).toMatchObject({ words: 2, cleanWords: 1, missed: ["the"], failed: false });
    expect(run.accuracy).toBeCloseTo((7 / 9) * 100);
  });
  it("at the word: a wrong word keeps the caret until it is right", () => {
    const engine = make("the cat", { stop: "word" });
    type(engine, "thx ");
    expect([engine.index, engine.words[0]!.typed, engine.held]).toEqual([0, "thx", true]);
    type(engine, "<e ");
    expect([engine.index, engine.held]).toEqual([1, false]);
    expect(endOf(type(engine, "cat"))).toMatchObject({ words: 2, cleanWords: 1 });
  });
});

describe("scripture: difficulty", () => {
  it("Expert forgives a mended slip, not a wrong word", () => {
    const engine = make("the cat sat", { difficulty: "expert" });
    expect(endOf(type(engine, "tx<he "))).toBeUndefined();
    const run = endOf(type(engine, "cax "))!;
    expect(run).toMatchObject({ failed: true, words: 1 });
    expect(run.inkRaw).toBe(3);
  });
  it("Master ends at the first wrong key", () => {
    expect(endOf(type(make("the cat", { difficulty: "master" }), "the cx"))).toMatchObject({ failed: true, words: 1, missed: ["cat"] });
    expect(endOf(type(make("the cat", { difficulty: "master" }), "th "))).toMatchObject({ failed: true, words: 0 });
    expect(endOf(type(make("the cat", { difficulty: "master" }), "the cat"))).toMatchObject({ failed: false, words: 2 });
  });
  it("a page that ended early is no record and no history", () => {
    const save = freshSave();
    const result = { v: 1 as const, id: "a", endedAt: 1, mode: "words" as const, size: 50, textId: null, wpm: 200, raw: 200, accuracy: 99, consistency: 90, words: 12, cleanWords: 12, bestChain: 12, score: 1000, ink: 50, chest: 0 as const, missed: [] };
    expect(recordRun(save, result, 1, "words:50", false).newBest).toBe(false);
    expect([save.runs.length, save.best, save.ink]).toEqual([0, {}, 50]);
  });
});

describe("scripture: rules the player asks for", () => {
  it("can close a wrong last word at full length, with the usual difficulty rules", () => {
    const run = make("an em", { quickEnd: true });
    expect(endOf(type(run, "ax e"))).toBeUndefined();
    expect(endOf(type(run, "x"))).toMatchObject({ failed: false, words: 0, missed: ["an", "em"] });
    expect(run.words[1]).toMatchObject({ done: true, correct: false });
    expect(endOf(type(make("an", { quickEnd: true, difficulty: "expert" }), "ax"))).toMatchObject({ failed: true, reason: "word" });
    for (const over of [{ quickEnd: false }, { stop: "letter" }, { stop: "word" }, { mode: "time" }, { vietnamese: true }, { mode: "zen" }] as const) {
      expect(endOf(type(make("an", { quickEnd: true, ...over }), "ax"))).toBeUndefined();
    }
  });
  it("checks word speed at a boundary, including the space and allowing the exact floor", () => {
    const run = make("a b c d", { minBurst: 60 });
    const key = (c: string, t: number) => endOf(run.input({ k: "char", c, t }));
    key("a", 0);
    expect(key(" ", 1500)).toBeUndefined();
    key("b", 1700);
    expect(key(" ", 1900)).toBeUndefined();
    expect(key("c", 2300)).toBeUndefined();
    expect(key(" ", 2301)).toMatchObject({ failed: true, reason: "burst", ms: 2301 });
    const last = make("a b", { minBurst: 60 });
    type(last, "a ");
    expect(endOf(last.input({ k: "char", c: "b", t: 401 }))).toMatchObject({ reason: "burst" });
  });
  it.each(["blur", "tick"] as const)("skips only the interrupted word after %s stops the clock", (k) => {
    const run = make("a b c", { minBurst: 60 });
    type(run, "a b");
    run.input({ k, t: k === "blur" ? 600 : IDLE_MS + 300 });
    expect(endOf(run.input({ k: "char", c: " ", t: IDLE_MS + 400 }))).toBeUndefined();
    expect(endOf(run.input({ k: "char", c: "c", t: IDLE_MS + 800 }))).toMatchObject({ reason: "burst" });
  });
  it("clears a slip or early space without erasing its cost, even with Backspace off", () => {
    for (const keys of ["ax", "a "]) {
      const run = make("an", { wipe: true, erase: "off" });
      type(run, keys);
      expect(run.index).toBe(0);
      expect(run.words[0]).toMatchObject({ typed: "", times: [], errors: 1, slipped: true });
      run.input({ k: "char", c: "a", t: 300 });
      expect(endOf(run.input({ k: "char", c: "n", t: 400 }))).toMatchObject({ accuracy: 75, cleanWords: 0, words: 1 });
    }
    const vi = make("an", { wipe: true, vietnamese: true });
    type(vi, "ax");
    expect(vi.words[0]!.typed).toBe("ax");
    const zen = make("", { mode: "zen", wipe: true, minBurst: 200 });
    type(zen, "a b ");
    expect(zen.ended).toBe(false);
    expect(zen.words[1]!.typed).toBe("b");
  });
  it("a space too early is a wrong key and stays on the word", () => {
    const engine = make("the cat", { strict: true });
    type(engine, "th ");
    expect([engine.index, engine.words[0]!.typed, engine.held]).toEqual([0, "th", true]);
    type(engine, "e  ");
    expect([engine.index, engine.words[1]!.typed, engine.held]).toEqual([1, "", true]);
    expect(endOf(type(engine, "cat"))!.accuracy).toBeCloseTo((7 / 9) * 100);
  });
  it("Backspace goes as far as it may", () => {
    const at = (erase: EngineConfig["erase"]) => { const engine = make("the cat sat", { erase }); type(engine, "thx c<<"); return [engine.index, engine.words[engine.index]!.typed]; };
    expect(at("word")).toEqual([0, "thx"]);
    expect(at("here")).toEqual([1, ""]);
    expect(at("off")).toEqual([1, "c"]);
  });
  it("ends below the speed or the accuracy asked for, not in the first seconds", () => {
    const words = Array.from({ length: 60 }, () => "calm").join(" ");
    const slow = (over: Partial<EngineConfig>, keys: string, gap: number) => {
      const engine = make(words, over);
      let t = 0;
      for (const c of keys) { const run = endOf(engine.input({ k: "char", c, t: t += gap })); if (run !== undefined) return run; }
      return null;
    };
    const text = words.slice(0, 120);
    expect(slow({ minWpm: 60 }, text, 300)).toMatchObject({ failed: true, reason: "speed" });
    expect(slow({ minWpm: 60 }, text, 300)!.ms).toBeGreaterThanOrEqual(8_000);
    expect(slow({ minWpm: 30 }, text, 300)).toBeNull();
    expect(slow({ minAccuracy: 95 }, text.replaceAll("calm", "cxlm"), 150)).toMatchObject({ failed: true, reason: "accuracy" });
    expect(slow({ minAccuracy: 95 }, text, 150)).toBeNull();
  });
});

describe("scripture: Zen", () => {
  it("takes any word, pays each new one once, ignores speed", () => {
    const engine = make("", { mode: "zen", usual: 10 });
    const run = endOf(type(engine, "calm water, calm a zz!"))!;
    expect(run).toMatchObject({ mode: "zen", words: 3, size: 3, accuracy: 100, missed: [], chest: 0, bestChain: 0, failed: false });
    expect(run.inkRaw).toBe(4 + 5 + 2);
    expect(run.ink).toBe(11);
  });
  it("mends the word being written and ends only once something is written", () => {
    const engine = make("", { mode: "zen" });
    expect(endOf(type(engine, "!"))).toBeUndefined();
    type(engine, "cax<t ");
    expect(engine.words[0]).toMatchObject({ typed: "cat", target: "cat", correct: true });
    expect(endOf(type(engine, "!"))!.words).toBe(1);
  });
});

describe("scripture: punctuation and numbers", () => {
  const words = Array.from({ length: 200 }, (_, i) => "word" + "abcdefghij"[i % 10]);
  it("writes sentences and keeps every word", () => {
    const page = dressWords(words, { punctuation: true, numbers: false }, new RngStream(3));
    expect(page.map(bare)).toEqual(words);
    expect(page[0]).toMatch(/W/);
    expect(page.at(-1)).toMatch(/[.?!]$/);
    for (const { from, to } of sentencesOf(page)) expect(to - from + 1).toBeLessThanOrEqual(11);
    expect(page.join(" ")).toMatch(/^[\x20-\x7e]+$/);
  });
  it("puts a few numbers in, the same for the same seed", () => {
    const page = dressWords(words, { punctuation: false, numbers: true }, new RngStream(3));
    const numbers = page.filter((word) => /^\d{1,4}$/.test(word)).length;
    expect(numbers).toBeGreaterThan(8);
    expect(numbers).toBeLessThan(50);
    expect(dressWords(words, { punctuation: false, numbers: true }, new RngStream(3))).toEqual(page);
    expect(dressWords(words, { punctuation: false, numbers: false }, new RngStream(3))).toEqual(words);
  });
  it("is a kind of its own", () => {
    expect(kindOf("time", 60, { punctuation: true, numbers: true })).toBe("time:60+p+n");
    expect(kindName("time:60+p+n")).toBe("Time 60, punctuation, numbers");
    expect(kindName("cloze")).toBe("Fill the gaps");
  });
});

describe("scripture: special pages", () => {
  const text = "The old master lived on a quiet hill. Every morning he swept the stone steps. A young student came to him and asked a question. He gave her a brush and some ink. She wrote one good line. Then she wrote another line under it. The rain fell on the roof all night. Her hand was calm and her mind was clear.".split(" ");
  it("hides the lesson's words first, never two in a row, never the first", () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const page = clozePage(text, ["student", "brush", "rain"], new RngStream(seed))!;
      const hidden = [...page.hidden];
      expect(hidden.length).toBeGreaterThan(2);
      expect(hidden.length).toBeLessThanOrEqual(Math.round(page.words.length * SPECIAL.clozeShare));
      for (const i of hidden) expect(!page.hidden.has(i + 1) && i > 0, "seed " + seed).toBe(true);
      for (const word of ["student", "brush", "rain"]) if (page.words.some((w) => bare(w) === word)) expect(hidden.map((i) => bare(page.words[i]!))).toContain(word);
      expect(page.words.at(-1)).toMatch(/\.$/);
    }
    expect(clozePage("It is so.".split(" "), [], new RngStream(1))).toBeNull();
  });
  it("mixes short sentences, first word in the open", () => {
    const page = orderPage(text, new RngStream(5))!;
    expect(page.sentences).toHaveLength(SPECIAL.order.sentences);
    for (const { from, to, tiles } of page.sentences) {
      expect(page.hidden.has(from)).toBe(false);
      const places = Array.from({ length: to - from }, (_, i) => from + 1 + i);
      expect([...tiles].sort((a, b) => a - b)).toEqual(places);
      expect(tiles).not.toEqual(places);
    }
    expect(orderPage(["Too", "short."], new RngStream(5))).toBeNull();
  });
  it("a hint shows one letter and costs the clean word, not accuracy", () => {
    const engine = make("the cat", { stop: "letter" });
    type(engine, "the ");
    type(engine, ">");
    expect(engine.words[1]).toMatchObject({ hint: 1, slipped: true });
    type(engine, "c>>");
    expect(engine.words[1]!.hint).toBe(2);
    expect(endOf(type(engine, "at"))).toMatchObject({ accuracy: 100, words: 2, cleanWords: 1, missed: ["cat"] });
  });
  it("tells the learning core which exercise it was", () => {
    const words = "She wrote one line".split(" ");
    const keys = ["wrote", "line"];
    const glosses: Glosses = { spans: findSpans(words, (key) => keys.includes(key)), entries: new Map(keys.map((en) => [en, { id: en, en, vi: "nghĩa", ipa: "" }])) };
    const run = (special: Parameters<typeof learningEvents>[4]) => {
      const engine = make("She wrote one line", { stop: "letter" });
      type(engine, "She >wrote one line");
      return learningEvents(engine.words, glosses, new Set([1, 3]), new Date(0).toISOString(), special, "L001-P001");
    };
    expect(run({ kind: "cloze", words, hidden: new Set([1]), sentences: [] }).map((e) => [e.activityType, e.entityId, e.result, e.hintUsed])).toEqual([["cloze", "wrote", "wrong", true], ["typing", "line", "correct", true]]);
    const order = run({ kind: "order", words, hidden: new Set([1, 2, 3]), sentences: [{ from: 0, to: 3, tiles: [3, 1, 2] }] });
    expect(order).toHaveLength(1);
    expect(order[0]).toMatchObject({ entityType: "sentence", activityType: "sentence-builder", result: "wrong", hintUsed: true, expectedAnswer: "She wrote one line" });
    expect(order[0]!.entityId).toMatch(/^l001-p001:text-/);
  });
});

it("reading aloud goes in pieces short enough for the kit's voice", () => {
  const words = ("One short line. " + "word ".repeat(100) + "end. Last one.").trim().split(/\s+/);
  const parts = pieces(words);
  expect(parts.join(" ")).toBe(words.join(" "));
  for (const part of parts) expect(part.length).toBeLessThanOrEqual(150);
});

it("letter states", () => {
  const engine = make("cat on");
  type(engine, "cx ");
  expect([0, 1, 2].map((pos) => letterState(engine.words[0]!, pos, false))).toEqual(["ok", "no", "miss"]);
});

describe("scripture: what a mistake costs", () => {
  const acc = (over: Partial<EngineConfig>, keys = "txxhe cat") => endOf(type(make("the cat", { stop: "letter", ...over }), keys))!;
  it("every one, once a letter, or only what is left wrong", () => {
    expect(acc({}).accuracy).toBeCloseTo((7 / 9) * 100);
    expect(acc({ mistakes: "once" }).accuracy).toBeCloseTo((7 / 8) * 100);
    expect(acc({ mistakes: "forgive" }).accuracy).toBe(100);
  });
  it("the ink is settled by every mistake, whatever is shown", () => {
    for (const mistakes of ["all", "once", "forgive"] as const) {
      const run = acc({ mistakes });
      expect(run.strict).toBeCloseTo((7 / 9) * 100);
      expect(run.ink).toBe(acc({}).ink);
      expect(run.missed).toEqual(["the"]);
    }
  });
  it("a word left wrong is never forgiven, and mending it twice forgives once", () => {
    const wrong = endOf(type(make("the cat", { mistakes: "forgive" }), "txe cat"))!;
    expect(wrong.accuracy).toBeCloseTo(wrong.strict);
    expect(wrong.accuracy).toBeLessThan(100);
    const twice = endOf(type(make("the cat", { mistakes: "forgive" }), "tx<hx<e cat"))!;
    expect(twice.accuracy).toBe(100);
    expect(twice.strict).toBeLessThan(85);
  });
  it("Backspace first: the wrong letter is written and nothing goes past it", () => {
    const engine = make("the cat", { stop: "letter", fix: "back" });
    type(engine, "txh ");
    expect([engine.words[0]!.typed, engine.index, engine.held]).toEqual(["tx", 0, true]);
    type(engine, "<h");
    expect([engine.words[0]!.typed, engine.held]).toEqual(["th", false]);
  });
});

describe("scripture: words to find", () => {
  it("every word with letters is hidden; numbers are not", () => {
    const special = findPage("recall", ["calm", "42", "water"]);
    expect([...special.hidden]).toEqual([0, 2]);
    expect(special.sentences).toEqual([]);
  });
  it("each mode has its own practices, and falls back to copying", () => {
    const { options } = freshSave();
    expect(practiceOf({ ...options, mode: "words", practice: "recall" })).toBe("recall");
    expect(practiceOf({ ...options, mode: "passage", practice: "recall" })).toBeNull();
    expect(practiceOf({ ...options, mode: "passage", practice: "order" })).toBe("order");
    expect(practicesOf("zen")).toEqual(["copy"]);
  });
});
