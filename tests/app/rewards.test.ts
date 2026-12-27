import { waitForReady } from "../limits";
import { describe, expect, it, vi } from "vitest";
import { beginPath, finishRoom, pathResult } from "../../src/app/path-run";
import { BORROWED_V1 } from "../../src/content/data/short-modes";
import { planGoals, goalTotals } from "../../src/app/goals";
import { GOALS } from "../../src/content/data/goals";
import { countGoals } from "../../src/app/goal-counter";
import { freshProgress, migrateProgress, settle, type MatchSummary } from "../../src/app/progress";
import { exportProgress, importProgress, saveFinishedMatch } from "../../src/app/save";
import { commitProgress, encode, writeWithSpace, writeReplayCache, LETTER_EFFECTS, LETTER_TATTOOS, loadKey, MAX_PROGRESS_CHARS, WORD_STYLES } from "../../src/app/storage";
import { award, credit, type RewardEvent } from "../../src/app/rewards";
import { openBattle, battleEvidence, snapshot, type BattleTicket } from "../../src/app/reward-battle";
import { masterTechnique, commitBattle, loadSpirits, onReward, resumeRewards } from "../../src/app/reward-journal";
import { COLLECTIONS, gallery } from "../../src/app/reward-catalog";
import { advanceBook, spiritRank, spirits, type Reading, type Snapshot } from "../../src/app/word-spirits";
import { GAME_ID } from "../../src/content/rules";
import { LearningBridge } from "../../src/kit/learning/bridge";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import fixture from "../sim/fixtures/xa87-pre-radius-replay.json";
import type { Replay, SimEvent } from "../../src/content/types";

const now = Date.UTC(2026, 11, 21);
const reading = (mastery = 70, recalls = 2, due = false): Reading =>
  ({ mastery, recalls, due, dueMs: now + (due ? 0 : 1000) });
const after = (names: readonly string[]) => Object.fromEntries(names.map(name => [name, reading()]));
const online = async (names: readonly string[]) => after(names);
const plan = planGoals(undefined, now, { shortWords: true, longWords: true, ward: true, picks: 3,
  mechanisms: 2, talisman: false, posture: true, numbered: true, boss: null });
function memory() {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem(k: string, v: string) { data.set(k, v); return true; } };
}
const word = (name: string, errors = 0, seat = 0) => ({ type: "word-complete", seat, wordId: name, text: name,
  errors, activity: "typing-skill", channel: "typing", grade: "good", tick: 2 } as SimEvent);
const gloss = (name: string) => ({ vi: name === "fire" ? "lửa" : "nghĩa", ipa: "" });
function receipt(id = "one", names = ["fire", "hot", "cook"], before: Snapshot | null = {}) {
  const summary: MatchSummary = { id, mode: "heart", stage: "s", preset: "balanced", endedMs: now + 1, words: names.length,
    outcome: "victory", waves: 1, stars: 1, skills: [], ticks: 10, kills: 0, thuHach: 2 };
  const events = [{ type: "phase", phase: "wave", tick: 1 }, { type: "wave-start", tick: 1, wave: 1 },
    ...names.map(n => word(n))] as SimEvent[];
  const ticket: BattleTicket = { goals: { plan, evidence: countGoals(events, "victory"), playedAtOpen: 0 }, countAtOpen: 0,
    data: battleEvidence(events, 0, before, new Set(names), gloss, new Map(), now) };
  return { summary, ticket };
}
describe("Word Spirits", () => {
  it("uses the portal samples, never counts hints, and treats a failed lookup differently from no records", () => {
    const sample = { activityType: "review-card", result: "correct" };
    expect(snapshot(null, now)).toBeNull();
    expect(snapshot({ items: [] }, now)).toEqual({});
    expect(snapshot({ items: [{ entityId: "fire", mastery: 70, recentSamples: [sample, { ...sample, hintUsed: true }],
      nextReviewAt: new Date(now).toISOString() }] }, now)).toEqual({ fire: reading(70, 1, true) });
    expect([reading(39),reading(40),reading(69),reading(70,1),reading()].map(spiritRank)).toEqual([0,1,1,2,3]);
  });
  it("keeps the first encounter, win and best rank through a lapse, a due return and an outage", () => {
    const words = receipt("loss", ["fire"]).ticket.data.words;
    let book = advanceBook({}, words, { fire: reading(39) }, "loss", false).book;
    const later = [{ ...words[0]!, firstMs: now + 1, before: reading(40,0,true) }];
    const born = advanceBook(book, later, { fire: reading() }, "win", true);
    book = born.book;
    expect(born.events[0]?.type).toBe("spirit-born");
    expect(spirits(book, now)[0]).toMatchObject({ name: "fire", meaning: "lửa", firstMs: now, win: "win",
      soul: "flame", rank: 3, faded: false });
    expect(spirits(book, now + 1000)[0]!.faded).toBe(true);
    expect(advanceBook(book, later, null, "out", true).book).toBe(book);
    const lapse = advanceBook(book, [{ ...later[0]!, clean: false }], { fire: reading(0,0,true) }, "bad", false);
    expect(lapse.book.fire!.rank).toBe(3);
    const back = advanceBook(lapse.book, later, { fire: reading() }, "last", true);
    expect(back.events).toMatchObject([{ type: "spirit-ranked", from: 3, spirit: { rank: 4, win: "win" } }]);
    expect(advanceBook(back.book, later, {}, "again", true).events).toEqual([]);
  });
  it("counts a clean streak within a wave, real blocks, corrections and only paid review answers", () => {
    const events = [word("dog", 1), word("cat", 1, 1), { type: "wave-start" }, word("dog"), word("dog"),
      { type: "wave-end" }, { type: "wave-start" }, word("dog"), word("dog"), word("dog"),
      { type: "ward", stage: "block", seat: 0 }, { type: "ward", stage: "start", seat: 0 },
      { type: "linh-sa", delta: 9, reason: "review-card", seat: 0 }, { type: "linh-sa", delta: 3, reason: "learn-ahead", seat: 0 }] as SimEvent[];
    const data = battleEvidence(events, 0, { dog: reading(20,0,true) }, new Set(), gloss, new Map(), now);
    expect(data).toMatchObject({ streak: 3, saves: 1, reviews: 1, words: [{ corrected: true, clean: true }] });
    const { summary } = receipt();
    const save = freshProgress();
    const result = award(save, settle(save, summary), summary, plan.day, data, {}, {});
    expect(result.save.vanKhi).toBe(2);
    expect(result.save.rewards.owned).toEqual(["rescue","return"]);
    const quit = award(save, save, { ...summary, outcome: "retreat" }, plan.day, data, {}, {});
    expect(quit.save.vanKhi).toBe(2);
    expect(quit.save.rewards.owned).toEqual([]);
  });
  it("uses only existing styles, tattoos and effects", () => {
    for (const { look } of COLLECTIONS) {
      expect(WORD_STYLES).toContain(look.wordStyle);
      expect(LETTER_TATTOOS).toContain(look.letterTattoo);
      expect(LETTER_EFFECTS).toContain(look.letterEffect);
    }
  });
  it("recognizes an outstanding portal mistake without mistaking a weak word for a due word", () => {
    const prior = snapshot({ items: [{ entityId: "fire", mastery: 25, lastWrongAt: new Date(now).toISOString() }] }, now);
    const words = receipt("return", ["fire"], prior).ticket.data.words;
    const result = advanceBook({}, words, after(["fire"]), "return", true);
    expect(result).toMatchObject({ recovered: ["fire"], fresh: [], due: [] });
  });
  it("preserves quarters at the cap, including across midnight, and awards 5 once per completed technique", async () => {
    const store = memory();
    await Promise.all([masterTechnique("a","Sword",now,store), masterTechnique("a","Sword",now,store)]);
    const out = { save: loadKey("save", store).value };
    expect(out.save.vanKhi).toBe(5);
    const cap = credit({ ...out.save.rewards!, days: undefined, day: 1, raw: 299 }, 1, 4);
    expect(cap).toMatchObject({ paid: 1, day: 1, raw: 303, quarter: 3 });
    expect(credit({ ...out.save.rewards!, ...cap }, 2, 301)).toMatchObject({ paid: 301, day: 2, raw: 301, quarter: 0 });
  });
});

