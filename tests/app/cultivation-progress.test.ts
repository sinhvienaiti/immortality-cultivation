import { expect, it } from "vitest";
import { cultivationStatus, promote } from "../../src/app/cultivation-progress";
import { mastery, trackEffort } from "../../src/app/mastery";
import { beginPath } from "../../src/app/path-run";
import { freshProgress, migrateProgress, settle, type MatchSummary } from "../../src/app/progress";
import { exportProgress, importProgress, saveResult } from "../../src/app/save";
import { encode, loadKey, saveKey, storageKey } from "../../src/app/storage";
import { openTribulation, trialWords } from "../../src/app/tribulation";
import { RANKS, REALMS } from "../../src/content/data/cultivation-ranks";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { SimEvent } from "../../src/content/types";
import { lightning, TRIAL_TICKS, tribulation } from "../../src/sim/tribulation";

const effort = { reviews: 0, boss: false, skills: {}, paths: {} };
const match = (n: number, waves = 6): MatchSummary => ({
  id: "m-" + n, mode: "survival", stage: THANH_THACH_AI.id, preset: "balanced", outcome: "defeat",
  ticks: 999, waves, kills: 0, words: 0, stars: 0, skills: [], thuHach: 0, endedMs: n,
});
function memory() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem(k: string, v: string) { data.set(k, v); return true; } };
}

it("credits a partial defeat, a new wave and a dead king on retreat, carrying tenths between replays", () => {
  const first = settle(freshProgress(), { ...match(1, 2), effort: { ...effort, reviews: 2 } });
  expect(first.tuVi).toBe(20);
  const second = settle(first, { ...match(2, 3), outcome: "retreat", effort: { ...effort, boss: true } });
  expect(second.tuVi).toBe(114);
  expect(second.cultivation?.tenth).toBe(4);
  expect(second.wavesPaid[THANH_THACH_AI.id]).toEqual([1, 2, 3, 0]);
  expect(settle(second, { ...match(2), effort })).toBe(second);
  const third = settle(second, { ...match(3, 3), words: 500, preset: "learn", effort: { ...effort, boss: true } });
  expect(third.tuVi).toBe(146);
  expect(third.cultivation?.tenth).toBe(5);
  expect(cultivationStatus(third).earned.map(r => r.title)).toEqual(["First Spark"]);
  expect(settle(third, { ...match(4, 1), stage: "another", effort }).tuVi).toBe(155);
  expect(migrateProgress(settle(freshProgress(), match(1)))?.tuVi).toBe(0);
});

it("gates all seven late periods, even at the cap, and never promotes past Integration", () => {
  expect(new Set(RANKS.map(r => r.title)).size).toBe(21);
  let save = freshProgress();
  for (const [realm, rate] of REALMS.entries()) {
    expect(promote(save, realm)).toBeNull();
    const start = save.tuVi;
    for (let i = 0; i < 6; i++) {
      save = settle(save, { ...match(realm * 6 + i, [5,5,5,5,5,6][i]), stage: "chapter-" + realm + "-" + i,
        effort: { ...effort, boss: i === 5 } });
    }
    expect(save.tuVi - start).toBe(rate.costs.reduce((a,b) => a+b, 0));
    expect(cultivationStatus(save)).toMatchObject({ realm, ready: true, rank: { period: "Late" } });
    expect(cultivationStatus(save).earned).toHaveLength(3 * realm + 2);
    const extra = settle(save, { ...match(100 + realm), effort: { ...effort, reviews: 2, paths: { sword: 1 } } });
    expect(extra.tuVi).toBe(save.tuVi);
    expect(extra.cultivation?.paths.sword).toBe(realm + 1);
    save = promote(extra, realm)!;
    expect(promote(save, realm)).toBeNull();
    expect(migrateProgress(save)).toEqual({ ...save, v: 3 });
  }
  expect(cultivationStatus(save)).toMatchObject({ realm: 6, ready: false, complete: true });
  expect(cultivationStatus(save).earned.at(-1)?.title).toBe("Grandmaster");
});

