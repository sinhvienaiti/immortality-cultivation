/** T2: fixed before implementation on 25/11/2026; never update for talisman changes. */
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { createLocal } from "../../src/local/index";
import { HASH_SKIP, LOCAL_HASH_SKIP, hashLocalHex, hashWorldHex, hashedFloats } from "../../src/sim/hash";
import { damageBeast } from "../../src/sim/combat";
import { allocBeast, createWorld, stepMatch } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";

const expected = {
  heart: { world: "8ec23f68", local: "725f950c" },
  survival: { world: "2336843c", local: "51e2051b" },
};

describe("T2 legacy and integer invariants", () => {
  it.each(["heart", "survival"] as const)("pins pre-T2 %s world/local at tick 600", mode => {
    for (const skillMode of [undefined, "slots"] as const) {
      const header = testHeader({ mode, skillMode, deck: coldDeck(), newWordAllowance: 8 });
      const world = createWorld(stage, header.seed, header);
      const local = createLocal(0, stage, world.gPm, mode);
      for (let tick = 0; tick < 600; tick += 1) {
        stepMatch(world, local, tick === 0 ? [{ type: "arrows", mask: 8 }] : [], tick === 0 ? [{ type: "start" }] : []);
        expect(Object.hasOwn(world, "talismans")).toBe(false);
      }
      expect({ world: hashWorldHex(world), local: hashLocalHex(local) }).toEqual(expected[mode]);
      expect(world.events.drain().some(event => event.type.startsWith("talisman-"))).toBe(false);
    }
  });

  it("hashes talisman state and stays integer-only over 600 real ticks with kills", () => {
    const header = testHeader({ mode: "survival", skillMode: "talisman", deck: coldDeck(), newWordAllowance: 8 });
    const world = createWorld(stage, header.seed, header);
    const local = createLocal(0, stage, world.gPm, "survival");
    expect(world.talismans).toBeDefined();
    const before = hashWorldHex(world);
    world.talismans!.pityHalf += 1;
    expect(hashWorldHex(world)).not.toBe(before);
    let kills = 0;
    for (let tick = 0; tick < 600; tick += 1) {
      if (tick % 60 === 0) {
        const beast = allocBeast(world);
        beast.tier = "general";
        damageBeast(world, beast, 1, "typed", { seat: 0, grade: "perfect", source: "slot1", scaled: true });
        kills += 1;
      }
      stepMatch(world, local, [], tick === 0 ? [{ type: "start" }] : []);
      expect(hashedFloats(world, HASH_SKIP, "world")).toEqual([]);
      expect(hashedFloats(local, LOCAL_HASH_SKIP, "local")).toEqual([]);
      world.events.drain();
    }
    expect(kills).toBe(10);
    expect(world.stats.kills).toBeGreaterThanOrEqual(10);
    expect(world.talismans!.nextUid).toBeGreaterThan(1);
  });
});
