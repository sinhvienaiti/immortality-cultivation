import { afterEach, describe, expect, it, vi } from "vitest";
import { readBook, saveReview } from "../../src/app/garden-book";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { saveResult } from "../../src/app/save";
import { finishMatch } from "../../src/app/typing-pace";
import { serializeSkill, updateSkill } from "../../src/kit/balance/profile";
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

it("xg51 merges an older tab's ledger without reviving expired words or counting a word twice", () => {
  const { store, data } = memory();
  const second = { ...store };
  const entry = (wordId: string, firstSeenMs: number) => ({ wordId, firstSeenMs, channel: "card" as const });
  const now = 2_000_000;
  saveKey("newwords", { v: 1, entries: [entry("old", 1), entry("wind", now - 1)] }, now - 1, store);
  saveKey("newwords", { v: 1, entries: [entry("wind", now), entry("rain", now)] }, now, second);
  saveKey("newwords", { v: 1, entries: [entry("wind", now - 1)] }, now + 1, store);
  expect(JSON.parse(data.get(storageKey("newwords"))!).entries).toEqual([entry("wind", now - 1), entry("rain", now)]);
  saveKey("newwords", { v: 1, entries: [entry("wind", now + 1_200_000)] }, now + 1_200_000, second);
  expect(loadKey("newwords", store).value.entries).toEqual([entry("wind", now + 1_200_000)]);
});

it("xg51 fails a blocked IndexedDB lock and never commits when the old open finally succeeds", async () => {
  const { store } = memory();
  const close = vi.fn(), transaction = vi.fn(() => { throw Error("late transaction"); });
  const request = { result: { close, transaction } } as unknown as IDBOpenDBRequest;
  vi.stubGlobal("navigator", {});
  vi.stubGlobal("indexedDB", { open: () => request });
  try {
    const save = saveKey("save", freshProgress(), 0, store);
    request.onblocked?.call(request, {} as IDBVersionChangeEvent);
    request.onsuccess!.call(request, {} as Event);
    expect(await save).toBe(false);
    expect(close).toHaveBeenCalledOnce();
    expect(transaction).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); }
});

it("xg51 keeps settings in the visit when even getting storage throws, then saves on recovery", async () => {
  const { store, data } = memory();
  const blocked = { ...store, getItem() { throw new DOMException("denied", "SecurityError"); } };
  const settings = { ...defaultValue("settings"), muted: true };
  expect(saveKey("settings", settings, 0, blocked)).toBe(false);
  expect(loadKey("settings", blocked).value.muted).toBe(true);
  expect(await saveKey("save", freshProgress(), 0, blocked)).toBe(false);
  expect(data.size).toBe(0);
  Object.assign(blocked, store);
  expect(saveKey("settings", settings, 0, blocked)).toBe(true);
  expect(loadKey("settings", store).value.muted).toBe(true);
});

it.each([1, 2, 3])("xg51 salvages a partial v%i locally but rejects it as a replacement", async v => {
  const { store, data } = memory();
  const raw = JSON.stringify({ v, thuHach: 25, tuVi: 37, recent: [null], records: { broken: null } });
  data.set(key, raw);
  expect(loadKey("save", store).value).toMatchObject({ thuHach: 25, tuVi: 37, recent: [], records: {} });
  expect(data.get(key + ".quarantine")).toBe(JSON.stringify([raw]));
  expect(await saveResult(match(1), store)).toBe(true);
  const { importProgress } = await import("../../src/app/save");
  expect(await importProgress(raw, store)).toBe(false);
  expect(loadKey("save", { ...store }).value.thuHach).toBe(32);
});

it("xg51 keeps the refused ledger alongside another tab's words after quota recovery", () => {
  const { store } = memory();
  const tab = { ...store, commitItem() { throw new DOMException("full", "QuotaExceededError"); } };
  const snapshot = (wordId: string) => ({ v: 1 as const, entries: [{ wordId, firstSeenMs: 10, channel: "card" as const }] });
  expect(saveKey("newwords", snapshot("wind"), 10, tab)).toBe(false);
  expect(loadKey("newwords", tab).value).toEqual(snapshot("wind"));
  expect(saveKey("newwords", snapshot("rain"), 10, store)).toBe(true);
  Object.assign(tab, store);
  expect(saveKey("newwords", snapshot("snow"), 11, tab)).toBe(true);
  expect(loadKey("newwords", store).value.entries.map(row => row.wordId).sort()).toEqual(["rain", "snow", "wind"]);
});

