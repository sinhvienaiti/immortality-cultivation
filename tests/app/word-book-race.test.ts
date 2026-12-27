import { afterEach, expect, it, vi } from "vitest";
import * as first from "../../src/app/garden-book";
import { gameStorage, storageKey } from "../../src/app/storage";
import { SAVE } from "../../src/content/rules";

const key = SAVE.prefix + "garden-book";
const row = (wordId: string) => ({ wordId, text: "cold", vi: "lạnh", missed: true, due: 0 });

function shared() {
  const data = new Map<string, string>();
  let hook: (id: string, writing: boolean) => void = () => {};
  const tab = () => ({
    keys: () => [...data.keys()],
    getItem(id: string) {
      const value = data.get(id) ?? null;
      hook(id, false);
      return value;
    },
    setItem(id: string, text: string) {
      hook(id, true);
      data.set(id, text);
      return true;
    },
    removeItem(id: string) { hook(id, true); return data.delete(id); },
    readJson(id: string) { return JSON.parse(data.get(id) ?? "null"); },
    writeJson(id: string, value: unknown) { return this.setItem(id, JSON.stringify(value)); },
  });
  return { data, tab, intercept(fn: typeof hook) { hook = fn; } };
}

function pauseLocks() {
  const jobs: (() => void)[] = [];
  vi.stubGlobal("navigator", { locks: { request(name: string, run: () => boolean) {
    expect(name).toBe(storageKey("save"));
    return new Promise(resolve => jobs.push(() => resolve(run())));
  } } });
  return jobs;
}

afterEach(() => vi.unstubAllGlobals());

it("keeps both tabs across 500 collisions at read, commit, mirror and cleanup boundaries", async () => {
  vi.resetModules();
  const second = await import("../../src/app/garden-book");
  expect(first.saveReview).not.toBe(second.saveReview);
  const jobs = pauseLocks();
  const db = shared(), a = db.tab(), b = db.tab();
  for (let i = 0; i < 500; i++) {
    let entered = false;
    const collide = () => {
      if (entered) return;
      entered = true;
      expect(second.saveReview([row("b" + i)], b)).toBe(true);
    };
    const phase = ["read", "read backup", "write", "write backup", "cleanup", "waiting", "queue", "load item"][i % 8];
    db.intercept((id, writing) => {
      if (id === key && phase === (writing ? "write" : "read")) collide();
      if (id === key + ".bak" && phase === (writing ? "write backup" : "read backup")) collide();
      if (id.startsWith(key + ".pending.")) {
        const point = !writing ? "load item" : db.data.has(id) ? "cleanup" : "queue";
        if (phase === point) collide();
      }
    });
    expect(first.saveReview([row("a" + i)], a)).toBe(true);
    if (phase === "waiting") collide();
    while (jobs.length) jobs.shift()!();
    await Promise.resolve();
    expect(entered).toBe(true);
    const ids = db.tab().readJson(key).words.map((w: { wordId: string }) => w.wordId);
    expect(ids, "collision " + i).toHaveLength(2 * (i + 1));
    expect(db.data.get(key + ".bak")).toBe(db.data.get(key));
  }
  expect(new Set(first.readBook(a).map(w => w.wordId)).size).toBe(1000);
});

it("persists each batch before requesting a lock and recovers a closed tab on read", async () => {
  const db = shared(), a = db.tab(), jobs = pauseLocks();
  const answer = { ...row("a"), last: 15, wrote: false, mistakes: 1 };
  expect(first.saveReview([answer], a)).toBe(true);
  expect(first.rememberBook([{ kind: "new", wordId: "b", text: "sun", vi: "mặt trời" }], [], a)).toBe(true);
  expect(jobs).toHaveLength(2);
  expect(db.data.has(key)).toBe(false);
  expect([...db.data.keys()].filter(k => k.startsWith(key + ".pending."))).toHaveLength(2);
  jobs.length = 0; // Close before lock acquisition.
  vi.resetModules();
  const reopened = await import("../../src/app/garden-book");
  const b = db.tab();
  expect(reopened.readBook(b).map(w => w.wordId)).toEqual(["a", "b"]);
  jobs.shift()!();
  expect(db.data.size).toBe(2);
  expect(b.readJson(key).words[0].mistakes).toBe(1);
  expect(db.data.get(key)).toBe(db.data.get(key + ".bak"));
});

it.each(["main", "mirror", "cleanup"])("replays once after a failure at %s", async step => {
  const db = shared(), a = db.tab(), jobs = pauseLocks();
  const answer = { ...row("a"), last: 15, wrote: false, mistakes: 1 };
  const fault = { ...a, setItem(id: string, text: string) {
    if (id === (step === "main" ? key : step === "mirror" ? key + ".bak" : "")) return false;
    return a.setItem(id, text);
  }, removeItem: () => false };
  expect(first.saveReview([answer], fault)).toBe(true);
  jobs.shift()!();
  expect([...db.data.keys()].some(k => k.startsWith(key + ".pending."))).toBe(true);
  const b = db.tab();
  expect(first.readBook(b)[0]?.mistakes).toBe(1);
  expect(first.saveReview([{ ...answer, last: 20 }], b)).toBe(true);
  while (jobs.length) jobs.shift()!();
  expect(b.readJson(key).words).toMatchObject([{ last: 20, mistakes: 2 }]);
  expect(db.data.size).toBe(2);
});

