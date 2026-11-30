import { describe, expect, it } from "vitest";
import { realmWorldDt } from "../../src/app/app";
import { createMatchRunner } from "../../src/app/match";
import { testHeader } from "../local/fakes";
import type { TalismanRealm } from "../../src/content/types";

it("allows the closing tick after a trial result, while keeping an unanswered realm frozen (596)", () => {
  const runner = createMatchRunner(testHeader({ mode: "survival", skillMode: "talisman" }));
  expect(realmWorldDt(runner, 1 / 60)).toBeNull();
  const realm: TalismanRealm = { ownerSeat: 0, uid: 7, talisman: "cloudpiercer", openTick: 0, quick: false, aim: null, origin: { x: 0, z: 0 }, kind: "truth", tier: "mortal", forceTypedQuestion: false, wordIdx: [0], seedForView: 7, sentenceWords: 0, expectedMs: 6000, limitMs: 10000, trialLimitMs: 10000, allowedSlips: 1, results: {}, waitingSeats: [0] };
  runner.world.talismans!.realm = realm;
  expect(realmWorldDt(runner, 1 / 60)).toBe(0);
  const before = runner.world.tick; runner.tick(); expect(runner.world.tick).toBe(before);
  expect(runner.send({ type: "trial-result", seat: 0, uid: 7, accBps: 10000, speedBps: 10000, slips: 0, questionErrors: 0, timedOut: false, quit: false, keysDigest: "12345678" })).toBe(true);
  expect(realmWorldDt(runner, 1 / 60)).toBe(1 / 60);
  runner.tick();
  expect(runner.drain().some(e => e.type === "realm-close")).toBe(true);
  expect(runner.world.talismans!.realm).toBeUndefined();
});
