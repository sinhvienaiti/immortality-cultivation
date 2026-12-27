import { expect, it } from "vitest";
import { beginPath } from "../../src/app/path-run";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { battleId, BLUESTONE } from "../../src/content/data/bluestone";
import { countGoals } from "../../src/app/goal-counter";
import { planGoals } from "../../src/app/goals";
import { freshProgress, type Settlement } from "../../src/app/progress";
import { exportProgress, importProgress } from "../../src/app/save";
import { encode, loadKey, migrate, storageKey } from "../../src/app/storage";
import type { BattleTicket } from "../../src/app/reward-battle";
import { commitBattle, loadSpirits, onReward, resumeRewards } from "../../src/app/reward-journal";
import type { SimEvent } from "../../src/content/types";

function memory() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem(k: string, v: string) { data.set(k, v); return true; } };
}

const day = Date.UTC(2026, 11, 21);
const plan = planGoals(undefined, day, { shortWords: true, longWords: true, ward: true, picks: 3,
  mechanisms: 2, talisman: false, posture: true, numbered: true, boss: null });

function receipt(id: string, name: string, stage: string) {
  const summary: Settlement = { id, mode: BLUESTONE, stage, preset: "balanced", outcome: "victory", words: 1,
    waves: 1, ticks: 3600, kills: 1, stars: 1, skills: ["van-kiem"], thuHach: 2, endedMs: day + 60000,
    effort: { reviews: 1, skills: { "van-kiem": 1 }, paths: { sword: 1 }, boss: false } };
  const events: SimEvent[] = [{ type: "ward", tick: 1, stage: "block", seat: 0, wardId: 1, origin: { x: 0, z: 0 }, charges: 1 }];
  const ticket: BattleTicket = {
    goals: { plan, evidence: countGoals(events, summary.outcome), playedAtOpen: 0 },
    countAtOpen: 0, data: { words: [{ name, meaning: "", firstMs: day, clean: true, missed: false,
      corrected: false, fresh: true, before: null }], reviews: 1, streak: 0, saves: 1, online: true },
  };
  return { summary, ticket };
}
const online = async (words: readonly string[]) => Object.fromEntries(words.map(id =>
  [id, { mastery: 70, recalls: 2, due: false, dueMs: day + 86400000 }]));

it("opens the original v2 and every subset of the five optional books, then recovers a corrupt save", async () => {
  const store = memory();
  expect(await commitBattle(receipt("one", "fire", battleId(1)), store, online)).toBe(true);
  const { goals, cultivation, rewards } = loadKey("save", store).value;
  expect([goals, cultivation, rewards].every(Boolean)).toBe(true);
  const extensions = Object.entries({ goals, cultivation, rewards, short: { lastDay: 0, stamps: [], daily: {}, twin: {} },
    paths: beginPath({ runId: "trip", seed: 7, preset: "balanced", skills: BORROWED_V1 }) });
  for (let mask = 0; mask < 32; mask++) {
    const value = { ...freshProgress(), unlocks: [battleId(1)],
      ...Object.fromEntries(extensions.filter((_, i) => mask & (1 << i))) };
    expect(migrate("save", encode("save", value, 0))).toEqual({ ...value, v: mask & 7 ? 3 : 2 });
  }
  const key = storageKey("save");
  store.data.set(key + ".bak", exportProgress(store));
  store.data.set(key, "{");
  expect(loadKey("save", store).value.rewards?.count).toBe(1);
  store.data.set(key + ".bak", "null");
  expect(loadKey("save", store)).toEqual({ value: freshProgress(), from: "default" });
});

it("merges two live settlements, omits duplicate gifts and never replays an import", async () => {
  const store = memory();
  const a = receipt("one", "fire", battleId(1)), b = receipt("two", "hot", battleId(1));
  const lines: string[] = [];
  const off = onReward((_, e) => { if (e.type === "reward-line") lines.push(e.code); });
  try {
    expect(await Promise.all([a, b, a].map(row => commitBattle(row, store, online)))).toEqual([true, true, true]);
    const saved = loadKey("save", store).value;
    expect(saved).toMatchObject({ revision: 2, tuVi: 13, thuHach: 4, vanKhi: 2, unlocks: [battleId(1)],
      goals: { rows: { A08: { value: 1 } } }, rewards: { count: 2, owned: [] },
      cultivation: { tenth: 7, skills: { "van-kiem": 2 }, paths: { sword: 2 } } });
    expect(saved.recent.every(row => !("effort" in row))).toBe(true);
    expect(Object.keys(loadSpirits(store)!).sort()).toEqual(["fire", "hot"]);
    expect(lines.filter(code => code === "A08")).toHaveLength(1);
    const count = lines.length;
    const text = exportProgress(store);
    for (let i = 0; i < 2; i++) expect(await importProgress(text, store)).toBe(true);
    expect(await resumeRewards(store, online)).toBe(true);
    expect(await commitBattle(a, store, online)).toBe(true);
    const next = loadKey("save", store).value;
    expect({ ...next, revision: saved.revision }).toEqual(saved);
    expect(lines).toHaveLength(count);
  } finally { off(); }
});

