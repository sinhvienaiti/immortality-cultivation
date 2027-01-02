import { describe, expect, it } from "vitest";
import { Engine, type EngineConfig, type EngineEvent, type EngineInput } from "../../src/scripture/sim/engine";
import { CHASE, FLEE, GIFT, GOLDEN, GOURD, MAX_EXTRA, SURGE, TRAP } from "../../src/scripture/rules";
import { config as runConfig } from "../../scripts/scripture/measure";
import { typeRun } from "../../scripts/scripture/typist";

const make = (words: string, over: Partial<EngineConfig> = {}) =>
  new Engine({ seed: 1, mode: "words", size: words.split(" ").length, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: words.split(" "), ...over });

/** Types text at 100 ms a key; "<" is Backspace, "#" deletes the word. */
function hands(engine: Engine, start = 0) {
  let t = start;
  const events: EngineEvent[] = [];
  return {
    events,
    get t() { return t; },
    type(text: string, step = 100) {
      for (const c of text) {
        t += step;
        events.push(...engine.input(c === "<" ? { k: "back", t } : c === "#" ? { k: "backWord", t } : { k: "char", c, t }));
      }
    },
    send(input: EngineInput) { t = input.t; events.push(...engine.input(input)); },
  };
}
const summaryOf = (events: readonly EngineEvent[]) => {
  const ends = events.filter((event) => event.type === "end");
  expect(ends).toHaveLength(1);
  return (ends[0] as Extract<EngineEvent, { type: "end" }>).summary;
};

describe("scripture engine: typing", () => {
  it("ends with the last letter and measures the run", () => {
    const engine = make("the cat sat");
    const hand = hands(engine);
    hand.type("the cat sat");
    const run = summaryOf(hand.events);
    // 9 letters + 2 spaces over 1 s (the clock starts at the first key).
    expect(run).toMatchObject({ words: 3, cleanWords: 3, bestChain: 3, accuracy: 100, ms: 1000, missed: [] });
    expect(run.wpm).toBeCloseTo((11 / 5) * 60);
    expect(run.raw).toBeCloseTo(run.wpm);
    expect(run.inkRaw).toBe(9);
    expect(run.ink).toBe(14);
  });

  it("a fixed slip keeps its wrong key, pays the word, adds nothing to the chain", () => {
    const engine = make("the cat sat");
    const hand = hands(engine);
    hand.type("the cx<at sat");
    const run = summaryOf(hand.events);
    expect(run).toMatchObject({ words: 3, cleanWords: 2, bestChain: 2, missed: ["cat"] });
    expect(run.accuracy).toBeCloseTo((11 / 12) * 100);
  });

  it("counts extra, missing and early-space mistakes", () => {
    const engine = make("the cat sat on");
    const hand = hands(engine);
    hand.type("thee c sat on");
    const run = summaryOf(hand.events);
    expect(run.words).toBe(2);
    // Wrong keys: the extra "e" and the early space.
    expect(run.accuracy).toBeCloseTo((11 / 13) * 100);
    expect(run.missed).toEqual(["the", "cat"]);
  });

  it("keeps a limited number of extra letters", () => {
    const engine = make("a b");
    hands(engine).type("a" + "x".repeat(30));
    expect(engine.words[0]!.typed).toHaveLength(1 + MAX_EXTRA);
  });

  it("goes back to a wrong word only, and deletes whole words", () => {
    const engine = make("the cat sat");
    const hand = hands(engine);
    hand.type("the <");
    expect(engine.index).toBe(1);
    hand.type("cot <");
    expect(engine.index).toBe(1);
    expect(engine.words[1]!.typed).toBe("cot");
    hand.type("#cat ");
    expect(engine.words[1]).toMatchObject({ correct: true, slipped: true });
    hand.type("sax");
    hand.type("#");
    expect(engine.words[2]!.typed).toBe("");
    hand.type("# ");
    expect(engine.index).toBe(2);
  });

  it("ignores a space or Backspace before the run and on an empty word", () => {
    const engine = make("the cat");
    const hand = hands(engine);
    hand.type(" <");
    expect(engine.started).toBe(false);
    hand.type("the  ");
    expect(engine.index).toBe(1);
    expect(engine.accuracy).toBe(100);
  });

  it("a wrong last word ends with Space", () => {
    const engine = make("the cat");
    const hand = hands(engine);
    hand.type("the cax");
    expect(engine.ended).toBe(false);
    hand.type(" ");
    expect(summaryOf(hand.events).words).toBe(1);
  });
});