describe("atomic reward journal", () => {
  it("connects the live ticket, portal snapshots, saved goals and post-commit events", async () => {
    const store = memory();
    const header = (fixture as Replay).header;
    const lookup = vi.spyOn(LearningBridge.prototype, "lookup")
      .mockResolvedValueOnce({ items: [] })
      .mockResolvedValueOnce({ items: [{ entityId: "lantern", mastery: 40 }] });
    const seen: number[] = [];
    const off = onReward((_, event) => {
      if (event.type === "spirit-born") seen.push(loadKey("save", store).value.vanKhi);
    });
    try {
      expect(openBattle(header, THANH_THACH_AI, 0, now, gloss, "replay", false)).toBeUndefined();
      const battle = openBattle(header, THANH_THACH_AI, 0, now, gloss, "live", false)!;
      expect(lookup).toHaveBeenCalledOnce();
      battle.collect([{ type: "phase", phase: "wave", tick: 1, wave: 1 } as SimEvent, word("lantern")]);
      const result = await saveFinishedMatch(receipt().summary, { replay: () => fixture as Replay }, store, battle.close("victory"));
      expect(result.progress).toBe(true);
      expect(seen).toEqual([1]);
      expect(loadKey("save", store).value.goals?.rows.A01?.value).toBe(1);
      expect(loadSpirits(store)?.lantern?.rank).toBe(1);
      expect(lookup).toHaveBeenCalledTimes(2);
    } finally { off(); lookup.mockRestore(); }
  });
  it("keeps a finished battle when the opening lookup is unavailable", async () => {
    const store = memory();
    const lookup = vi.spyOn(LearningBridge.prototype, "lookup").mockRejectedValueOnce(new Error("offline"));
    try {
      const battle = openBattle((fixture as Replay).header, THANH_THACH_AI, 0, now, gloss, "live", false)!;
      battle.collect([word("lantern")]);
      expect(await commitBattle({ summary: { ...receipt().summary, outcome: "defeat" }, ticket: battle.close("defeat") }, store)).toBe(true);
      expect(loadKey("save", store).value).toMatchObject({ vanKhi: 0, rewards: { count: 1 } });
      expect(loadSpirits(store)).toEqual({});
      expect(lookup).toHaveBeenCalledOnce();
    } finally { lookup.mockRestore(); }
  });
  it("orders lines, pays once across two writers, restores the latest backup and keeps owned looks offline", async () => {
    const store = memory();
    const events: RewardEvent[] = [];
    const stop = onReward((_, e) => events.push(e));
    const row = receipt("one", ["fire","hot","cook","fire","hot","cook"]);
    expect(await Promise.all([commitBattle(row, store, online), commitBattle(row, store, online)])).toEqual([true,true]);
    stop();
    const s = loadKey("save", store).value;
    expect(s).toMatchObject({ revision: 1, vanKhi: 3, thuHach: 2, rewards: { owned: ["clean","set-fire"] } });
    expect(events.filter(e => e.type === "spirit-born")).toHaveLength(3);
    expect(events.filter(e => e.type === "set-complete")).toEqual([{ type: "set-complete", id: "fire" }]);
    const lines = events.filter(e => e.type === "reward-line");
    expect(lines.map(l => l.code)).toEqual(s.rewards!.latest);
    expect(lines.every(l => !!l.reason)).toBe(true);
    expect([...new Set(lines.map(l => l.layer))]).toEqual(["battle","skill","milestone"]);
    expect(gallery(s).find(i => i.id === "set-fire")?.look).toEqual(COLLECTIONS[0]!.look);
    const book = loadSpirits(store);
    store.data.set(GAME_ID + ".spirits", "{");
    expect(loadSpirits(store)).toEqual(book);
    expect(await commitBattle(receipt("two", ["water"]), store, async () => null)).toBe(true);
    expect(loadSpirits(store)).toMatchObject({ ...book, water: { awaitingFirst: true, paid: false } });
    expect(loadKey("save", store).value.vanKhi).toBe(3);
    await commitBattle(receipt("three"), store, online);
    expect(loadKey("save", store).value.rewards!.latest).not.toContain("set-fire");
    expect(loadKey("save", store).value.vanKhi).toBe(3);
  });
  it("recovers before lookup and after staging, then ignores a receipt left after the save", async () => {
    const store = memory();
    const row = receipt();
    let release!: (value: Snapshot) => void;
    const first = commitBattle(row, store, () => new Promise(resolve => { release = resolve; }));
    const pending = GAME_ID + ".reward-pending.0";
    await waitForReady(() => expect(release).toBeTypeOf("function"));
    const intent = store.data.get(pending)!;
    expect(intent).toBeTruthy();
    const fail = { ...store, setItem: (k: string, v: string) => !k.startsWith(GAME_ID + ".save") && store.setItem(k,v) };
    expect(await resumeRewards(fail, online)).toBe(false);
    expect(loadSpirits(store)).toEqual({});
    expect(loadKey("save", store).value.vanKhi).toBe(0);
    const disconnected = vi.fn(async () => null);
    expect(await resumeRewards(store, disconnected)).toBe(true);
    expect(disconnected).not.toHaveBeenCalled();
    release(after(["fire","hot","cook"]));
    await first;
    store.data.set(pending, intent);
    expect(await resumeRewards(store, online)).toBe(true);
    expect(loadKey("save", store).value).toMatchObject({ revision: 1, vanKhi: 3, rewards: { count: 1 } });
    expect(Object.keys(loadSpirits(store)!)).toHaveLength(3);
  });
  it("repairs an interrupted mirror without a second award and archives two damaged copies", async () => {
    const store = memory();
    const key = GAME_ID + ".spirits", backup = key + ".bak";
    const failMirror = { ...store, setItem: (k: string, v: string) => k !== backup && store.setItem(k, v) };
    expect(await commitBattle(receipt(), failMirror, online)).toBe(true);
    const saved = loadKey("save", store).value;
    expect(saved.vanKhi).toBe(3);
    expect(store.data.has(backup)).toBe(false);
    const notify = vi.fn();
    const stop = onReward(notify);
    try {
      expect(await resumeRewards(store, online)).toBe(true);
      expect(store.data.get(backup)).toBe(store.data.get(key));
      expect(notify).not.toHaveBeenCalled();
      store.data.set(backup, "broken");
      store.data.set(key, "broken");
      expect(loadSpirits(store)).toBeNull();
      expect(await commitBattle(receipt("two", ["water"]), store, online)).toBe(true);
      expect(loadKey("save", store).value).toMatchObject({ vanKhi: saved.vanKhi+1, rewards: { count: 2 } });
      expect(JSON.parse(store.data.get(key+"-pairs.quarantine")!)).toEqual([["broken", "broken"]]);
      expect(store.data.get(backup)).toBe(store.data.get(key));
      expect(loadSpirits(store)?.water?.paid).toBe(true);
      expect(notify).toHaveBeenCalledWith("two", expect.objectContaining({ code: "record" }));
    } finally { stop(); }
  });
  it("keeps short, paths, goals and rewards together and isolates malformed optional fields", async () => {
    const store = memory();
    const before = beginPath({ runId: "route", preset: "balanced", seed: 1, skills: BORROWED_V1 });
    const next = finishRoom(before, "defeat", [], []);
    await commitProgress(s => ({ ...s, paths: before, short: { lastDay: 0, daily: {}, stamps: [], twin: {} } }), store);
    const row = receipt("route:1");
    const summary: MatchSummary = { ...row.summary, mode: "hidden-paths", outcome: "defeat", paths: pathResult(next) };
    expect(await commitBattle({ ...row, summary, room: { before, next } }, store, online)).toBe(true);
    const s = loadKey("save", store).value;
    expect(s).toMatchObject({ short: { lastDay: 0 }, paths: next, goals: { marks: 0 }, rewards: { count: 1 } });
    expect(migrateProgress(s)).toEqual(s);
    for (const key of ["goals","short","paths","rewards","future"]) expect(migrateProgress({ ...s, [key]: {} })?.recent).toEqual(s.recent);
    expect(migrateProgress({ ...s, rewards: { ...s.rewards, quarter: 4 } })?.rewards?.quarter).toBe(3);
  });
  it("keeps a sighting before the first completion without giving early credit", async () => {
    const data = battleEvidence([], 0, {}, new Set(), gloss, new Map([["fire",now-100]]), now);
    const seen = advanceBook({}, data.words, after(["fire"]), "first", true);
    expect(spirits(seen.book, now)).toHaveLength(0);
    const later = advanceBook(seen.book, receipt().ticket.data.words, after(["fire"]), "next", true);
    expect(later.book.fire).toMatchObject({ firstMs: now-100, win: "next", rank: 3 });
  });
  it("remembers a missed new spelling until the first clean return, even in a later deck", async () => {
    const store = memory();
    const missed = receipt("miss", ["fire"]);
    missed.ticket.data = battleEvidence([word("fire", 1)], 0, {}, new Set(["fire"]), gloss, new Map(), now);
    const weak = { fire: reading(15, 0) };
    expect(await commitBattle(missed, store, async () => weak)).toBe(true);
    expect(loadKey("save", store).value.vanKhi).toBe(0);
    expect(loadSpirits(store)?.fire?.awaitingFirst).toBe(true);
    expect(await commitBattle(receipt("fix", ["fire"], weak), store, online)).toBe(true);
    const saved = loadKey("save", store).value;
    expect(saved.rewards?.latest).toEqual(expect.arrayContaining(["first", "return", "ink"]));
    expect(saved.vanKhi).toBe(1);
    expect(await commitBattle(receipt("repeat", ["fire"], weak), store, online)).toBe(true);
    expect(loadKey("save", store).value.vanKhi).toBe(1);
  });
  it("keeps the local book when importing progress and can earn on a fresh device", async () => {
    const a = memory(), b = memory();
    await commitBattle(receipt(), a, online);
    const file = exportProgress(a);
    expect(file).not.toContain("lửa");
    expect(await importProgress(file, b)).toBe(true);
    expect(loadSpirits(b)).toEqual({});
    expect(await commitBattle(receipt("later", ["spring"]), b, online)).toBe(true);
    expect(loadSpirits(b)?.spring?.rank).toBe(3);
    await importProgress(file, b);
    expect(loadSpirits(b)?.spring?.rank).toBe(3);
  });
  it("round trips 3,000 spirits outside progress, including a duplicate older than recent", async () => {
    const store = memory();
    const name = (i: number) => "q" + [676,26,1].map(n => String.fromCharCode(97 + Math.floor(i/n)%26)).join("");
    const first = receipt("m0", Array.from({length: 75}, (_,i) => name(i)));
    for (let j=0;j<40;j++) {
      const row = receipt("m"+j, Array.from({length:75}, (_,i) => name(j*75+i)));
      row.ticket.countAtOpen = j;
      expect(await commitBattle({ ...row, ticket: { ...row.ticket, goals: { ...row.ticket.goals, playedAtOpen: j } } }, store, online)).toBe(true);
    }
    await commitBattle(first, store, online);
    const s = loadKey("save", store).value;
    expect(s.revision).toBe(40);
    expect(spirits(loadSpirits(store)!, now)).toHaveLength(3000);
    const text = encode("save", s, 0);
    expect(text.length).toBeLessThan(MAX_PROGRESS_CHARS);
    expect(text).not.toContain("nghĩa");
    console.log("3000 spirits, characters", { save: text.length, book: store.data.get(GAME_ID+".spirits")!.length });
  });
});

