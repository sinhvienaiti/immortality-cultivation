import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GOALS, type GoalId } from "../../src/content/data/goals";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { EventOf, Replay, SimEvent } from "../../src/content/types";
import { countGoals, collectGoalEvents } from "../../src/app/goal-counter";
import { activeGoals, goalBoard, eligibleBattle, goalAccess, goalTotals, markGoalsSeen, newlyEarned, planGoals, validGoals,
  type GoalAccess, type GoalProgress } from "../../src/app/goals";
import { freshProgress, migrateProgress, playedCount, settle, type MatchSummary } from "../../src/app/progress";
import { saveFinishedMatch, saveResult } from "../../src/app/save";
import { encode, loadKey, storageKey } from "../../src/app/storage";
import { loadReplays } from "../../src/app/replay-store";
import { createMatchRunner, rebuild } from "../../src/app/match";
import fixture from "../sim/fixtures/xa87-pre-radius-replay.json";

const day = 86400000, monday = Date.UTC(2026, 11, 21);
const access: GoalAccess = { shortWords: true, longWords: true, ward: true, picks: 6, mechanisms: 3, talisman: true, posture: true, numbered: true, boss: "tuong-lieu" };
const plan = (d = 0, p?: GoalProgress, a = access) => planGoals(p, monday + d * day, a);
const summary = (id = "one", endedMs = monday + 1): MatchSummary => ({
  id, endedMs, mode: "survival", stage: "s", outcome: "victory", preset: "balanced",
  ticks: 10, waves: 1, kills: 1, skills: [], words: 1, stars: 1, thuHach: 2,
});
function memory(data = new Map<string, string>()) {
  return { data, getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, value: string) { data.set(k, value); return true; } };
}
function event<T extends SimEvent["type"]>(type: T, fields: Partial<EventOf<T>> = {}): SimEvent {
  return { tick: 1, type, ...fields } as SimEvent;
}
const start = (wave = 1) => event("wave-start", { wave });
const end = (wave = 1) => event("wave-end", { wave });
const phase = event("phase", { phase: "wave" });
const word = (wordId: string, extra: Partial<EventOf<"word-complete">> = {}) => event("word-complete",
  { wordId, seat: 0, channel: "typing", activity: "typing-skill", text: "garden", grade: "good", errors: 0, slot: 1, ...extra });
const words = (n: number, offset = 0) => Array.from({ length: n }, (_, i) => word("w" + (offset + i)));
const cast = (actionId: number, slot: EventOf<"cast">["slot"]) => event("cast", { seat: 0, actionId, slot, state: "resolved" });
const block = (wardId = 1) => event("ward", { seat: 0, stage: "block", wardId });
const pick = (n: number) => event("card-pick", { seat: 0, pick: n, id: ("c" + n) as EventOf<"card-pick">["id"] });
const ticket = (events: SimEvent[], d = 0, playedAtOpen = 0) => ({
  plan: plan(d), evidence: countGoals([phase, start(), ...events], "victory"), playedAtOpen,
});

