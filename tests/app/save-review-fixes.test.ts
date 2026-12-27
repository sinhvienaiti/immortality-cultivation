import { afterEach, describe, expect, it, vi } from "vitest";
import { readBook, saveReview } from "../../src/app/garden-book";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { saveResult } from "../../src/app/save";
import { defaultValue, loadKey, saveKey, storageKey, type KeyStore } from "../../src/app/storage";
import { contentHash } from "../../src/content/rules";

const key = storageKey("save"), slots = [key, key + ".bak", key + ".bak2"];
const pack = (data: object) => JSON.stringify({ ...data, checksum: contentHash([data]) });
const match = (n: number): MatchSummary => ({ id: "game-" + n, mode: "survival", stage: "s", preset: "balanced",
  outcome: "victory", ticks: 100, waves: 3, kills: 1, words: 7, stars: 2, skills: [], thuHach: 7, endedMs: n + 1 });

function memory() {
  const data = new Map<string, string>();
  const store = {
    blocked: (_k: string) => false,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) { if (store.blocked(k)) return false; data.set(k, v); return true; },
    readJson: (k: string) => JSON.parse(data.get(k) ?? "null"),
    writeJson: (k: string, v: unknown) => store.setItem(k, JSON.stringify(v)),
    commitItem: (k: string, v: string) => store.setItem(k, v),
  };
  return { data, store, played: () => loadKey("save", store).value.records.survival?.played ?? 0 };
}

afterEach(() => vi.useRealTimers());

describe("xg09 review", () => {
  it("keeps a choice for the visit when storage refuses it, then lets a real write win", () => {
    const db = memory(), mode = defaultValue("settings");
    const next = { ...mode, music: 0.25 } as typeof mode;
    expect(saveKey("settings", mode, 0, db.store)).toBe(true);
    db.store.blocked = () => true;
    expect(saveKey("settings", next, 0, db.store)).toBe(false);
    expect(loadKey("settings", db.store).value).toEqual(next);
    expect(loadKey("settings", { getItem: db.store.getItem, setItem: db.store.setItem } as KeyStore).value).toEqual(mode);
    db.store.blocked = () => false;
    expect(saveKey("settings", mode, 0, db.store)).toBe(true);
    expect(loadKey("settings", db.store).value).toEqual(mode);
  });

  it.each(["refused", "torn"] as const)("one bad slot with a %s archive does not stop saving", async kind => {
    let save = freshProgress();
    for (let n = 0; n < 12; n++) save = settle(save, match(n));
    const db = memory(), torn = '{"revision":9';
    db.data.set(slots[0]!, torn);
    db.data.set(slots[1]!, pack({ ...save, revision: 12 }));
    db.data.set(slots[2]!, pack({ ...save, revision: 11 }));
    if (kind === "refused") db.store.blocked = k => k.endsWith(".quarantine");
    else db.data.set(slots[0] + ".quarantine", '["abc');
    for (const n of [12, 13, 14]) expect(await saveResult(match(n), db.store)).toBe(true);
    expect(db.played()).toBe(15);
    if (kind === "refused") expect(db.data.get(slots[0]!)).toBe(torn);
    else expect(db.store.readJson(slots[0] + ".quarantine")).toEqual(['["abc', torn]);
  });

  it("accepts new answers after the clock was set back", () => {
    vi.useFakeTimers();
    const db = memory(), now = 1_800_000_000_000, day = 86_400_000;
    const cold = (last: number, missed: boolean) => ({ wordId: "w", text: "cold", vi: "lạnh", due: 0, missed, last, wrote: !missed });
    vi.setSystemTime(now + 400 * day);
    expect(saveReview([cold(now + 400 * day, true)], db.store)).toBe(true);
    vi.setSystemTime(now);
    expect(saveReview([cold(now, false)], db.store)).toBe(true);
    expect(readBook(db.store)[0]!.missed).toBe(false);
    expect(saveReview([cold(now + 5, true)], db.store)).toBe(true);
    expect(readBook(db.store)[0]!.missed).toBe(true);
  });

  it.each([{ daoQua: [{ id: "x", level: 2 }] }, { thuHach: { gold: 900 } }])("does not strip a newer save: %j", async part => {
    const db = memory(), text = pack({ ...freshProgress(), v: 5, revision: 4, ...part });
    db.data.set(key, text);
    expect(await saveResult(match(1), db.store)).toBe(false);
    expect(db.data.get(key)).toBe(text);
    expect(slots.slice(1).some(k => db.data.has(k))).toBe(false);
  });

  it("rounds a fraction down instead of starting from zero", async () => {
    const db = memory();
    db.data.set(key, pack({ ...freshProgress(), revision: 4, thuHach: 35.5 }));
    expect(loadKey("save", db.store).value.thuHach).toBe(35);
    expect(await saveResult(match(1), db.store)).toBe(true);
    expect(loadKey("save", db.store).value.thuHach).toBe(42);
  });
});
