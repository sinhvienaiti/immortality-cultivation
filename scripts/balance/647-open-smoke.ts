/** Phiếu 647c: đo ba phút tick thật, ghép cùng quái trước/sau 600 tick. */
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { SIM } from "../../src/content/rules";
import { dist } from "../../src/sim/fixed";
import { createNavGrid, findPath } from "../../src/local/nav";
import { median } from "./survival-gates";
import { runSurvival, type SurvivalOptions } from "./survival-bot";

const { optionsFromUrl } = await import("../../src/app/app");
const results = [];
for (const skillMode of [undefined, "talisman"] as const) {
  const url = "?mode=survival&arena=open" + (skillMode ? "&skills=talisman" : "");
  const parsed = optionsFromUrl(url, true);
  assert.equal(parsed.mode, "survival"); assert.equal(parsed.arena, "open");
  const options: SurvivalOptions = { seed: 3, preset: "balanced", bot: "standard", policy: "stand",
    arena: parsed.arena, skillMode, maxTicks: 180 * SIM.tickHz, minTicks: 180 * SIM.tickHz };
  const tracking = new Map<number, { tick: number; distance: number; sampled: boolean }>();
  const pairs: { before: number; after: number }[] = [];
  let navProbes = 0, tick = 0;
  const run = runSurvival(options, (world, local) => {
    tick = world.tick;
    assert.equal(world.arena, "open");
    for (const beast of world.beasts.list) if (beast.alive) {
      const distance = dist(beast.x, beast.z, 0, 0) / SIM.uPerM;
      const prior = tracking.get(beast.serial);
      if (!prior) tracking.set(beast.serial, { tick, distance, sampled: false });
      else if (!prior.sampled && tick - prior.tick >= 600) {
        pairs.push({ before: prior.distance, after: distance }); prior.sampled = true;
      }
    }
    if (tick % 600 === 0) {
      assert.ok(findPath(createNavGrid(world.stage), local, { x: -local.x, z: -local.z }).length > 0);
      navProbes++;
    }
    return false;
  });
  const before = median(pairs.map(p => p.before)), after = median(pairs.map(p => p.after));
  assert.ok(tick >= 180 * SIM.tickHz); assert.equal(run.simulatedTicks, tick);
  assert.ok(pairs.length > 0 && before !== null && after !== null && after < before);
  const heroDamage = run.damage.typed + run.damage.auto;
  assert.ok(heroDamage > 0); assert.equal(navProbes, 18);
  results.push({ url, seed: options.seed, ticks: tick, seconds: tick / SIM.tickHz, outcome: run.outcome,
    pairedBeasts: pairs.length, ageTicks: 600, medianHeartDistanceBeforeM: before, medianHeartDistanceAfterM: after,
    heroDamage, typedDamage: run.damage.typed, autoDamage: run.damage.auto, navProbes, navErrors: 0 });
}
writeFileSync("scripts/balance/647-open-smoke.json", JSON.stringify(results, null, 2) + "\n");
console.log(JSON.stringify(results, null, 2));
