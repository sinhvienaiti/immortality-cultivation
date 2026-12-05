// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { BEASTS, GENERALS } from "../../src/content/data/beasts";
import { BOSSES } from "../../src/content/data/boss";
import { OPEN_ARENA_TUNING, SURVIVAL } from "../../src/content/rules";
import { maxHpOf } from "../../src/sim/elites";
import { createWorld, stepMatch } from "../../src/sim/world";
import { createLocal } from "../../src/local/index";
import { hashWorldHex, hashLocalHex } from "../../src/sim/hash";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { coldDeck } from "../typing/world-fixture";
import { testHeader } from "../local/fakes";

describe("641 open talisman HP isolation", () => {
  it("applies xa53 open survival HP before the talisman-only scaling", () => {
    for (const preset of ["balanced", "challenge"] as const) {
      for (const skillMode of [undefined, "slots", "talisman"] as const) {
        const world = createWorld(stage, 1, testHeader({ mode: "survival", preset, skillMode, deck: coldDeck() }));
        for (const species of [...Object.values(BEASTS), ...Object.values(GENERALS), ...Object.values(BOSSES)]) for (const elite of [null, "thiet-bi"] as const) {
          const old = maxHpOf(world, species.id, elite);
          expect(maxHpOf({ ...world, arena: "fan" }, species.id, elite)).toBe(old);
          const survivalHp = Math.round(old * SURVIVAL.balance.beastHpPm / 1000);
          expect(maxHpOf({ ...world, arena: "open" }, species.id, elite)).toBe(skillMode === "talisman" ? Math.round(survivalHp * OPEN_ARENA_TUNING.beastHpPm / 1000) : survivalHp);
        }
      }
    }
  });

  it("pins the xa90 talisman header and tick-600 world", () => {
    const header = survivalHeader({ seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman" });
    expect(header.rulesHash).toBe("700c8139");
    const world = createWorld(stage, header.seed, header), local = createLocal(0, stage, world.gPm, "survival");
    for (let tick = 0; tick < 600; tick++) stepMatch(world, local, [], tick === 0 ? [{ type: "start" }] : []);
    expect([hashWorldHex(world), hashLocalHex(local)]).toEqual(["a12c195c", "05039150"]);
  });

  it("hashes tuning exclusively into open talisman headers", () => {
    const variants = [
      {}, { mode: "heart" }, { mode: "survival" },
      { mode: "survival", arena: "open" },
      { mode: "survival", arena: "open", skillMode: "slots" },
      { mode: "survival", arena: "fan", skillMode: "talisman" },
      { mode: "survival", skillMode: "talisman" },
      { mode: "survival", arena: "open", skillMode: "talisman" },
    ] as const;
    const before = variants.map(v => matchRulesHash(stage, v));
    const tuning = OPEN_ARENA_TUNING as { beastHpPm: number };
    const original = tuning.beastHpPm;
    try {
      tuning.beastHpPm += 100;
      const after = variants.map(v => matchRulesHash(stage, v));
      expect(after.slice(0, -1)).toEqual(before.slice(0, -1));
      expect(after.at(-1)).not.toBe(before.at(-1));
    } finally { tuning.beastHpPm = original; }
  });
});
