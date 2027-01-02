import { expect, it } from "vitest";
import { FOE, GOURD } from "../../src/scripture/rules";
import { Engine, type EngineConfig, type EngineEvent } from "../../src/scripture/sim/engine";

const run = (over: Partial<EngineConfig>) => new Engine({
  seed: 1, mode: "words", size: 100, words: Array<string>(100).fill("calm"), textId: null,
  usual: null, more: 1, repeat: 1, bonus: 1, ...over,
});
const end = (events: EngineEvent[]) => events.find(event => event.type === "end")?.summary;
const key = (engine: Engine, c: string, t: number) => engine.input({ k: "char", c, t });

it("drinks on the exact last drop, even without any foe or trap bonus", () => {
  const engine = run({ chase: true, mode: "custom", words: ["a".repeat(GOURD.keys + 1)] });
  for (let t = 0; t < GOURD.keys; t++) key(engine, "a", t);
  expect(engine.input({ k: "drink", t: GOURD.keys })).toEqual([{ type: "drink", phase: "start" }]);
});

it("ends on the bite that takes the last fraction of a second", () => {
  const engine = run({ chase: true, mode: "time", size: 5, usual: 60, strict: true });
  let t = 0;
  for (const c of "calm ".repeat(FOE.first)) key(engine, c, t++ * 200);
  expect(end(key(engine, " ", 4500))?.ms).toBe(4500);
  expect(engine.leftMs).toBe(0);
  expect(engine.input({ k: "tick", t: 5000 })).toEqual([]);
});

it("checks the speed floor at the first failing millisecond even across the bell", () => {
  const replay = (ticks: boolean) => {
    const engine = run({ mode: "time", size: 10, minWpm: 15, flee: 10 });
    let t = 0;
    for (const c of "calm calm ") key(engine, c, t++ * 700);
    if (ticks) engine.input({ k: "tick", t: 8000 });
    return end(engine.input({ k: "tick", t: ticks ? 8150 : 11000 }));
  };
  expect(replay(false)?.reason).toBe("speed");
  expect(replay(false)?.outcome).toBe(null);
  expect(replay(false)?.ms).toBe(8001);
  expect(replay(true)).toEqual(replay(false));
});

it("a wrong final space cannot escape below the accuracy floor", () => {
  const engine = run({ words: ["calm", "calm", "calm"], minAccuracy: 100, flee: 10 });
  let t = 0;
  for (const c of "calm calm c") key(engine, c, t++ * 800);
  const result = end(key(engine, " ", t * 800));
  expect([result?.reason, result?.outcome, result?.outcomeX]).toEqual(["accuracy", null, 1]);
});

it("keeps the same first chase with or without animation frames", () => {
  const replay = (ticks: boolean) => {
    const engine = run({ chase: true });
    let t = 0;
    for (const c of "calm ".repeat(100)) {
      if (ticks) for (let i = t - 110; i < t; i += 10) engine.input({ k: "tick", t: i });
      const result = end(key(engine, c, t));
      if (result) return result.ms;
      t += 120;
    }
    throw new Error("unfinished chase");
  };
  expect(replay(true)).toBe(replay(false));
});

it("a Master input method stops at the first wrong letter in a rewrite", () => {
  const engine = run({ vietnamese: true, difficulty: "master", words: ["bạn"] });
  const events = engine.input({ k: "text", s: "xạn", t: 0 });
  expect(events.filter(e => e.type === "key").length).toBe(1);
  expect(end(events)?.reason).toBe("key");
});

it("does not move again after a fatal trip in a Vietnamese rewrite", () => {
  const engine = run({ vietnamese: true, flee: 10, words: ["abcdefghijk"] });
  const result = end(engine.input({ k: "text", s: "xxxxxxxxxxk", t: 0 }));
  expect([result?.outcome, engine.gapM]).toEqual(["caught", 0]);
});
