import { describe, expect, it } from "vitest";
import { loadMatch, optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { exportProgress, importProgress, saveResult } from "../../src/app/save";
import { compareDaily, rememberDay, shortSummary, suggestPractice } from "../../src/app/short-records";
import { createShortScore, earnsSeal, scoreShort } from "../../src/app/short-score";
import { openShortSession, shortLoadout, utcDay } from "../../src/app/short-session";
import { loadKey } from "../../src/app/storage";
import { activityStage, selectMode, STAGES } from "../../src/content/data/stage-m0a";
import { BORROWED_V1, validDay, type ShortActivity, type Threshold } from "../../src/content/data/short-modes";
import { M0A_WAVES } from "../../src/content/data/waves";
import type { Grade, SimEvent, SlotId } from "../../src/content/types";
import { coldDeck } from "../typing/world-fixture";

const today = Date.UTC(2026, 11, 26, 23, 59, 59);
const daily = selectMode("daily-trial");
const twin = selectMode("twin-tide");
const open = (time = today, threshold: Threshold = 80, last = 0) => openShortSession(daily, time, last, threshold, 13, "one")!;
const word = (slot: SlotId, grade: Grade = "good", seat = 0, activity = "typing-skill") =>
  ({ type: "word-complete", slot, grade, seat, activity, scored: false } as SimEvent);
const sample = (good: number, total: number) => ({ good, total, slots: [] });
const four = [sample(12, 16), sample(16, 17), sample(10, 14), sample(24, 28)];

function header() {
  const session = open();
  return loadMatch({ ...session, stage: activityStage(session.activity), mode: "survival", arena: "open", spawn: "front",
    skillMode: "slots", iceRain: "lotus", loadout: shortLoadout(), preset: "balanced", pacing: true, nowMs: today,
    records: coldDeck().map(w => ({ ...w, group: "new", level: 1 })), profile: { e: 35, a: 950, cv: 250 }, dueCount: 0, level: 2 }).header;
}

describe("registered side stages", () => {
  it("forces the daily kit, arena and UTC seed despite incompatible flags", () => {
    expect(optionsFromUrl("?mode=daily-trial&threshold=75&seed=1&spawn=ring&arena=fan&skills=talisman", false))
      .toMatchObject({ mode: "daily-trial", threshold: 75, seed: undefined, arena: "open", spawn: "front",
        four: BORROWED_V1, skillMode: undefined, review: false });
    expect(optionsFromUrl("?mode=daily-trial&threshold=76", false).threshold).toBe(80);
    expect(optionsFromUrl("?mode=twin-tide&borrow=1", false).four).toEqual(BORROWED_V1);
    expect(optionsFromUrl("?mode=twin-tide", false).four).toBeUndefined();
    expect(utcDay(today)).toBe(20261226);
    for (const [ms, last] of [[today, 4], [today + 1000, 5]] as const) {
      const session = open(ms);
      expect(session.seed).toBe(utcDay(ms));
      const stage = activityStage(session.activity);
      expect(stage.waves).toEqual([1, 2, 3, last].map(n => M0A_WAVES[n - 1]));
      expect(stage.boss).toBeNull();
      expect(STAGES[stage.id]).toBe(stage);
    }
  });
  it("accepts leap days and rejects impossible dates even when stage parity still matches", () => {
    expect(validDay(20280229)).toBe(true);
    for (const day of [20260229, 20260431, 20261301, 21000229, 20260100]) expect(validDay(day)).toBe(false);
    const h = header();
    const seed = 20261232;
    expect(() => createMatchRunner({ ...h, seed, activity: { ...h.activity!, id: "daily-trial",
      day: seed, threshold: 80, practiceOnly: false } })).toThrow(/activity/);
  });
  it("locks loadout, excludes new words, and checks replay metadata", () => {
    const h = header();
    expect(h.newWordAllowance).toBe(0);
    expect(h.deck).toHaveLength(40);
    expect(h.deck.every(w => w.assumed && w.group !== "new")).toBe(true);
    const r = createMatchRunner(h);
    r.send({ type: "loadout", seat: 0, guard: "ward", tamPhap: "tich-kiem" });
    expect(r.world.seats[0]!.loadout.tamPhap).toBe("kiem-tam");
    r.send({ type: "start" });
    for (let n = 0; n < 650; n++) r.tick();
    expect(replayCheck(r)).toMatchObject({ same: true, official: { same: true } });
    for (const patch of [{ rulesHash: "12345678" }, { seed: 20261227 }, { activity: undefined },
      { spawn: "ring" as const }, { activity: open(today, 75).activity }]) {
      expect(() => createMatchRunner({ ...h, ...patch })).toThrow(/activity/);
    }
  });
  it("keeps the original seed for retries and starts with a clean score", () => {
    const a = openShortSession(twin, today, 0, 80, 7, "a")!;
    const b = openShortSession(twin, today + 1000, 0, 80, 99, "b", a)!;
    expect(b).toMatchObject({ seed: 7, activity: { attempt: 2, runId: "b" } });
    expect(createShortScore(b.activity, 0).waves.map(w => w.total)).toEqual([0, 0]);
  });
});

describe("end-of-step goals", () => {
  it("counts repeated words, only personal skill words and no second use of a slot", () => {
    const s = createShortScore({ id: "twin-tide", v: 1, runId: "a", attempt: 1 }, 0);
    s.count("break", 1, [word(2)]);
    s.count("wave", 1, [word(1), word(1), word(3, "ok"), word(4, "good", 1), word(5, "perfect", 0, "review-card")]);
    s.count("wave", 2, [word(2, "perfect"), word(4, "flash")]);
    expect(s.waves[0]).toEqual({ slots: [1], good: 2, total: 3 });
    expect(s.result("victory", 2)).toMatchObject({ passed: false, message: "Wave 1 needs another skill" });
    const pass = createShortScore(s.activity, 0);
    pass.count("wave", 1, [word(1), word(2)]);
    pass.count("wave", 2, [word(1), word(3)]);
    expect(pass.result("victory", 2)).toMatchObject({ passed: true, bonus: false, slots: 4 });
    pass.count("wave", 1, [word(5)]);
    pass.count("wave", 2, [word(5)]);
    expect(pass.result("victory", 2).title).toBe("Versatile");
    expect(pass.result("defeat", 1).passed).toBe(false);
    expect(pass.result("retreat", 2).passed).toBe(false);
  });
  it("uses exact fractions, at least three attempts, and completed waves only", () => {
    for (const threshold of [75, 80] as const) {
      expect(earnsSeal(sample(2, 2), threshold)).toBe(false);
      expect(earnsSeal(sample(4, 5), threshold)).toBe(true);
      expect(earnsSeal(sample(12, 16), threshold)).toBe(threshold === 75);
      expect(earnsSeal(sample(threshold * 3 - 1, 300), threshold)).toBe(false);
      const a = open(today, threshold).activity;
      expect(scoreShort(a, four, "victory", 4).passed).toBe(threshold === 75);
      expect(scoreShort(a, four, "defeat", 3).passed).toBe(false);
      const perfect = Array(4).fill(sample(3, 3));
      expect(scoreShort(a, perfect, "victory", 4).title).toBe("Steady Hand");
      expect(scoreShort(a, perfect, "retreat", 2)).toMatchObject({ seals: 2, passed: false });
    }
  });
});

const row = (a: ShortActivity, id: string, waves = four): MatchSummary => ({
  id, mode: a.id, stage: activityStage(a).id, preset: "balanced", outcome: "victory", ticks: 100,
  waves: waves.length, kills: 4, words: 30, stars: 3, skills: [], thuHach: 0, endedMs: today + 1000,
  short: shortSummary(scoreShort(a, waves, "victory", waves.length), "abcdef01", true),
});
function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem(k: string, v: string) { data.set(k, v); return true; } };
}

