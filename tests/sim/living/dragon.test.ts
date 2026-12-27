import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { DRAGON as D } from "../../../src/content/data/dragon-lines";
import { livingHeader } from "../../../src/sim/living/common";
import { createDragon, dragonPoint, stepDragon, availableScales } from "../../../src/sim/living/dragon";

it("covers 60 distinct lines, exactly the out-of-bank glue and three lengths", () => {
  const entries = JSON.parse(readFileSync("../../shared/vocabulary/lookup.json", "utf8")).entries;
  const glue = new Set<string>();
  expect(new Set(D.lines.flat().map(l => l[0])).size).toBe(60);
  D.lines.forEach((pool, i) => {
    expect(pool.length).toBe(20);
    for (const [en, vi] of pool) {
      const words = en.toLowerCase().match(/[a-z]+/g)!;
      expect([[4], [6], [9, 10]][i]).toContain(words.length);
      expect(vi.length).toBeGreaterThan(5);
      for (const word of words) if (!Object.hasOwn(entries, word)) glue.add(word);
    }
  });
  expect(glue).toEqual(new Set(D.glue));
});

const header = livingHeader("word-dragon", 1, 25);
it("previews meaning, breaks initial ties in sentence order, heals after 360 ticks", () => {
  const s = createDragon(header);
  s.lines[0] = ["We watch the wolf.", "Chúng tôi quan sát con sói."];
  for (let i = 1; i < D.preview; i++) stepDragon(s, "w");
  expect(s.scales).toHaveLength(0);
  stepDragon(s);
  expect(availableScales(s)).toEqual([0, 2]);
  for (const c of "the") stepDragon(s, c);
  expect(s.events[0]).toMatchObject({ type: "drop", ordered: false, hp: 3 });
  const due = s.tick + 360;
  stepDragon(s, "W");
  expect(s.lock).toBe(0);
  stepDragon(s, "x");
  expect(s.typed).toBe("w");
  for (const c of "ewatch") stepDragon(s, c);
  while (s.tick < due - 1) stepDragon(s);
  expect(s.hp).toBe(1);
  stepDragon(s);
  expect(s.events[0]).toMatchObject({ type: "regrow", hp: 2 });
  for (const c of "thewolf") stepDragon(s, c);
  expect(s.events.map(e => e.type)).toEqual(["drop", "sever", "meaning"]);
  expect(s.review.map(m => m.reason)).toEqual(["order", "typing"]);
});

it("flies in an integer loop, ends on the closing line, rejects changed rules and loses idle", () => {
  const s = createDragon(header);
  expect(s.lines.at(-1)).toEqual(D.lines[2].at(-1));
  const lengths = s.lines.map(([en]) => en.split(" ").length);
  expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  expect(dragonPoint(0)).toEqual(dragonPoint(D.segment * D.loop.length));
  expect(dragonPoint(0)).not.toEqual(dragonPoint(1));
  expect(() => createDragon({ ...header, rulesHash: "bad" })).toThrow();
  for (let i = 0; i < D.limit; i++) stepDragon(s);
  expect(s.result).toBe("lost");
});

it("uses the other identical scale while the first is growing back", () => {
  const s = createDragon(header);
  s.lines[0] = ["Find the key by the river.", "Tìm chìa khóa bên sông."];
  while (!s.scales.length) stepDragon(s);
  for (const c of "thefindthe") stepDragon(s,c);
  expect(s.next).toBe(2);
  expect(s.events[0]).toMatchObject({type:"drop", ordered:true});
  expect(s.scales[4]!.backAt).toBeGreaterThan(s.tick);
  for (const c of "keyby") stepDragon(s,c);
  while (s.scales[4]!.backAt) stepDragon(s);
  for (const c of "theriver") stepDragon(s,c);
  expect(s.line).toBe(1);
  expect(s.hp).toBe(0);
});

it("accepts a visible duplicate in all eleven affected sentences", () => {
  let checked = 0;
  for (const line of D.lines.flat()) {
    const s = createDragon(header);
    s.lines[0] = line;
    while (!s.scales.length) stepDragon(s);
    const i = s.scales.findIndex((scale,j) => s.scales.slice(j+1).some(other => other.word === scale.word));
    if (i < 0) continue;
    checked++;
    const first = s.scales[i]!;
    s.next = i;
    s.hp = s.scales.length - i - 1;
    first.backAt = s.tick + D.regrow;
    for (const c of first.word) stepDragon(s,c);
    expect(s.next, line[0]).toBe(i+1);
    expect(s.review).toEqual([]);
    while (first.backAt) stepDragon(s);
    for (const scale of s.scales.slice(i+1)) for (const c of scale.word) stepDragon(s,c);
    expect(s.line).toBe(1);
    expect(s.hp).toBe(0);
  }
  expect(checked).toBe(11);
});