describe("xd04 sections 6 and 7", () => {
  const doc = readFileSync(new URL("../../../../docs/games/tu-tien/design/CHUONG_MUC_TIEU.md", import.meta.url), "utf8");
  const table = doc.split("## 6. ")[1]!.split("## 8. ")[0]!.split("\n").filter(line => /^\| [ADW]\d\d \|/.test(line))
    .map(line => line.split("|").slice(1, -1).map(cell => cell.trim()));
  const mins = [1,5,8,3,1,3,3,1,1,1, 6,2,4,3,2,1,2,3,1,2, 1,3,2,3,5,1,1,1,3,1, 1,2,1,1,1,2,4,2,2,5,
    6,4,3,2,2,1,1,1,2,1, 12,20,5,3,5,2,3,3,2,3];
  it("includes every row exactly once, with only the nine activity rows disabled", () => {
    expect(table).toHaveLength(60);
    expect(GOALS.map(g => g.id)).toEqual(table.map(row => row[0]));
    expect(GOALS.filter(g => g.enabled)).toHaveLength(51);
  });
  for (const [i, [id, name, , rule, reward]] of table.entries()) it(id + " " + name, () => {
    expect(GOALS[i]).toMatchObject({ id, name, min: mins[i], enabled: !rule!.includes("chờ xa264"),
      reward: reward === "Danh" ? "title" : reward ?? (id![0] === "D" ? "practice-mark" : "three-ways") });
    if (id === "A27") expect(GOALS[i]!.description).toBe("Defeat Thiết Bối Lang Vương and win.");
    else expect(GOALS[i]!.description).toMatch(/^[ -~]+$/);
  });

  it("meets every active threshold with its evidence, including the paired events", () => {
    const events: SimEvent[] = [phase, start(), word("short", { text: "cat", errors: 1 }),
      word("two", { slot: 2, grade: "flash" }), word("three", { slot: 3 }),
      ...[1,2,3].map(i => word("p" + i, { grade: "perfect" })), ...words(22),
      word("elite", { activity: "typing-elite" }), word("general", { activity: "typing-elite" }),
      block(), cast(1, 1), block(), block(2), cast(2, 2), cast(3, 3), cast(4, "seal"),
      event("posture", { stage: "break" }), event("posture", { stage: "break" }), end(),
      ...[2,3,4,5].flatMap(i => [start(i), word("wave"), cast(i * 10, 1), cast(i * 10 + 1, 2), end(i)]),
      ...["van-kiem", "hoi-kiem-ho-than", "frost-lance"].map(skill => event("hit",
        { seat: 0, amount: 1, skill: skill as EventOf<"hit">["skill"] })),
      event("card-renew", { seat: 0, pick: 1 }), pick(1), pick(2), pick(3),
      ...(["built","upgraded","trigger"] as const).map(stage => event("mechanism", { stage, slot: 0, mech: "kiem-thung" })),
      event("mechanism", { stage: "upgraded", slot: 1 }),
      event("talisman-pickup", { seat: 0, uid: 5 }), event("realm-close", { ownerSeat: 0, uid: 5, accBps: 10000 }),
      event("still-mind", { seat: 0, stage: "pulse" }), event("phase", { phase: "boss", tick: 2 }),
      word("boss", { activity: "typing-boss", tick: 2 })];
    for (const [serial, species] of (["thach-thu", "phong-lang", "nham-vien", "thiet-giap-tru", "hoa-nha", "hoa-nha", "hoa-nha",
      "lang-dau-dan", "thiet-boi-lang-vuong", "tuong-lieu"] as const).entries()) {
      const beast = { slot: 1, serial };
      events.push(event("spawn", { beast, summoned: serial < 3 }), event("death", { beast, species, by: "slot1", clusterDone: !serial }));
    }
    const { counts } = countGoals(events, "victory");
    for (const g of GOALS) expect((counts[g.id] ?? 0) >= g.min, g.id).toBe(g.enabled);
    const lost = countGoals(events, "defeat", 0, true).counts;
    expect(lost).toMatchObject({ A01: counts.A01, A10: 0, A26: 0, A27: 0, A28: 0 });
    expect(lost.A16).toBeUndefined();
    expect(countGoals(events, "retreat").counts).toEqual({});
  });

  it("uses end-of-tick phase, local typing and unbroken wave windows", () => {
    const events = [phase, start(), word("late"), event("phase", { phase: "break" })];
    expect(countGoals(events, "defeat").counts.A01).toBeUndefined();
    const c = countGoals([phase, start(), word("a", { seat: 1 }), word("a", { activity: "review-card" }),
      word("x", { errors: 1 }), word("y", { slot: 2 }), end(2), end(), start(2),
      word("a", { slot: 3 }), word("b", { slot: null }), word("c", { slot: 1 }), word("d", { slot: 2 }),
      word("e", { slot: 3, grade: "ok" }), ...words(3)], "defeat").counts;
    expect(c).toMatchObject({ A01: 10, A02: 9, A11: 4, A12: 1, A14: 2, W05: 1, D08: 1 });
  });

  it("checks identities and order, excluding held casts, duplicate kills and sold mechanisms", () => {
    const beast = { slot: 1, serial: 2 };
    const kill = event("death", { beast, species: "hoa-nha", by: "slot2" });
    const c = countGoals([block(), event("cast", { seat: 0, state: "held", slot: 2, actionId: 1 }),
      cast(1, 2), cast(1, 1), cast(2, 1), block(), cast(3, "seal"), cast(4, 1),
      event("spawn", { summoned: true, beast: { ...beast, serial: 1 } }), kill, kill,
      event("hit", { amount: 0, seat: 0, skill: "van-kiem" }), event("hit", { seat: 1, skill: "van-kiem", amount: 3 }),
      pick(1), event("card-renew", { seat: 0, pick: 1 }), pick(2), pick(2),
      ...(["built","sold","trigger"] as const).map(stage => event("mechanism", { slot: 1, mech: "kiem-thung", stage })),
      event("talisman-pickup", { seat: 0, uid: 1 }), event("realm-close", { ownerSeat: 1, uid: 1, accBps: 10000 }),
      event("realm-close", { ownerSeat: 0, uid: 2, accBps: 9999 })], "defeat").counts;
    expect(c).toMatchObject({ A07: 2, A17: 1, A18: 0, A20: 1, A22: 1, A29: 2, W08: 2 });
    for (const k of ["A19","A24","A30","A31","A33","A35"] as const) expect(c[k]).toBeUndefined();
    expect(countGoals([block(), cast(7, 2), block(), cast(7, 2), cast(8, 1)], "defeat").counts.A19).toBe(1);
  });
});

