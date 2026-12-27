import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { flushBook, readBook, saveReview } from "../../src/app/garden-book";
import { beginPath } from "../../src/app/path-run";
import { createPaths } from "../../src/app/paths";
import { freshProgress, settle, type MatchSummary } from "../../src/app/progress";
import { exportProgress, importProgress, saveResult } from "../../src/app/save";
import { defaultValue, loadKey, MAX_PROGRESS_CHARS, saveKey, storageKey, SAVE_KEY_NAMES, encode } from "../../src/app/storage";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { contentHash, SAVE } from "../../src/content/rules";
import { loadSpirits, commitBattle } from "../../src/app/reward-journal";
import { packBook } from "../../src/app/word-spirits";
import { planGoals } from "../../src/app/goals";
import { gallery } from "../../src/app/reward-catalog";
import { cultivationStatus } from "../../src/app/cultivation-progress";
import { fork, type ChildProcess } from "node:child_process";
import { join } from "node:path";

const key = storageKey("save"), book = SAVE.prefix + "garden-book";
const slots = [key, key + ".bak", key + ".bak2"];
const pack = (data: object) => JSON.stringify({ ...data, checksum: contentHash([data]) });
const word = (wordId: string) => ({ wordId, text: "cold", vi: "lạnh", due: 0, missed: true });
const match = (n: number): MatchSummary => ({ id: "game-" + n, mode: "survival", stage: "s", preset: "balanced",
  outcome: "victory", ticks: 100, waves: 3, kills: 1, words: 7, stars: 2, skills: [], thuHach: 7, endedMs: n + 1 });
const start = { runId: "first", seed: 9, preset: "balanced", skills: DEFAULT_SKILLS } as const;
const run = beginPath(start);
let base = freshProgress();
for (let n = 0; n < 40; n++) base = settle(base, match(n));
base = { ...base, revision: 40 };

function memory() {
  const data = new Map<string, string>();
  const store = {
    blocked: (_k: string) => false,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) { if (store.blocked(k)) return false; data.set(k, v); return true; },
    readJson: (k: string) => JSON.parse(data.get(k) ?? "null"),
    writeJson: (k: string, v: unknown) => store.setItem(k, JSON.stringify(v)),
    commitItem: (k: string, text: string) => store.setItem(k, text),
  };
  const read = () => loadKey("save", store).value;
  return { store, data, read, local: store, exported: () => JSON.parse(exportProgress(store)),
    played: () => read().records.survival?.played ?? 0, ids: () => readBook(store).map(w => w.wordId) };
}