describe("scripture engine: clock", () => {
  it("ends a time run at its exact time and keeps a finished last word", () => {
    const engine = make("the cat sat on", { mode: "time", size: 2 });
    const hand = hands(engine);
    hand.type("the cat");
    hand.send({ k: "char", c: "x", t: 9_000 });
    const run = summaryOf(hand.events);
    expect(run).toMatchObject({ ms: 2000, words: 2, accuracy: 100 });
  });
  it("stands still when away and after five idle seconds", () => {
    const engine = make("the cat sat", { mode: "time", size: 60 });
    const hand = hands(engine);
    hand.type("the");
    expect(engine.activeMs).toBe(200);
    hand.send({ k: "blur", t: 400 });
    hand.send({ k: "tick", t: 50_000 });
    expect(engine.activeMs).toBe(300);
    hand.type(" ");
    expect(engine.activeMs).toBe(300);
    hand.send({ k: "tick", t: 100_000 });
    expect(engine.activeMs).toBe(5300);
    expect(engine.running).toBe(false);
    hand.type("c");
    expect(engine.activeMs).toBe(5300);
  });
});

describe("scripture engine: rewards", () => {
  const long = Array.from({ length: 400 }, () => "word").join(" ");

  it("a wrong word costs one tier; reopening and fixing it gives the tier back", () => {
    const engine = make(long);
    const hand = hands(engine);
    hand.type("word ".repeat(16));
    expect(engine.chain).toBe(16);
    hand.type("wory ");
    expect(engine.chain).toBe(5);
    const paid = engine.ink;
    hand.type("<");
    expect(engine.chain).toBe(16);
    expect(engine.ink).toBe(paid);
    hand.type("<d ");
    expect(engine.chain).toBe(16);
    expect(engine.ink).toBe(paid + 6);
  });

  it("golden words come 8–15 s apart, with three words of notice, and pay five times", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const engine = make(long, { seed, mode: "time", size: 60 });
      let t = 0;
      let current = 0;
      let last = 0;
      let won = 0;
      const gaps: number[] = [];
      while (!engine.ended) for (const c of "word ") {
        t += 100;
        for (const event of engine.input({ k: "char", c, t })) {
          if (event.type === "word") current = event.word + 1;
          if (event.type === "golden" && event.phase === "shown") expect(event.word - current).toBeGreaterThanOrEqual(3);
          if (event.type === "golden" && event.phase === "won") { gaps.push(engine.activeMs - last); last = engine.activeMs; won += 1; }
          if (event.type === "word" && event.golden && !event.surge) {
            expect(event.ink % GOLDEN.x === 0 || event.ink > 20).toBe(true);
          }
        }
      }
      expect(won).toBeGreaterThanOrEqual(3);
      for (const gap of gaps) { expect(gap).toBeGreaterThanOrEqual(GOLDEN.minMs - 500); expect(gap).toBeLessThanOrEqual(GOLDEN.maxMs + 1000); }
    }
  });

  it("a slipped golden word is lost and pays the plain amount", () => {
    const engine = make(long, { mode: "time", size: 60 });
    const hand = hands(engine);
    while (engine.golden === null) hand.type("word ");
    while (engine.index < engine.golden!) hand.type("word ");
    const before = engine.ink;
    hand.type("x<word ");
    expect(engine.ink - before).toBeLessThan(10);
    expect(hand.events.some((event) => event.type === "golden" && event.phase === "lost")).toBe(true);
  });

  it("Surge needs the chain, lasts eight seconds and doubles words", () => {
    const engine = make(long, { mode: "time", size: 60 });
    const hand = hands(engine);
    while (!hand.events.some((event) => event.type === "surge")) hand.type("word ");
    const from = engine.activeMs;
    expect(from).toBeGreaterThanOrEqual(SURGE.minMs);
    expect(engine.chain).toBeGreaterThanOrEqual(SURGE.chain);
    while (engine.surgeEnd !== null) hand.type("word ");
    expect(engine.activeMs - from).toBeLessThan(SURGE.lengthMs + 600);

    const slow = make(long, { mode: "time", size: 60 });
    const sloppy = hands(slow);
    while (!slow.ended) sloppy.type("wxrd word ");
    expect(sloppy.events.some((event) => event.type === "surge")).toBe(false);
  });

  it("mistakes never take ink away", () => {
    const { events } = typeRun(runConfig(3, 60, 40), { wpm: 60, accuracy: 80, seed: 9 });
    let total = 0;
    for (const event of events) if (event.type === "word") { expect(event.total).toBeGreaterThanOrEqual(total); total = event.total; }
  });

  it("holds the reward above 250 WPM but keeps the result", () => {
    const engine = make(Array.from({ length: 50 }, () => "word").join(" "));
    const hand = hands(engine);
    hand.type(Array.from({ length: 50 }, () => "word").join(" "), 30);
    const run = summaryOf(hand.events);
    expect(run.wpm).toBeGreaterThan(250);
    expect(run).toMatchObject({ ink: 0, chest: 0, words: 50 });
  });
});