it("xg54 keeps the earlier meeting when the older match writes last", () => {
  const { store } = memory();
  const early = { wordId: "wind", firstSeenMs: 100, channel: "card" as const };
  const late = { ...early, firstSeenMs: 500 };
  saveKey("newwords", { v: 1, entries: [late] }, 510, store);
  saveKey("newwords", { v: 1, entries: [early] }, 520, { ...store });
  expect(loadKey("newwords", store).value.entries).toEqual([early]);
});

it("xg54 merges the recoverable ledger if the main slot tears before another tab saves", () => {
  const { store, data } = memory();
  const first = { wordId: "wind", firstSeenMs: 100, channel: "card" as const };
  const next = { ...first, wordId: "rain", firstSeenMs: 500 };
  const key = storageKey("newwords");
  data.set(key + ".bak", JSON.stringify({ v: 1, entries: [first] }));
  data.set(key, '{"v":');
  expect(loadKey("newwords", store).from).toBe("backup");
  expect(saveKey("newwords", { v: 1, entries: [next] }, 510, { ...store })).toBe(true);
  expect(loadKey("newwords", store).value.entries).toEqual([first, next]);
});

describe("xg313 Classic retreat", () => {
  const main = storageKey("newwords"), backup = main + ".bak", replay = "immortality-cultivation.replays";
  const empty = defaultValue("newwords");
  const word = (wordId: string, firstSeenMs: number) => ({ wordId, firstSeenMs, channel: "slot4" as const });

  it("keeps replays when the empty ledger is already durable and primary writes are refused", () => {
    const { data, store } = memory();
    data.set(main, JSON.stringify(empty));
    data.set(replay, '[{"id":"prior"}]');
    store.blocked = k => k === main;
    const commit = vi.spyOn(store, "commitItem");
    const saved = saveKey("newwords", empty, 100, store);
    expect(data.get(replay)).toBe('[{"id":"prior"}]');
    expect(saved).toBe(true);
    expect(commit.mock.calls).toEqual([[backup, JSON.stringify(empty)]]);
    expect(loadKey("newwords", { ...store })).toEqual({ from: "key", value: empty });
  });

  it("skips both identical slots only after merging the other tab and expiring the incoming word", () => {
    const { data, store } = memory();
    const current = { v: 1 as const, entries: [word("wind", 100), word("rain", 200)] };
    for (const k of [main, backup]) data.set(k, JSON.stringify(current));
    store.blocked = () => true;
    const commit = vi.spyOn(store, "commitItem");
    expect(saveKey("newwords", { v: 1, entries: [word("wind", 300), word("old", 1)] }, 1_200_001, store)).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    expect(loadKey("newwords", store).value).toEqual(current);
  });

  it("retries an earlier pending meeting, then releases RAM when another tab already saved it", () => {
    const { data, store } = memory();
    const early = { v: 1 as const, entries: [word("wind", 100)] };
    const late = { v: 1 as const, entries: [word("wind", 200)] };
    data.set(main, JSON.stringify(late));
    store.blocked = k => k === main;
    expect(saveKey("newwords", early, 210, store)).toBe(false);
    expect(loadKey("newwords", store).value).toEqual(early);
    expect(loadKey("newwords", { ...store }).value).toEqual(late);
    expect(saveKey("newwords", empty, 220, store)).toBe(false);
    data.set(main, JSON.stringify(early));
    expect(saveKey("newwords", empty, 230, store)).toBe(true);
    const merged = { ...early, entries: [...early.entries, word("rain", 240)] };
    data.set(main, JSON.stringify(merged));
    expect(loadKey("newwords", store).value).toEqual(merged);
  });

  it("writes normalized bytes even if the readable entries match", () => {
    const { data, store } = memory();
    const raw = JSON.stringify(empty) + " ";
    data.set(main, raw);
    expect(saveKey("newwords", empty, 100, store)).toBe(true);
    expect(data.get(main)).toBe(JSON.stringify(empty));
    expect(data.get(backup)).toBe(raw);
  });

  it.each([main, backup])("does not infer success from RAM when reading %s fails", blocked => {
    const { data, store } = memory();
    for (const k of [main, backup]) data.set(k, JSON.stringify(empty));
    const tab = { ...store, readItem: (k: string) => k === blocked ? undefined : store.getItem(k) };
    const commit = vi.spyOn(tab, "commitItem");
    expect(saveKey("newwords", empty, 100, tab)).toBe(false);
    expect(saveKey("newwords", empty, 101, tab)).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it("archives a torn backup before repairing it even if the primary needs no write", () => {
    const { data, store } = memory();
    data.set(main, JSON.stringify(empty));
    data.set(backup, "{");
    store.blocked = k => k === backup + ".quarantine";
    expect(saveKey("newwords", empty, 100, store)).toBe(false);
    expect(data.get(backup)).toBe("{");
    store.blocked = k => k === main;
    expect(saveKey("newwords", empty, 101, store)).toBe(true);
    expect(store.readJson(backup + ".quarantine")).toEqual(["{"]);
    expect(data.get(backup)).toBe(data.get(main));
  });
});

describe("xg321 Classic typing profile", () => {
  const main = storageKey("skill"), backup = main + ".bak", replay = "immortality-cultivation.replays";
  const prior = updateSkill(defaultValue("skill"), { outcome: "lost", words: 8, wpm: 50 }).profile;
  const raw = serializeSkill(prior);

  for (const outcome of ["quit", "lost"] as const) {
    it.each([1, 5])(`preserves the replay cache (size %i) after ${outcome} when only the identical backup refuses writes`, count => {
      const { data, store } = memory();
      const cache = JSON.stringify(Array.from({ length: count }, (_, id) => ({ id: String(id) })));
      data.set(replay, cache);
      data.set(main, raw);
      data.set(backup, raw);
      store.blocked = k => k === backup;
      const commit = vi.spyOn(store, "commitItem");
      const sample = { outcome, words: 8, wpm: 55 };
      const next = updateSkill(loadKey("skill", store).value, sample).profile;
      finishMatch(sample, { audience: "adult", mode: "balanced", nowMs: 0, store, memoryStore: memory().store });
      expect(data.get(replay)).toBe(cache);
      expect(data.get(backup)).toBe(raw);
      expect(data.get(main)).toBe(serializeSkill(next));
      expect(loadKey("skill", { ...store })).toEqual({ from: "key", value: next });
      expect(commit.mock.calls).toEqual([[main, serializeSkill(next)]]);
      data.set(main, "{");
      expect(loadKey("skill", { ...store })).toEqual({ from: "backup", value: prior });
    });
  }

  it("backs up the durable bytes even when a pending profile matches the backup", () => {
    const { data, store } = memory();
    data.set(main, raw + " ");
    data.set(backup, raw);
    store.blocked = k => k === backup;
    expect(saveKey("skill", prior, 0, store)).toBe(false);
    expect(data.get(main)).toBe(raw + " ");
    store.blocked = () => false;
    expect(saveKey("skill", prior, 1, store)).toBe(true);
    expect(data.get(backup)).toBe(raw + " ");
    expect(data.get(main)).toBe(raw);
  });

  it("refuses an unreadable backup even if the session sees matching bytes", () => {
    const { data, store } = memory();
    data.set(main, raw);
    data.set(backup, raw);
    const tab = { ...store, readItem: (k: string) => k === backup ? undefined : store.getItem(k) };
    const commit = vi.spyOn(tab, "commitItem");
    expect(saveKey("skill", prior, 0, tab)).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it("still writes the primary even when all three texts match", () => {
    const { data, store } = memory();
    data.set(main, raw);
    data.set(backup, raw);
    store.blocked = k => k === main;
    const commit = vi.spyOn(store, "commitItem");
    expect(saveKey("skill", prior, 0, store)).toBe(false);
    expect(commit.mock.calls).toEqual([[main, raw]]);
  });
});

describe("xg382 Classic first meeting", () => {
  const main = storageKey("newwords"), backup = main + ".bak";
  const cache = "immortality-cultivation.replays", reserve = "immortality-cultivation.reward-reserve";
  const back = { wordId: "back", firstSeenMs: 100, channel: "slot4" as const };
  const door = { wordId: "door", firstSeenMs: 200, channel: "slot4" as const };
  const prior = { v: 1 as const, entries: [back] }, raw = JSON.stringify(prior);
  const next = { ...prior, entries: [back, door] };

  function classic() {
    const { data, store } = memory();
    expect(saveKey("newwords", prior, 100, store)).toBe(true);
    expect(saveKey("newwords", prior, 120, store)).toBe(true);
    expect(data.get(main)).toBe(raw);
    expect(data.get(backup)).toBe(raw);
    data.set(cache, '[{"id":"prior"}]');
    data.set(reserve, "held");
    return { data, store, commit: vi.spyOn(store, "commitItem") };
  }

  it("commits only the changed primary when its old bytes are already protected", () => {
    const { data, store, commit } = classic();
    store.blocked = k => k === backup;
    const saved = saveKey("newwords", next, 200, store);
    expect(data.get(cache)).toBe('[{"id":"prior"}]');
    expect(data.get(reserve)).toBe("held");
    expect(saved).toBe(true);
    expect(commit.mock.calls).toEqual([[main, JSON.stringify(next)]]);
    expect(loadKey("newwords", { ...store }).value).toEqual(next);
    data.set(main, "{");
    expect(loadKey("newwords", { ...store })).toEqual({ from: "backup", value: prior });
  });

  it("refreshes the backup at retreat and skips both writes only once all three strings match", () => {
    const { store, commit } = classic();
    expect(saveKey("newwords", next, 200, store)).toBe(true);
    expect(saveKey("newwords", next, 210, store)).toBe(true);
    expect(saveKey("newwords", next, 220, store)).toBe(true);
    expect(commit.mock.calls).toEqual([[main, JSON.stringify(next)], [backup, JSON.stringify(next)]]);
  });

  it("keeps refused words for retry and reclaims the reserve before the cache", () => {
    const { data, store, commit } = classic();
    store.blocked = k => k === main;
    expect(saveKey("newwords", next, 200, store)).toBe(false);
    expect(commit.mock.calls.map(([k]) => k)).toEqual([main, reserve, main, cache, main]);
    expect(loadKey("newwords", store).value).toEqual(next);
    expect(loadKey("newwords", { ...store }).value).toEqual(prior);
    store.blocked = () => false;
    const rain = { wordId: "rain", firstSeenMs: 210, channel: "card" as const };
    expect(saveKey("newwords", { v: 1, entries: [rain] }, 210, store)).toBe(true);
    expect(JSON.parse(data.get(main)!).entries).toEqual([back, door, rain]);
    expect(data.get(backup)).toBe(raw);
    data.set(main, raw);
    expect(loadKey("newwords", store).value).toEqual(prior);
  });

  it.each([null, raw + " ", JSON.stringify(next), "{"])("requires backup repair before a new word for %s", older => {
    const { data, store, commit } = classic();
    if (older === null) data.delete(backup);
    else data.set(backup, older);
    store.blocked = k => k === backup;
    expect(saveKey("newwords", next, 200, store)).toBe(false);
    expect(data.get(main)).toBe(raw);
    expect(commit.mock.calls[0]![0]).toBe(older === "{" ? backup + ".quarantine" : backup);
    store.blocked = () => false;
    expect(saveKey("newwords", prior, 210, store)).toBe(true);
    expect(data.get(backup)).toBe(raw);
    expect(data.get(main)).toBe(JSON.stringify(next));
  });

  it("does not trust a matching session copy after a failed durable read", () => {
    const { store, commit } = classic();
    const tab = { ...store, readItem: (k: string) => k === backup ? undefined : store.getItem(k) };
    expect(saveKey("newwords", next, 200, tab)).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    expect(loadKey("newwords", tab).value).toEqual(next);
  });
});