import { activeGoals } from "../../src/app/goals";
import { packBook } from "../../src/app/word-spirits";
import { contentHash } from "../../src/content/rules";
const prefix = GAME_ID + ".";
const readSave = (s: ReturnType<typeof memory>) => loadKey("save", s).value;
describe("xg08", () => {
  it("01 fences and repairs one row, including a retired achievement and an extended spirit", async () => {
    const s = memory();
    await commitBattle(receipt(), s, online);
    const save = readSave(s);
    const extra = { value: 999, seen: true, earnedMs: 123, future: 8 };
    const book = packBook({ ...loadSpirits(s), fire: { ...loadSpirits(s)!.fire!, ...{ extra: 42 }, rank: 10 } });
    s.data.set(prefix+"spirits", book.text);
    const data = { ...save, v: 2, rewards: { ...save.rewards!, quarter: 99, book: book.key, owned: ["unknown"] },
      goals: { ...save.goals!, rows: { A01: extra, A36: extra, retired: extra }, latest: ["A36"] as const } };
    const raw = JSON.stringify({ ...data, checksum: contentHash([data]) });
    s.data.set(prefix+"save", raw);
    expect(readSave(s)).toMatchObject({ v: 3, goals: { rows: { A01: { ...extra, value: 1 }, A36: extra, retired: extra } },
      rewards: { quarter: 3, owned: ["unknown"] } });
    expect(loadSpirits(s)?.fire).toMatchObject({ rank: 4, extra: 42 });
    expect(await commitBattle(receipt("next"), s, online)).toBe(true);
    expect(JSON.parse(s.data.get(prefix+"save.quarantine")!)).toContain(raw);
    expect(readSave(s).goals?.rows.A01?.earnedMs).toBe(123);
  });
  it("02 preserves the preceding generation, commits with debt and catches up", async () => {
    const s = memory();
    await commitBattle(receipt("a",["fire"]),s,online);
    const first = s.data.get(prefix+"spirits");
    await commitBattle(receipt("b",["hot"]),s,online);
    expect(s.data.get(prefix+"spirits")).toBe(first);
    const backup = s.data.get(prefix+"spirits.bak")!;
    s.data.set(prefix+"spirits.bak","broken");
    expect(loadSpirits(s)?.fire).toBeDefined();
    expect(await commitBattle(receipt("c",["book"]),s,online)).toBe(true);
    expect(readSave(s)).toMatchObject({ thuHach: 6, rewards: { count: 3, debt: ["book"] } });
    s.data.set(prefix+"spirits.bak",backup);
    await commitBattle(receipt("d",["road"]),s,online);
    expect(Object.keys(loadSpirits(s)!).sort()).toEqual(["book","fire","hot","road"]);
    expect(readSave(s).vanKhi).toBe(4);
  });
  it("03 frees replays first, falls back only without a receipt, including paths", async () => {
    const s = memory();
    const cache = prefix+"replays";
    s.data.set(cache,"[123]");
    const full = { ...s, setItem: (k:string,v:string) => (!k.includes("pending") || s.data.get(cache)==="[]") && s.setItem(k,v) };
    expect(await commitBattle(receipt(),full,online)).toBe(true);
    expect(s.data.get(cache)).toBe("[]");
    const before = beginPath({ runId:"x",seed:1,preset:"balanced",skills:BORROWED_V1 });
    const next = finishRoom(before,"defeat",[],[]);
    await commitProgress(p=>({...p,paths:before}),s);
    const row = receipt("x:1");
    const refused = { ...s, setItem: (k:string,v:string) => !k.includes("pending") && s.setItem(k,v) };
    expect(await commitBattle({ ...row,summary:{ ...row.summary,mode:"hidden-paths",paths:pathResult(next) },room:{before,next} },refused,online)).toBe(true);
    expect(readSave(s)).toMatchObject({paths:next,goals:{lastMatch:"x:1"}, rewards:{count:2}});
    const denied = { ...s, setItem: (k:string,v:string) => !k.includes(".save") && s.setItem(k,v) };
    expect(await commitBattle(receipt("pending"),denied,online)).toBe(false);
    expect(readSave(denied).recent[0]?.id).toBe("x:1");
    expect(await resumeRewards(s,online)).toBe(true);
    expect(readSave(s).rewards?.count).toBe(3);
  });
  it("04 drains eight stale rooms and quarantines only broken receipts", async () => {
    const s = memory(), key = prefix+"reward-pending.";
    const before = beginPath({runId:"old",seed:1,preset:"balanced",skills:BORROWED_V1});
    const paths = {...before,runId:"new"};
    await commitProgress(p=>({...p,paths}),s);
    for(let i=0;i<8;i++){
      const r = {...receipt("old"+i), room:{before,next:finishRoom(before,"defeat",[],[])}};
      s.data.set(key+i,JSON.stringify({v:1,receipt:r,checksum:contentHash([r])}));
    }
    expect(await resumeRewards(s,online)).toBe(true);
    expect(readSave(s)).toMatchObject({paths,rewards:{count:8}});
    s.data.set(key+0,"{");
    s.data.set(key+1,'{"v":2}');
    await resumeRewards(s,online);
    expect(s.data.get(key+0)).toBe("");
    expect(s.data.get(key+1)).toBe('{"v":2}');
    expect(s.data.get(key+"0.quarantine")).toBeTruthy();
  });
  it("05 restores UTC days, marks and exhausted caps after a jump", () => {
    const day=86400000;
    let s=freshProgress();
    const full=receipt("x",Array(12).fill("fire"));
    function run(offset:number,id:string){
      const p=planGoals(s.goals,now+offset*day,plan.access);
      const result={...full.summary,id,endedMs:now+(offset+1)*day+1};
      const g={...full.ticket.goals,plan:p};
      s=award(s,settle(s,result,g),result,p.day,{...full.ticket.data,reviews:300},{},{}).save;
    }
    run(0,"midnight"); run(400,"jump"); run(0,"back");
    expect(s.goals).toMatchObject({day:plan.day,marks:2});
    expect(s.rewards?.raw).toBe(602);
    expect(s.goals?.latest).not.toContain("D01");
    expect(planGoals(s.goals,Date.parse("2026-12-21T07:00:00+07:00"),plan.access).day).toBe(plan.day);
    run(-30,"slow"); run(1,"real");
    expect(s.goals?.day).toBe(plan.day+1);
  });
  it("06 defers a verified new spelling through a final lookup outage",async()=>{
    const s=memory();
    await commitBattle(receipt("a",["fire"]),s,async()=>null);
    expect(loadSpirits(s)?.fire?.awaitingFirst).toBe(true);
    for(const id of ["b","c"]) await commitBattle(receipt(id,["fire"],after(["fire"])),s,online);
    expect(readSave(s).vanKhi).toBe(1);
  });
  it("07 replays latest lines to the live tab only",async()=>{
    const s=memory(), row=receipt();
    let release!: (v:Snapshot)=>void;
    const live=commitBattle(row,s,()=>new Promise(r=>{release=r;}));
    await waitForReady(() => expect(release).toBeTypeOf("function"));
    await resumeRewards({...s},online);
    const seen:RewardEvent[]=[];
    const off=onReward((_,e)=>seen.push(e));
    release(after(["fire","hot","cook"]));
    await live;
    off();
    expect(seen.filter(e=>e.type==="reward-line").map(e=>e.code)).toEqual(readSave(s).rewards?.latest);
    expect(readSave(s).vanKhi).toBe(3);
  });
  it("08 spreads a full first battle and sorts the nearest three",()=>{
    const r=receipt(), g=r.ticket.goals;
    const counts=Object.fromEntries(activeGoals(undefined,plan).map(a=>[a.id,999]));
    const goals=settle(freshProgress(),r.summary,{...g,evidence:{counts,distinct:Array.from({length:80},(_,i)=>String(i))}}).goals!;
    expect(goals.latest.length).toBeLessThanOrEqual(5);
    expect(goals.latest.length).toBeGreaterThanOrEqual(3);
    const ratios=activeGoals(goals,plan).map(g=>g.value/g.min);
    expect(ratios.slice(0,3)).toEqual(ratios.sort((a,b)=>b-a).slice(0,3));
  });
  it("09 allows both recovery gifts with flawless typing",async()=>{
    const s=memory();
    for(let i=0;i<10;i++)await commitBattle(receipt("clean"+i,Array(15).fill("fire")),s,online);
    expect(readSave(s).rewards?.owned).toContain("return");
    expect(readSave(s).goals?.rows.A12?.earnedMs).toBeTruthy();
  });
  it("10 explains the cap, battle and win as statements",()=>{
    const r=receipt(), s=freshProgress();
    const out=award(s,settle(s,r.summary,r.ticket.goals),r.summary,plan.day,{...r.ticket.data,reviews:300},{},after(["fire","hot","cook"]));
    const lines=out.events.filter(e=>e.type==="reward-line");
    expect(lines.find(l=>l.code==="A10")?.reason).toBe("You won a battle.");
    expect(lines.find(l=>l.code==="record")?.reason).toMatch(/^You /);
    expect(lines.find(l=>l.code==="ink")?.reason).toContain("3 of 4");
  });
});