describe("scripture engine: replay", () => {
  it("same seed and keys give the same run, whatever the frame rate", () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const setup = runConfig(seed, 60, 45);
      const first = typeRun(setup, { wpm: 50, accuracy: 93, seed });
      for (const frame of [7, 16, 250]) {
        const engine = new Engine(setup);
        const events: EngineEvent[] = [];
        let now = 0;
        for (const input of first.inputs) {
          for (; now < input.t; now += frame) events.push(...engine.input({ k: "tick", t: now }));
          events.push(...engine.input(input));
        }
        expect(events).toEqual(first.events);
      }
    }
  });
});

describe("scripture engine: the chase", () => {
  const text = Array.from({ length: 60 }, () => "stone").join(" ");
  const chase = (over: Partial<EngineConfig> = {}) => make(text, { chase: true, ...over });

  it("is off unless the page asks for it", () => {
    const engine = make(text);
    hands(engine).type(text.slice(0, 200));
    expect(engine.foe).toBeNull();
    expect(engine.charge).toBe(0);
  });

  it("marks a word ahead, and a right word fells the foe", () => {
    const engine = chase();
    const hand = hands(engine);
    while (!engine.foe) hand.type("stone ");
    const { word } = engine.foe;
    expect(word - engine.index).toBeGreaterThanOrEqual(1);
    while (engine.index < word) hand.type("stone ");
    expect(engine.foe).not.toBeNull();
    hand.type("stone ");
    expect(hand.events.filter((event) => event.type === "foe").map((event) => event.type === "foe" && event.phase).slice(0, 2)).toEqual(["shown", "won"]);
  });

  it("bites per wrong key, one second each, three at most, and only at its word", () => {
    const engine = chase({ mode: "time", size: 30 });
    const hand = hands(engine);
    while (!engine.foe) hand.type("stone ");
    const end = () => engine.activeMs + engine.leftMs;
    hand.type("x<");
    expect(end()).toBe(30_000);
    while (engine.index < engine.foe!.word) hand.type("stone ");
    for (const left of [29_000, 28_000, 27_000, 27_000]) { hand.type("x<"); expect(end()).toBe(left); }
    // A wrong word leaves the foe standing for the next one.
    hand.type("sxone ");
    expect(engine.foe).not.toBeNull();
    hand.type("stone ");
    expect(engine.foe?.word ?? Infinity).toBeGreaterThan(engine.index - 1);
    expect(hand.events.filter((event) => event.type === "foe" && event.phase === "won")).toHaveLength(1);
  });

  it("fills the gourd once per letter, drinks only when full, and wears off after ten seconds", () => {
    const engine = chase({ usual: 200 });
    const hand = hands(engine);
    hand.type("st");
    const half = engine.charge;
    hand.type("<t");
    expect(engine.charge).toBe(half);
    hand.send({ k: "drink", t: hand.t });
    expect(engine.hasteEnd).toBeNull();
    hand.type("one ");
    while (engine.charge < 1) hand.type("stone ");
    hand.send({ k: "drink", t: hand.t });
    expect(engine.charge).toBe(0);
    const start = engine.activeMs;
    while (engine.hasteEnd !== null) hand.type("stone ");
    expect(engine.activeMs - start).toBeGreaterThanOrEqual(GOURD.lengthMs);
    expect(engine.activeMs - start).toBeLessThan(GOURD.lengthMs + 700);
    expect(hand.events.filter((event) => event.type === "drink")).toHaveLength(2);
  });

  it("replays to the same foes", () => {
    const run = () => { const hand = hands(chase()); hand.type(text); return hand.events.filter((event) => event.type === "foe"); };
    expect(run()).toEqual(run());
  });
});

