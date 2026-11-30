import { afterEach, expect, it, vi } from "vitest";
import { createRealmTimeout } from "../../src/app/realm-timeout";
import { createMatchRunner } from "../../src/app/match";
import { stepWords } from "../../src/sim/words";
import { queue, result, setup } from "../sim/realm-fixture";

afterEach(() => vi.useRealTimers());
it("sends only missing humans at the real deadline + 2000ms, even with a stopped tick", () => {
  vi.useFakeTimers(); vi.setSystemTime(0);
  const runner = createMatchRunner(setup(2).header);
  runner.world.phase = "wave"; stepWords(runner.world); queue(runner.world); runner.tick();
  const send = vi.fn(runner.send); const timeout = createRealmTimeout();
  timeout.update(runner.world, Date.now(), send);
  const limit = runner.world.talismans!.realm!.trialLimitMs;
  vi.advanceTimersByTime(limit + 1999); timeout.update(runner.world, Date.now(), send); expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); timeout.update(runner.world, Date.now(), send);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0]![0]).toMatchObject({ type: "trial-result", seat: 0, accBps: 0, speedBps: 0, timedOut: true });
  timeout.update(runner.world, Date.now() + 1000, send); expect(send).toHaveBeenCalledTimes(2);
  expect(runner.world.tick).toBe(1); runner.tick(); expect(runner.world.tick).toBe(2);
});

it("keeps an early held result and times out only the remaining seat", () => {
  vi.useFakeTimers(); vi.setSystemTime(5000);
  const runner = createMatchRunner(setup(2).header);
  runner.world.phase = "wave"; stepWords(runner.world); const uid = queue(runner.world); runner.tick();
  const timeout = createRealmTimeout(), send = vi.fn(runner.send);
  timeout.update(runner.world, Date.now(), send, runner.hasTrialResult);
  runner.send(result(uid));
  vi.advanceTimersByTime(runner.world.talismans!.realm!.trialLimitMs + 2000);
  timeout.update(runner.world, Date.now(), send, runner.hasTrialResult);
  expect(send).toHaveBeenCalledTimes(1); expect(send.mock.calls[0]![0]).toMatchObject({ seat: 1 });
  expect(runner.paused).toBe(false); runner.tick();
  expect(runner.world.events.drain()).toContainEqual(expect.objectContaining({ type: "realm-close", accBps: 4900, speedBps: 5750, grade: "novice" }));
});
