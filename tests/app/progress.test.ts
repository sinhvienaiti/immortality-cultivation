import { availableBattle, battleId, BLUESTONE } from "../../src/content/data/bluestone";
import { pathSession } from "../../src/content/data/paths";
import { huntSession } from "../../src/content/data/hunt";
import { describe, expect, it, vi } from "vitest";
import { exportProgress, importProgress, saveFinishedMatch, saveResult } from "../../src/app/save";
import { collectSkills, freshProgress, HISTORY_LIMIT, summarizeMatch, type MatchSummary } from "../../src/app/progress";
import { encode, loadKey, MAX_PROGRESS_CHARS, migrate, saveKey, storageKey, type KeyStore } from "../../src/app/storage";
import { loadReplays, MAX_REPLAY_BYTES, MAX_REPLAYS, saveReplay } from "../../src/app/replay-store";
import { createMatchRunner, officialCheck, rebuild } from "../../src/app/match";
import { createReplayHeader, matchRulesHash, optionsFromUrl } from "../../src/app/app";
import { openShortSession, shortLoadout } from "../../src/app/short-session";
import { MODES, selectMode, STAGES, THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { M0A_WAVES } from "../../src/content/data/waves";
import type { Replay, SimEvent } from "../../src/content/types";
import { coldDeck } from "../typing/world-fixture";
import legacyReplay from "../sim/fixtures/xa87-pre-radius-replay.json";

function memory(data = new Map<string, string>()) {
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, text: string) { data.set(key, text); return true; },
  };
}
const read = (s: KeyStore) => loadKey("save", s).value;
const key = storageKey("save");
const summary = (n: number, mode = "heart"): MatchSummary => ({
  id: "match-" + n, mode, stage: THANH_THACH_AI.id, preset: "balanced", outcome: "victory", stars: 2,
  ticks: 900, waves: 6, kills: n, words: 12, skills: ["van-kiem"], thuHach: 3, endedMs: n + 100,
});
const fixture = legacyReplay as Replay;