describe("scripture engine: traps and the road", () => {
  const long = Array.from({ length: 120 }, () => "stone").join(" ");
  const chase = (over: Partial<EngineConfig> = {}) => make(long, { chase: true, usual: 60, ...over });
  const traps = (events: readonly EngineEvent[]) => events.filter((event): event is Extract<EngineEvent, { type: "trap" }> => event.type === "trap");
  /** Types right up to a trap's word, past foes and the other traps. */
  const reach = (engine: Engine, hand: ReturnType<typeof hands>, hidden: boolean) => {
    while (!engine.traps.some((trap) => trap.hidden === hidden)) hand.type("stone ");
    const { word } = engine.traps.find((trap) => trap.hidden === hidden)!;
    while (engine.index < word) hand.type("stone ");
  };

  it("keeps traps apart from foes and from each other, both sorts far between", () => {
    // Slower than his usual, so the bandit is never caught and the page runs out.
    const engine = chase({ usual: 200 });
    const hand = hands(engine);
    for (let i = 0; i < 119; i += 1) {
      hand.type("stone ");
      const words = [...engine.traps.map((trap) => trap.word), ...(engine.foe ? [engine.foe.word] : [])].sort((a, b) => a - b);
      for (let k = 1; k < words.length; k += 1) expect(words[k]! - words[k - 1]!).toBeGreaterThanOrEqual(TRAP.apart);
    }
    for (const hidden of [false, true]) {
      const at = traps(hand.events).filter((event) => event.phase === "passed" && event.hidden === hidden).map((event) => event.word);
      expect(at.length).toBeGreaterThanOrEqual(3);
      for (let k = 1; k < at.length; k += 1) expect(at[k]! - at[k - 1]!).toBeGreaterThanOrEqual(TRAP[hidden ? "hidden" : "seen"].every[0]);
    }
    expect(traps(hand.events).some((event) => event.phase === "sprung")).toBe(false);
  });

  it.each([false, true])("springs once at the first wrong key, hidden: %s", (hidden) => {
    const engine = chase();
    const hand = hands(engine);
    reach(engine, hand, hidden);
    const before = engine.gapM;
    hand.type("sx");
    expect(engine.gapM - before).toBeGreaterThan(TRAP.backM - 2);
    hand.type("<x<x<");
    expect(engine.gapM - before).toBeLessThan(TRAP.backM + 3);
    expect(traps(hand.events).filter((event) => event.phase === "sprung")).toMatchObject([{ hidden }]);
    // No word is taken back: the page goes on where it was.
    expect(engine.words[engine.index]!.typed).toBe("s");
  });

  it("does not spring on a drink", () => {
    const engine = chase();
    const hand = hands(engine);
    while (engine.charge < 1) hand.type("stone ");
    while (!engine.traps.some((trap) => trap.word === engine.index)) hand.type("stone ");
    hand.send({ k: "drink", t: hand.t });
    hand.type("x<stone ");
    expect(traps(hand.events).some((event) => event.phase === "sprung")).toBe(false);
  });

  it("brings the bandit nearer above the usual pace and lets him go below it", () => {
    const fast = chase();
    const start = fast.gapM;
    hands(fast).type(long.slice(0, 120), 130);
    const slow = chase();
    hands(slow).type(long.slice(0, 120), 400);
    expect(fast.gapM).toBeLessThan(start);
    expect(slow.gapM).toBeGreaterThan(start);
  });

  it("wins the page when the bandit is caught, paid as a whole one and a little more", () => {
    const engine = chase();
    const hand = hands(engine);
    hand.type(long, 110);
    const run = summaryOf(hand.events);
    expect(run.outcome).toBe("won");
    expect(run.words).toBeLessThan(120);
    expect(run.outcomeX).toBeGreaterThan(CHASE.winX);
    expect(run.outcomeX).toBeLessThanOrEqual(CHASE.winX * CHASE.fillMax);
    const away = chase();
    const slow = hands(away);
    slow.type(long, 210);
    expect(summaryOf(slow.events)).toMatchObject({ outcome: "away", outcomeX: 1, words: 120 });
  });

  it("starts a short page close to him and a long one further away", () => {
    const at = (size: number) => chase({ mode: "time", size }).gapM;
    expect(at(15)).toBe(CHASE.startM[0]);
    expect(at(60)).toBe(30);
    expect(at(300)).toBe(CHASE.startM[1]);
  });
});

