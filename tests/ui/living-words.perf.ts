import { expect, it } from "vitest";
import { cpuMs, idleMs, reference } from "../perf";
import { createMotion, pose } from "../../src/ui/living-words";
import { SOULS } from "../../src/ui/word-soul";

it("samples 40 glyphs within 0.15 ms with reusable outputs", () => {
  const slots = Array.from({ length: 5 }, (_, i) => createMotion(i));
  slots[1]!.typed = 7;
  slots[1]!.keys.set([0, 100, 200, 300, 400, 500, 600]);
  slots[3]!.urgent = true;
  let sum = 0;
  const frames = (count: number) => {
    const begin = cpuMs();
    for (let k = 0; k < count; k++) for (let j = 0; j < 5; j++) {
      const soul = SOULS[(j + k) % SOULS.length]!;
      for (let i = 0; i < 8; i++) sum += pose(soul, "mountain", i, slots[j]!, k * 1000 / 60, j).brightness;
    }
    return (cpuMs() - begin) / count;
  };
  frames(1000);
  const unit = reference();
  const times = Array.from({ length: 11 }, () => frames(600) * idleMs / unit).sort((a,b) => a-b);
  console.log("ms/40 glyphs, median and slowest batch mean", times[5], times[10]);
  expect(sum).toBeGreaterThan(0);
  expect(times[10]).toBeLessThanOrEqual(.15);
});
