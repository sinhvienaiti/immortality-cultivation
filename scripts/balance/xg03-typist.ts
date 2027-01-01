import { botParams, HumanTypist, type BotId } from "../../src/kit/balance/typist";
import { RngStream } from "../../src/kit/platform/rng";
import { lightning, tribulation, TRIAL_TICKS } from "../../src/sim/tribulation";

export function attempt(bot: BotId, words: string[], seed: number, idlePace = 35) {
  const hand = new HumanTypist(botParams(bot), new RngStream(seed));
  const bolts = lightning(words, hand.params.wpm || idlePace);
  const trial = tribulation(bolts);
  for (const bolt of bolts) {
    const plan = hand.word(bolt.text, { familiarity: "learning", minute: bolt.start / 3600 });
    for (const e of plan.events) {
      if (bolt.start + e.at >= bolt.end) break;
      if (e.kind === "key") trial.advance(bolt.start + e.at, e.key);
    }
    if (trial.advance(bolt.end).state === "failed") break;
  }
  return trial.advance(TRIAL_TICKS).state === "passed";
}