describe("local personal records", () => {
  it("keeps twin records per preset, grants each title once and ignores abandoned runs", () => {
    const a = openShortSession(twin, today, 0, 80, 19, "t")!.activity;
    const twinRow = (id: string, slots: number[]) => {
      const waves = [1, 2].map(() => ({ good: slots.length, total: slots.length, slots }));
      return { ...row(a, id), waves: 2, short: shortSummary(scoreShort(a, waves, "victory", 2), "abcdef01", true) };
    };
    let save = settle(freshProgress(), twinRow("t", [1, 2, 3]));
    save = settle(save, twinRow("u", [2, 3, 4]));
    save = settle(save, twinRow("v", [1, 2]));
    save = settle(save, { ...twinRow("w", [1, 2]), preset: "relax" });
    save = settle(save, { ...twinRow("x", [1, 2, 3, 4, 5]), outcome: "retreat" });
    expect(save.short?.twin).toEqual({ balanced: 6, relax: 4 });
    expect(save.unlocks).toEqual(["twin-tide", "versatile"]);
    expect(save.thuHach).toBe(0);
  });
  it("orders by pass, seals, exact aggregate ratio, with ties and no time bonus", () => {
    const a = { passed: true, seals: 3, good: 12, total: 16 };
    expect(compareDaily(a, { ...a, good: 3, total: 4 })).toBe(0);
    expect(compareDaily(a, { ...a, passed: false, seals: 4 })).toBeGreaterThan(0);
    expect(compareDaily(a, { ...a, seals: 4, good: 0, total: 0 })).toBeLessThan(0);
    expect(compareDaily(a, { ...a, good: 0, total: 0 })).toBeGreaterThan(0);
    expect(compareDaily(a, { ...a, good: 13, total: 17 })).toBeLessThan(0);
  });
  it("records the opening day, separates both levels, and stores only one stamp across retries", async () => {
    const store = memory();
    const a = open();
    const perfect = Array(4).fill(sample(3, 3));
    for (const r of [row(a.activity, "a"), row(a.activity, "b"), row(open(today, 75).activity, "c"),
      row(a.activity, "d", perfect), row(a.activity, "d", perfect), row(a.activity, "e")]) {
      expect(await saveResult(r, store)).toBe(true);
      if (r.id === "b") expect(suggestPractice(loadKey("save", store).value, 20261226)).toBe(true);
    }
    const copy = memory();
    expect(await importProgress(exportProgress(store), copy)).toBe(true);
    const save = loadKey("save", copy).value;
    expect(save.recent.length).toBe(5);
    expect(save.short?.stamps).toEqual([20261226]);
    expect(save.unlocks).toEqual(["steady-hand"]);
    expect(save.stars).toEqual({});
    expect(save.short?.daily).toEqual({
      "20261226:75:balanced:1:abcdef01": { passed: true, seals: 3, good: 62, total: 75 },
      "20261226:80:balanced:1:abcdef01": { passed: true, seals: 4, good: 12, total: 12 },
    });
    const retry = openShortSession(daily, today + 1000, 20261226, 80, 1, "retry", a)!;
    expect(retry).toMatchObject({ seed: 20261226, activity: { practiceOnly: true } });
    expect(settle(save, row(retry.activity, "retry")).short).toEqual(save.short);
  });
  it("keeps the watermark on missing or reversed clocks and never stamps old practice", () => {
    const start = rememberDay(freshProgress(), 20261227);
    for (const ms of [NaN, today]) {
      const a = open(ms, 80, 20261227);
      expect(a.activity).toMatchObject({ practiceOnly: true, threshold: 75 });
      expect(settle(start, row(a.activity, "r")).short).toEqual(start.short);
    }
  });
});
