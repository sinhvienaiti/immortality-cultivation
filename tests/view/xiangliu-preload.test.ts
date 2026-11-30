import { describe, expect, it } from "vitest";
import { fitSize, uploadSpread } from "../../src/view/xiangliu-fx/preload";

describe("Xiangliu texture preload", () => {
  it.each([
    [4096, 4096, { w: 2048, h: 2048 }],
    [4096, 570, { w: 2048, h: 285 }],
    [1024, 512, { w: 1024, h: 512 }],
    [8192, 1, { w: 2048, h: 1 }],
  ])("fits %s x %s while retaining at least one pixel", (w, h, expected) => {
    expect(fitSize(w, h)).toEqual(expected);
  });

  it("deduplicates resources and yields after at most two 4 ms uploads", async () => {
    const items = Array.from({ length: 10 }, () => ({}));
    const uploaded: object[] = [], slices: number[] = [];
    let time = 0, sliceCount = 0, frames = 0;
    const result = await uploadSpread(
      [...items, items[0]!, items[4]!, items[9]!],
      async (item) => { uploaded.push(item); sliceCount += 1; time += 4; },
      async () => { slices.push(sliceCount); sliceCount = 0; frames += 1; time += 16; },
      6,
      () => time,
    );
    slices.push(sliceCount);
    expect(uploaded).toEqual(items);
    expect(result.count).toBe(10);
    expect(result.maxSliceMs).toBe(8);
    expect(result.maxUploadMs).toBe(4);
    expect(frames).toBeGreaterThanOrEqual(4);
    expect(Math.max(...slices)).toBeLessThanOrEqual(2);
  });

  it("measures the longest upload independently of frame waits", async () => {
    let time = 0;
    const result = await uploadSpread([2, 9, 3], (ms) => { time += ms; },
      async () => { time += 30; }, 6, () => time);
    expect(result).toEqual({ count: 3, maxSliceMs: 11, maxUploadMs: 9, slow: [
      { name: "", w: 0, h: 0, ms: 9 }, { name: "", w: 0, h: 0, ms: 3 }, { name: "", w: 0, h: 0, ms: 2 },
    ] });
  });

  it("rests for two extra frames after a 60 ms upload before uploading again", async () => {
    let time = 0, frames = 0;
    const atUpload: number[] = [];
    await uploadSpread([60, 1], (ms) => { atUpload.push(frames); time += ms; },
      async () => { frames += 1; time += 16; }, 6, () => time);
    expect(atUpload).toEqual([0, 3]);
    expect(frames).toBe(3);
  });

  it("ranks only the ten slowest unique uploads with their names and dimensions", async () => {
    let time = 0;
    const items = [4, 1, 12, 6, 3, 8, 11, 2, 7, 10, 5, 9];
    const result = await uploadSpread([...items, 12], (ms) => { time += ms; },
      async () => { time += 16; }, 6, () => time, 40,
      (ms) => ({ name: `atlas-${ms}`, w: ms * 64, h: ms * 32 }));
    expect(result.count).toBe(12);
    expect(result.slow).toEqual(Array.from({ length: 10 }, (_, i) => {
      const ms = 12 - i;
      return { name: `atlas-${ms}`, w: ms * 64, h: ms * 32, ms };
    }));
  });
});
