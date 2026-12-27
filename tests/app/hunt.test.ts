import { describe, expect, it } from "vitest";
import { loadMatch, optionsFromUrl } from "../../src/app/app";
import { createHunt, huntMatchId } from "../../src/app/hunt";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { freshProgress, migrateProgress, settle, summarizeMatch } from "../../src/app/progress";
import { shortLoadout } from "../../src/app/short-session";
import type { JsonStore } from "../../src/app/storage";
import { KING_HUNT, type HuntActivity } from "../../src/content/data/hunt";
import { activityStage, selectMode } from "../../src/content/data/stage-m0a";
import { M0A_WAVES } from "../../src/content/data/waves";
import { strikePlayer } from "../../src/local/zones";
import { spawnBeast } from "../../src/sim/spawn";
import { survivalDamageTaken } from "../../src/sim/survival-strike";
import { coldDeck } from "../typing/world-fixture";

const start = { seed: 7, runId: "hunt", preset: "balanced", profile: { e: 35, a: 950, cv: 250 },
  unknown: false, flashEX1000: 30000, pacing: true } as const;
function memory(): JsonStore {
  let value = "null";
  return { readJson: () => JSON.parse(value), writeJson(_, data) { value = JSON.stringify(data); return true; } };
}
function fight(leg: { activity: HuntActivity; spawn: "front" | "ring"; seed: number }) {
  const header = loadMatch({ ...start, ...leg, stage: activityStage(leg.activity), mode: "survival", arena: "open",
    skillMode: "slots", iceRain: "lotus", loadout: shortLoadout(), nowMs: 1, dueCount: 0, level: 2,
    records: coldDeck().map(w => ({ ...w, group: "new", level: 1 })) }).header;
  return createMatchRunner(header);
}

describe("King Hunt", () => {
  it("reopens the second king with full health, the same seed, locked pace and no bonus on a retry", () => {
    const store = memory();
    const hunt = createHunt(store);
    const one = hunt.start({ ...start, unknown: true });
    expect(one).toMatchObject({ seed: 107, spawn: "front" });
    const r1 = fight(one);
    expect(r1.world.stage.boss).toBe("tuong-lieu");
    expect(r1.world.stage.waves).toEqual([M0A_WAVES[1], M0A_WAVES[2]]);
    hunt.measure(one.activity, 875);
    expect(hunt.finish(one.activity, "victory")).toMatchObject({ passed: false, bonus: false });
    const resumed = createHunt(store);
    const two = resumed.start({ ...start, seed: 100, profile: { ...start.profile, e: 55 } });
    expect(two).toMatchObject({ seed: 7, spawn: "ring", run: { measuredK: 875, unknown: false, profile: start.profile } });
    const r2 = fight(two);
    expect(r2.world.stage.waves).toEqual([M0A_WAVES[0], M0A_WAVES[1]]);
    expect(r2.world.stage.boss).toBe("thiet-boi-lang-vuong");
    expect(resumed.score(two.activity, "cold")).toBe(true);
    r2.local.hp = 0;
    resumed.finish(two.activity, "defeat");
    const retry = resumed.start(start);
    expect(resumed.score(retry.activity, "cold")).toBe(false);
    expect(resumed.finish(two.activity, "victory")).toBeUndefined();
    const again = fight(retry);
    expect(again.local.hp).toBe(again.local.hpMax);
    expect(again.world.stage.boss).toBe(KING_HUNT.legs[1].boss);
    expect(again.header.deck).toEqual(r2.header.deck);
    expect(retry).toMatchObject({ seed: 7, activity: { leg: 1, attempt: 2 } });
    expect(huntMatchId(two.activity)).not.toBe(huntMatchId(retry.activity));
    expect(resumed.finish(retry.activity, "victory")).toMatchObject({ passed: true, bonus: false });
    expect(resumed.finish(retry.activity, "victory")).toBeUndefined();
    expect(() => createMatchRunner({ ...again.header, spawn: "front" })).toThrow(/activity/);
    expect(() => createMatchRunner({ ...again.header, seed: 8 })).toThrow(/activity/);
    again.send({ type: "start" });
    for (let i = 0; i < 650; i++) again.tick();
    expect(replayCheck(again)).toMatchObject({ same: true, official: { same: true } });
  });

  it("scales only the wolf's own strikes, leaving the other attackers untouched", () => {
    const { local, world } = fight(createHunt(null).start({ ...start, practice: 1 }));
    const wolf = spawnBeast(world, KING_HUNT.legs[1].boss, "A", { wave: 0, x: 0, z: 0 });
    const hit = (id: number, serial: number) => {
      const before = local.hp;
      strikePlayer(local, world, [{ type: "telegraph", id, def: "vuong-vo-xe", stage: "strike", shape: "circle",
        x: 0, z: 0, toX: 0, toZ: 0, reachM: 100, widthM: 0, strikeTick: 1, tick: 1,
        answers: [], source: { slot: wolf.slot, serial } }]);
      return before - local.hp;
    };
    expect(hit(1, wolf.serial)).toBe(survivalDamageTaken(world, 0, 39));
    expect(hit(2, wolf.serial + 1)).toBe(survivalDamageTaken(world, 0, 60));
    expect(local.events.at(-1)).toMatchObject({ attack: "vuong-vo-xe" });
  });

  it("awards a single title for two first victories with a rest and no chapter payout", () => {
    const store = memory();
    let save = freshProgress();
    for (const index of [0, 1]) {
      const hunt = createHunt(store);
      const leg = hunt.start(start);
      expect(leg.activity.leg).toBe(index);
      const result = hunt.finish(leg.activity, "victory")!;
      expect(result.bonus).toBe(index === 1);
      const summary = { ...summarizeMatch(fight(leg).world, selectMode("king-hunt"), 0, "victory",
        3, new Set(), huntMatchId(leg.activity), 1), hunt: result };
      save = settle(save, summary);
      expect(settle(save, summary)).toBe(save);
    }
    expect(save.unlocks).toEqual(["hunt-xiangliu-v1", "hunt-wolf-v1", "unbroken-hunt"]);
    expect(save.thuHach).toBe(0);
    expect(save.stars).toEqual({});
    expect(migrateProgress(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it("counts interruptions, suggests practice after two losses and resets on a new difficulty", () => {
    const store = memory();
    const one = createHunt(store).start(start);
    const hunt = createHunt(store);
    const retry = hunt.start(start);
    expect(retry.activity).toEqual({ ...one.activity, attempt: 2 });
    expect(retry.run.clean).toBe(false);
    hunt.finish(retry.activity, "victory");
    for (let i = 0; i < 2; i++) hunt.finish(hunt.start(start).activity, "defeat");
    expect(hunt.suggestPractice).toBe(true);
    const practice = hunt.start({ ...start, practice: 1 });
    expect(practice.run.preset).toBe("relax");
    expect(hunt.finish(practice.activity, "victory")).toEqual({ passed: false, practice: true, bonus: false });
    expect(createHunt(store).checkpoint).toMatchObject({ leg: 1, losses: 2, phase: "retry" });
    hunt.finish(hunt.start(start).activity, "victory");
    expect(hunt.start({ ...start, preset: "challenge" }).activity.leg).toBe(0);
    expect(optionsFromUrl("?mode=king-hunt&practice=2&skills=talisman&arena=fan&spawn=ring", false))
      .toMatchObject({ practiceKing: 1, arena: "open", skillMode: undefined, review: false });
  });
});