it("merges same-word answers, repeated imports without rolling back a review", async () => {
  const db = shared(), a = db.tab(), b = db.tab(), jobs = pauseLocks();
  const answer = { ...row("a"), last: 15, wrote: false, mistakes: 1 };
  const correct = { ...answer, last: 30, missed: false, due: 50, wrote: true, mistakes: 0 };
  vi.resetModules();
  const other = await import("../../src/app/garden-book");
  expect(other.saveReview([correct], b)).toBe(true);
  expect(first.saveReview([answer], a)).toBe(true);
  expect(first.saveReview([answer], a)).toBe(true);
  while (jobs.length) jobs.pop()!();
  expect(a.readJson(key).words).toMatchObject([{ ...correct, mistakes: 2 }]);
  const text = first.exportBook(a);
  const dest = shared(), c = dest.tab();
  expect(other.importBook(text, c)).toBe(true);
  expect(other.exportBook(c)).toBe(text);
  expect(other.importBook(text, c)).toBe(true);
  expect(other.saveReview([row("keep")], c)).toBe(true);
  expect(other.importBook(text.replace('"due":50', '"due":0'), c)).toBe(false);
  expect(other.importBook(text.slice(0, -1), c)).toBe(false);
  while (jobs.length) jobs.shift()!();
  expect(c.readJson(key).words).toMatchObject([{ ...correct, mistakes: 2 }, row("keep")]);
  expect(dest.data.size).toBe(2);
});

it("reopens the browser journal on HTTP under the shared IndexedDB writer transaction", async () => {
  const db = shared();
  vi.stubGlobal("localStorage", {
    ...db.tab(), get length() { return db.data.size; }, key: (n: number) => [...db.data.keys()][n] ?? null,
  });
  vi.stubGlobal("navigator", {});
  const transactions: (() => void)[] = [];
  const transaction = vi.fn(() => ({
    objectStore: () => ({ get() {
      const request = { onsuccess: () => {} };
      transactions.push(() => request.onsuccess());
      return request;
    } }),
  }));
  const open = vi.fn(() => {
    const request = { onsuccess: () => {}, result: { transaction, close() {} } };
    queueMicrotask(() => request.onsuccess());
    return request;
  });
  vi.stubGlobal("indexedDB", { open });
  expect(first.saveReview([row("a")], gameStorage)).toBe(true);
  await Promise.resolve();
  expect(open).toHaveBeenCalledWith(storageKey("save"), 1);
  expect(transaction).toHaveBeenCalledWith("writer", "readwrite");
  expect(db.data.has(key)).toBe(false);
  transactions.length = 0;
  vi.resetModules();
  const reopened = await import("../../src/app/garden-book");
  expect(reopened.readBook()).toEqual([row("a")]);
  await Promise.resolve();
  transactions.shift()!();
  expect(db.data.size).toBe(2);
  expect(db.tab().readJson(key).words).toEqual([row("a")]);
});

it("recovers spaced recalls in time order even when the second tab sorts first", async () => {
  const db = shared(), jobs = pauseLocks();
  const day = 86_400_000, at = Date.UTC(2026, 11, 23);
  const clock = vi.spyOn(Date, "now").mockReturnValue(at);
  let nonce = 9;
  vi.stubGlobal("crypto", { getRandomValues: (a: Uint32Array) => a.fill(nonce--) });
  try {
    for (const last of [at, at + day]) {
      vi.resetModules();
      const tab = await import("../../src/app/garden-book");
      clock.mockReturnValue(last);
      expect(tab.saveReview([{ ...row("a"), missed: false, last, due: last + day, wrote: true }], db.tab())).toBe(true);
    }
    jobs.length = 0;
    const reopened = db.tab();
    expect(first.readBook(reopened)).toMatchObject([{ last: at + day, due: at + 2 * day, repeated: true }]);
    jobs.shift()!();
    expect(reopened.readJson(key).words).toEqual(first.readBook(reopened));
  } finally { clock.mockRestore(); }
});

it("reopens a word mistyped after the clock was set back, and lets the next recall clear it", () => {
  vi.useFakeTimers();
  try {
    const db = shared(), store = db.tab(), now = 1_800_000_000_000, year = 365 * 86_400_000;
    const cold = { wordId: "w", text: "cold", vi: "lạnh" };
    const get = () => first.readBook(store).find(w => w.wordId === "w")!;
    vi.setSystemTime(now + year);
    first.saveReview([{ ...cold, missed: false, last: now + year, wrote: true, due: now + year + 86_400_000 }], store);
    vi.setSystemTime(now);
    first.rememberBook([{ wordId: "w", text: "cold", kind: "mistyped", vi: "lạnh" }] as never,
      [{ wordId: "w", text: "cold", errors: 1, sloppy: false, seenAt: now, missedAt: now }] as never, store);
    expect(get()).toMatchObject({ missed: true, due: 0 });
    vi.setSystemTime(now + 60_000);
    first.saveReview([{ ...cold, missed: false, last: now + 60_000, wrote: true, due: now + 86_400_000 }], store);
    expect(get().missed).toBe(false);
  } finally { vi.useRealTimers(); }
});
