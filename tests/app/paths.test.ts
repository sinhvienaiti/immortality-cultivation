import { describe, expect, it } from "vitest";
import { loadMatch, optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { createPaths, pathVocabulary } from "../../src/app/paths";
import { answerPath, beginPath, choosePath, currentWord, finishRoom, needed, pathOptions, pathResult,
  seals, sessionFor, validPathRun, type PathRun } from "../../src/app/path-run";
import { loadKey } from "../../src/app/storage";
import { summarizeMatch } from "../../src/app/progress";
import { shortLoadout } from "../../src/app/short-session";
import { createWaveScore } from "../../src/app/short-score";
import { HIDDEN_PATHS, pathSession, type PathWay } from "../../src/content/data/paths";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { activityStage, selectMode, STAGES } from "../../src/content/data/stage-m0a";
import { M0A_WAVES } from "../../src/content/data/waves";
import type { SimEvent, SkillSet } from "../../src/content/types";
import { survivalDamageTaken } from "../../src/sim/survival-strike";
import { coldDeck } from "../typing/world-fixture";

const start = { runId: "voyage", seed: 7, preset: "balanced", skills: BORROWED_V1 } as const;
const skills: SkillSet = ["lac-kiem-tran", "hoi-kiem-ho-than", "frost-lance", "van-kiem"];
const counts = (...lengths: number[]) => lengths.map(n => ({ good: n, total: n, slots: [1, 2].slice(0, n) }));
const full = counts(2, 2, 2, 2);
const met = ["young", "cold", "day", "new", "old", "moon", "room"].map((id, i) => ({ id, missed: i === 1 || i === 2 }));
const entrance = (n = 0) => finishRoom(beginPath(start), "victory", counts(0, 0, 0), met.slice(0, n));
const clear = (r: PathRun, way: PathWay, waves = full) => finishRoom(choosePath(r, way), "victory", waves, []);

function memory() {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem(k: string, v: string) { data.set(k, v); return true; } };
  const local = { readJson: (k: string) => JSON.parse(store.getItem(k) ?? "null"),
    writeJson: (k: string, v: unknown) => store.setItem(k, JSON.stringify(v)) };
  return { store, local };
}
const source = {
  records: met.map(w => ({ wordId: w.id, text: w.id, level: 1, group: "known" as const, mastery: 80, recalls: 2 })),
  gloss: new Map(met.map((w, i) => [w.id, { vi: "nghĩa " + i, ipa: "" }])), dueCount: 0, fallback: false,
};
function battle(s: ReturnType<typeof pathSession>, set: SkillSet = start.skills) {
  return createMatchRunner(loadMatch({ ...s, stage: activityStage(s.activity), mode: "survival", arena: "open", spawn: "front",
    skillMode: "slots", iceRain: "lotus", loadout: shortLoadout(set), nowMs: 1, dueCount: 0, level: 2,
    preset: "balanced", pacing: true, profile: { e: 35, a: 950, cv: 250 },
    records: coldDeck().map(w => ({ ...w, group: "new", level: 1 })) }).header);
}
function summary(m: ReturnType<typeof battle>, out: "victory" | "defeat" = "victory") {
  const a = m.header.activity!;
  if (a.id !== "hidden-paths") throw new Error();
  return summarizeMatch(m.world, selectMode("hidden-paths"), 0, out, 0, new Set(), a.runId + ":" + a.room, 100 + a.room);
}