describe("scripture engine: the player is the bandit", () => {
  const long = Array.from({ length: 120 }, () => "stone").join(" ");
  const flee = (wpm: number, over: Partial<EngineConfig> = {}) => make(long, { flee: wpm, usual: 60, ...over });

  it("has no foes, no traps and no gourd; who types faster than the swordsman gets away", () => {
    const engine = flee(60);
    const hand = hands(engine);
    hand.type(long, 170);
    expect(hand.events.some((event) => event.type === "foe" || event.type === "trap" || event.type === "drink")).toBe(false);
    expect(engine.charge).toBe(0);
    expect(engine.gapM).toBeGreaterThan(FLEE.startM);
    expect(summaryOf(hand.events)).toMatchObject({ outcome: "free", outcomeX: FLEE.freeX, words: 120 });
    const easy = flee(20);
    const calm = hands(easy);
    calm.type(long, 200);
    expect(summaryOf(calm.events)).toMatchObject({ outcome: "free", outcomeX: 1 });
  });

  it("is caught when slower, at the same moment however often the page ticks", () => {
    const end = (tick: number) => {
      const engine = flee(80);
      const hand = hands(engine);
      for (const c of long) {
        for (let at = hand.t + tick; at < hand.t + 200 && !engine.ended; at += tick) engine.input({ k: "tick", t: at }).forEach((event) => hand.events.push(event));
        if (engine.ended) break;
        hand.type(c, 200);
      }
      return summaryOf(hand.events);
    };
    const runs = [7, 16, 90].map(end);
    expect(runs[0]).toMatchObject({ outcome: "caught", outcomeX: 1 });
    expect(runs[1]).toEqual(runs[0]);
    expect(runs[2]).toEqual(runs[0]);
  });

  it("is caught when he stops, and waits while the page is out of sight", () => {
    const engine = flee(60);
    const hand = hands(engine);
    hand.type("sto");
    hand.send({ k: "blur", t: hand.t + 10 });
    hand.send({ k: "tick", t: hand.t + 60_000 });
    expect(engine.ended).toBe(false);
    hand.type("n");
    hand.send({ k: "tick", t: hand.t + 30_000 });
    expect(summaryOf(hand.events).outcome).toBe("caught");
  });

  it("trips at every wrong key", () => {
    const engine = flee(10);
    const hand = hands(engine);
    hand.type("sto");
    const before = engine.gapM;
    hand.type("x");
    expect(before - engine.gapM).toBeGreaterThan(FLEE.tripM - 0.01);
    expect(before - engine.gapM).toBeLessThan(FLEE.tripM + 0.2);
  });
});

describe("scripture engine: presents", () => {
  const long = Array.from({ length: 400 }, () => "stone").join(" ");
  type Golden = Extract<EngineEvent, { type: "golden" }>;
  const run = (over: Partial<EngineConfig>) => {
    const engine = make(long, { mode: "time", size: 120, usual: 300, ...over });
    const hand = hands(engine);
    return { engine, hand, golden: () => hand.events.filter((event): event is Golden => event.type === "golden") };
  };

  it("holds something at every golden word of a chase, clear of foes and traps, and nothing on other pages", () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 12; seed += 1) {
      const { engine, hand, golden } = run({ seed, chase: true });
      for (let i = 0; i < 150; i += 1) {
        hand.type("stone ");
        if (engine.golden === null) continue;
        expect(engine.gift).not.toBeNull();
        for (const other of [...engine.traps, ...(engine.foe ? [engine.foe] : [])]) expect(Math.abs(other.word - engine.golden)).toBeGreaterThanOrEqual(TRAP.apart);
      }
      for (const event of golden()) kinds.add(event.gift!);
    }
    expect([...kinds].sort()).toEqual(Object.keys(GIFT.ink).sort());
    const plain = run({});
    for (let i = 0; i < 60; i += 1) plain.hand.type("stone ");
    expect(plain.golden().length).toBeGreaterThan(0);
    expect(plain.golden().every((event) => event.gift === null)).toBe(true);
    const flee = run({ flee: 40 });
    for (let i = 0; i < 60; i += 1) flee.hand.type("stone ");
    expect(flee.golden().every((event) => event.gift === "chest")).toBe(true);
  });

  it("gives what it holds for a clean word and nothing for a slipped one", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) for (const clean of [true, false]) {
      const { engine, hand } = run({ seed, chase: true });
      while (engine.golden === null) hand.type("stone ");
      const { gift } = engine;
      while (engine.index < engine.golden) hand.type("stone ");
      hand.type(clean ? "stone" : "x<stone");
      const before = { left: engine.leftMs, gap: engine.gapM, charge: engine.charge };
      hand.type(" ");
      const gained = engine.leftMs - before.left > 0;
      const closer = before.gap - engine.gapM > GIFT.slipperM - 2;
      const poured = engine.charge - before.charge > 0.1;
      expect([gained, closer, poured]).toEqual([clean && gift === "peach", clean && gift === "slipper", clean && gift === "wine" && before.charge < 1]);
      if (clean) seen.add(gift!);
    }
    expect(seen.size).toBe(5);
  });
});
