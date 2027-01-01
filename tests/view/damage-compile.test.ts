import { expect, it } from "vitest";
import { DamageCompiler, SHOWN_PER_HP } from "../../src/view/damage-compile";
import { DamageNumbers, DamageRow, Kind } from "../../src/view/damage-numbers";
import type { Renderer3D } from "../../src/view/renderer";
import { createWorld } from "../../src/sim/world";
import { damageBeast } from "../../src/sim/combat";
import { stepCardEffects } from "../../src/sim/card-word";
import { spawnBeast } from "../../src/sim/spawn";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { survivalHeader } from "../../scripts/balance/survival-bot";

it("uses compact glyphs without rounding the raw value", () => {
  const r = new DamageRow();
  for (const [n, s] of [
    [9999, "9999"],
    [10000, "10K"],
    [12826, "12.8K"],
    [2377777, "2.4M"],
  ] as const) {
    r.value = n;
    r.label(n, false);
    expect(Array.from(r.codes.slice(0, r.length), (c) => "0123456789.KM"[c]).join("")).toBe(s);
    expect(r.value).toBe(n);
  }
});
it("matches actual HP loss including armour, crit, micro hits, burn and lethal overkill", () => {
  const w = createWorld(
    stage,
    1,
    survivalHeader({
      seed: 1,
      bot: "standard",
      preset: "balanced",
      policy: "stand",
      arena: "open",
      skills: DEFAULT_SKILLS,
      iceRain: "lotus",
      evenHits: 1,
    }),
  );
  w.phase = "wave";
  const a = spawnBeast(w, "phong-lang", "A", { wave: 0 }),
    b = spawnBeast(w, "phong-lang", "A", { wave: 0 });
  a.hp = 12347;
  a.armour = 2;
  b.hp = 3;
  const card = { actionId: 1, letters: 5, bonusPm: 0, areaPm: 1000, critPm: 1400, clean: true, perfect: true, stormUsed: false };
  const by = { seat: 0, source: "slot5", grade: "perfect", skill: "van-kiem", card } as const;
  damageBeast(w, a, 460, "physical", by);
  damageBeast(w, b, 200, "physical", by);
  damageBeast(w, a, 90000, "physical", by);
  const numbers = new DamageNumbers({ addOverlay: () => () => {} } as unknown as Renderer3D);
  const compiler = new DamageCompiler(numbers);
  for (const e of w.events.drain())
    if (e.type === "hit") {
      expect(e.crit).toBe(true);
      compiler.hit(e, w, e.x, 1, e.z);
    }
  const live = numbers.rows.filter((r) => r.live);
  expect(live.find((r) => r.kind === Kind.Total)).toMatchObject({ value: 12350 * SHOWN_PER_HP, count: 2 });
  expect(live.find((r) => r.kind === Kind.Skill && r.target === a.serial)).toMatchObject({
    value: (12347 - a.hp) * SHOWN_PER_HP,
    count: 2,
    killed: true,
  });
  expect(live.find((r) => r.kind === Kind.Skill && r.target === b.serial)?.value).toBe((3 - b.hp) * SHOWN_PER_HP);
  const c = spawnBeast(w, "phong-lang", "A", { wave: 0 });
  c.hp = 1000;
  w.cards!.burns = [{ target: c, seat: 0, word: card, next: w.tick - 60, until: w.tick, amount: 10 }];
  stepCardEffects(w);
  for (const e of w.events.drain())
    if (e.type === "hit") {
      expect(e.dot).toBe(true);
      compiler.hit(e, w, e.x, 1, e.z);
    }
  const burn = numbers.rows.filter((r) => r.live && r.kind === Kind.Burn);
  expect(burn).toHaveLength(2);
  expect(burn.reduce((s, r) => s + r.value, 0)).toBe((1000 - c.hp) * SHOWN_PER_HP);
});

it("separates simultaneous casts and seats, including anonymous hits within the same family", () => {
  const n = new DamageNumbers({ addOverlay: () => () => {} } as unknown as Renderer3D);
  const compiler = new DamageCompiler(n);
  const w = { beasts: { list: [] } } as unknown as import("../../src/content/types").World;
  for (const [seat, id] of [
    [0, 1],
    [1, 1],
    [0, 2],
  ] as const) {
    compiler.event({
      type: "cast",
      state: "resolved",
      skill: "nhat-tuyen-xuyen-van",
      seat,
      slot: 2,
      actionId: id,
      tick: 1,
      origin: { x: 0, z: 0 },
      wordId: "test",
    });
    for (let i = 0; i < 20; i++) {
      compiler.hit(
        {
          type: "hit",
          tick: i,
          beast: { slot: 0, serial: 3 },
          seat,
          amount: 50,
          damageType: "typed",
          source: "slot2",
          grade: "perfect",
          tier: 2,
          hpLeft: 100,
          x: 0,
          z: 0,
          bucket: "typed",
        },
        w,
        0,
        1,
        0,
      );
    }
  }
  const rows = n.rows.filter((r) => r.live);
  expect(rows).toHaveLength(3);
  for (const r of rows) expect(r).toMatchObject({ crit: false, count: 20, value: 1000 * SHOWN_PER_HP });
});

it("keeps the match rules identical to the frozen xu60 input", async () => {
  const { matchRulesHash } = await import("../../src/content/match-rules");
  // Recorded directly from .base-xu60. The test can travel without the clone.
  expect(matchRulesHash(stage)).toBe("6b6e80f0");
  expect(matchRulesHash(stage, { mode: "survival" })).toBe("60619d38");
  expect(matchRulesHash(stage, { mode: "survival", arena: "open", fourSkills: true })).toBe("00d8833b");
  expect(matchRulesHash(stage, { mode: "survival", arena: "open", skillMode: "talisman", fourSkills: true })).toBe("3bd8c046");
});
