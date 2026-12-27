/** One simulation per distinct (seed, room, branch). The bot never swaps its four skills. */
import assert from "node:assert/strict";
import { runSurvival } from "./survival-bot";
import { createWaveScore } from "../../src/app/short-score";
import { pathSession, HIDDEN_PATHS } from "../../src/content/data/paths";
import { BORROWED_V1 } from "../../src/content/data/short-modes";

function play(runSeed: number, plan: typeof HIDDEN_PATHS.rooms[number]) {
  const { room, way } = plan;
  const route = HIDDEN_PATHS.rooms.filter(p => p.room > 1 && p.room <= room && p.way === way).map(p => p.way);
  const { activity, seed } = pathSession("measure-" + runSeed, runSeed, route, room === 1 ? 0 : 1);
  const score = createWaveScore(plan.waves.length, 0);
  const words = new Map<string, boolean>();
  const r = runSurvival({ seed, activity, bot: "standard", preset: "balanced", policy: "stand",
    arena: "open", skills: BORROWED_V1, iceRain: "lotus", cardPolicy: "greedy-damage" }, w => {
    score.afterStep(w);
    for (const e of w.events.lastTick()) {
      if (e.type === "word-complete") words.set(e.wordId, !!words.get(e.wordId) || e.errors > 0 || e.grade === "sloppy");
    }
    return false;
  });
  assert.equal(r.header.seats[0]?.profile.e, 35);
  assert.equal(r.header.newWordAllowance, 0);
  assert.equal(r.header.stageId, plan.stageId);
  assert.notEqual(r.outcome, "timeout");
  if (r.outcome === "victory") assert.equal(r.endedThrough, plan.waves.length);
  return { runSeed, room, way, seed, out: r.outcome, ticks: r.endTick, hp: r.hp, final: r.checkpoints.at(-1),
    waves: score.waves, words: [...words].map(([id, missed]) => ({ id, missed })) };
}

export type PathSample = ReturnType<typeof play>;
const first = Number(process.argv[2] ?? 1), count = Number(process.argv[3] ?? 20);
for (let i = first; i < first + count; i++) {
  for (const plan of HIDDEN_PATHS.rooms) console.log(JSON.stringify(play(i, plan)));
}
