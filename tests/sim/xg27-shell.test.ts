import { expect, it } from "vitest";
import { sample, skills } from "./xg27-cases";
import { createWorld } from "../../src/sim/world";
import { hashWorld } from "../../src/sim/hash";
import { stepFoes } from "../../src/sim/foes";
import { spawnBeast } from "../../src/sim/spawn";
import { damageBeast } from "../../src/sim/combat";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";

it("tracks both foe shells through a regrant and a hit outside the cast", () => {
  const w = createWorld(THANH_THACH_AI, 7, testHeader({
    seed: 7, mode: "survival", arena: "open", foes: 2, evenHits: 1, deck: coldDeck(),
  }));
  const b = spawnBeast(w, "thiet-giap-tru", "A", { wave: 3 });
  const tell = b.foeTells![0]!;
  w.tick = tell.due;
  stepFoes(w);
  const full = b.foeShield!;
  expect(full).toBeGreaterThan(12);
  expect(b.legacyShield).toBe(full);
  const by = { scaled: true, grade: null, source: "slot4", seat: 0 } as const;
  const legacy = { limit: 10, dealt: 0 };
  expect(damageBeast(w, b, 10, "typed", { ...by, skill: "lac-kiem-tran", limit: 1, legacy })).toBe(0);
  expect(legacy.dealt).toBe(0);
  expect(b.legacyShield).toBe(full - 10);
  expect(b.foeShield).toBe(full - 1);
  const hash = hashWorld(w);
  b.legacyShield = full;
  expect(hashWorld(w)).not.toBe(hash);
  b.legacyShield = full - 10;
  damageBeast(w, b, 2, "typed", by);
  expect(b.legacyShield).toBe(full - 12);
  expect(b.foeShield).toBe(full - 3);
  tell.resolved = false;
  stepFoes(w);
  expect([b.foeShield, b.legacyShield]).toEqual([full, full]);
});

it("charges Swordfall callbacks against the original shell and pool", () => {
  const entry = skills.find(s => s.id === "lac-kiem-tran")!;
  for (const shield of [12, 54, 100, 200]) {
    const procs = (even: boolean) => sample(entry, 50, even, "shatter-armor", -10, "good", shield)
      .events.filter(e => e.type === "card-proc" && e.kind === "shatter-armor");
    const old = procs(false);
    expect(old.length).toBeGreaterThan(0);
    expect(procs(true)).toEqual(old);
  }
});

it("applies the authored posture strike through a fully absorbing shell", () => {
  for (const id of ["nhat-tuyen-xuyen-van", "thien-ha-kiem-vu", "ngu-kiem-giang", "van-kiem"]) {
    const entry = skills.find(s => s.id === id)!;
    const run = (even: boolean) => {
      const result = sample(entry, "boss", even, undefined, -10, "good", 100000);
      expect(result.hits, id).toHaveLength(0);
      return result.events.filter(e => e.type === "posture");
    };
    const old = run(false);
    expect(old.length, id).toBeGreaterThan(0);
    expect(run(true), id).toEqual(old);
  }
});