describe("xg09", () => {
  it.each(["luu-quang-bo", "retired"])("keeps 40 games, repairs %s only in play and commits against the raw checkpoint", async id => {
    const db = memory();
    const paths = { ...run, skills: [id, ...DEFAULT_SKILLS.slice(1)] };
    const text = pack({ ...base, paths });
    for (const k of slots) db.data.set(k, text);
    expect(db.played()).toBe(40);
    for (let i = 40; i < 43; i++) expect(await saveResult(match(i), db.store)).toBe(true);
    expect(db.played()).toBe(43);
    expect(db.exported()).toMatchObject({ v: 3, paths });
    const game = createPaths(db);
    expect(game.skills).toEqual(DEFAULT_SKILLS);
    const a = game.start(start)!;
    expect(game.finish(a.activity, { ...match(44), id: "first:1", mode: "hidden-paths", outcome: "defeat" }, [], [])).toBe(true);
    expect(await game.flushed()).toBe(true);
    expect(db.read().paths?.phase).toBe("done");
    expect(await importProgress(text, memory().store)).toBe(true);
  });

  it("archives an unknown way and permits a new journey", async () => {
    const db = memory();
    const text = pack({ ...base, paths: { ...run, route: ["lost"] } });
    db.data.set(key, text);
    const game = createPaths(db);
    expect(game.resumable).toBe(false);
    game.start({ ...start, runId: "new" });
    expect(await game.flushed()).toBe(true);
    expect(db.played()).toBe(40);
    expect(db.read().paths?.runId).toBe("new");
    expect(db.store.readJson(key + ".quarantine")).toContain(text);
  });

  it("keeps historical scores, rules and nested extensions across new settlements", async () => {
    const db = memory();
    const row = { ...match(39), preset: "expert", stars: 4, mode: "hidden-paths", extra: 1,
      paths: { route: ["risk"], awards: [1, 3], seals: 4, passed: true, bonus: false } };
    const short = { lastDay: 0, stamps: [], twin: { balanced: 11 },
      daily: { "20261226:85:balanced:1:abcdef01": { passed: true, seals: 3, good: 5, total: 6 } } };
    db.data.set(key, pack({ ...base, recent: [row], short, goals: { day: 1 },
      records: { survival: { ...base.records.survival, extra: 3, bestStars: 5 } } }));
    expect(await saveResult(match(40), db.store)).toBe(true);
    expect(db.exported()).toMatchObject({ v: 3, short, goals: { day: 1 }, recent: [match(40), row],
      records: { survival: { played: 41, extra: 3, bestStars: 5 } } });
  });

  it("keeps signed historical scores when their range changes", async () => {
    const db = memory();
    const short = { lastDay: 0, stamps: [], daily: {}, twin: { balanced: -1 } };
    db.data.set(key, pack({ ...base, recent: [{ ...match(39), stars: -1 }], short }));
    expect(await saveResult(match(40), db.store)).toBe(true);
    expect(db.exported().recent[1].stars).toBe(-1);
    expect(db.exported().short).toEqual(short);
  });

  it("does not forget a mistake when retrying an older, unscored word", () => {
    const db = memory();
    db.store.blocked = () => true;
    expect(saveReview([{ ...word("day"), missed: false }], db.store)).toBe(false);
    db.store.blocked = () => false;
    db.store.writeJson(book, { v: 1, words: [{ ...word("day"), last: 8, wrote: false }] });
    expect(saveReview([word("cold")], db.store)).toBe(true);
    expect(readBook(db.store).find(w => w.wordId === "day")).toMatchObject({ missed: true, last: 8 });
  });

  it("fences extensions inside legacy rows even without new top-level fields", async () => {
    const db = memory();
    const phapBao = { id: "future", level: 2, quality: "high" };
    db.data.set(key, pack({ ...base, phapBao }));
    expect(await saveResult(match(40), db.store)).toBe(true);
    expect(db.exported()).toMatchObject({ v: 3, phapBao });
  });

  it("clamps only the playable award and retries a failed fork transition", async () => {
    const db = memory();
    db.data.set(key, pack({ ...base, paths: { ...run, phase: "fork", awards: [3] } }));
    const game = createPaths(db);
    expect(game.checkpoint?.awards).toEqual([1]);
    db.store.blocked = () => true;
    for (const letter of "risk") game.key(letter);
    expect(await game.flushed()).toBe(false);
    db.store.blocked = () => false;
    const a = game.start(start)!;
    expect(game.finish(a.activity, { ...match(40), id: "first:2", mode: "hidden-paths", outcome: "defeat" }, [], [])).toBe(true);
    expect(await game.flushed()).toBe(true);
    expect(db.read().paths).toMatchObject({ phase: "done", awards: [3], route: ["risk"] });
    expect(db.played()).toBe(40);
  });

  it.each(["goals", "futureBook"])("keeps newer versions and 150 KiB extensions in %s", async field => {
    const db = memory();
    const extension = { [field]: "x".repeat(150 * 1024) };
    db.data.set(key, pack({ ...base, v: 8, ...extension }));
    expect(await saveResult(match(40), db.store)).toBe(true);
    expect(db.exported()).toMatchObject({ v: 8, revision: 41, ...extension });
    expect(MAX_PROGRESS_CHARS).toBe(256 * 1024);
  });

  it("prefers verified data, salvages bad checksums only after archiving", async () => {
    const db = memory();
    const bad = pack(base).replace('"revision":40', '"revision":45');
    db.data.set(key, bad);
    db.data.set(slots[1]!, pack({ ...base, revision: 3 }));
    expect(db.read().revision).toBe(3);
    db.data.delete(slots[1]!);
    expect(db.read().revision).toBe(45);
    expect(db.store.readJson(key + ".quarantine")).toContain(bad);
    expect(await saveResult(match(40), db.store)).toBe(true);
    expect(db.played()).toBe(41);
  });

  it("archives every torn generation, deduplicates and retains the first two and latest", async () => {
    const db = memory();
    for (const n of [1, 2, 2, 3, 4]) {
      for (const k of slots) db.data.set(k, "{" + k + n);
      expect(await saveResult(match(n), db.store)).toBe(true);
    }
    for (const k of slots) expect(db.store.readJson(k + ".quarantine")).toEqual([1, 2, 4].map(n => "{" + k + n));
    for (const k of slots) db.data.set(k, "{blocked");
    db.store.blocked = k => k.endsWith(".quarantine");
    expect(await saveResult(match(7), db.store)).toBe(false);
    for (const k of slots) expect(db.data.get(k)).toBe("{blocked");
  });

  it.each(["skill", "settings"] as const)("archives future %s or leaves it untouched", name => {
    const db = memory(), k = storageKey(name);
    const text = '{ "v": 9, "version": 9 }';
    db.data.set(k, text);
    db.store.blocked = id => id.endsWith(".quarantine");
    expect(saveKey(name, defaultValue(name), 0, db.store)).toBe(false);
    expect(db.data.get(k)).toBe(text);
    db.store.blocked = () => false;
    expect(saveKey(name, defaultValue(name), 0, db.store)).toBe(true);
    expect(db.store.readJson(k + ".quarantine")).toEqual([text]);
  });

  it("retries a failed result on top of a different tab's match", async () => {
    const db = memory(), other = { ...db.store };
    db.store.blocked = () => true;
    expect(await saveResult(match(1), db.store)).toBe(false);
    expect(db.played()).toBe(1);
    expect(loadKey("save", other).value.records).toEqual({});
    db.store.blocked = () => false;
    expect(await saveResult(match(2), other)).toBe(true);
    expect(await saveResult(match(3), db.store)).toBe(true);
    expect(db.played()).toBe(3);
    expect(db.read().thuHach).toBe(21);
  });

  it("salvages a truncated, future or damaged book and merges its mirror", async () => {
    for (const text of [JSON.stringify({ v: 1, words: [word("a"), word("b")] }).slice(0, -3),
      JSON.stringify({ v: 2, words: [word("a"), word("b")] }),
      JSON.stringify({ v: 1, words: [word("a"), null, { ...word("b"), due: 1.5 }], checksum: "bad" })]) {
      const db = memory();
      db.data.set(book, text);
      db.data.set(book + ".bak", pack({ v: 1, words: [word("c")] }));
      expect(saveReview([word("d")], db.store)).toBe(true);
      expect(await flushBook(db.store)).toBe(true);
      expect(db.ids().sort()).toEqual(["a", "b", "c", "d"]);
      expect(db.store.readJson(book + ".quarantine")).toContain(text);
      const { checksum, ...data } = db.store.readJson(book);
      expect(checksum).toBe(contentHash([data]));
      db.data.set(book, "{");
      expect(db.ids().sort()).toEqual(["a", "b", "c", "d"]);
    }
  });

  it("protects a torn mirror if quarantine is full and retries after replay eviction", async () => {
    const db = memory(), backup = book + ".bak";
    db.data.set(backup, "{torn");
    db.store.blocked = k => k.endsWith(".quarantine");
    expect(saveReview([word("cold")], db.store)).toBe(true);
    expect(await flushBook(db.store)).toBe(false);
    expect(db.data.get(backup)).toBe("{torn");
    const replay = SAVE.prefix + "replays";
    db.data.set(replay, "cached");
    db.store.blocked = k => k !== replay && db.data.get(replay) !== "[]";
    expect(saveReview([word("day")], db.store)).toBe(true);
    expect(await flushBook(db.store)).toBe(true);
    expect(db.store.readJson(backup + ".quarantine")).toEqual(["{torn"]);
    expect(db.ids().sort()).toEqual(["cold", "day"]);
  });

  it("keeps learned words and mistakes beyond 500", () => {
    const db = memory();
    const words = Array.from({ length: 501 }, (_, i) => word(String(i)));
    expect(saveReview(words, db.store)).toBe(true);
    expect(db.ids()).toHaveLength(501);
    const known = (id: string, last: number) => ({ ...word(id), missed: false, last, wrote: true });
    expect(saveReview([known("0", 20), known("1", 10)], db.store)).toBe(true);
    expect(db.ids()).toHaveLength(501);
    expect(db.ids()).toContain("0");
    expect(db.ids()).toContain("1");
  });

  it("never hides a concurrent book behind a failed memory write", async () => {
    const db = memory();
    let full = false;
    const shadow = new Map<string, string>();
    const store = { ...db.store, readJson: (k: string) => shadow.has(k) ? JSON.parse(shadow.get(k)!) : db.store.readJson(k),
      writeJson(k: string, v: unknown) { if (!full) return db.store.writeJson(k, v); shadow.set(k, JSON.stringify(v)); return false; },
      commitItem: (k: string, v: string) => !full && db.store.setItem(k, v) };
    saveReview([word("cat")], store);
    expect(await flushBook(store)).toBe(true);
    full = true;
    expect(saveReview([word("dog")], store)).toBe(false);
    full = false;
    db.store.writeJson(book, { v: 1, words: [word("fire"), word("cat")] });
    expect(saveReview([word("road")], store)).toBe(true);
    expect(await flushBook(store)).toBe(true);
    expect(db.store.readJson(book).words.map((w: { wordId: string }) => w.wordId).sort()).toEqual(["cat","dog","fire","road"]);
  });

  it("survives 500 seeded mutations without dropping unrelated records", async () => {
    let seed = 0x9e3779b9;
    const random = (n: number) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
    const fields = ["realm","tuVi","congPhap","daoQua","phapBao","mechLevels","stars","wavesPaid","short","paths","unlocks","recent","path","createdMs"];
    const junk = [null, false, -2, 999, "?", {}, [null], { route: [null] }, { v: 1, runId: "ok", seed: {} }];
    for (let i = 0; i < 500; i++) {
      const db = memory(), field = fields[random(fields.length)]!;
      const raw = { ...base, [field]: junk[random(junk.length)], extra: { i },
        records: { survival: { ...base.records.survival, bestStars: junk[random(junk.length)] }, broken: null } };
      db.data.set(key, pack(raw));
      expect(db.played(), String(i)).toBe(40);
      expect(await saveResult(match(40), db.store)).toBe(true);
      expect(db.played()).toBe(41);
      expect(db.exported().extra).toEqual({ i });
    }
  });

  it("round-trips current bytes and reads three generations within 5 ms", () => {
    const db = memory();
    for (const k of slots) db.data.set(k, pack({ ...base, paths: run }));
    expect(exportProgress(db.store)).toBe(db.data.get(key));
    const t = performance.now();
    for (let i = 0; i < 200; i++) loadKey("save", { ...db.store });
    const mean = (performance.now() - t) / 200;
    console.log("xg09 ms/read", mean);
    expect(mean).toBeLessThanOrEqual(5);
  });

  for (const old of [false, true]) {
    const dir = old ? "../../.base-xg08/src/app/" : "../../src/app/";
    it.skipIf(old && !existsSync(".base-xg08/src/app/save.ts"))("300 interleaved commits, new + " + (old ? "old" : "new"), async () => {
      vi.resetModules();
      const other = await import(/* @vite-ignore */ dir + "save.ts") as typeof import("../../src/app/save");
      const garden = await import(/* @vite-ignore */ dir + "garden-book.ts") as typeof import("../../src/app/garden-book");
      expect(other.saveResult).not.toBe(saveResult);
      expect(garden.saveReview).not.toBe(saveReview);
      const db = memory();
      for (let i = 0; i < 300; i++) {
        const oldTab = old && i % 2 === 1;
        const wrote = await (i % 2 ? other.saveResult : saveResult)(match(i), db.store);
        expect(wrote).toBe(!oldTab);
        if (oldTab) expect(await saveResult(match(i), db.store)).toBe(true);
        expect((i % 2 ? garden.saveReview : saveReview)([word("id" + i)], db.store)).toBe(true);
        expect(db.played()).toBe(i + 1);
        expect(db.ids()).toHaveLength(i + 1);
      }
      expect(db.read().thuHach).toBe(2100);
      expect(new Set(db.ids())).toEqual(new Set(Array.from({ length: 300 }, (_, i) => "id" + i)));
      if (old) {
        db.data.set(key, pack({ ...db.read(), revision: 301, goals: "future" }));
        expect(await saveResult(match(301), db.store)).toBe(true);
        expect(await other.saveResult(match(302), db.store)).toBe(false);
        expect(db.played()).toBe(301);
      }
    });
  }
});