it("imports one legacy estimate, validates all optional keys and preserves active choices", async () => {
  const store = memory();
  const old = { ...freshProgress(), unlocks: ["free"], path: "sigil",
    short: { lastDay: 0, stamps: [], daily: {}, twin: {} },
    goals: { day: 1, rows: {}, distinct: [], marks: 0, weeks: 0, seasonWeeks: 0, souvenirs: 0, lastMatch: "m-1", latest: [] },
    paths: beginPath({ runId: "trip", seed: 7, preset: "balanced", skills: BORROWED_V1 }),
    records: { survival: { played: 3, won: 1, bestWaves: 6, bestKills: 0, bestStars: 0 } } };
  expect(await importProgress(encode("save", old, 0), store)).toBe(true);
  const saved = loadKey("save", store).value;
  expect(saved).toMatchObject({ ...old, v: 3, revision: 1, tuVi: 72, cultivation: { tenth: 6 } });
  expect(migrateProgress(saved)).toEqual(saved);
  expect(migrateProgress({ ...saved, extra: {} })).toMatchObject({ extra: {}, v: 3 });
  for (const key of ["goals", "short", "paths", "cultivation"]) expect(migrateProgress({ ...saved, [key]: {} })?.records).toEqual(saved.records);
  for (const bad of [{ tenth: 10 }, { complete: true }, { skills: { fake: 1.5 } }, { paths: { sword: -1 } }, { extra: 0 }]) {
    const repaired = migrateProgress({ ...saved, cultivation: { ...saved.cultivation, ...bad } })!;
    expect(repaired.cultivation).toMatchObject({ complete: false, paths: {}, skills: {} });
    expect(repaired.cultivation!.tenth).toBeLessThanOrEqual(9);
  }
  await saveResult({ ...match(4, 1), effort }, store);
  expect(loadKey("save", store).value.tuVi).toBe(75);
  expect(await importProgress(exportProgress(store), store)).toBe(true);
  expect(loadKey("save", store).value.tuVi).toBe(75);
});

it("only credits a local resolved clean action, an actual path success and a paid review", () => {
  const meter = trackEffort(0, "tuong-lieu");
  const word = { type: "word-complete", seat: 0, wordId: "quiet", errors: 0 };
  const cast = { type: "cast", seat: 0, wordId: "quiet", skill: "van-kiem", actionId: 1, state: "resolved" };
  const path = { type: "path-pattern", seat: 0, path: "sword", state: "success", actionId: 3, rewarded: false };
  meter.observe([word, { ...cast, state: "held" }] as SimEvent[]);
  meter.observe([cast, cast, { ...word, errors: 1 }, { ...cast, actionId: 2 }, word, { ...cast, actionId: 3, state: "fizzled" },
    { ...cast, seat: 1 }, path, path, { ...path, actionId: 4, state: "break" },
    { type: "linh-sa", seat: 0, reason: "review-card", delta: 3 },
    { type: "linh-sa", seat: 0, reason: "learn-ahead", delta: 2 },
    { type: "death", species: "tuong-lieu" }] as SimEvent[]);
  expect(meter.finish(false)).toEqual({ boss: true, reviews: 1, skills: { "van-kiem": 1 }, paths: { sword: 1 } });
  for (const [rank, count] of [9,10,50,200].entries()) {
    const book = { skills: { "van-kiem": count }, paths: { sigil: count } };
    for (const m of [mastery(book, "skills", "van-kiem"), mastery(book, "paths", "sigil")]) {
      expect(m.notes).toHaveLength(rank);
      expect(m.mark).toBe([null, "Initiate", "Adept", "Master"][rank]);
    }
  }
});

it("selects personal mistakes before due words and excludes future reviews", () => {
  const entry = { wordId: "a", vi: "nghĩa", missed: false, due: 90 };
  expect(trialWords([{ ...entry, text: "quiet" }, { ...entry, text: "late", due: 101 },
    { ...entry, text: "quite", missed: true }], null, [], 100)).toEqual(["quite", "quiet"]);
  expect(lightning([], 35)).toEqual([]);
  for (const speed of [15,25,35,70,120]) {
    const beats = lightning(["mountain"], speed);
    expect(beats.at(-1)?.end).toBe(4500);
    expect(tribulation(beats).advance(TRIAL_TICKS).state).toBe("failed");
  }
});

