import { existsSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { soundCard } from "../../src/audio/catalog";
import { RUNAWAY } from "../../src/content/data/runaway";
import { livingHeader } from "../../src/sim/living/common";
import { createRunaway, stepRunaway } from "../../src/sim/living/runaway";
import { learningRuleProblems, type IcLearningEvent } from "../../src/app/learning";
import { runawayLearning, meanings } from "../../src/app/runaway-learning";
import { cues, RUNAWAY_CUES, runawayRun } from "../../src/app/runaway-run";

it("records mistakes once, saves later errors and escapes, excludes every sweep and prioritizes escape review", () => {
  const sent: IcLearningEvent[] = [], save = vi.fn(() => true);
  const book = runawayLearning(e => sent.push(e),save);
  const s = createRunaway(livingHeader("runaway-words",1,25));
  s.runners.forEach((r,i) => Object.assign(r,{ word:["cat","dog","fox","red"][i],group:"animals",lane:1,soul:"calm" }));
  for (const key of "czatdogfox") {
    stepRunaway(s,key);
    book.consume(s);
  }
  expect(s.swept).toBe(1);
  expect(book.words.has("red")).toBe(false);
  expect(book.words.get("cat")).toMatchObject({ errors:1,count:1 });
  expect(sent[0]?.result).not.toBe("correct");
  expect(sent[1]?.result).toBe("correct");
  for (const word of ["dog","blue"]) {
    s.events = [{ type:"miss",word,reason:"escape" }];
    book.consume(s);
  }
  expect(sent).toHaveLength(4);
  expect(book.three()).toEqual(["dog","blue","cat"]);
  book.review("dog","dog",501);
  expect(sent.at(-1)).toMatchObject({ activityType:"review-card",result:"correct",hintUsed:true });
  expect(learningRuleProblems(sent)).toEqual([]);
  book.dispose();
  expect(save).toHaveBeenCalledOnce();
  for (const [word] of Object.values(RUNAWAY.packs).flat()) expect(meanings[word]).toBeTruthy();
});

it("uses recorded variants and warns exactly once each second of the last ten", () => {
  for (const id of Object.values(RUNAWAY_CUES)) {
    const card = soundCard(id)!;
    expect(card.silent,id).toBe(false);
    expect(card.files?.length).toBeGreaterThan(0);
    for (const file of card.files!) expect(existsSync("public"+file),file).toBe(true);
  }
  const s = createRunaway(livingHeader("runaway-words",4,35));
  const warnings = [];
  for (s.tick = 0; s.tick <= RUNAWAY.duration; s.tick++) if (cues(s).includes("trial-tick")) warnings.push(s.tick);
  expect(warnings).toHaveLength(10);
  expect(warnings[0]).toBe(RUNAWAY.duration-600);
});

it("replays a full win, ignores live input during playback and never counts longer than a triple", () => {
  const header = livingHeader("runaway-words",4,70);
  const run = runawayRun(header);
  while (run.state.result === "playing") {
    const r = run.state.runners.find(r => !r.hidden && (run.state.lock < 0 || r.id === run.state.lock));
    if (r) run.input(r.word[run.state.typed.length]!);
    run.step();
  }
  const replay = runawayRun(header,JSON.parse(JSON.stringify(run.tape)));
  replay.input("z");
  while (replay.state.result === "playing") replay.step();
  expect(run.state.result).toBe("won");
  expect(replay.state).toEqual(run.state);
  expect(replay.longest).toBeLessThanOrEqual(3);
  expect(replay.best).toBeTruthy();
});

it("survives one isolated rare word escaping at each band", () => {
  for (const band of [25,35,70]) {
    const s = createRunaway(livingHeader("runaway-words",3,band));
    const gate = s.gate;
    Object.assign(s.runners[0]!,{ word:"whisper",soul:"whisper",due:1 });
    stepRunaway(s);
    expect(s.review[0]).toMatchObject({word:"whisper",reason:"escape"});
    while (s.result === "playing") {
      const r = s.runners.find(r => r.id === s.lock) ?? s.runners.find(r => !r.hidden);
      stepRunaway(s,r?.word[s.typed.length]);
    }
    expect(s.gate).toBe(gate-1);
    expect(s.result).toBe("won");
  }
});

it("discards queued input on pause without replaying it after resume", () => {
  const run = runawayRun(livingHeader("runaway-words",1,35));
  for (const c of run.state.runners[0]!.word) run.input(c);
  run.step();
  run.pause(true);
  expect(run.pending).toBe(0);
  run.pause(false);
  for (let i=0;i<10;i++) run.step();
  expect(run.tape.keys).toHaveLength(1);
});

it.each([false, true])("keeps hinted results review through a storage outage (%s)", async blocked => {
  const { gameStorage } = await import("../../src/app/storage");
  const { readBook } = await import("../../src/app/garden-book");
  const sent: IcLearningEvent[] = [];
  const disk = new Map<string, string>();
  const journal = gameStorage as Required<Pick<typeof gameStorage, "readItem" | "commitItem">>;
  const read = vi.spyOn(journal, "readItem").mockImplementation(k => disk.get(k) ?? null);
  const write = vi.spyOn(journal, "commitItem").mockImplementation((k, v) => {
    if (blocked) return false;
    disk.set(k, v);
    return true;
  });
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now());
  const cat = () => readBook(gameStorage).find(w => w.wordId === "cat")!;
  try {
    const book = runawayLearning(e=>sent.push(e));
    const s = createRunaway(livingHeader("runaway-words",1,25));
    s.events = [{type:"miss",reason:"escape",word:"cat"}];
    book.consume(s);
    book.flush();
    expect(book.review("cat","cat",500)).toBe(!blocked);
    blocked = false;
    book.flush();
    expect(cat()).toMatchObject({text:"cat",missed:false,wrote:true,vi:"mèo",mistakes:1});
    expect([...disk.values()].some(v => JSON.parse(v).words?.some((w: { wordId: string; missed: boolean }) =>
      w.wordId === "cat" && !w.missed))).toBe(true);
    expect(cat().due).toBeGreaterThan(Date.now());
    expect(sent.at(-1)?.hintUsed).toBe(true);
    book.review("cat","car",500);
    book.dispose();
    expect(cat()).toMatchObject({missed:true,wrote:false,due:0});
  } finally { clock.mockRestore(); read.mockRestore(); write.mockRestore(); }
});