describe("xg08 recovery boundaries", () => {
  it("preserves a previous-day limit and weekly award across repeated clock jumps", () => {
    const span = 86400000;
    let save = freshProgress();
    const run = (day: number, id: string) => {
      const p = planGoals(save.goals, now + day * span + span - 1, plan.access);
      const r = receipt(id, Array.from({length:24},(_,i)=>"word"+i));
      const result = { ...r.summary, endedMs: now + (day+1)*span + 1 };
      // Week 57 rotates to W03/W04. Supply finished waves with two slots as well as words.
      const evidence = r.ticket.goals.evidence;
      const settled = settle(save, result, { ...r.ticket.goals, plan: p,
        evidence: { ...evidence, counts: { ...evidence.counts, W04: 3 } } });
      save = award(save, settled, result, p.day, { ...r.ticket.data, words: [], reviews: 300 }, {}, {}).save;
    };
    for (const d of [0,400,0,400,0,-30]) run(d, "t" + save.recent.length);
    expect(save.goals).toMatchObject({ day: plan.day - 30, marks: 3, weeks: 2 });
    expect(save.vanKhi).toBe(1125);
    run(0, "return");
    // Lifetime milestones unlock in battle seven. No daily or weekly repeats.
    expect(save.goals?.latest).toEqual(["A06", "A12"]);
    expect(save.goals).toMatchObject({ day: plan.day, marks: 3, weeks: 2 });
    expect(save.vanKhi).toBe(1200);
    expect(planGoals(save.goals,Date.parse("2026-12-20T19:00:00-05:00"),plan.access).day).toBe(plan.day);
  });

  it("keeps an unearned threshold unpaid and the disabled prize visible after reload", async () => {
    const s = memory();
    const a = receipt();
    await commitBattle(a,s,online);
    const previous = readSave(s);
    const row = { value: 100, seen: true, earnedMs: 4 };
    const raw = { ...previous, goals: { ...previous.goals!, rows: { A36: row, A06: { ...row, earnedMs: null } } } };
    const text = JSON.stringify({ ...raw, checksum: contentHash([raw]) });
    s.data.set(prefix+"save",text);
    expect(gallery(readSave(s)).map(g=>g.id)).toContain("A36");
    expect(readSave(s).goals?.rows.A06).toMatchObject({ value:3, earnedMs:null, seen:false });
    expect(JSON.parse(s.data.get(prefix+"save.quarantine")!)).toContain(text);
    expect(await commitBattle(receipt("again"),s,online)).toBe(true);
    expect(readSave(s).goals?.rows.A06?.earnedMs).toBeNull();
  });

  it("can rebuild from the newest verified book after the progress pointer is lost", async () => {
    const s = memory();
    await commitBattle(receipt("a", ["fire"]),s,online);
    await commitBattle(receipt("b", ["book"]),s,online);
    for (const name of ["save","save.bak","save.bak2"]) s.data.set(prefix+name,"{");
    expect(Object.keys(loadSpirits(s)!).sort()).toEqual(["book","fire"]);
    expect(await commitBattle(receipt("c", ["hot"]),s,online)).toBe(true);
    expect(Object.keys(loadSpirits(s)!).sort()).toEqual(["book","fire","hot"]);
  });

  it("retries a staged receipt without a second payment even when the inbox no longer accepts writes", async () => {
    const s = memory();
    const r = receipt("paused");
    const stores = { ...s, setItem: (k:string,v:string) => !k.includes(".save") && s.setItem(k,v) };
    expect(await commitBattle(r,stores,online)).toBe(false);
    const full = { ...s, setItem: (k:string,v:string) => !k.includes("pending") && s.setItem(k,v) };
    expect(await commitBattle(r,full,online)).toBe(true);
    expect(await resumeRewards(s,online)).toBe(true);
    expect(readSave(s)).toMatchObject({vanKhi:3,thuHach:2,rewards:{count:1}});
  });

  it("archives malformed checked receipts, preserving newer formats and playable rooms", async () => {
    const s=memory(), r=receipt();
    const broken={...r,ticket:{...r.ticket,data:{...r.ticket.data,words:[null]}}};
    const key=prefix+"reward-pending.0";
    const text=JSON.stringify({v:1,receipt:broken,checksum:contentHash([broken])});
    s.data.set(key,text);
    await resumeRewards(s,online);
    expect(s.data.get(key)).toBe("");
    expect(JSON.parse(s.data.get(key+".quarantine")!)).toContain(text);
    expect(readSave(s).recent).toHaveLength(0);
  });
});

