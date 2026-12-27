import { expect, it } from "vitest";
import { cpuMs, idleMs, reference } from "../perf";
import { LETTER_EFFECTS, LEGACY_LIVING_TEXTS } from "../../src/app/storage";
import { isStrike, StrikePool } from "../../src/ui/letter-strike";
import { createLivingBar, LivingWord, type LivingFrame } from "../../src/ui/living-text";

const STRIKES = LETTER_EFFECTS.filter(isStrike), TICK = 1000 / 60;

it("samples forty living letters and twelve strikes within 0.05 ms a frame (median)", () => {
  const words = Array.from({ length: 5 }, (_, i) => new LivingWord(i)), bar = createLivingBar(), pool = new StrikePool();
  const live: LivingFrame = { kind: "spirit", effects: "full", reduced: false, key: "slot-1", text: "mountain", typed: 0, active: true, clock: 0, now: 0 };
  let now = 0;
  const run = (n: number) => {
    const from = cpuMs();
    for (let k = 0; k < n; k++) {
      live.now = live.clock = now += TICK;
      live.kind = LEGACY_LIVING_TEXTS[k % LEGACY_LIVING_TEXTS.length]!;
      if (k % 4 === 0) pool.trigger("slot-1", 1, k % 8, "a", STRIKES[k % 4]!, false, now, false, false);
      pool.advance(now, false, false);
      for (const w of words) w.sample(live, bar);
    }
    return (cpuMs() - from) / n;
  };
  run(2000);
  const unit = reference();
  const times = Array.from({ length: 9 }, () => run(400) * idleMs / unit).sort((a, b) => a - b);
  console.log("text layer, ms/frame: median", times[4]!.toFixed(4), "slowest", times[8]!.toFixed(4));
  expect(times[4]).toBeLessThanOrEqual(.05);
  expect(times[8]).toBeLessThanOrEqual(.4);
});