it("retries immediately without writing, then claims once across windows with no spending", async () => {
  const store = memory();
  expect(openTribulation(["wind"], 35, store)).toEqual({ reason: "not-ready" });
  const old = { ...freshProgress(), records: { heart: { played: 100, won: 8, bestWaves: 6, bestKills: 0, bestStars: 0 } } };
  store.data.set(storageKey("save"), encode("save", old, 0));
  expect(openTribulation([], 35, store)).toEqual({ reason: "no-words" });
  const a = openTribulation(["wind"], 35, store), b = openTribulation(["wind"], 35, store);
  for (const trial of [a,b]) {
    if (!trial.advance) throw Error("trial missing");
    expect(trial.advance(1, "x").typed).toBe(0);
    expect(trial.advance(TRIAL_TICKS).state).toBe("failed");
    expect(await trial.claim()).toBe(false);
    expect(trial.retry().power).toBe(100);
    for (const bolt of lightning(["wind"], 35)) {
      for (const [i, char] of [...bolt.text].entries()) trial.advance(bolt.start + i + 1, char);
    }
    expect(await trial.claim()).toBe(false);
    expect(trial.advance(TRIAL_TICKS).state).toBe("passed");
  }
  expect(loadKey("save", store).value).toMatchObject({ revision: 0, realm: 0, tuVi: 357 });
  expect(await Promise.all([a.claim!(), b.claim!()])).toEqual([true, false]);
  const promoted = loadKey("save", store).value;
  expect(promoted).toMatchObject({ revision: 1, realm: 1, tuVi: 357 });
  expect(cultivationStatus(promoted).current).toBe(0);
  expect(await saveKey("save", promoted, 0, store)).toBe(true);
});

it.each([
  { cultivation: { skills: { future: 210, "van-kiem": 11 }, paths: { shadow: 12 }, tenth: 1, complete: false } },
  { goals: { day: 1, rows: { A999: { value: 2, earnedMs: 2, seen: false } }, distinct: [], marks: 0,
    weeks: 0, seasonWeeks: 0, souvenirs: 0, lastMatch: "m-1", latest: ["A999"] } },
  { rewards: { day: 1, raw: 2, quarter: 0, count: 2, owned: ["future"], latest: ["future"], match: "m-1", book: null } },
  { short: { lastDay: 0, stamps: [], daily: { "20261226:80:future:0:11223344": { passed: false, seals: 1, good: 1, total: 1 } }, twin: { future: 4 } } },
  { unlocks: ["chapter-9.7"], records: { future: { played: 3, won: 1, bestWaves: 6, bestKills: 2, bestStars: 1 } } },
])("round-trips unfamiliar codes without crediting them %#", extra => {
  const raw = { ...freshProgress(), tuVi: 22, ...extra };
  const saved = migrateProgress(raw);
  expect(saved).toMatchObject({ ...raw, v: Object.keys(extra).some(k => ["goals","rewards","cultivation"].includes(k)) ? 3 : 2 });
  const next = migrateProgress(settle(saved!, { ...match(2, 1), effort }));
  expect(next).toMatchObject(extra);
  expect(next?.tuVi).toBe(31);
  if (saved?.cultivation) {
    const { book } = cultivationStatus(saved);
    expect(book.skills).toEqual({ "van-kiem": 11 });
    expect(book.paths).toEqual({});
    expect(mastery(saved.cultivation, "skills", "future").mark).toBeNull();
  }
});

it("requires comparable real bolt fractions across word lengths and speeds", () => {
  const ratios: number[] = [];
  for (const speed of [15,25,35,70]) for (const text of ["cat","mountain"]) {
    const bolts = lightning([text], speed);
    function passes(n: number) {
      const trial = tribulation(bolts);
      for (const b of bolts.slice(0,n)) for (const [i,c] of [...b.text].entries()) trial.advance(b.start+i+1,c);
      return trial.advance(TRIAL_TICKS).state === "passed";
    }
    const min = bolts.findIndex((_, i) => passes(i+1)) + 1;
    expect(min).toBeGreaterThan(0);
    expect(passes(min-1)).toBe(false);
    ratios.push(min/bolts.length);
    console.info(speed,text,min,bolts.length);
  }
  expect(Math.max(...ratios)-Math.min(...ratios)).toBeLessThanOrEqual(.10);
});