describe("Hidden Paths §5.5", () => {
  it("registers seven bossless stages and validates seed, route, loadout and replay", () => {
    expect(optionsFromUrl("?mode=hidden-paths&arena=fan&spawn=ring&skills=talisman", false))
      .toMatchObject({ mode: "hidden-paths", arena: "open", spawn: "front", skillMode: undefined });
    const plans = [[1,2,3],[1,2,3,4],[2,3,4,5],[1,2,3,5],[2,3,5,6],[1,2,3,4],[2,3,4,6]];
    for (const [i, plan] of HIDDEN_PATHS.rooms.entries()) {
      const stage = STAGES[plan.stageId]!;
      expect(stage.waves).toEqual(plans[i]!.map(n => M0A_WAVES[n - 1]));
      expect(stage.boss).toBeNull();
    }
    const s = pathSession("unit", 0xffffffff, ["risk"], 1);
    expect(s.seed).toBe(20);
    const m = battle(s);
    expect(m.world.stage.boss).toBeNull();
    expect(m.header.newWordAllowance).toBe(0);
    expect(() => createMatchRunner({ ...m.header, seed: 21 })).toThrow(/activity/);
    expect(() => createMatchRunner({ ...m.header, activity: undefined })).toThrow(/activity/);
    expect(() => createMatchRunner({ ...m.header, activity: { ...s.activity, route: [] } })).toThrow(/activity/);
    expect(() => battle(s, ["luu-quang-bo", skills[1], skills[2], skills[3]])).toThrow(/activity/);
    m.send({ type: "loadout", seat: 0, ...shortLoadout(skills) });
    expect(m.world.seats[0]!.loadout.skills).toEqual(start.skills);
    const safe = battle(pathSession("unit", 7, ["safe"], 1));
    expect(survivalDamageTaken(m.world, 0, 100)).toBeGreaterThan(survivalDamageTaken(safe.world, 0, 100));
  });

  it("uses only two distinct Good or better skill slots per required wave", () => {
    const score = createWaveScore(4, 0);
    const good = { type: "word-complete", activity: "typing-skill", grade: "good", slot: 1, seat: 0 } as const;
    score.count("wave", 3, [good, good, { ...good, slot: 2, grade: "sloppy" }, { ...good, slot: 3, seat: 1 },
      { ...good, slot: 4, activity: "typing-elite" }] as SimEvent[]);
    score.count("break", 3, [{ ...good, slot: 2 } as SimEvent]);
    score.count("wave", 4, [good, { ...good, slot: 5, grade: "flash" }] as SimEvent[]);
    expect(seals(clear(entrance(), "risk", score.waves))).toBe(1);
    score.count("wave", 3, [{ ...good, slot: 3, grade: "perfect" } as SimEvent]);
    expect(seals(clear(entrance(), "risk", score.waves))).toBe(3);
    expect(pathOptions(entrance())[0]!.goal).toBe(HIDDEN_PATHS.text.fallback);
    expect(pathOptions(entrance(1))[0]!.goal).toBe("For 1 seal, win and recall the word.");
    expect(pathOptions(entrance(3))[0]!.goal).toBe("For 1 seal, win and recall 2 of 3 words.");
    expect(seals(clear(entrance(), "safe", counts(0,0,0,2)))).toBe(2);
  });

  it("previews both choices and resolves all eight routes with their exact seeds", () => {
    for (let mask = 0; mask < 8; mask++) {
      let r = entrance();
      let risks = 0;
      for (let i = 0; i < 3; i++) {
        expect(validPathRun(r)).toBe(true);
        const way = (mask & (1 << i)) ? "risk" : "safe";
        risks += Number(way === "risk");
        const choices = pathOptions(r);
        expect(choices.map(o => o.seals)).toEqual([1, 2]);
        expect(choices.every(o => o.enemies.length === 4 && o.enemies.every(e => e.length))).toBe(true);
        const s = sessionFor(choosePath(r, way));
        expect(s.seed).toBe(7 + 10 * (2 + i) + Number(way === "risk"));
        expect(activityStage(s.activity).id).toBe(choices[Number(way === "risk")]!.stageId);
        r = clear(r, way);
      }
      expect(pathResult(r)).toMatchObject({ passed: true, seals: 4 + risks, bonus: risks > 0 });
      expect(validPathRun(r)).toBe(true);
      expect(choosePath(r, "risk")).toBe(r);
    }
  });

  it("orders previous mistakes then oldest untouched words and locks the first answer", () => {
    const r = entrance(7);
    expect(r.questions).toEqual(["cold", "day", "young"]);
    expect([1,2,3].map(needed)).toEqual([1,2,2]);
    const shown = answerPath(clear(r, "safe"), "show");
    expect(currentWord(shown)).toBe("cold");
    const correction = answerPath(shown, "submit", " COLD ");
    expect(correction.first).toEqual([false]);
    const next = answerPath(answerPath(correction, "submit", "Day"), "submit", "young");
    expect(next.awards).toEqual([1, 1]);
    expect(next.questions).toEqual(["new", "old", "moon"]);
    const gloss = new Map(source.gloss);
    gloss.set("young", gloss.get("cold")!);
    gloss.delete("day");
    expect([...pathVocabulary({ ...source, gloss }).keys()]).toEqual(["new", "old", "moon", "room"]);
  });

  it("allows one makeup, including no questions, and cannot use it after a defeat", () => {
    const miss = counts(2,2,1,2);
    const last = (n: number) => clear(clear(entrance(n), "risk", miss), "risk", miss);
    expect(pathResult(clear(last(0), "risk", miss))).toMatchObject({ seals: 2, passed: true });
    expect(pathResult(clear(last(0), "risk", counts(2,2,2,1))).passed).toBe(false);
    const makeup = clear(last(2), "risk", miss);
    expect(makeup.phase).toBe("makeup");
    expect(validPathRun(makeup)).toBe(true);
    const failed = answerPath(answerPath(makeup, "submit", "young"), "skip");
    expect(failed.phase).toBe("done");
    expect(pathResult(failed).passed).toBe(false);
    expect(answerPath(failed, "submit", "young")).toBe(failed);
    const safe = clear(last(7), "safe");
    const extra = answerPath(answerPath(answerPath(safe, "skip"), "skip"), "skip");
    expect(extra.phase).toBe("makeup");
    expect(extra.questions).toEqual(["new","old","moon"]);
    const win = answerPath(answerPath(answerPath(extra, "submit", "new"), "skip"), "submit", "moon");
    expect(pathResult(win)).toMatchObject({ passed: true, seals: 2 });
    const lost = finishRoom(choosePath(last(3), "safe"), "defeat", [], []);
    expect(lost).toMatchObject({ phase: "done", outcome: "defeat", route: ["risk", "risk", "safe"] });
    expect(finishRoom(lost, "victory", full, [])).toBe(lost);
  });

  it("resumes at the fork or the start of the locked room, with identical world/local hashes and no duplicate credit", async () => {
    const db = memory();
    const game = createPaths(db);
    game.setSource(source);
    const a = game.start(start)!;
    const m = battle(a);
    game.pin(m.header, false);
    expect(game.finish(a.activity, summary(m), counts(1,1,1), [])).toBe(true);
    expect(game.finish(a.activity, summary(m), counts(1,1,1), [])).toBe(false);
    expect(await game.saveAndLeave()).toBe(true);
    const fork = createPaths(db);
    expect(fork.checkpoint).toEqual(game.checkpoint);
    expect(fork.start(start)).toBeUndefined();
    for (const key of ["s","x","Backspace","Escape","r","i","s"]) fork.key(key);
    expect(fork.buffer).toBe("ris");
    const two: SkillSet = ["lac-kiem-tran", "nhat-tuyen-xuyen-van", "frost-lance", "van-kiem"];
    expect(fork.key("k", two)).toBe(false);
    expect(fork.checkpoint?.phase).toBe("fork");
    for (const key of "risk") fork.key(key, skills);
    expect(fork.buffer).toBe("");
    const b = fork.start(start)!;
    expect(b).toMatchObject({ seed: 28, activity: { seals: 1, room: 2, attempt: 1 }, run: { skills } });
    const next = battle(b, b.run.skills);
    fork.pin(next.header, false);
    expect(fork.score(b.activity, "cold")).toBe(true);
    expect(await fork.flushed()).toBe(true);
    const restored = createPaths(db);
    const c = restored.start({ ...start, seed: 99 })!;
    expect(c.activity).toMatchObject({ attempt: 2, seals: 1, route: ["risk"] });
    const other = createMatchRunner({ ...c.previous!.header, activity: c.activity });
    restored.pin(other.header, false);
    expect(restored.score(c.activity, "cold")).toBe(false);
    expect(other.local.hp).toBe(other.local.hpMax);
    expect(other.world.economy.wallets).toEqual(m.world.economy.wallets);
    expect(other.world.cards).toMatchObject({ owned: [], pick: 0, seenWords: [] });
    expect(other.world.cards).toEqual(next.world.cards);
    for (const runner of [next, other]) {
      runner.send({ type: "start" });
      for (let i = 0; i < 721; i++) runner.tick();
    }
    expect(other.hashes()).toEqual(next.hashes());
    expect(replayCheck(other)).toMatchObject({ same: true, official: { same: true } });
    expect(restored.finish(b.activity, summary(next), full, [])).toBe(false);
    expect(restored.finish(c.activity, summary(other), full, [])).toBe(true);
    expect(await restored.flushed()).toBe(true);
    expect(fork.finish(b.activity, summary(next), full, [])).toBe(true);
    expect(await fork.flushed()).toBe(false);
    const atRidge = createPaths(db);
    expect(atRidge.checkpoint?.awards).toEqual([1, 2]);
    const save = loadKey("save", db.store).value;
    expect(save.recent).toHaveLength(2);
    expect(save.thuHach).toBe(0);
    expect(save.stars).toEqual({});
    for (const key of "safe") atRidge.key(key);
    const d = atRidge.start(start)!;
    atRidge.finish(d.activity, summary(battle(d, skills), "defeat"), [], []);
    expect(await atRidge.flushed()).toBe(true);
    expect(createPaths(db).resumable).toBe(false);
    expect(loadKey("save", db.store).value.recent[0]?.paths).toMatchObject({ route: ["risk","safe"], seals: 3, passed: false });
  });

  it("persists each first answer, settles the exit and unlocks the title only once", async () => {
    const db = memory();
    let game = createPaths(db);
    game.setSource(source);
    for (let i = 0; i < 4; i++) {
      if (i) for (const key of i === 3 ? "safe" : "risk") game.key(key);
      const s = game.start(start)!;
      const m = battle(s);
      game.pin(m.header, false);
      expect(game.finish(s.activity, summary(m), i ? full : full.slice(1), met.map(w => ({
        wordId: w.id, text: w.id, errors: Number(w.missed), sloppy: false, hintUsed: false, isNew: false,
        wave: 1, count: 1, wasDue: false,
      })))).toBe(true);
      expect(await game.flushed()).toBe(true);
    }
    expect(game.prompt()).toMatchObject({ vi: "nghĩa 1", sentence: "The water is ____.", correcting: false });
    game.show();
    expect(await game.flushed()).toBe(true);
    game = createPaths(db);
    game.setSource(source);
    expect(game.prompt()).toMatchObject({ text: "cold", correcting: true });
    game.submit(" Cold ");
    game.skip();
    game.skip();
    expect(await game.flushed()).toBe(true);
    expect(game.result).toMatchObject({ passed: true, seals: 5, bonus: true });
    expect(game.skip()).toBeUndefined();
    expect(loadKey("save", db.store).value).toMatchObject({ unlocks: ["trailblazer"], thuHach: 0 });
    expect(createPaths(db).resumable).toBe(false);
    expect(loadKey("save", db.store).value.recent[0]?.paths).toEqual(game.result);
  });
});

