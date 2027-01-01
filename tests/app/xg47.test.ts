import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import { createGarden } from "../../src/app/garden";
import { loadDeckSource } from "../../src/app/learning";
import { freshProgress, HISTORY_LIMIT, migrateProgress, settle, summarizeMatch, type MatchSummary } from "../../src/app/progress";
import { activityStage, selectMode } from "../../src/content/data/stage-m0a";
import type { SimEvent, World } from "../../src/content/types";
import { showGarden } from "../../src/ui/garden-screen";
import { showModes } from "../../src/ui/mode-screen";
import { journeySummary } from "../../src/ui/path-screen";
import { createResults, harvestView } from "../../src/ui/results";
import { loadMatch } from "../../src/app/app";
import { createMatchRunner } from "../../src/app/match";
import { openShortSession, shortLoadout } from "../../src/app/short-session";
import { liveWordCap } from "../../src/typing/fallback";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
function screen(search = "") {
  const win: Window & typeof globalThis = new JSDOM("<main></main>", { url: "https://game.invalid/" + search }).window;
  return { win, host: win.document.querySelector("main")! };
}

it("does not pay the same chapter result twice after rotating history and reloading without goal evidence", () => {
  const row: MatchSummary = { mode: "chapter-1", stage: "bluestone-pass-1", id: "chapter-match", ticks: 1000,
    kills: 7, words: 8, preset: "balanced", endedMs: 1, waves: 5, stars: 3, outcome: "victory", skills: [], thuHach: 12 };
  let save = settle(freshProgress(), row);
  for (let i = 0; i < HISTORY_LIMIT; i++) save = settle(save, { ...row, id: "later-" + i });
  const copy = migrateProgress(JSON.parse(JSON.stringify(save)))!;
  expect(settle(copy, row).thuHach).toBe(copy.thuHach);
  expect(settle(copy, row)).toBe(copy);
});

it("falls back when a chapter vocabulary pack is nonempty but has no playable spellings", async () => {
  const source = await loadDeckSource(1, { loadEntries: async () => [
    { id: "phrase", en: "ice cream", vi: "kem", ipa: "", level: 1 },
  ] });
  expect(source.fallback).toBe(true);
  expect(source.records.some(r => r.level === 1)).toBe(true);
});

it.each(["king-hunt", "daily-trial", "twin-tide", "hidden-paths"] as const)("shows only the cores credited for %s", id => {
  const mode = selectMode(id);
  const world = { stage: mode.stage, header: { mode: "survival", activity: { id } }, preset: "balanced", stats: {},
    waves: { endedThrough: 2 }, economy: { wallets: [{ thuHach: 13, linhSa: 0 }] } } as unknown as World;
  const saved = summarizeMatch(world, mode, 0, "victory", 3, new Set(), "m", 42);
  expect(harvestView(world, 0, "victory", 3, null).rpg[3]?.value).toBe(String(saved.thuHach));
});

it.each(["daily-trial", "twin-tide"] as const)("reports a missed %s goal even after a combat victory", id => {
  const { win, host } = screen();
  const ui = createResults(host, { reduced: () => true });
  const stage = selectMode(id).stage;
  const world = { stage, header: { mode: "survival", activity: { id, threshold: 80 } }, phase: "victory", tick: 61,
    waves: { endedThrough: stage.waves.length } } as unknown as World;
  const events: SimEvent[] = [];
  for (let wave = 1; wave <= stage.waves.length; wave++) {
    const tick = wave * 10;
    events.push({ type: "phase", phase: "wave", wave, tick, endsAtTick: -1 });
    for (const [step, slot] of [1, 1, 2].entries()) events.push({ type: "word-complete", activity: "typing-skill", seat: 0, slot,
      grade: wave === 1 || slot === 1 ? "good" : "ok", tick: tick + step + 1 } as SimEvent);
    events.push({ type: "phase", phase: wave === stage.waves.length ? "victory" : "break", wave, tick: tick + 8, endsAtTick: -1 });
  }
  ui.onEvents([...events, { type: "victory", stars: 3, tick: 60 }], world);
  ui.frame(world, { local: { hp: 950, hpMax: 1000 } } as FrameInfo);
  expect(host.textContent).toContain(id === "daily-trial" ? "Earn 3 seals" : "Wave 2: Good+ in 2 slots");
  if (id === "twin-tide") {
    expect(host.textContent).toContain("Wave 1 · 2 slots");
    expect(host.textContent).toContain("Wave 2 · 1 slot");
  }
  expect(host.textContent).toContain("Play again");
  expect(host.querySelector(".ic-results")?.getAttribute("data-scene")).toBe("lose");
  expect(ui.revealing).toBe(false);
  ui.dispose();
  win.close();
});