it("teaches twelve distinct skill tactics in short English sentences", () => {
  const skills = ["ngu-kiem-quyet","nhat-tuyen-xuyen-van","lac-kiem-tran","phan-than",
    "nguyet-nhan-lien-hoan","hoi-kiem-ho-than","frost-lance","van-kiem","ngu-kiem-giang",
    "phi-kiem-tran","nhat-tuyen-khai-son","nguyet-nhan-man-nguyet"];
  const tips = skills.map(id => mastery({ skills: { [id]: 10 }, paths: {} }, "skills", id).notes[0]!);
  expect(new Set(tips).size).toBe(12);
  for (const t of tips) {
    expect(t).toMatch(/^[A-Z][a-zA-Z0-9 ,'-]+\.$/);
    expect(t.split(" ").length).toBeLessThanOrEqual(12);
  }
});

it("preserves a suspended room with an unavailable skill", () => {
  const paths = beginPath({runId:"old",seed:1,preset:"balanced",skills:BORROWED_V1});
  for (const id of ["future","luu-quang-bo"]) {
    const raw = { ...freshProgress(), paths:{...paths,skills:[...paths.skills.slice(0,3),id]} };
    expect(migrateProgress(raw)).toEqual(raw);
  }
});

it("keeps unknown soul codes in storage and exposes only supported spirits", async () => {
  const { packBook, unpackBook, spirits } = await import("../../src/app/word-spirits");
  const old = { name:"cat",meaning:"mèo",soul:"sleep" as const,firstMs:1,win:null,rank:1,dueMs:null,paid:true,missed:false };
  const raw = { cat:old, dog:{...old,name:"dog",soul:"next-soul" as typeof old.soul} };
  const {text,key} = packBook(raw);
  const book = unpackBook(text,key);
  expect(book).toEqual(raw);
  expect(spirits(book!,2).map(s=>s.name)).toEqual(["cat"]);
});

it("keeps future preset and route codes in history through a new settlement", () => {
  const paths = { route:["swift"], awards:[1,1], seals:2, passed:false, bonus:false };
  const row = { ...match(1), preset:"expert", mode:"hidden-paths", paths };
  const old = migrateProgress({ ...freshProgress(), recent:[row] });
  expect(old?.recent).toEqual([row]);
  expect(migrateProgress(settle(old!,match(2)))?.recent[1]).toEqual(row);
});

it("ignores unknown souls in collections and leaves their entries untouched", async () => {
  const { collections, advanceBook } = await import("../../src/app/word-spirits");
  const old = {name:"fire",meaning:"lửa",soul:"future" as "flame",firstMs:1,win:null,rank:1,dueMs:null,paid:true,missed:false};
  expect(collections({fire:old})[0]!.missing).toContain("fire");
  const update = advanceBook({fire:old},[{name:"fire",meaning:"",firstMs:5,clean:true,missed:false,
    fresh:true,corrected:false,before:null}],{},"m-2",true);
  expect(update.book.fire).toEqual(old);
  expect(update.fresh).toEqual([]);
});

it("gives ward advice that also works with Survival's different block count", () => {
  const note = mastery({skills:{"hoi-kiem-ho-than":10},paths:{}}, "skills","hoi-kiem-ho-than").notes[0];
  expect(note).toMatch(/up to 5 s\b/i);
});

it.each(["battle","recall"])("keeps an unfamiliar route carrying questions during %s", phase => {
  const paths = { ...beginPath({runId:"old",seed:1,preset:"balanced",skills:BORROWED_V1}),
    phase, route:["future"], awards:[1], seen:[{id:"cat",missed:true}], questions:["cat"] };
  const raw = { ...freshProgress(), paths };
  const save = migrateProgress(raw);
  expect(save).toEqual(raw);
  expect(migrateProgress(settle(save!,match(2)))?.paths).toEqual(paths);
  expect(migrateProgress({ ...raw, paths:{ ...paths,route:["risk"] } })).toMatchObject({ v: 3, paths: { route: ["risk"] } });
});

it("keeps a new short mode code in a recognized record format", () => {
  const row = { ...match(1), mode:"future-tide", short:{id:"future-tide",passed:false,bonus:false,slots:2} };
  const save = migrateProgress({ ...freshProgress(), recent:[row] });
  expect(save?.recent).toEqual([row]);
  expect(migrateProgress(settle(save!,match(2)))?.recent[1]).toEqual(row);
  expect(migrateProgress({ ...freshProgress(), recent:[{...row,short:{...row.short,slots:-1}}] })?.recent[0]?.id).toBe(row.id);
});