describe("progress generations", () => {
  it("resumes the first uncleared battle, never skips a lock and allows replays without duplicate keys", async () => {
    const s = memory();
    const play = (id: number, n: number, outcome: MatchSummary["outcome"]) =>
      saveResult({ ...summary(id, BLUESTONE), stage: battleId(n), outcome }, s);
    await play(10, 6, "victory");
    await play(11, 1, "defeat");
    await play(12, 1, "retreat");
    expect(read(s).unlocks).toEqual([]);
    for (let n = 1; n <= 6; n++) {
      expect(availableBattle(read(s).unlocks, 6)).toBe(n);
      expect(await play(n, n, "victory")).toBe(true);
      const saved = read(memory(s.data));
      expect(availableBattle(saved.unlocks)).toBe(Math.min(6, n + 1));
      expect(availableBattle(saved.unlocks, 1)).toBe(1);
    }
    await play(13, 1, "victory");
    await play(14, 6, "victory");
    expect(read(s).unlocks).toEqual([1, 2, 3, 4, 5, 6].map(battleId));
    expect(Object.keys(read(s)).sort()).toEqual([...Object.keys(freshProgress()), "cultivation"].sort());
    expect(read(s).cultivation).toEqual({ tenth: 0, complete: false, skills: {}, paths: {} });
    expect(read(s).tuVi).toBe(0);
  });

  it("upgrades v1 in place without losing a balance, a skill or a paid wave", async () => {
    const store = memory();
    const old = { v: 1, realm: 2, tuVi: 42, thuLau: 3, vanKhi: 4, thuHach: 7, stars: { a: 3 },
      mechLevels: { "kiem-thung": 1 }, congPhap: [{ id: "kiem", tier: 1, points: 11, ngoChieu: null }],
      phapBao: { id: "sword", level: 2 }, daoQua: ["one"], wavesPaid: { a: [1, 2] } };
    store.data.set(key, JSON.stringify(old));
    expect(read(store)).toEqual({ ...freshProgress(), ...old, v: 2 });
    expect(await saveResult(summary(1), store)).toBe(true);
    expect(read(store)).toMatchObject({ ...old, v: 2, revision: 1, thuHach: 10, path: null, unlocks: [], createdMs: 101 });
    expect(store.data.get(key)).toBe(JSON.stringify(old));
    expect(await importProgress(JSON.stringify(old), store)).toBe(true);
    expect(read(store).thuHach).toBe(7);
  });

  it("round-trips a single file and rejects damaged, oversized and future files without replacing progress", async () => {
    const store = memory(), target = memory();
    expect(await saveKey("save", { ...freshProgress(), unlocks: ["sword"], path: "metal" }, 0, store)).toBe(true);
    await saveResult(summary(1), store);
    const file = exportProgress(store);
    expect(file).not.toMatch(/deck|trialKeys|profile|email|wordId|loadout/);
    await saveResult(summary(2), target);
    expect(await importProgress(file, target)).toBe(true);
    expect(read(target)).toEqual(read(store));
    expect(await importProgress(file, target)).toBe(true);
    expect(read(target).thuHach).toBe(3);
    const before = exportProgress(target);
    for (const bad of ["{", '{"v":1}', '{"v":3}', " ".repeat(MAX_PROGRESS_CHARS + 1), file.replace("metal", "water"),
      encode("save", { ...read(store), thuHach: -1 }, 0), encode("save", { ...read(store), path: "private@mail" }, 0)]) {
      expect(await importProgress(bad, target)).toBe(false);
      expect(exportProgress(target)).toBe(before);
    }
  });

  it("retains exactly three revisions and falls through both checksum and JSON corruption", async () => {
    const s = memory();
    for (let i = 1; i <= 5; i++) expect(await saveResult(summary(i), s)).toBe(true);
    const slots = [...s.data].sort((a, b) => JSON.parse(b[1]).revision - JSON.parse(a[1]).revision);
    expect(slots.map(([, text]) => JSON.parse(text).revision)).toEqual([5, 4, 3]);
    s.data.set(slots[0]![0], slots[0]![1].replace('"thuHach":15', '"thuHach":19'));
    expect(read(s).revision).toBe(4);
    s.data.set(slots[1]![0], "{");
    expect(read(s).revision).toBe(3);
    expect(await saveResult(summary(6), s)).toBe(true);
    expect(read(s)).toMatchObject({ revision: 4, thuHach: 12 });
  });

  it("recovers after power loss during the one write and refuses a blocked read or full storage", async () => {
    const s = memory();
    for (let i = 1; i <= 3; i++) await saveResult(summary(i), s);
    const before = exportProgress(s);
    const interrupted = { ...s, commitItem(k: string, text: string) {
      s.data.set(k, text.slice(0, -12));
      throw new Error("interrupted");
    } };
    expect(await saveResult(summary(4), interrupted)).toBe(false);
    expect(exportProgress(memory(s.data))).toBe(before);
    for (const failure of [{ readItem: () => undefined }, { commitItem: () => false },
      { commitItem: () => { throw new Error("quota"); } }]) {
      expect(await saveResult(summary(4), { ...s, ...failure })).toBe(false);
      expect(exportProgress(s)).toBe(before);
    }
    s.data.set(key, '{"v":99}');
    expect(await saveResult(summary(4), s)).toBe(false);
    expect(s.data.get(key)).toBe('{"v":99}');
  });

  it("prioritizes the settlement under quota pressure", async () => {
    const s = memory();
    await saveResult(summary(1), s);
    expect(await saveReplay("first", fixture, s)).toBe(true);
    const limited = { ...s, commitItem(k: string, text: string) {
      const used = [...s.data.entries()].reduce((n, [id, value]) => n + (id === k ? 0 : value.length), 0);
      return used + text.length < 3000 && s.setItem(k, text);
    } };
    expect(await saveResult(summary(2), limited)).toBe(true);
    expect(read(s).thuHach).toBe(6);
    expect(loadReplays(s)).toEqual([]);
  });

  it("two windows take the same lock before reading, merge independent results and ignore duplicate settlement", async () => {
    const a = memory(), b = memory(a.data);
    let held = false;
    let queue = Promise.resolve();
    const request = vi.fn((name: string, action: () => boolean) => {
      expect(name).toBe(key);
      const result = queue.then(() => {
        held = true;
        try { return action(); } finally { held = false; }
      });
      queue = result.then(() => {});
      return result;
    });
    const tab = (store: KeyStore) => ({ ...store, readItem(k: string) {
      if (!held) throw new Error("stale read outside lock");
      return store.getItem(k);
    } });
    vi.stubGlobal("navigator", { locks: { request } });
    try {
      expect(await Promise.all([saveResult(summary(1), tab(a)), saveResult(summary(2, "survival"), tab(b)),
        saveResult(summary(1), tab(b))])).toEqual([true, true, true]);
      expect(request).toHaveBeenCalledTimes(3);
    } finally { vi.unstubAllGlobals(); }
    expect(read(a)).toMatchObject({ revision: 2, thuHach: 6, createdMs: 101, updatedMs: 102,
      records: { heart: { played: 1, won: 1, bestKills: 1 }, survival: { played: 1, bestKills: 2 } } });
    expect(read(b)).toEqual(read(a));
    expect(await saveKey("save", freshProgress(), 0, b)).toBe(false);
    expect(read(a).thuHach).toBe(6);
  });

  it("does not write without a working cross-window lock in a browser", async () => {
    const s = memory();
    vi.stubGlobal("window", {});
    vi.stubGlobal("navigator", {});
    try {
      expect(await saveResult(summary(1), s)).toBe(false);
      vi.stubGlobal("navigator", { locks: { request() { throw new Error("denied"); } } });
      expect(await saveResult(summary(1), s)).toBe(false);
      expect(s.data.size).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });

  it("bounds summaries independently of lifetime records", async () => {
    const s = memory();
    for (let n = HISTORY_LIMIT + 1; n > 0; n--) await saveResult(summary(n), s);
    expect(read(s).recent).toHaveLength(HISTORY_LIMIT);
    expect(read(s).records.heart).toMatchObject({ played: HISTORY_LIMIT + 1, bestKills: HISTORY_LIMIT + 1 });
  });
});

describe("registered stages and the existing Replay", () => {
  it("keeps the old stages and exposes both short modes", () => {
    expect(MODES.filter(m => !m.hidden).map(m => m.id)).toEqual(["heart", "survival", "twin-tide", "daily-trial", "king-hunt", "word-garden", "hidden-paths"]);
    for (const id of ["heart", "survival"] as const) expect(selectMode(id).stage).toBe(THANH_THACH_AI);
    expect(matchRulesHash(selectMode("heart").stage)).toBe("6b6e80f0");
    const survival = selectMode("survival");
    expect(matchRulesHash(survival.stage, { mode: survival.rules, arena: survival.arena })).toBe("6d37353d");
    expect(optionsFromUrl("?mode=twin-tide", true).mode).toBe("twin-tide");
    const sample = selectMode("twin-tide", true);
    expect(sample.stage.waves).toEqual([M0A_WAVES[3], M0A_WAVES[5]]);
    expect(sample.stage.boss).toBeNull();
    expect(STAGES[sample.stage.id]).toBe(sample.stage);
  });

  it.each(MODES.filter(row => row.rules !== "study"))("defers the log copy and recovers world and local hashes for $id", async row => {
    const m = selectMode(row.id, true);
    const session = m.paths ? pathSession("run", 7, [], 0) : m.hunt ? huntSession("run", 7, 0, 1) : openShortSession(m, Date.UTC(2026, 11, 26), 0, 80, 7, "run");
    const variant = { mode: m.rules, arena: m.arena, spawn: m.spawn,
      ...(session ? { activity: session.activity, loadout: shortLoadout(), fourSkills: true as const, iceRain: "lotus" as const }
        : { loadout: { guard: "ward", tamPhap: "kiem-tam" } as const }) };
    const header = createReplayHeader({ seed: session?.seed ?? 7, stage: m.stage, preset: "balanced", ...variant,
      pacing: true, profile: { e: 35, a: 950, cv: 250 }, level: 1, dueCount: 0, records: [], nowMs: 10 },
      coldDeck(session ? 0 : 8), session ? 0 : 8, 1000, matchRulesHash(m.stage, variant));
    const runner = createMatchRunner(header);
    runner.send({ type: "start" });
    for (let i = 0; i < 801; i++) {
      if (i === 420) runner.input({ type: "arrows", mask: 4 });
      if (i === 500) runner.send({ type: "key", letter: 0, seat: 0, aim: null, origin: { x: 0, z: 0 }, ms: 123456789 });
      runner.tick();
      runner.drain();
    }
    runner.recordTrialKeys({ uid: 1, seat: 0, keys: [{ key: "private", atMs: 77 }], vocabVersion: 1, textsVersion: null });
    runner.stop();
    const store = memory();
    const result = summarizeMatch(runner.world, m, 0, "retreat", 0, new Set(["van-kiem"]), "run", 1000);
    expect(result.thuHach).toBe(m.reward === "none" ? 0 : 1);
    const replay = vi.fn(runner.replay);
    const pending = saveFinishedMatch(result, { replay }, store);
    expect(replay).not.toHaveBeenCalled();
    expect(store.data.size).toBe(0);
    expect(await pending).toEqual({ progress: true, replay: true });
    expect(read(store).recent).toEqual([result]);
    const saved = loadReplays(memory(store.data))[0]!.replay;
    expect(JSON.stringify(saved)).not.toMatch(/private|trialKeys|123456789/);
    expect(saved.tail).toEqual(runner.tail);
    const copy = rebuild(saved.header, saved.body, saved.tail.at(-1)!.tick, false);
    copy.stop();
    expect(copy.hashes()).toEqual(runner.hashes());
    expect(copy.tail).toEqual(saved.tail);
    expect(officialCheck(copy)?.same).toBe(true);
  });

  it("stores the old replay with its original rules and both checkpoints", async () => {
    const s = memory();
    expect(await saveReplay("old", fixture, s)).toBe(true);
    const saved = loadReplays(s)[0]!.replay;
    expect(saved.header.rulesHash).toBe("5a79675d");
    for (const end of saved.tail) {
      const copy = rebuild(saved.header, saved.body.filter(e => e.tick < end.tick), end.tick, false);
      expect(copy.hashes()).toEqual({ world: end.world, local: end.local });
    }
  });

  it("keeps a mid-tick retreat replayable up to its last complete checkpoint", async () => {
    const s = memory();
    const runner = rebuild(fixture.header, fixture.body, 1201, false);
    runner.send({ type: "backspace", seat: 0 });
    runner.stop();
    expect(runner.tail.at(-1)?.tick).toBe(1200);
    expect(await saveReplay("partial", runner.replay(), s)).toBe(true);
    const { header, body, tail } = loadReplays(s)[0]!.replay;
    expect(body.every(e => e.tick < 1200)).toBe(true);
    const copy = rebuild(header, body, 1200, false);
    expect(copy.tail).toEqual(tail);
    expect(officialCheck(copy)?.same).toBe(true);
    expect(await saveFinishedMatch(summary(1), { replay: () => ({ ...fixture, tail: [] }) }, s))
      .toEqual({ progress: true, replay: false });
    expect(read(s).recent).toEqual([summary(1)]);
  });

  it("caps count and bytes, rejects oversize without evicting and ignores corruption", async () => {
    const s = memory();
    for (let n = 0; n <= MAX_REPLAYS; n++) expect(await saveReplay(String(n), fixture, s)).toBe(true);
    expect(loadReplays(s).map(e => e.id)).toEqual(["5", "4", "3", "2", "1"]);
    const large = { ...fixture, body: Array(12000).fill(fixture.body[0]!) };
    expect(await saveReplay("big", large, s)).toBe(true);
    expect(await saveReplay("next", large, s)).toBe(true);
    expect(loadReplays(s).map(e => e.id)).toEqual(["next"]);
    expect(await saveReplay("oversize", { ...large, body: [...large.body, ...large.body] }, s)).toBe(false);
    const [k, text] = [...s.data][0]!;
    expect(text.length * 2).toBeLessThanOrEqual(MAX_REPLAY_BYTES);
    s.data.set(k, text.replace("5a79675d", "00000000"));
    expect(loadReplays(s)).toEqual([]);
  });

  it("records only resolved personal casts, once per skill", () => {
    const cast = { tick: 7, type: "cast", state: "resolved", seat: 0, slot: 5, skill: "van-kiem", wordId: "ignored",
      actionId: 1, origin: { x: 0, z: 0 } } as const satisfies SimEvent;
    const used = new Set<string>();
    collectSkills(used, [cast, cast, { ...cast, seat: 1, skill: "frost-lance" },
      { ...cast, skill: "lac-kiem-tran", state: "held" }, { ...cast, state: "fizzled", skill: "frost-lance" }], 0);
    expect([...used]).toEqual(["van-kiem"]);
  });
});
