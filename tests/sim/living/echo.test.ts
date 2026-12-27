import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ECHO as E } from "../../../src/content/data/echo-forge";
import { createEcho, stepEcho } from "../../../src/sim/living/echo";
import { livingHeader } from "../../../src/sim/living/common";

const start = (voice = true) => createEcho(livingHeader("echo-forge", 6, 35, voice));
it("only draws from a curated listening list with glosses", () => {
  const entries = JSON.parse(readFileSync("../../shared/vocabulary/lookup.json", "utf8")).entries;
  const words = new Set<string>();
  for (const [word, vi] of E.words) {
    expect(Object.hasOwn(entries, word)).toBe(true);
    expect(word).toMatch(/^[a-z]{3,8}$/);
    expect(vi.length).toBeGreaterThan(0);
    words.add(word);
    for (const pace of Object.values(E.pace)) expect(pace.warmup + word.length * pace.beat).toBeLessThan(pace.slot);
  }
  expect(words.size).toBe(E.words.length);
  expect(words.size).toBeGreaterThanOrEqual(E.pace[70].waves * E.size);
  for (const excluded of ["night","knight","flour","flower","sea","see","carrot","carat","write","right","meet","meat"])
    expect(words.has(excluded)).toBe(false);
});

it("pins voice to the replay and keeps silent heat in sync without any callback", () => {
  const a = start(), b = start(false);
  expect(b.word).toBe(start(false).word);
  expect(a.header.rulesHash).not.toEqual(b.header.rulesHash);
  expect(() => createEcho({ ...b.header, activity: a.header.activity })).toThrow();
  expect(a.events).toEqual([{ type: "speak", word: a.word }]);
  expect(b.events).toEqual([{ type: "gloss", vi: E.words.find(p => p[0] === b.word)![1] }]);
  for (let i = 1; i < a.pace.slot; i++) {
    stepEcho(a);
    stepEcho(b);
    expect(b.events.every(e=>e.type==="heat")).toBe(true);
    const n = Math.min(a.word.length, Math.max(0, Math.floor((i - a.pace.warmup) / a.pace.beat)));
    expect(a.shown).toBe(n);
    if (a.events.length) expect(a.events[0]).toEqual({ type: "heat", prefix: a.word.slice(0, n) });
  }
  stepEcho(a);
  expect(a.review[0]?.reason).toBe("timeout");
  expect(a.completed).toBe(0);
  expect(a.gate).toBe(a.pace.gate - 1);
});

it("keeps a typo in review, accepts a correction and awards no bonus on the final reveal tick", () => {
  const s = start();
  stepEcho(s, "x");
  expect(s.typed).toBe("");
  for (const c of s.word.slice(0, -1)) stepEcho(s, c);
  while (s.tick < s.pace.warmup + s.word.length * s.pace.beat - 1) stepEcho(s);
  stepEcho(s, s.word.at(-1));
  expect(s.events.at(-1)).toMatchObject({ type: "temper", early: false, edge: 1 });
  expect(s.review).toHaveLength(1);
  expect(s.decisions).toBe(1);
});

it("forges only after six completions and resolves the real damage immediately", () => {
  for (const early of [true, false]) {
    const s = start();
    for (let i = 0; i < 6; i++) {
      while (s.finished || (!early && s.shown < s.word.length)) stepEcho(s);
      expect(s.blades).toBe(0);
      for (const c of s.word) stepEcho(s, c);
    }
    expect(s.events.map(e => e.type)).toEqual(["temper", "forge", "slash"]);
    expect(s.events[1]).toMatchObject({ edge: early ? 12 : 6 });
    expect(s.blades).toBe(1);
    expect(s.gate === s.pace.gate).toBe(early);
    expect(s.decisions).toBe(early ? 6 : 0);
  }
});

it("accepts rocket immediately after one wrong key", () => {
  const s = start();
  s.word = "rocket";
  let errors = 0;
  for (const c of "roqcket") {
    stepEcho(s,c);
    errors += s.events.filter(e => e.type === "miss").length;
  }
  expect([s.completed,errors]).toEqual([1,1]);
});

it("allows a late finish after full reveal even on the longest prompt", () => {
  for (const wpm of [25,35,70]) {
    const s = createEcho(livingHeader("echo-forge",1,wpm,true));
    s.word = "mountain";
    const start = s.pace.warmup + s.pace.beat*8;
    for (const [i,c] of [...s.word].entries()) {
      const tick = start + 1 + Math.round(720*i/wpm);
      while (s.tick+1 < tick) stepEcho(s);
      stepEcho(s,c);
    }
    expect([s.completed,s.edge,s.early]).toEqual([1,1,0]);
  }
});

it("avoids competing glosses across all vocabulary levels in silent mode", async () => {
  const dir = "../../shared/vocabulary/levels/";
  const byMeaning = new Map<string,Set<string>>();
  for (const name of (await import("node:fs")).readdirSync(dir).filter(f=>f.endsWith(".json"))) {
    for (const { en, vi } of JSON.parse(readFileSync(dir+name,"utf8")).entries) {
      for (const meaning of [vi,...vi.split(/[,;]/)]) {
        const g = meaning.trim().toLowerCase();
        if (!byMeaning.has(g)) byMeaning.set(g,new Set());
        byMeaning.get(g)!.add(en);
      }
    }
  }
  const s = start(false);
  const deck = new Set([s.word,...s.bag.map(i=>E.words[i]![0])]);
  expect(deck.size).toBeGreaterThanOrEqual(40);
  for (const [w,g] of E.words) if (deck.has(w)) {
    expect([...(byMeaning.get(g) ?? [])].filter(u=>u!==w),w).toEqual([]);
  }
});
