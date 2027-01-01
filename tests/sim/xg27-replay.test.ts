import { expect, it } from "vitest";
import { verify } from "../../scripts/balance/xg27-replay";
import golden from "./fixtures/even-hits.json";
import { survivalHeader } from "../../scripts/balance/survival-bot";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";

it("keeps the legacy lotus hash and omits the field entirely",()=>{
  const options = {seed:1,bot:"standard",preset:"balanced",policy:"stand",arena:"open",skills:DEFAULT_SKILLS,iceRain:"lotus"} as const;
  const legacy = survivalHeader(options);
  expect(legacy).not.toHaveProperty("evenHits");
  expect(legacy.rulesHash).toBe("f095d2d0");
  expect(survivalHeader({...options,evenHits:1}).rulesHash).not.toBe(legacy.rulesHash);
});

for (const row of golden) it("replays the evenHits golden with "+row.seats+" seat(s)",()=>{
  expect(verify(row.seed)).toEqual(row);
});
