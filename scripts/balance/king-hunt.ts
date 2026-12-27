/** xd02 §9.2: independent fights even if the first fight is lost. One JSON row per pair. */
import assert from "node:assert/strict";
import { runSurvival } from "./survival-bot";
import { huntSession, KING_HUNT } from "../../src/content/data/hunt";
import { BORROWED_V1 } from "../../src/content/data/short-modes";

const first = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 20);
let wins = 0;
for (let i = first; i < first + count; i++) {
  const pair = ([0, 1] as const).map(leg => {
    const { seed, activity } = huntSession("measure-" + i, i, leg, 1);
    const plan = KING_HUNT.legs[leg];
    let boss = "", maxHp = 0;
    const r = runSurvival({ seed, activity, bot: "standard", preset: "balanced", policy: "stand",
      arena: "open", skills: BORROWED_V1, iceRain: "lotus", cardPolicy: "greedy-damage" }, w => {
      if (!boss && w.waves.bossStarted) {
        const b = w.beasts.list.find(b => b.alive && b.boss);
        if (b) { boss = b.species; maxHp = b.hpMax; }
      }
      return false;
    });
    assert.equal(r.header.seats[0]?.profile.e, 35);
    assert.equal(r.header.newWordAllowance, 0);
    assert.equal(r.header.spawn, plan.spawn);
    assert.equal(r.header.stageId, plan.stageId);
    assert.notEqual(r.outcome, "timeout");
    if (boss || r.outcome === "victory") assert.equal(boss, plan.boss);
    return { seed, boss, maxHp, out: r.outcome, ticks: r.endTick, hp: r.hp, final: r.checkpoints.at(-1) };
  });
  if (pair.every(r => r.out === "victory")) wins++;
  console.log(JSON.stringify(pair));
}
console.error(wins + "/" + count);
