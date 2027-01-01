/** CHE_DO_VAN_HANH §9, same opponents, profile and hands as xd02. JSONL to stdout only. */
import assert from "node:assert/strict";
import { runSurvival } from "./survival-bot";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { selectMode } from "../../src/content/data/stage-m0a";
import { openShortSession } from "../../src/app/short-session";
import { createShortScore, scoreShort } from "../../src/app/short-score";
import { rebuild, officialCheck } from "../../src/app/match";
import type { BotId } from "../../src/kit/balance/typist";

function trial(mode: string, bot: BotId, i: number, replay: boolean) {
  const { seed, activity } = openShortSession(selectMode(mode), Date.UTC(2026, 11, i), 0, 80, i, "matrix-" + i)!;
  const score = createShortScore(activity, 0);
  const r = runSurvival({ activity, seed, bot, preset: "balanced", policy: bot === "no-type" ? "no-type" : "stand",
    arena: "open", skills: BORROWED_V1, iceRain: "lotus", cardPolicy: "greedy-damage", recordLog: replay },
    world => { score.afterStep(world); return false; });
  assert.notEqual(r.outcome, "timeout");
  assert.equal(r.header.newWordAllowance, 0);
  assert(!r.header.deck.some(w => w.group === "new"));
  const outcome = r.outcome === "victory" ? "victory" : "defeat";
  const result = score.result(outcome, r.endedThrough);
  const final = r.checkpoints.at(-1)!;
  if (replay) {
    const copy = rebuild(r.header, r.log!, r.endTick, false);
    assert.deepEqual(copy.hashes(), { world: final.world, local: final.local });
    assert.deepEqual(copy.score?.result(outcome, copy.world.waves.endedThrough), result);
    assert(officialCheck(copy)?.same);
  }
  return { mode, bot, seed, t: r.endTick, out: r.outcome, win: result.passed, bonus: result.bonus,
    ...(activity.id === "daily-trial" ? { practice: scoreShort({ ...activity, threshold: 75 }, score.waves, outcome, r.endedThrough).passed } : {}),
    waves: score.waves.map(w => [w.good, w.total]), slots: score.waves.map(w => w.slots), final };
}

for (const mode of ["twin-tide", "daily-trial"]) {
  for (const bot of ["standard", "novice", "fast", "no-type"] as const) {
    for (let i = 1; i <= 20; i++) {
      const repeat = i === 1 && bot === "standard";
      const row = trial(mode, bot, i, repeat);
      if (repeat) {
        assert.deepEqual(trial(mode, bot, i, false), row);
        console.error("Khớp cả lượt lặp, rebuild và runLog", mode, row.final);
      }
      console.log(JSON.stringify(row));
    }
  }
}