it("does not blame missing seals when defeated at the Exit with five seals", () => {
  const message = journeySummary({ passed: false, bonus: false, seals: 5, awards: [1, 2, 2], route: ["risk","risk","safe"] });
  expect(message).not.toContain("need two seals");
});

it("keeps Twin Tide bests separate when switching difficulty", () => {
  const { host, win } = screen("?preset=balanced");
  const save = { ...freshProgress(), short: { lastDay: 0, stamps: [], twin: { relax: 9, balanced: 5 }, daily: {} } };
  const menu = showModes(host, save, "twin-tide", vi.fn(), vi.fn());
  expect(host.querySelector(".mode-info strong")!.textContent).toBe("Best 5 skill slots");
  win.history.replaceState(null, "", "?preset=relax");
  menu.resume();
  expect(host.querySelector(".mode-info strong")!.textContent).toBe("Best 9 skill slots");
  menu.dispose();
  win.close();
});

it.each(["day", "threshold", "preset", "pacing", "rules"] as const)("excludes Daily bests from another %s", field => {
  const { host, win } = screen("?preset=balanced&threshold=80");
  const now = Date.UTC(2026, 11, 28, 12);
  const session = openShortSession(selectMode("daily-trial"), now, 0, 80, 1, "test")!;
  const { header } = loadMatch({ ...session, mode: "survival", arena: "open", spawn: "front",
    stage: activityStage(session.activity), preset: "balanced", pacing: true, loadout: shortLoadout(),
    evenHits: 1, hitArea: 1, iceRain: "lotus", skillMode: "slots", profile: { e: 35, a: 950, cv: 250 },
    level: 1, dueCount: 0, nowMs: now, records: [] });
  const key = ["20261228", "80", "balanced", "1", header.rulesHash];
  const other = { day: "20261227", threshold: "75", preset: "relax", pacing: "0", rules: "aaaaaaaa" };
  const wrong = key.slice();
  wrong[Object.keys(other).indexOf(field)] = other[field];
  const rank = { passed: true, good: 12, total: 12, seals: 4 };
  const save = { ...freshProgress(), short: { lastDay: 20261228, stamps: [], twin: {},
    daily: { [wrong.join(":")]: rank, [key.join(":")]: { ...rank, seals: 3 } } } };
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  try {
    const menu = showModes(host, save, "daily-trial", vi.fn(), vi.fn());
    expect(host.querySelector(".mode-info strong")!.textContent).toBe("Best 3 seals");
    clock.mockReturnValue(now + 86400000);
    menu.resume();
    expect(host.querySelector(".mode-info strong")!.textContent).toBe("");
    menu.dispose();
  } finally {
    clock.mockRestore();
    win.close();
  }
});

async function finishGarden() {
  const { host, win } = screen();
  const g = createGarden({ source: { records: [{ wordId: "cold", text: "cold", group: "weak", level: 1, mastery: 2, recalls: 0 }],
    gloss: new Map([["cold", { vi: "lạnh", ipa: "" }]]), dueCount: 0, fallback: false }, wpm: 20, recent: [],
    store: { readJson: () => null, writeJson: (_, value) => value !== null }, send: () => {} });
  const ui = showGarden(host, Promise.resolve(g), vi.fn());
  await Promise.resolve();
  const input = host.querySelector("input")!;
  for (let i = 0; i < 2; i++) { input.value = "cold"; input.form!.requestSubmit(); }
  expect(g.result()?.passed).toBe(true);
  return { host, win, close() { ui.dispose(); g.dispose(); win.close(); } };
}
it("reports a failed final save in Word Garden", async () => {
  const f = await finishGarden();
  expect(f.host.textContent).toContain("Session only");
  f.close();
});
it("holding Enter on the last answer cannot activate Back in Word Garden", async () => {
  const f = await finishGarden();
  const key = new f.win.KeyboardEvent("keydown", { key: "Enter", repeat: true, cancelable: true, bubbles: true });
  expect(f.win.document.activeElement!.dispatchEvent(key)).toBe(false);
  f.close();
});