it("keeps unpaid book work private and resumes a known word after a bad pointer", async () => {
  const s = memory();
  await commitBattle(receipt("a", ["fire"]), s, online);
  await commitBattle(receipt("b", ["book"]), s, online);
  s.data.set(prefix+"spirits.bak","{");
  await commitBattle(receipt("c", ["water"], after(["water"])), s, online);
  expect(readSave(s).rewards?.debt).toEqual(["water"]);
  expect(JSON.parse(exportProgress(s)).rewards.debt).toBeUndefined();
  await commitBattle(receipt("d", ["hot"]), s, online);
  expect(loadSpirits(s)?.water).toMatchObject({ rank: 3, paid: false });
  expect(readSave(s).vanKhi).toBe(3);
});

it("does not reopen an already paid day when the clock overcorrects after a jump", () => {
  const r = receipt("start", Array(12).fill("fire"));
  let save = freshProgress();
  for (const offset of [0, 400, -30, 0]) {
    const p = planGoals(save.goals, now + offset * 86400000, plan.access);
    const result = { ...r.summary, id: "clock-" + save.recent.length };
    const settled = settle(save, result, { ...r.ticket.goals, plan: p });
    save = award(save, settled, result, p.day, { ...r.ticket.data, words: [], reviews: 300 }, {}, {}).save;
  }
  expect(save.goals).toMatchObject({ day: plan.day, marks: 3 });
  expect(save.rewards?.raw).toBe(600);
  expect(save.vanKhi).toBe(975);
});

