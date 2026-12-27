import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { RUNAWAY as R } from "../../../src/content/data/runaway";
import { livingHeader } from "../../../src/sim/living/common";
import { createRunaway, stepRunaway } from "../../../src/sim/living/runaway";
import { U_PER_M } from "../../../src/sim/fixed";

const start = () => createRunaway(livingHeader("runaway-words", 4, 35));

it("uses the vocabulary bank, all 24 souls, and unique initials on the field", () => {
  const entries = JSON.parse(readFileSync("../../shared/vocabulary/lookup.json", "utf8")).entries;
  const pairs = Object.values(R.packs).flat();
  for (const [word] of pairs) expect(Object.hasOwn(entries, word)).toBe(true);
  expect(new Set(pairs.map(p => p[1]))).toEqual(new Set(Object.keys(R.gaits)));
  expect(Object.keys(R.gaits)).toHaveLength(24);
  const s = start();
  while (s.result === "playing") {
    stepRunaway(s);
    if (s.events.length) expect(new Set(s.runners.map(r => r.word[0])).size).toBe(s.runners.length);
  }
  expect(s.gate).toBe(0);
  expect(s.result).toBe("lost");
});

it("hides, dashes and charges the centre, struggles on lock, preserves prefix until escape", () => {
  const s = start();
  const gate = s.gate;
  const [hide, fast, brave] = s.runners;
  s.runners.length = 3;
  Object.assign(hide!, { word: "hide", soul: "hide", lane: 10, due: 400 });
  Object.assign(fast!, { word: "fast", soul: "fast", lane: 6, due: 400 });
  Object.assign(brave!, { word: "brave", soul: "strong", lane: -10, due: 400 });
  for (let i = 0; i < 50; i++) stepRunaway(s);
  expect(fast!.z).toBeGreaterThan(brave!.z);
  expect(brave!.x).toBeGreaterThan(-10 * U_PER_M);
  s.tick = 86;
  stepRunaway(s, "h");
  expect(hide!.hidden).toBe(true);
  expect(s.lock).toBe(-1);
  stepRunaway(s, "b");
  expect(s.events[0]).toMatchObject({ type: "struggle", word: "brave" });
  stepRunaway(s, "q");
  expect(s.typed).toBe("b");
  brave!.due = s.tick + 1;
  stepRunaway(s);
  expect(s.gate).toBe(gate - 1);
  expect(s.lock).toBe(-1);
  expect(s.typed).toBe("");
});

it("sweeps only nearby runners after three direct captures and never credits them as typed", () => {
  const s = start();
  s.runners.forEach((r,i) => Object.assign(r, { word: ["cat","dog","fox","red"][i], lane: i, soul: "calm",
    group: i === 3 ? "colors" : "animals" }));
  s.runners.push({ ...s.runners[3]!, id: 5, word: "blue", lane: -14 });
  for (const key of "catdogfox") stepRunaway(s, key);
  expect(s.events.at(-1)).toEqual({ type: "burst", group: "animals", id: 3, victims: [4] });
  expect(s.completed).toBe(3);
  expect(s.runners.map(r => r.word)).toEqual(["blue"]);
});

it("erases one letter per Backspace, releases at zero and respects the deadline first", () => {
  const s = start(), runner = s.runners[0]!;
  for (const letter of runner.word.slice(0,2)) stepRunaway(s,letter);
  stepRunaway(s,"Backspace");
  expect(s.typed).toBe(runner.word[0]);
  expect(s.lock).toBe(runner.id);
  stepRunaway(s,"Backspace");
  expect(s.lock).toBe(-1);
  expect(s.typed).toBe("");
  stepRunaway(s,"Backspace");
  expect(s.events).toEqual([]);
  stepRunaway(s,runner.word[0]);
  runner.due = s.tick + 1;
  stepRunaway(s,"Backspace");
  expect(s.lock).toBe(-1);
  expect(s.events.at(-1)?.type).toBe("escape");
});

it("drains only the escaped suffix and renews the exact WPM window", () => {
  for (const wpm of [15,30,53,90]) for (const wait of [0,1]) {
    const s = createRunaway(livingHeader("runaway-words",1,wpm));
    s.runners.length = 3;
    s.runners.forEach((r,i) => Object.assign(r,{word:["cat","apple","tree"][i],soul:"calm",due:i ? 500 : 2}));
    stepRunaway(s,"c");
    stepRunaway(s,"a");
    expect(s.lock).toBe(-1);
    const gap = Math.max(24, Math.floor(1080/wpm));
    for (let n=1;n<gap+wait;n++) stepRunaway(s);
    stepRunaway(s,"t");
    expect(s.typed).toBe(wait ? "t" : "");
    if (!wait) {
      expect(s.events).toEqual([]);
      stepRunaway(s,"t");
      expect(s.typed).toBe("t");
    }
    expect(s.review.map(r=>r.reason)).toEqual(["escape"]);
  }
});

it("renews suffix expiry per ignored key and accepts a different initial immediately", () => {
  for (const next of ["e","s"]) {
    const s = start();
    s.runners.forEach((r,i)=>Object.assign(r,{word:["red","sun","dog","eye"][i],soul:"calm",due:i?500:2}));
    stepRunaway(s,"r");
    for (let i=0;i<24;i++) stepRunaway(s);
    stepRunaway(s,next);
    if (next === "s") expect(s.typed).toBe("s");
    else {
      for (let i=0;i<24;i++) stepRunaway(s);
      stepRunaway(s,"d");
      expect(s.lock).toBe(-1);
      expect(s.events).toEqual([]);
    }
  }
});

it("defers crowded arrivals without charging the next runner for waiting", () => {
  const s = start();
  // Four fresh runners occupy alternate lanes and block all adjacent labels.
  s.nextSpawn = 1;
  stepRunaway(s);
  expect(s.serial).toBe(4);
  expect(s.nextSpawn).toBe(1 + R.retry);
  while (s.serial === 4 && s.result === "playing") stepRunaway(s);
  const next = s.runners.find(r => r.id === 5)!;
  expect(next.born).toBe(s.tick);
  expect(next.due - next.born).toBe(Math.max(R.minLife,Math.round(s.interval * R.gaits[next.soul][0] / 100)));
  expect(next.z).toBe(-R.depth*U_PER_M);
});
