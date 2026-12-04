import { describe, expect, it } from 'vitest';
import { percentile } from '../../src/app/metrics';

describe('timing percentile', () => {
  it('matches the sorted definition without mutating the rolling samples', () => {
    let seed = 80;
    const values = Array.from({ length: 600 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % 31 / 10;
    });
    for (const sample of [[], [2], [3, 1], values, [...values].sort((a,b)=>a-b), [...values].sort((a,b)=>b-a), Array(600).fill(4), [Infinity, 3, -Infinity]]) {
      const original = [...sample];
      const sorted = [...sample].sort((a,b)=>a-b);
      for (const p of [-1, 0, .1, .5, .95, .99, 1, 2]) {
        expect(percentile(sample, p)).toBe(sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(sorted.length*p)))] ?? 0);
        expect(sample).toEqual(original);
      }
    }
  });
});