it("keeps end-of-step scoring when the last key is drained before the wave ends on that tick", () => {
  const { win, host } = screen();
  const ui = createResults(host, { reduced: () => true });
  const stage = selectMode("twin-tide").stage;
  const world = { stage, header: { mode: "survival", activity: { id: "twin-tide" } }, tick: 3,
    waves: { endedThrough: 2 } } as unknown as World;
  const word = (tick: number, slot: number) => ({ type: "word-complete", activity: "typing-skill", seat: 0, slot,
    tick, grade: "good" }) as SimEvent;
  ui.onEvents([{ type: "phase", phase: "wave", wave: 1, tick: 1, endsAtTick: -1 }, word(2, 1), word(3, 2)], world);
  world.tick = 10;
  ui.onEvents([{ type: "phase", phase: "break", wave: 1, tick: 3, endsAtTick: 5 },
    { type: "phase", phase: "wave", wave: 2, tick: 6, endsAtTick: -1 }, word(7, 1), word(8, 2),
    { type: "victory", stars: 2, tick: 9 }], world);
  ui.frame(world, { local: { hp: 900, hpMax: 1000 } } as FrameInfo);
  expect(host.textContent).toContain("Wave 1: Good+ in 2 slots");
  ui.dispose();
  win.close();
});

it("keeps both ready words when a full ultimate has no matching word in a short deck", () => {
  const words = "ant arm art bed bee box cat car cup day dog dry ear eat end".split(" ");
  const header = loadMatch({
    mode: "survival", arena: "open", spawn: "front", stage: selectMode("twin-tide").stage,
    activity: { id: "twin-tide", runId: "small", v: 1, attempt: 1 }, seed: 3, preset: "balanced", pacing: true,
    loadout: shortLoadout(), iceRain: "lotus", skillMode: "slots", profile: { e: 35, a: 950, cv: 250 },
    level: 1, dueCount: 0, nowMs: 1000,
    records: words.map(text => ({ text, wordId: text, level: 1, group: "new", mastery: 0, recalls: 0 })),
  }).header;
  expect(liveWordCap("balanced", header.deck)).toBe(2);
  const m = createMatchRunner(header);
  m.send({ type: "start" });
  for (let i = 0; i < 310; i++) m.tick();
  const ready = () => m.world.words.live.filter(w => w.state === "ready").map(w => w.text);
  const hand = ready();
  expect(hand).toHaveLength(2);
  m.world.seats[0]!.chanNguyenPm = 100_000;
  for (let i = 0; i < 10; i++) m.tick();
  expect(m.world.words.live.find(w => w.slot === 5)).toMatchObject({ state: "waiting", jammed: true });
  expect(ready()).toEqual(hand);
});

it("marks a perfect Daily retry after UTC midnight as practice without a new title", () => {
  const { host, win } = screen();
  const mode = selectMode("daily-trial");
  const midnight = Date.UTC(2026, 11, 29);
  const first = openShortSession(mode, midnight - 1, 0, 80, 1, "one")!;
  const retry = openShortSession(mode, midnight, first.seed, 80, 2, "two", first)!;
  const world = { stage: mode.stage, header: { mode: "survival", activity: retry.activity },
    tick: 55, waves: { endedThrough: 4 } } as unknown as World;
  const ui = createResults(host, { reduced: () => true });
  for (let wave = 1; wave <= 4; wave++) {
    const tick = 10 * wave;
    ui.onEvents([{ type: "phase", phase: "wave", wave, tick, endsAtTick: -1 },
      ...[1, 2, 3].map(slot => ({ type: "word-complete", activity: "typing-skill", seat: 0, slot,
        tick: tick + slot, grade: "good" }) as SimEvent)], world);
  }
  ui.onEvents([{ type: "victory", stars: 3, tick: 54 }], world);
  ui.frame(world, { local: { hp: 950, hpMax: 1000 } } as FrameInfo);
  expect(host.textContent).toContain("Practice only");
  expect(host.textContent).toContain("Seals 4 / 4");
  expect(host.textContent).not.toContain("Steady Hand");
  ui.dispose();
  win.close();
});