it("resumes with a local fallback and preserves the unknown skill during a room write", async () => {
  const {store,local} = memory();
  const {freshProgress} = await import("../../src/app/progress");
  const {encode,storageKey} = await import("../../src/app/storage");
  const paths = {...beginPath(start),skills:[...start.skills.slice(0,3),"future"]};
  store.setItem(storageKey("save"),encode("save",{...freshProgress(),paths:paths as unknown as PathRun},0));
  const host = createPaths({store,local});
  const room = host.start({...start,runId:"new"})!;
  expect(room.run.runId).toBe("voyage");
  expect(room.run.skills).toEqual(start.skills);
  expect(host.finish(room.activity,summary(battle(room)),full.slice(0,3),[])).toBe(true);
  expect(await host.flushed()).toBe(true);
  expect(loadKey("save",store).value.paths).toMatchObject({skills:paths.skills,phase:"fork"});
  host.dispose();
});

it("preserves an unsupported route and preset without feeding them to the simulator", async () => {
  const {store,local} = memory();
  const {freshProgress,migrateProgress} = await import("../../src/app/progress");
  const {encode,storageKey} = await import("../../src/app/storage");
  const paths = {...choosePath(entrance(),"risk"),preset:"expert",route:["swift"]};
  const raw = {...freshProgress(),paths};
  const saved = migrateProgress(raw);
  expect(saved).toMatchObject(raw);
  store.setItem(storageKey("save"),encode("save",saved!,0));
  const host = createPaths({store,local});
  expect(host.resumable).toBe(false);
  expect(host.start({...start,runId:"new"})?.run.runId).toBe("new");
  expect(await host.flushed()).toBe(true);
  expect(loadKey("save",store).value.paths?.runId).toBe("new");
  expect(JSON.parse(store.getItem(storageKey("save")+".quarantine")!)).toContain(encode("save",saved!,0));
});