describe("periods and settlement", () => {
  it("rotates from Monday UTC and skips unavailable content without duplicates", () => {
    expect(plan(0)).toMatchObject({ daily: ["D01","D06"], weekly: ["W01","W02","W06"] });
    expect(plan(1).daily).toEqual(["D02","D07"]);
    expect(plan(3).daily).toEqual(["D04","D06"]);
    expect(plan(7).weekly).toEqual(["W02","W03","W06"]);
    expect(plan(21).weekly).toEqual(["W04","W05","W07"]);
    expect(plan(28).weekly).toEqual(["W05","W01","W08"]);
    const limited = { ...access, picks: 1, ward: false, mechanisms: 0, talisman: false, posture: false };
    expect(plan(0, undefined, limited)).toMatchObject({ daily: ["D01","D07"], weekly: ["W01","W02","W03"] });
    const hidden = activeGoals(undefined, plan(0, undefined, limited)).map(g => g.id);
    for (const id of ["A08","A29","A31","A32","A33","A34","A35","W08","D06"] as GoalId[]) expect(hidden).not.toContain(id);
    const heart = goalAccess((fixture as Replay).header, THANH_THACH_AI);
    expect(heart).toMatchObject({ picks: 0, ward: true, talisman: false, numbered: false });
    for (let i = 0; i < 35; i++) {
      const choice = plan(i, undefined, { ...limited, picks: 0 });
      expect(new Set([...choice.daily, ...choice.weekly]).size).toBe(5);
      expect(choice.daily[1]).toBe("D08");
      expect(choice.weekly.every(id => /^W0[1-5]$/.test(id))).toBe(true);
    }
  });

  it("excludes non-live, assisted and multi-seat runs and skips unavailable words", () => {
    const h = (fixture as Replay).header;
    expect(eligibleBattle(h, "live")).toBe(true);
    for (const source of ["sample", "test", "replay"] as const) expect(eligibleBattle(h, source)).toBe(false);
    expect(eligibleBattle({ ...h, devTools: true }, "live")).toBe(false);
    expect(eligibleBattle({ ...h, seats: [{ ...h.seats[0]!, human: false }] }, "live")).toBe(false);
    expect(eligibleBattle({ ...h, seats: [...h.seats, ...h.seats] }, "live")).toBe(false);
    const limited = { ...access, longWords: false, picks: 0, ward: false, posture: false };
    expect(plan(3, undefined, limited).daily).toEqual(["D05","D08"]);
    expect(plan(14, undefined, limited).weekly).toEqual(["W04","W05","W01"]);
  });

  it("locks at entry, caps both awards, handles Monday, skipped weeks and clock rollback", () => {
    const full = [...words(24), block(), block(2), block(3), end(), event("posture", { stage: "break" })];
    let s = settle(freshProgress(), summary("late", monday + day * 7 + 1), ticket(full, 7 - 1 / day));
    expect(s.goals?.weeks).toBe(0);
    s = settle(s, summary("late-again", monday + day * 7 + 2), ticket(full, 7 - 1 / day));
    expect(s.goals).toMatchObject({ day: monday / day + 6, marks: 1, weeks: 1, seasonWeeks: 1 });
    expect(goalTotals(s.goals, plan(7, s.goals))).toMatchObject({ daily: 0, weekly: 0 });
    s = settle(s, summary("next"), ticket(full, 7));
    s = settle(s, summary("again"), ticket(full, 7));
    expect(s.goals).toMatchObject({ marks: 2, weeks: 2, souvenirs: 1, seasonWeeks: 2 });
    expect(plan(0, s.goals).day).toBe(monday / day);
    s = settle(s, summary("old-tab"), ticket(full, 0));
    expect(s.goals).toMatchObject({ day: monday / day + 7, marks: 3, weeks: 2, souvenirs: 1 });
    s = settle(s, summary("skip"), ticket(full, 35));
    s = settle(s, summary("skip-again"), ticket(full, 35));
    expect(s.goals).toMatchObject({ marks: 4, weeks: 3, souvenirs: 1, seasonWeeks: 1 });
    expect(validGoals(s.goals)).toBe(true);
  });

  it("unions weekly IDs but does not join a daily, a streak, different cards or W08 across matches", () => {
    let s = freshProgress();
    for (let i = 0; i < 4; i++) s = settle(s, summary("w" + i), ticket(words(5, i * 3)));
    expect(s.goals!.rows).toMatchObject({ A02: { value: 5 }, A03: { value: 5 }, A11: { value: 5 },
      D01: { value: 5, earnedMs: null }, W01: { value: 12 }, W02: { value: 20 } });
    expect(s.goals!.distinct).toEqual([]);
    expect(s.goals!.weeks).toBe(1);
    for (let i = 0; i < 2; i++) s = settle(s, summary("p" + i), ticket([pick(i + 1), pick(i + 2)], 28));
    expect(s.goals!.rows).toMatchObject({ A29: { value: 2 }, W08: { value: 2, earnedMs: null } });
    expect(s.goals!.rows.W01).toBeUndefined();
    const first = settle(freshProgress(), summary(), ticket([...words(6), block()]));
    expect(first.goals!.marks).toBe(1);
    expect(first.goals!.latest).toEqual(expect.arrayContaining(["D01","D06"]));
    expect(settle(first, { ...summary("quit"), outcome: "retreat" }, ticket(words(30))).goals).toBe(first.goals);
  });

  it("keeps rewards cosmetic and orders up to three unseen rows by reward then ID", () => {
    const events = [...words(8), block(), event("posture", { stage: "break" })];
    const s = settle(freshProgress(), summary(), ticket(events));
    const { goals, settledIds, ...rest } = s;
    expect(settledIds).toEqual(["one"]);
    expect(rest).toEqual(settle(freshProgress(), summary()));
    const top = newlyEarned(goals, "one").map(g => g.id);
    expect(top).toEqual(["A02","A01","A10"]);
    const seen = markGoalsSeen(goals!, top, "one");
    expect(migrateProgress({ ...s, goals: seen })?.goals?.rows.A01).toEqual({ value: 1, earnedMs: monday + 1, seen: true });
    expect(newlyEarned(seen, "one")).toEqual([]);
    expect(newlyEarned(goals, "other")).toEqual([]);
    expect(activeGoals(seen, plan()).some(g => g.id === "A02")).toBe(false);
  });

  it("loads pre-goal v2 and v1, repairs damaged rows and commits once even across windows, reload and eviction", async () => {
    const s = memory(), base = freshProgress();
    const { revision, createdMs, updatedMs, recent, records, unlocks, path, ...legacy } = base;
    expect(migrateProgress({ ...legacy, v: 1 })).toEqual(base);
    s.data.set(storageKey("save"), encode("save", base, 0));
    expect(loadKey("save", s)).toEqual({ from: "key", value: base });
    const t = ticket(words(5));
    await Promise.all([saveResult(summary(), s, t), saveResult(summary(), memory(s.data), t)]);
    await saveResult(summary(), memory(s.data), t);
    const saved = loadKey("save", s).value;
    expect(saved).toMatchObject({ revision: 1, thuHach: 2, goals: { rows: { W02: { value: 5 } } } });
    expect(migrateProgress({ ...saved, future: 0 })).toMatchObject({ v: 3, future: 0 });
    for (const goals of [null, {}, { ...saved.goals, rows: { A01: -1 } }, { ...saved.goals, distinct: [] },
      { ...saved.goals, latest: ["W10"] }]) {
      const repaired = migrateProgress({ ...saved, goals })!;
      expect(repaired.thuHach).toBe(2);
      if (goals) expect(validGoals(repaired.goals)).toBe(true);
    }
    let later = saved;
    for (let i = 0; i < 35; i++) later = settle(later, summary("m" + i), ticket([], 0, playedCount(later)));
    expect(settle(later, summary(), t)).toBe(later);
  });

  it("recounts the saved replay with identical hashes and no second write", async () => {
    const run = createMatchRunner((fixture as Replay).header);
    const events: SimEvent[] = [];
    run.send({ type: "start" });
    let typed = false;
    while (!run.finished && run.world.tick < 30000) {
      if (!typed && run.world.phase === "wave") {
        const live = run.world.words.live.find(w => w.state === "ready" && w.kind === "slot" && w.kitSlot >= 0);
        if (live) {
          for (const ch of live.text) run.send({ type: "key", seat: 0, letter: ch.charCodeAt(0) - 97,
            aim: null, origin: { x: 0, z: 0 }, ms: 123 });
          typed = true;
        }
      }
      run.tick();
      collectGoalEvents(events, run.drain());
    }
    expect(run.world.phase).toBe("defeat");
    const evidence = countGoals(events, "defeat");
    expect(evidence.counts.A01).toBe(1);
    const store = memory();
    const saved = await saveFinishedMatch({ ...summary(), outcome: "defeat", ticks: run.world.tick }, run, store,
      { evidence, plan: plan(), playedAtOpen: 0 });
    expect(saved).toEqual({ progress: true, replay: true });
    const { header, body, tail } = loadReplays(store)[0]!.replay;
    const copy = rebuild(header, body, tail.at(-1)!.tick, false);
    expect(copy.hashes()).toEqual(run.hashes());
    expect(copy.tail).toEqual(run.tail);
    expect(countGoals(copy.drain(), "defeat")).toEqual(evidence);
    expect(loadKey("save", store).value.revision).toBe(1);
  });
});

