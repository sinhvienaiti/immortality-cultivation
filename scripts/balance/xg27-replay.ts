import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { matchRulesHash } from "../../src/content/match-rules";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { rebuildSurvival, runSurvival, type SurvivalOptions } from "./survival-bot";

export const fixture = new URL("../../tests/sim/fixtures/even-hits.json",import.meta.url);
export function verify(seed:number) {
  const options:SurvivalOptions = {
    seed, seats:seed%10===0 ? 2 : 1, bot:"standard", preset:"balanced", policy:seed%2?"stand":"mobile",
    recordLog:true, arena:"open", skills:DEFAULT_SKILLS, iceRain:"lotus", evenHits:1,
  };
  const run = runSurvival(options);
  assert.equal(run.header.evenHits,1);
  assert.equal(matchRulesHash(THANH_THACH_AI,{...run.header,fourSkills:true}),run.header.rulesHash);
  assert.deepEqual(rebuildSurvival(JSON.parse(JSON.stringify(run))),run.checkpoints.at(-1));
  return { seed, seats:run.header.seats.length, rulesHash:run.header.rulesHash, outcome:run.outcome, checkpoints:run.checkpoints };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const rows = [verify(1),verify(10)];
  if (process.argv.includes("--write")) writeFileSync(fixture,JSON.stringify(rows,null,2)+"\n",{flag:"wx"});
  assert.deepEqual(rows,JSON.parse(readFileSync(fixture,"utf8")));
  for (let i=2;i<=50;i++) if (i!==10) verify(i);
  console.log("Khớp 50/50 trận, gồm 5 trận hai ghế.");
}