it("xg08 12 keeps both books and playable projections across 500 seeded mutations", async () => {
  let state = 0x08cafe;
  const random = (n: number) => ((state = (Math.imul(state,1664525) + 1013904223) >>> 0) >>> 8) % n;
  const spirit = packBook({ fire: { name: "fire", soul: "flame", meaning: "lửa", rank: 2,
    paid: true, missed: false, win: null, dueMs: null, firstMs: 1 } });
  const plan = planGoals(undefined, 1, { ward: false, numbered: false, shortWords: true,
    longWords: true, picks: 0, mechanisms: 0, posture: false, talisman: false, boss: null });
  const good = { ...base, paths: run, short: { daily: {}, twin: {}, lastDay: 0, stamps: [] },
    goals: { day: 0, marks: 0, weeks: 0, seasonWeeks: 0, souvenirs: 0, lastMatch: "a", latest: [], rows: {}, distinct: [] },
    rewards: { book: spirit.key, match: "a", owned: ["clean"], latest: [], count: 1, quarter: 0, raw: 1, day: 0 } };
  const fields = ["rewards","goals","cultivation","paths","short","records","recent","unlocks","realm","vanKhi"];
  const failures: string[] = [];
  for (let i = 0; i < 500; i++) {
    const db = memory(), field = fields[random(fields.length)]!;
    try {
      saveReview([word("cold"), word("wind")], db.store);
      expect(await flushBook(db.store)).toBe(true);
      db.data.set(SAVE.prefix + "spirits", spirit.text);
      db.data.set(SAVE.prefix + "spirits.bak", spirit.text);
      const raw: Record<string,unknown> = { ...good };
      switch (i % 8) {
        case 0: raw.extension = { i }; break;
        case 1: delete raw[field]; break;
        case 2: raw.goals = { rows: { ["lost-" + i]: { value: i, earnedMs: 1, seen: false } } }; break;
        case 3: raw[field] = -i; break;
        case 4: raw[field] = "x".repeat(4096); break;
        case 5:
          db.data.set(slots[1]!, pack(good));
          db.data.set(book, "{");
          db.data.set(SAVE.prefix + "spirits", spirit.text.slice(0, random(spirit.text.length)));
          break;
        case 6: raw.v = 4 + random(30); raw.extra = i; break;
        case 7: raw.v = 1 + random(2); break;
      }
      const text = raw.v === 1 ? JSON.stringify(raw) : pack(raw);
      db.data.set(key, i % 8 === 5 ? text.slice(0, random(text.length)) : text);
      for (const name of SAVE_KEY_NAMES) {
        if (name !== "save") {
          const data = JSON.parse(encode(name, defaultValue(name), 0));
          const k = Object.keys(data)[random(Object.keys(data).length)]!;
          if (i % 8 === 1) delete data[k];
          else if (i % 8 === 0) data.extra = i;
          else if (i % 8 >= 6) data[name === "skill" ? "version" : "v"] = raw.v;
          else data[k] = i % 8 === 2 ? "retired" : raw[field];
          db.data.set(storageKey(name), i % 8 === 5 ? "{" : JSON.stringify(data));
        }
        if (name === "save") loadKey(name, db.store);
        else saveKey(name, loadKey(name, db.store).value, 0, db.store);
      }
      const current = db.read();
      gallery(current);
      cultivationStatus(current);
      createPaths(db);
      const ok = await commitBattle({ summary: match(41), ticket: { countAtOpen: 1,
        data: { words: [], online: false, streak: 0, reviews: 0, saves: 0 },
        goals: { plan, playedAtOpen: 40, evidence: { counts: { A01: 1 }, distinct: [] } } } }, db.store);
      expect(ok).toBe(true);
      expect(db.ids().sort()).toEqual(["cold","wind"]);
      expect(loadSpirits(db.store)?.fire).toMatchObject({ rank: 2, paid: true, meaning: "lửa" });
      expect(db.read().recent[0]?.id).toBe("game-41");
      if (i % 8 === 2) expect(db.exported().goals.rows["lost-" + i]?.earnedMs).toBe(1);
    } catch (error) { failures.push(i + " " + field + " " + String(error).slice(0,120)); }
  }
  expect(failures).toEqual([]);
}, 60000);

