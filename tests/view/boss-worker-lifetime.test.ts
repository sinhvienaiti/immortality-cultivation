import { afterEach, expect, it, vi } from "vitest";
import { decodeBehind, retainBossLoader } from "../../src/view/boss-load";

class Loader {
  static made: Loader[] = [];
  constructor() { Loader.made.push(this); }
  terminate = vi.fn();
  onmessage?: (e: { data: { id: number; value: string } }) => void;
  postMessage({ id, decode }: { id: number; decode: string }) {
    void Promise.resolve().then(() => this.onmessage?.({ data: { id, value: decode } }));
  }
}
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Loader.made.length = 0;
});

it("keeps one idle boss loader for live scenes and closes it on final disposal", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", Loader);
  await decodeBehind("first", false);
  const releaseA = retainBossLoader(), releaseB = retainBossLoader();
  vi.advanceTimersByTime(10000);
  releaseA();
  releaseA();
  expect(await decodeBehind("next", true)).toBe("next");
  vi.advanceTimersByTime(10000);
  expect(Loader.made).toHaveLength(1);
  expect(Loader.made[0]!.terminate).not.toHaveBeenCalled();
  releaseB();
  expect(Loader.made[0]!.terminate).toHaveBeenCalledOnce();
});

it("lets pending transfers finish and expires an unowned loader", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Worker", Loader);
  const release = retainBossLoader();
  const job = decodeBehind("pending", false);
  release();
  expect(Loader.made[0]!.terminate).not.toHaveBeenCalled();
  expect(await job).toBe("pending");
  vi.advanceTimersByTime(4000);
  expect(Loader.made[0]!.terminate).toHaveBeenCalledOnce();
});