it("quarantines a checked but malformed room or ticket before settlement", async () => {
  const s = memory(), r = receipt(), key = prefix + "reward-pending.";
  const invalid = [
    { ...r, room: { before: {}, next: { route: [], awards: [] } } },
    { ...r, ticket: { ...r.ticket, opening: "old" } },
    { ...r, ticket: { ...r.ticket, goals: { ...r.ticket.goals, evidence: { counts: { A01: "1" }, distinct: [] } } } },
  ];
  const texts = invalid.map(receipt => JSON.stringify({ v: 1, receipt, checksum: contentHash([receipt]) }));
  texts.forEach((text, i) => s.data.set(key + i, text));
  expect(await resumeRewards(s, online)).toBe(true);
  expect(readSave(s).recent).toEqual([]);
  texts.forEach((text, i) => expect(JSON.parse(s.data.get(key + i + ".quarantine")!)).toContain(text));
});

describe("xg15", () => {
  const day = 86400000;
  const full = receipt("full");
  const evidence = { counts: Object.fromEntries(GOALS.map(g => [g.id, g.min])),
    distinct: Array.from({ length: 12 }, (_, i) => "word" + i) };
  function play(s: ReturnType<typeof freshProgress>, p: typeof plan, id: string) {
    const result = { ...full.summary, id };
    const settled = settle(s, result, { plan: p, evidence, playedAtOpen: s.records.heart?.played ?? 0 });
    return award(s, settled, result, p.day, { ...full.ticket.data, words: [], reviews: 300 }, {}, {}).save;
  }
  it.each([1,2,3,30,59,60,61,400])("01 handles both clock directions at %i days", n => {
    for (const direction of [-1,1]) {
      let s = freshProgress();
      const paid = new Set<number>();
      for (const offset of [0, n * direction, 0, n * direction, 0, 400, 800, 0, 800, 400, 0]) {
        const planned = planGoals(s.goals, now + offset * day, plan.access);
        const d = plan.day + offset;
        const last = s.goals?.day ?? d;
        expect(planned.day).toBe(last > d && last - d <= 2 ? last : d);
        const before = s.vanKhi;
        s = play(s, planned, "jump" + s.recent.length);
        expect(s.vanKhi - before).toBe(paid.has(planned.day) ? 75 : 300);
        paid.add(planned.day);
        expect(s.goals?.marks).toBe(paid.size);
        expect(s.goals?.day).toBe(planned.day);
        s = migrateProgress(JSON.parse(encode("save", s, 0)))!;
      }
    }
  });
  it("01 keeps 60 distinct written dates, their weeks and marks", () => {
    let s = freshProgress(), i = 0;
    const run = (n: number) => {
      const p = planGoals(s.goals, now + day * n * 28, plan.access);
      s = play(s, p, "m" + i++);
    };
    for (let n = 0; n < 60; n++) { run(n); run(n); }
    expect(s.goals).toMatchObject({ marks: 60, weeks: 60 });
    run(0); run(60); run(0);
    expect(s.goals).toMatchObject({ marks: 61, weeks: 60 });
    expect(s.rewards?.raw).toBe(1200);
    run(1);
    expect(s.goals?.marks).toBe(62);
    expect(s.rewards?.raw).toBe(300);
  });
  it("02 awaits opening and defers new words, due returns and reviews in the same write", async () => {
    const s = memory(), row = receipt("full", ["fire","hot","cook","fire","hot"], null);
    row.ticket.opening = vi.fn(async () => ({ hot: reading(70,2,true), cook: reading() }));
    row.ticket.data.reviews = 4;
    const full = { ...s, setItem: (k:string,v:string) => !k.includes("pending") && s.setItem(k,v) };
    expect(await commitBattle(row, full, online)).toBe(true);
    expect(row.ticket.opening).toHaveBeenCalledOnce();
    expect(readSave(s)).toMatchObject({ revision: 1, vanKhi: 0, thuHach: 2,
      rewards: { count: 1, debt: ["fire","hot","cook"], firstDue: ["fire"], owned: ["clean"] } });
    await commitBattle(row, s, online);
    await commitBattle(receipt("offline", [], null), s, online);
    expect(readSave(s).vanKhi).toBe(0);
    await commitBattle(receipt("back", ["fire"], after(["fire"])), s, online);
    await commitBattle(receipt("again", ["fire"]), s, online);
    expect(readSave(s)).toMatchObject({ vanKhi: 6, rewards: { count: 4 } });
    expect(readSave(s).rewards?.debt).toBeUndefined();
    expect(loadSpirits(s)).toMatchObject({ fire: { paid: true, rank: 3 }, hot: { paid: false }, cook: { paid: false } });
  });
  it("02 keeps a second tab from settling before the opening lookup", async () => {
    const s = memory(), row = receipt("opening", ["book"], null);
    let release!: (data: Snapshot) => void;
    row.ticket.opening = () => new Promise(resolve => { release = resolve; });
    const pending = commitBattle(row, s, online);
    await waitForReady(() => expect(release).toBeTypeOf("function"));
    await resumeRewards({ ...s }, online);
    release({});
    expect(await pending).toBe(true);
    expect(readSave(s)).toMatchObject({ vanKhi: 1, rewards: { count: 1 } });
  });
  it("03 reopens mastery work after a failed write, emitting once", async () => {
    const s = memory(), seen = vi.fn(), off = onReward(seen);
    try {
      const full = { ...s, setItem: (k:string,v:string) => !k.includes(".save") && s.setItem(k,v) };
      expect(await masterTechnique("sword","Sword",now,full)).toBe(false);
      expect(seen).not.toHaveBeenCalled();
      await resumeRewards({...s}, online);
      await resumeRewards({...s}, online);
      expect(readSave(s).vanKhi).toBe(5);
      await masterTechnique("sword","Sword",now,s);
      expect(seen).toHaveBeenCalledTimes(1);
    } finally { off(); }
  });
  it("04 protects unreadable, newer or unarchivable slots and recovers arrears", async () => {
    const s = memory(), a = prefix+"spirits", b = a+".bak";
    await commitBattle(receipt("a",["fire"]), s, online);
    s.data.set(a, "raw.a");
    s.data.set(b, '{"v":2}');
    await commitBattle(receipt("b",["hot"]),s,online);
    expect(s.data.get(b)).toBe('{"v":2}');
    s.data.set(b, "raw.b");
    await commitBattle(receipt("c",["cook"]), {...s, getItem:k => { if (k === b) throw Error(); return s.getItem(k); }},online);
    await commitBattle(receipt("d",["book"]), {...s,setItem:(k,v)=>!k.includes("quarantine") && s.setItem(k,v)}, online);
    expect([s.data.get(a),s.data.get(b)]).toEqual(["raw.a","raw.b"]);
    expect(readSave(s).vanKhi).toBe(1);
    await commitBattle(receipt("e",["water"]),s,online);
    expect(readSave(s).vanKhi).toBe(5);
    expect(readSave(s).rewards?.debt).toBeUndefined();
    expect(loadSpirits(s)?.hot?.paid).toBe(true);
    for (const n of [1,2]) {
      s.data.set(a,"a"+n); s.data.set(b,"b"+n);
      await commitBattle(receipt("f"+n,["road"]),s,online);
    }
    expect(JSON.parse(s.data.get(a+"-pairs.quarantine")!)).toEqual([["a1","b1"],["a2","b2"]]);
  });
  it("04 resumes an interrupted pair reset after staging the new book", async () => {
    const s = memory();
    await commitBattle(receipt("old", ["fire"]), s, online);
    s.data.set(prefix + "spirits", "bad-a");
    s.data.set(prefix + "spirits.bak", "bad-b");
    const blocked = { ...s, setItem: (k: string, v: string) => !k.includes(".save") && s.setItem(k,v) };
    expect(await commitBattle(receipt("repair", ["book"]), blocked, online)).toBe(false);
    await resumeRewards({ ...s }, online);
    await resumeRewards({ ...s }, online);
    expect(readSave(s)).toMatchObject({ vanKhi: 2, rewards: { count: 2 } });
    expect(loadSpirits(s)?.book?.paid).toBe(true);
    expect(JSON.parse(s.data.get(prefix + "spirits-pairs.quarantine")!)).toEqual([["bad-a", "bad-b"]]);
  });
  it("05 releases the reserve to hold a durable ticket under quota", async () => {
    const s = memory(), reserve = prefix+"reward-reserve";
    await resumeRewards(s, online);
    expect(s.data.get(reserve)?.length).toBeGreaterThanOrEqual(32768);
    const full = { ...s, setItem:(k:string,v:string)=> (k === reserve || (!s.data.get(reserve) && k.includes("pending"))) && s.setItem(k,v) };
    expect(await commitBattle(receipt(),full,online)).toBe(false);
    expect(s.data.get(prefix+"reward-pending.0")).toBeTruthy();
    await resumeRewards({...s},online);
    expect(readSave(s).vanKhi).toBe(3);
  });
  it("05 warns before unload and retries until writable", async () => {
    vi.useFakeTimers();
    const win = new EventTarget();
    vi.stubGlobal("window",win);
    vi.stubGlobal("navigator",{ locks:{ request: (_:string, fn:()=>unknown) => Promise.resolve(fn()) } });
    try {
      const s = memory();
      let blocked = true;
      const held = { ...s, setItem:(k:string,v:string)=> !blocked && s.setItem(k,v) };
      const unload = () => win.dispatchEvent(new Event("beforeunload", { cancelable: true }));
      expect(await commitBattle(receipt(), held, online)).toBe(false);
      expect(unload()).toBe(false);
      blocked = false;
      await vi.advanceTimersByTimeAsync(15000);
      expect(unload()).toBe(true);
      expect(readSave(s)).toMatchObject({ thuHach: 2, rewards: { count: 1 } });
      await commitBattle(receipt("next",["book"]),held,online);
      expect(readSave(s).vanKhi).toBe(4);
    } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
  });
  it("06 settles Sunday after Monday without moving the active day", () => {
    const sun = planGoals(undefined,now-1,plan.access);
    let s = play(freshProgress(),plan,"monday");
    s = play(s,sun,"sunday");
    expect(s.goals).toMatchObject({day:plan.day,marks:2});
    expect(s.rewards).toMatchObject({day:plan.day,raw:300});
    expect(s.vanKhi).toBe(600);
    expect(goalTotals(s.goals,sun).daily).toBe(1);
    expect(s.rewards?.latest).toContain("mark."+sun.day);
    s = play(s,sun,"late");
    expect(s.vanKhi).toBe(675);
    expect(s.goals?.marks).toBe(2);
    expect(goalTotals(s.goals,plan).daily).toBe(1);
  });
  it("07 accepts a unique open ticket after importing over 32 later games", async () => {
    const s = memory(), row = receipt("local");
    let other = freshProgress();
    for (let i=0;i<40;i++) other=play(other,plan,"remote"+i);
    expect(await importProgress(encode("save",other,0),s)).toBe(true);
    for(let i=0;i<2;i++) expect(await commitBattle(row,s,online)).toBe(true);
    expect(readSave(s)).toMatchObject({thuHach:82,rewards:{count:41},records:{heart:{played:41}}});
    expect(readSave(s).recent[0]?.id).toBe("local");
  });
  it("02 remembers a missed new word when the receipt fails, until its first clean return", async () => {
    const s = memory(), row = receipt("miss", ["fire"]);
    row.ticket.data = battleEvidence([word("fire", 1)], 0, {}, new Set(["fire"]), gloss, new Map(), now);
    const refused = { ...s, setItem: (k: string, v: string) => !k.includes("pending") && s.setItem(k, v) };
    expect(await commitBattle(row, refused, online)).toBe(true);
    const weak = { fire: reading(15, 0) };
    await commitBattle(receipt("sync", []), s, async () => weak);
    expect(readSave(s).vanKhi).toBe(0);
    expect(loadSpirits(s)?.fire?.awaitingFirst).toBe(true);
    for (const id of ["clean", "repeat"]) await commitBattle(receipt(id, ["fire"], weak), s, online);
    expect(readSave(s).vanKhi).toBe(1);
    expect(readSave(s).rewards?.debt).toBeUndefined();
  });
  it.each([".save", ".spirits"])("05 releases space when only %s fails after claiming a ticket", async part => {
    const s = memory(), reserve = prefix + "reward-reserve";
    await resumeRewards(s, online);
    let released = false;
    const limited = { ...s, setItem: (k: string, v: string) => {
      if (k === reserve && !v) released = true;
      return (!k.includes(part) || !s.data.get(reserve)) && s.setItem(k, v);
    } };
    expect(await commitBattle(receipt(), limited, online)).toBe(true);
    expect(released).toBe(true);
    await resumeRewards({ ...s }, online);
    expect(readSave(s)).toMatchObject({ vanKhi: 3, rewards: { count: 1 } });
  });
});