it("xg15 08 races two windows through 500 barriers with seeded stops", async () => {
  const dir = mkdtempSync(join(process.cwd(), "tests/app/.xg15-"));
  const spawn = () => fork(new URL("./save-window.ts", import.meta.url), [dir], { execArgv: ["--import","tsx"] });
  const tabs = [spawn(), spawn()];
  const ask = (child: ChildProcess, i: number, cut = 0, ready?: () => void) => new Promise<boolean>((resolve, reject) => {
    function exited(code: number) {
      child.off("message", receive);
      if (code === 82) resolve(false);
      else reject(Error("window exit " + code));
    }
    function receive(ok: unknown) {
      if (ok === "ready") return ready!();
      child.off("exit", exited);
      child.off("message", receive);
      if (ok) resolve(true);
      else reject(Error("write " + i));
    }
    child.once("exit", exited);
    child.on("message", receive);
    child.send({ i, cut });
  });
  let seed = 808, stops = 0;
  try {
    expect(tabs[0]!.pid).not.toBe(tabs[1]!.pid);
    for (let round = 0; round < 500; round++) {
      let waiting = 0;
      const ready = () => { if (++waiting === 2) for (const tab of tabs) tab.send({ go: true }); };
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const done = await Promise.all(tabs.map((tab, t) => ask(tab, round * 2 + t,
        round === 0 ? 1 : seed % 41 === 0 && t === round % 2 ? 1 + (seed >>> 8) % 4 : 0, ready)));
      for (const [t, ok] of done.entries()) if (!ok) { stops++; tabs[t] = spawn(); }
      if (done.includes(false)) await ask(tabs[0]!, -1);
      const revisions = slots.map(k => join(dir, k)).filter(existsSync).map(k => JSON.parse(readFileSync(k,"utf8")).revision);
      expect(Math.max(...revisions), "barrier " + round).toBe(2 * (round + 1));
    }
    const store = {
      getItem(k: string) {
        const f = join(dir, k);
        return existsSync(f) ? readFileSync(f, "utf8") : null;
      },
      setItem: () => false,
    };
    expect(stops).toBe(13);
    expect(loadKey("save", store).value).toMatchObject({
      thuHach: 1000, vanKhi: 475, rewards: { count: 1000 }, records: { heart: { played: 1000 } },
    });
    const book = loadSpirits(store)!;
    expect(Object.keys(book)).toHaveLength(1000);
    expect(Object.values(book).every(w => w.paid)).toBe(true);
    for (let i = 0; i < 8; i++) expect(store.getItem(SAVE.prefix + "reward-pending." + i)).toBeFalsy();
    console.log("xg15 stops", stops);
  } finally {
    for (const child of tabs) if (child.connected) child.disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
}, 240000);

it("salvages damaged legacy balances without allowing a partial file to replace an import", async () => {
  const db = memory();
  const raw = JSON.stringify({ v: 1, thuHach: 7, vanKhi: 9, realm: -1, congPhap: [] });
  db.data.set(key, raw);
  expect(db.read()).toMatchObject({ thuHach: 7, vanKhi: 9, realm: 0 });
  expect(db.store.readJson(key + ".quarantine")).toContain(raw);
  expect(await saveResult(match(0), db.store)).toBe(true);
  expect(db.read().thuHach).toBe(14);
  expect(await importProgress(raw, db.store)).toBe(false);
});

it("keeps an opaque newer goals format untouched instead of replacing it with empty rows", async () => {
  const db = memory();
  const text = pack({ ...base, v: 8, goals: "opaque" });
  db.data.set(key, text);
  const plan = planGoals(undefined, 1, { ward: false, numbered: false, shortWords: true,
    longWords: true, picks: 0, mechanisms: 0, posture: false, talisman: false, boss: null });
  expect(await saveResult(match(45), db.store, { plan, playedAtOpen: 40,
    evidence: { counts: { A01: 1 }, distinct: [] } })).toBe(false);
  expect(db.data.get(key)).toBe(text);
  expect(db.played()).toBe(41); // queued for the page
  expect(db.exported().goals).toBe("opaque");
});

it("keeps a damaged v1 technique and archives its original before migrating", async () => {
  const db = memory();
  const { realm, tuVi, daoQua, phapBao, mechLevels, thuLau, vanKhi, thuHach, stars, wavesPaid } = base;
  const text = JSON.stringify({ v: 1, realm, tuVi, daoQua, phapBao, mechLevels, thuLau, vanKhi, thuHach, stars, wavesPaid,
    congPhap: [{ id: "retired", tier: 2, points: -3, ngoChieu: null, extra: 1 }] });
  db.data.set(key, text);
  expect(await saveResult(match(44), db.store)).toBe(true);
  expect(db.read().congPhap).toMatchObject([{ id: "retired", tier: 2, points: 0, extra: 1 }]);
  expect(db.store.readJson(key + ".quarantine")).toContain(text);
  expect(await importProgress(text, db.store)).toBe(false);
});
