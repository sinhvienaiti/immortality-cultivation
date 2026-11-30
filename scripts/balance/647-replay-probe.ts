/** Phiếu 647c: chẩn đoán fixture replay vừa hết bị chặn bởi nav. */
import { writeFileSync } from "node:fs";
import { runSurvival } from "./survival-bot";

const results = [];
for (const seed of [10, 1, 3, 5]) {
  let general = false, boss = false, formation = false;
  const run = runSurvival({ seed, preset: "balanced", bot: "fast", policy: "stand", arena: "open", skillMode: "talisman" }, world => {
    general ||= world.beasts.list.some(b => b.general);
    boss ||= world.beasts.list.some(b => b.boss);
    formation ||= world.skills.zones.length > 0;
    return false;
  });
  const result = { seed, general, boss, formation, outcome: run.outcome, endTick: run.endTick,
    slotUnlocks: run.slotUnlocks, typedBySlot: run.damage.typedBySlot };
  results.push(result); console.log(JSON.stringify(result));
  if (formation) break;
}
writeFileSync("scripts/balance/647-replay-probe.json", JSON.stringify(results, null, 2) + "\n");