describe("xg15b", () => {
  const names = (n: number, lead: string) => Array.from({ length: n }, (_, i) =>
    lead + String.fromCharCode(97 + Math.floor(i / 26), 97 + i % 26));
  const withoutTicket = (s: ReturnType<typeof memory>) => ({ ...s,
    setItem: (key: string, text: string) => !key.includes("reward-pending") && s.setItem(key, text) });
  it.each([[160,80], [240,1]] as const)("01 pays %i arrears with %i current words", async (n, m) => {
    const s = memory(), old = names(n, "old"), current = names(m, "now");
    await commitBattle(receipt("past", old), withoutTicket(s), online);
    expect(readSave(s).rewards?.firstDue).toEqual(old);
    const calls: string[][] = [];
    const lookup = async (ids: readonly string[]) => {
      calls.push([...ids]);
      if (ids.length > 200) throw Error("Portal limit");
      return after(ids);
    };
    await commitBattle(receipt("present", current), s, lookup);
    expect(readSave(s).vanKhi).toBe(n + m);
    expect(calls.flat()).toEqual([...current, ...old]);
    expect(calls.every(c => c.length <= 200)).toBe(true);
    expect(readSave(s).rewards?.debt).toBeUndefined();
    expect(Object.keys(loadSpirits(s)!)).toHaveLength(n + m);
    await commitBattle(receipt("present", current), s, lookup);
    expect(readSave(s).vanKhi).toBe(n + m);
  });
  it.each([0,1])("01 isolates a failure of batch %i through a reload", async bad => {
    const s = memory(), old = names(240, "old");
    await commitBattle(receipt("past", old), withoutTicket(s), online);
    const blocked = { ...s, setItem: (k: string, v: string) => !k.includes(".save") && s.setItem(k, v) };
    let i = 0;
    expect(await commitBattle(receipt("current", ["fire"]), blocked, async ids => {
      if (ids.length > 200 || i++ === bad) throw Error("rejected");
      return after(ids);
    })).toBe(false);
    await resumeRewards({ ...s }, async () => null);
    const paid = bad ? 200 : 41;
    expect(readSave(s).vanKhi).toBe(paid);
    expect(readSave(s).rewards?.debt).toHaveLength(241 - paid);
    for (const id of ["retry", "again"]) await commitBattle(receipt(id, []), s, online);
    expect(readSave(s).vanKhi).toBe(241);
    expect(readSave(s).rewards?.debt).toBeUndefined();
  });
  it("01 defers due points from a rejected batch while paying confirmed arrears", async () => {
    const s = memory();
    await commitBattle(receipt("past", names(200, "old")), withoutTicket(s), online);
    await commitBattle(receipt("partial", ["fire"], { fire: reading(70,2,true) }), s,
      async ids => ids.includes("fire") ? null : after(ids));
    expect(readSave(s).vanKhi).toBe(1);
    expect(readSave(s).rewards?.pointsDue).toBe(1);
    for (const id of ["back","again"]) await commitBattle(receipt(id, []), s, online);
    expect(readSave(s).vanKhi).toBe(201);
  });
  const mastery = prefix + "reward-mastery";
  it.each(["{", '{"v":1,"rows":[],"checksum":"bad"}'])("02 archives damaged mastery %s and pays once", async raw => {
    const s = memory();
    s.data.set(mastery, raw);
    expect(await resumeRewards({ ...s, setItem: (k,v) => !k.endsWith(".quarantine") && s.setItem(k,v) })).toBe(false);
    expect(s.getItem(mastery)).toBe(raw);
    expect(await resumeRewards(s)).toBe(true);
    expect(s.getItem(mastery)).toBe("");
    expect(JSON.parse(s.getItem(mastery + ".quarantine")!)).toContain(raw);
    for (let i = 0; i < 2; i++) expect(await masterTechnique("sword","Sword",now,s)).toBe(true);
    expect(readSave(s).vanKhi).toBe(5);
  });
  it("02 leaves a future queue untouched without a perpetual retry", async () => {
    const s = memory(), raw = '{"v":2,"future":1}';
    s.data.set(mastery, raw);
    expect(await resumeRewards(s)).toBe(true);
    expect(await masterTechnique("sword","Sword",now,s)).toBe(true);
    expect(await resumeRewards(s)).toBe(true);
    expect(s.getItem(mastery)).toBe(raw);
    expect(s.getItem(mastery + ".quarantine")).toBeNull();
    expect(readSave(s).vanKhi).toBe(5);
  });
  it.each([["bad", ""], ["", "bad"], ["", ""]])("03 repairs missing spirits [%s,%s] with arrears", async (a,b) => {
    const s = memory(), key = prefix + "spirits";
    await commitBattle(receipt("first", ["rain"]), s, online);
    await commitBattle(receipt("missed", ["water"]), withoutTicket(s), online);
    s.data.delete(key); s.data.delete(key + ".bak");
    if (a) s.data.set(key,a);
    if (b) s.data.set(key + ".bak",b);
    const blocked = { ...s, setItem: (k: string, v: string) => !k.includes(".save") && s.setItem(k, v) };
    expect(await commitBattle(receipt("repair", ["ice"]), blocked, online)).toBe(false);
    for (let i = 0; i < 2; i++) expect(await resumeRewards({ ...s }, online)).toBe(true);
    expect(readSave(s).vanKhi).toBe(3);
    expect(readSave(s).rewards?.debt).toBeUndefined();
    expect(loadSpirits(s)?.water?.paid).toBe(true);
    if (a || b) expect(JSON.parse(s.getItem(key + "-pairs.quarantine")!)).toEqual([[a,b]]);
  });
  it("04 saves review and due points after an unavailable closing lookup", async () => {
    const s = memory(), row = receipt("break", ["fire","cook","book"], { fire: reading(70,2,true), cook: reading() });
    row.ticket.data.reviews = 4;
    await commitBattle(row, s, async () => null);
    expect(readSave(s).rewards?.pointsDue).toBe(5);
    expect(readSave(s).vanKhi).toBe(0);
    for (const id of ["back","again"]) await commitBattle(receipt(id,["book"],after(["book"])), s, online);
    expect(readSave(s).rewards?.pointsDue).toBeUndefined();
    expect(readSave(s).vanKhi).toBe(6);
  });
  const reserve = prefix + "reward-reserve";
  function limited(limit: number) {
    const s = memory();
    return { ...s, setItem(key: string, value: string) {
      const used = [...s.data.values()].reduce((n,v) => n + v.length, 0);
      return used - (s.getItem(key)?.length ?? 0) + value.length <= limit && s.setItem(key,value);
    } };
  }
  it("05 leaves the last 64 KiB available for ordinary keys", async () => {
    const s = limited(32770);
    expect(await resumeRewards(s)).toBe(true);
    expect(s.getItem(reserve)).toBeFalsy();
    expect(s.setItem("other", "abc")).toBe(true);
  });
  it.each(["book","replay"])("05 releases space before refusing a %s write", async part => {
    const s = limited(100000);
    await resumeRewards(s);
    expect(s.getItem(reserve)?.length).toBe(32768);
    expect(s.setItem("other", "x".repeat(67232))).toBe(true);
    expect(part === "book" ? writeWithSpace(s, "book", "row") : writeReplayCache("[123]", s)).toBe(true);
    expect(s.getItem(reserve)).toBeFalsy();
  });
});
