import { expect, it } from "vitest";
import { loadPool } from "../../src/app/load-pool";

it("overlaps independent jobs but keeps the bound and processes every item once", async () => {
  let active = 0, peak = 0;
  const seen: number[] = [];
  await loadPool([0, 1, 2, 3, 4, 5, 6], 4, async item => {
    active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, 1));
    seen.push(item); active--;
  });
  expect(peak).toBe(4); expect(active).toBe(0);
  expect(seen.sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

it("drains active jobs before rejecting and stops scheduling after failure", async () => {
  const seen: number[] = []; let drained = false;
  const result = loadPool([0, 1, 2, 3], 2, async item => {
    seen.push(item);
    if (item === 0) throw Error("decode");
    await new Promise(resolve => setTimeout(resolve, 5)); drained = true;
  });
  await expect(result).rejects.toThrow("decode");
  expect(drained).toBe(true); expect(seen).toEqual([0, 1]);
});

it("accepts empty jobs and rejects invalid limits", async () => {
  await expect(loadPool([], 4, async () => {})).resolves.toBeUndefined();
  await expect(loadPool([], 0, async () => {})).rejects.toThrow(RangeError);
});
