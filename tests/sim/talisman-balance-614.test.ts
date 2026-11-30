import { describe, expect, it } from "vitest";
import { THANH_THACH_AI as stage } from "../../src/content/data/stage-m0a";
import { BOSS, PRESETS, TALISMAN_RULES, beastHp } from "../../src/content/rules";
import type { SpeciesId } from "../../src/content/types";
import { maxHpOf } from "../../src/sim/elites";
import { speciesDef, speciesW100 } from "../../src/sim/targeting";
import { createWorld } from "../../src/sim/world";
import { drawTrial, gradeTrial } from "../../src/sim/realm";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { result } from "./realm-fixture";

const species: SpeciesId[] = ["thach-thu", "phong-lang", "nham-vien", "thiet-giap-tru", "thiet-boi-lang-vuong"];
describe("614 talisman balance isolation", () => {
  it.each(["balanced", "challenge"] as const)("scales all tiers and elite/boss HP only with talisman state (%s)", preset => {
    const rule = TALISMAN_RULES as unknown as { beastHpPm: number }, saved = rule.beastHpPm;
    try {
      // A non-neutral factor detects an accidentally ungated implementation even at the 1000 baseline.
      rule.beastHpPm = 1250;
      for (const mode of ["heart", "survival"] as const) for (const skillMode of [undefined, "slots", "talisman"] as const) {
        if (mode === "heart" && skillMode === "talisman") continue;
        const h = testHeader({ mode, skillMode, preset, deck: coldDeck() });
        const w = createWorld(stage, h.seed, h);
        for (const id of species) for (const elite of [null, "thiet-bi"] as const) {
          const tier = speciesDef(id).tier;
          const base = beastHp(speciesW100(id, elite), w.realm, tier === "swarm" || tier === "small" ? 1000 : PRESETS[preset].hpPm);
          const scaled = w.talismans ? Math.round(base * 1250 / 1000) : base;
          const expected = tier === "boss" ? Math.round(scaled * BOSS.seatHpPm[w.seats.length - 1]! / 1000) : scaled;
          expect(maxHpOf(w, id, elite), `${mode}/${skillMode}/${id}/${elite}`).toBe(expected);
          expect(Number.isSafeInteger(maxHpOf(w, id, elite))).toBe(true);
        }
      }
    } finally { rule.beastHpPm = saved; }
  });
  it("draws mortal Return to Truth with one slip; two still fail and one cannot grant Heaven-Sent", () => {
    let found = false;
    for (let seed = 1; seed < 100; seed++) {
      const h = testHeader({ seed, mode: "survival", skillMode: "talisman", deck: coldDeck() });
      const w = createWorld(stage, seed, h), trial = drawTrial(w, "mortal", false);
      if (trial?.kind !== "truth") continue;
      found = true;
      expect(trial.allowedSlips).toBe(1);
      expect(gradeTrial([result(1, 0, { slips: 1, questionErrors: 1 })], trial).grade).not.toBe("backlash");
      expect(gradeTrial([result(1, 0, { slips: 1, questionErrors: 1 })], trial).grade).not.toBe("heaven-sent");
      expect(gradeTrial([result(1, 0, { slips: 2, questionErrors: 2 })], trial).grade).toBe("backlash");
      break;
    }
    expect(found).toBe(true);
  });
});
