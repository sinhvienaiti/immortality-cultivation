/** Compare serialized runs in memory against the untouched snapshot. No fixture updates. */
import { strict as assert } from "node:assert";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { runSurvival } from "./survival-bot";

const path = "../../.base-xd06/scripts/balance/survival-bot.ts";
const original: typeof import("./survival-bot") = await import(path);
for (const bot of ["child","standard","fast"] as const) {
  for (const foes of [undefined,2] as const) {
    const options = { seed:61003, bot, preset:"balanced", policy:"mobile", arena:"open",
      recordLog:true, skills:DEFAULT_SKILLS, iceRain:"lotus", foes } as const;
    const trace = (run: typeof runSurvival) => {
      const events: string[] = [];
      const result = run(options, w => {
        if (w.events.lastTick().length) events.push(JSON.stringify(w.events.lastTick()));
        return false;
      });
      assert.notEqual(result.outcome,"timeout");
      return Buffer.from(JSON.stringify({result,events}));
    };
    const expected = trace(original.runSurvival);
    const actual = trace(runSurvival);
    assert.ok(actual.equals(expected), bot+"/"+foes);
    console.log(bot, foes ?? 0, actual.length, "bytes OK");
  }
}
