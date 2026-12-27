// xa87: rebaseline after the approved 6 m -> 11 m radius in 0c5514c; see ../xa87-evidence.md.
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createReplayHeader, matchRulesHash, type MatchRequest } from "../../src/app/app";
import { createMatchRunner, rebuild, replayCheck } from "../../src/app/match";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { Loadout, Replay, SimCommand, SimEvent } from "../../src/content/types";
import { applyCommand, createWorld, runLog } from "../../src/sim/world";
import { hashLocalHex, hashWorldHex } from "../../src/sim/hash";
import { slotEntry } from "../../src/sim/words";
import { coldDeck } from "../typing/world-fixture";

const CRESCENT = "nguyet-nhan-lien-hoan";
const REQUEST = {
  seed: 7, stage: THANH_THACH_AI, preset: "balanced", pacing: true,
  loadout: { guard: "ward", tamPhap: "kiem-tam" },
  profile: { e: 35, a: 950, cv: 250 }, records: [], level: 1, dueCount: 0, nowMs: 10_000_000,
} satisfies MatchRequest;
const header = (loadout: Loadout = REQUEST.loadout) => createReplayHeader({ ...REQUEST, loadout }, coldDeck(), 8, 1000, matchRulesHash(THANH_THACH_AI));
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

describe("slot 4 world/app wiring", () => {
  it("pins xa166 header and replay bytes for an omitted slot4", () => {
    const h = header();
    const runner = createMatchRunner(h);
    runner.send({ type: "loadout", seat: 0, guard: "ward", tamPhap: "tich-kiem" });
    runner.send({ type: "start" });
    while (runner.world.tick < 1200) runner.tick();
    runner.stop();
    // Recomputed for xa166; omitted slot4 and simulation hashes remain unchanged.
    expect(sha(JSON.stringify(h))).toBe("5e59b06496500e09ae6cfaa365b3a1ffdbe142fa81201a8326e11d6cbf70a107");
    expect(sha(JSON.stringify(runner.replay()))).toBe("7458bdd4e0b33a3c275b1fac3a0e30ca180064544c43e136e28f8e2d3964a12a");
    expect(runner.hashes()).toEqual({ world: "9ed49564", local: "709e4606" });
    expect(Object.keys(h.loadout)).toEqual(["guard", "tamPhap"]);
    expect(Object.keys(runner.world.seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
    expect(replayCheck(runner).same).toBe(true);
    expect(h.rulesHash).toBe("6b6e80f0");
  });

  it("passes an explicit Crescent header through to the seat and skill definition", () => {
    const h = header({ ...REQUEST.loadout, slot4: CRESCENT });
    expect(h.loadout.slot4).toBe(CRESCENT);
    const w = createWorld(THANH_THACH_AI, h.seed, h);
    const loadout = w.seats[0]!.loadout;
    expect(loadout.slot4).toBe(CRESCENT);
    expect(kiemSkill(4, loadout.guard, loadout.slot4)).toMatchObject({ id: CRESCENT, effect: { kind: "crescent-barrage" } });
  });

  it("accepts Frost Lance in the header and the replayable prep loadout command", () => {
    const h = header({ ...REQUEST.loadout, slot4: "frost-lance" });
    const world = createWorld(THANH_THACH_AI, h.seed, h);
    expect(world.seats[0]!.loadout.slot4).toBe("frost-lance");
    applyCommand(world, { type: "loadout", seat: 0, ...REQUEST.loadout, slot4: "lac-kiem-tran" });
    applyCommand(world, { type: "loadout", seat: 0, ...REQUEST.loadout, slot4: "frost-lance" });
    expect(world.seats[0]!.loadout.slot4).toBe("frost-lance");
    expect(kiemSkill(4, "ward", "frost-lance").name).toBe("Frost Lance");
  });

  it("omits an undefined slot4 key and retains Swordfall as the implicit default", () => {
    for (const loadout of [REQUEST.loadout, { ...REQUEST.loadout, slot4: undefined }]) {
      const h = header(loadout);
      const w = createWorld(THANH_THACH_AI, h.seed, h);
      expect(Object.keys(h.loadout)).toEqual(["guard", "tamPhap"]);
      expect(Object.keys(w.seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
      expect(kiemSkill(4, w.seats[0]!.loadout.guard, w.seats[0]!.loadout.slot4).id).toBe("lac-kiem-tran");
    }
    // A caller's header can itself carry undefined; it must not enter hashed seat state.
    const h = { ...header(), loadout: { ...REQUEST.loadout, slot4: undefined } };
    expect(Object.keys(createWorld(THANH_THACH_AI, h.seed, h).seats[0]!.loadout)).toEqual(["guard", "tamPhap"]);
  });

  it("changes slot4 in prep and preserves it when only guard/tamPhap are changed", () => {
    const h = header(); const w = createWorld(THANH_THACH_AI, h.seed, h);
    applyCommand(w, { type: "loadout", seat: 0, ...REQUEST.loadout, slot4: CRESCENT });
    expect(w.seats[0]!.loadout.slot4).toBe(CRESCENT);
    applyCommand(w, { type: "loadout", seat: 0, guard: "dash", tamPhap: "tich-kiem" });
    expect(w.seats[0]!.loadout).toEqual({ guard: "dash", tamPhap: "tich-kiem", slot4: CRESCENT });
    applyCommand(w, { type: "loadout", seat: 0, ...REQUEST.loadout, slot4: undefined });
    expect(w.seats[0]!.loadout.slot4).toBe(CRESCENT);
    applyCommand(w, { type: "loadout", seat: 0, ...REQUEST.loadout, slot4: "lac-kiem-tran" });
    expect(w.seats[0]!.loadout.slot4).toBe("lac-kiem-tran");
    applyCommand(w, { type: "start" });
    w.events.drain();
    applyCommand(w, { type: "loadout", seat: 0, guard: "dash", tamPhap: "tich-kiem", slot4: CRESCENT });
    expect(w.events.drain()).toMatchObject([{ type: "rejected", command: "loadout", reason: "phase" }]);
    expect(w.seats[0]!.loadout).toEqual({ ...REQUEST.loadout, slot4: "lac-kiem-tran" });
  });

  it("rejects unknown slot4 values without throwing or partially changing the loadout", () => {
    const h = header({ ...REQUEST.loadout, slot4: CRESCENT });
    const w = createWorld(THANH_THACH_AI, h.seed, h);
    for (const slot4 of ["unknown", "", null, 4]) {
      w.events.drain();
      const command = { type: "loadout", seat: 0, guard: "dash", tamPhap: "tich-kiem", slot4 } as unknown as SimCommand;
      expect(() => applyCommand(w, command)).not.toThrow();
      expect(w.events.drain()).toMatchObject([{ type: "rejected", command: "loadout", reason: "slot4" }]);
      expect(w.seats[0]!.loadout).toEqual({ ...REQUEST.loadout, slot4: CRESCENT });
    }
  });

  it("replays a prep loadout selection, start and typed slot-4 cast with identical state and Crescent events", () => {
    const runner = createMatchRunner(header());
    const events: SimEvent[] = [];
    runner.send({ type: "loadout", seat: 0, ...REQUEST.loadout, slot4: CRESCENT });
    runner.send({ type: "loadout", seat: 0, guard: "ward", tamPhap: "tich-kiem" });
    runner.send({ type: "start" });
    const world = runner.world;
    let cast = false;
    while (world.tick < 900) {
      const word = slotEntry(world, 0, 4);
      if (!cast && word?.state === "ready") {
        for (const letter of word.text) {
          runner.send({ type: "key", seat: 0, letter: letter.charCodeAt(0) - 97, ms: world.tick * 17, origin: { x: 0, z: 180000 }, aim: { x: 0, z: -720000 } });
        }
        cast = true;
      }
      runner.tick(); events.push(...runner.drain());
    }
    runner.stop();
    const replay = JSON.parse(JSON.stringify(runner.replay())) as Replay;
    expect(Object.keys(replay.header.loadout)).toEqual(["guard", "tamPhap"]);
    expect(replay.body[0]).toMatchObject({ tick: 0, command: { type: "loadout", slot4: CRESCENT } });
    expect(world.stats.castsResolved).toBe(1);
    const crescents = (batch: readonly SimEvent[]) => batch.filter(e => e.type === "skill-fx" && e.skill === CRESCENT);
    const original = crescents(events);
    expect(original.filter(e => e.type === "skill-fx" && e.stage === "crescent-launch")).toHaveLength(6);
    const copy = rebuild(replay.header, replay.body, world.tick, false);
    expect(copy.hashes()).toEqual(runner.hashes());
    expect(crescents(copy.drain())).toEqual(original);
    const official = runLog(replay.header, replay.body, world.tick);
    expect(hashWorldHex(official.world)).toBe(runner.hashes().world);
    expect(hashLocalHex(official.local)).toBe(runner.hashes().local);
    expect(replayCheck(runner)).toMatchObject({ same: true, official: { same: true } });
  });
});
