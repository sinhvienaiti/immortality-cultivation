import { expect, it } from "vitest";
import { mean, percentile, SampleRing } from "../../src/app/metrics";

it("keeps the newest samples in chronological order and returns independent copies", () => {
  const ring = new SampleRing(3);
  expect(ring.values()).toEqual([]);
  expect([ring.mean(), ring.max(), ring.percentile(.95)]).toEqual([0, 0, 0]);
  ring.push(-2);
  expect(ring.max()).toBe(-2);
  for (const value of [5, 10, 4, -3, -1, -8]) ring.push(value);
  expect(ring.length).toBe(3);
  ring.values().fill(0);
  expect(ring.values()).toEqual([-3, -1, -8]);
  expect(ring.mean()).toBe(-4);
  expect(ring.max()).toBe(-1);
});

it("matches array statistics across 1000 seeded windows", () => {
  let seed = 15;
  function random(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let trial = 0; trial < 1000; trial++) {
    const capacity = 1 + Math.floor(random() * 100);
    const ring = new SampleRing(capacity);
    const samples = Array.from({ length: Math.floor(random() * capacity * 4) }, () => Math.floor(random() * 51) / 10 - 3);
    for (const value of samples) ring.push(value);
    const window = samples.slice(-capacity);
    for (const p of [-1, 0, random(), .5, .95, 1, 2]) {
      expect(ring.percentile(p)).toBe(percentile(window, p));
    }
    expect(ring.values()).toEqual(window);
    expect(ring.mean()).toBe(mean(window));
    expect(ring.max()).toBe(window.length ? Math.max(...window) : 0);
  }
});