it("shows the pinned five goals including finished tasks and battle counters", () => {
  const battle = ticket([...words(6), block()]);
  const p = settle(freshProgress(), summary(), battle).goals!;
  const board = goalBoard(p, battle.plan);
  expect(board.daily.map(g => g.id)).toEqual(battle.plan.daily);
  expect(board.daily.map(g => g.done)).toEqual([true, true]);
  expect(board.weekly.map(g => g.id)).toEqual(battle.plan.weekly);
  expect(goalBoard(p, plan(7)).daily.every(g => !g.done && !g.value)).toBe(true);
  const w = ticket([pick(1), pick(2), pick(3)], 28);
  const saved = settle(freshProgress(), summary("pick"), w);
  const row = goalBoard(saved.goals, w.plan).weekly.find(g => g.id === "W08");
  expect(row).toMatchObject({ value: 1, min: 2, done: false });
  expect(row).toMatchObject(activeGoals(saved.goals, w.plan).find(g => g.id === "W08")!);
});

describe("Classic souls", () => {
  const counted = (events: SimEvent[]) => {
    const kept: SimEvent[] = [];
    collectGoalEvents(kept, [phase, start(), ...events, end()]);
    return countGoals(kept, "victory", 0, false, true);
  };

  it("uses three lengths for Changing Hands and never counts the free sword as a key", () => {
    const typed = ["tea", "snow", "river"].map(text => word(text, { text, slot: 2 }));
    const automatic = [block(), cast(1, 1), cast(2, 1), cast(3, 1)];
    const hit = (by: "slot1" | "slot2", serial: number) => event("death", {
      by, species: "hoa-nha", beast: { slot: 1, serial },
    });
    const first = counted([...typed, ...automatic, hit("slot1", 1)]).counts;
    expect(first).toMatchObject({ A14: 3, A19: 1, D05: 0, A07: 0, D08: 1, W05: 1 });
    expect(first.W04).toBeUndefined();
    expect(first.A22).toBeUndefined();
    expect(counted([...automatic, cast(4, 2), cast(5, 3), cast(6, 5), hit("slot2", 2)]).counts)
      .toMatchObject({ A07: 3, D05: 3, W04: 1, A22: 1 });
    expect(counted([word("a"), word("b"), word("c")]).counts.A14).toBe(1);
  });

  it("awards golden equivalents once and excludes errors even outside the blank", () => {
    const done = event("golden-done", { seat: 0, id: 7, tier: "Swift", hiddenErrors: 0 });
    expect(counted([done]).counts).toMatchObject({ A33: 1, A34: 1, A35: 1 });
    const wrong = event("golden-progress", { seat: 0, id: 7, result: "wrong" });
    expect(counted([wrong, done]).counts.A35).toBeUndefined();
    expect(countGoals([done], "victory").counts.A33).toBeUndefined();
    const planSoul = plan(0, undefined, { ...access, talisman: false, souls: true });
    const visible = activeGoals(undefined, planSoul);
    expect(visible.find(g => g.id === "A35")?.description).toContain("golden sentence");
    expect(visible.find(g => g.id === "A14")?.description).toContain("lengths");
    const result = { ...summary(), souls: 1 as const };
    const saved = settle(freshProgress(), result, { plan: planSoul, playedAtOpen: 0,
      evidence: counted([...words(13), done]) });
    expect(saved.goals!.rows.D01?.earnedMs).toBe(result.endedMs);
    expect(saved.goals!.rows.W01?.value).toBeGreaterThan(0);
    expect(settle(saved, result)).toBe(saved);
  });
});
