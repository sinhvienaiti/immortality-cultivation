import { describe, expect, it } from "vitest";
import { matchRulesHash } from "../../src/app/app";
import { rebuild } from "../../src/app/match";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { Replay } from "../../src/content/types";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { runLog } from "../../src/sim/world";
import saved from "../sim/fixtures/xa87-pre-radius-replay.json";

// Exported at 0c5514c^ with the original 6 m content, before updating any pins.
const replay = saved as Replay;
describe("xa87 pre-radius replay compatibility", () => {
  it("opens the saved v1 replay, retaining its original rules identity and both checkpoints", () => {
    const original = JSON.stringify(replay);
    expect(replay.header.v).toBe(1);
    expect(replay.header.rulesHash).toBe("5a79675d");
    expect(replay.header.rulesHash).not.toBe(matchRulesHash(THANH_THACH_AI));
    for (const checkpoint of replay.tail) {
      const log = replay.body.filter(entry => entry.tick < checkpoint.tick);
      const runner = rebuild(replay.header, log, checkpoint.tick, false);
      expect(runner.hashes()).toEqual({ world: checkpoint.world, local: checkpoint.local });
      expect(runner.header.rulesHash).toBe(replay.header.rulesHash);
      const official = runLog(replay.header, log, checkpoint.tick);
      expect(hashWorldHex(official.world)).toBe(checkpoint.world);
      expect(hashLocalHex(official.local)).toBe(checkpoint.local);
    }
    expect(JSON.stringify(replay)).toBe(original);
  });
});
