import { describe, expect, it } from "vitest";
import { SCORE } from "../../src/scripture/rules";
import { Engine, type EngineConfig, type RunSummary } from "../../src/scripture/sim/engine";
import { gradeOf, wordPoints } from "../../src/scripture/sim/reward";
import { freshSave, recordScore, scoreKind, upgrade } from "../../src/scripture/store";

const WORDS = Array.from({ length: 60 }, (_, i) => ["river", "stone", "light", "maple", "cloud"][i % 5]!);
/** Types the page at one speed; \`slipEvery\`: a wrong key, then Backspace, before every nth word. */
function play(wpm: number, slipEvery = 0, over: Partial<EngineConfig> = {}): RunSummary {
  const engine = new Engine({ seed: 7, mode: "words", size: 60, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: WORDS, ...over });
  const step = 12_000 / wpm;
  let t = 0;
  let last: RunSummary | undefined;
  const send = (input: { k: "char"; c: string } | { k: "back" }) => { for (const event of engine.input({ ...input, t: (t += step) })) if (event.type === "end") last = event.summary; };
  for (let i = 0; i < WORDS.length && last === undefined; i += 1) {
    if (slipEvery > 0 && i % slipEvery === slipEvery - 1) { send({ k: "char", c: "q" }); send({ k: "back" }); }
    for (const c of WORDS[i]! + " ") if (last === undefined) send({ k: "char", c });
  }
  return last!;
}

describe("scripture: the score", () => {
  it("rewards speed and care, and adds up", () => {
    const [slow, fast, careless] = [play(40), play(80), play(80, 4)];
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(fast.score).toBeGreaterThan(careless.score * 1.3);
    for (const run of [slow, fast, careless]) {
      const { words, extra, road, slips, finish } = run.points;
      expect(words + extra + road + slips + finish).toBe(run.score);
    }
    expect(slow.points.finish).toBeGreaterThan(0);
    expect(careless.points).toMatchObject({ finish: 0 });
    expect(careless.points.slips).toBe(-15 * SCORE.slip);
  });
  it("care beats a little more speed", () => expect(play(60).score).toBeGreaterThan(play(70, 5).score));
  it("is the same for everyone: the player's own usual speed and the ink rates do not touch it", () => {
    expect(play(60, 0, { usual: 30, more: 1.5 }).score).toBe(play(60, 0, { usual: 90, repeat: 0.1 }).score);
  });
  it("the road pays, mashing does not, and a page never owes points", () => {
    expect(play(60, 0, { chase: true }).points.road).toBeGreaterThan(0);
    const engine = new Engine({ seed: 1, mode: "words", size: 3, textId: null, usual: null, more: 1, repeat: 1, bonus: 1, words: ["river", "stone", "light"] });
    for (let i = 1; i < 40; i += 1) engine.input({ k: "char", c: i % 6 === 0 ? " " : "q", t: i * 20 });
    expect(engine.score).toBe(0);
  });
  it("catching him early costs nothing", () => {
    const run = play(120, 0, { chase: true, usual: 40 });
    if (run.outcome === "won") expect(run.points.finish).toBeGreaterThan(run.score * 0.1);
  });
  it("grades a page by points a minute", () => {
    expect([gradeOf(2000, 40, 60_000), gradeOf(3500, 40, 60_000), gradeOf(3500, 20, 30_000), gradeOf(5200, 40, 30_000), gradeOf(9000, 60, 30_000)]).toEqual(["C", "B", "A", "S", "SS"]);
    expect(gradeOf(900, 4, 2_000)).toBeNull();
    expect(wordPoints(5, 0, 100, true)).toBe(100);
  });
  it("keeps one record for each sort of page", () => {
    const save = freshSave();
    expect(recordScore(save, "time:60", 4000, true)).toEqual({ record: false, before: null });
    expect(recordScore(save, "time:60", 3000, true)).toEqual({ record: false, before: 4000 });
    expect(recordScore(save, "time:60", 9000, false)).toEqual({ record: false, before: 4000 });
    expect(recordScore(save, "time:60", 4500, true)).toEqual({ record: true, before: 4000 });
    expect([scoreKind("time:60", null, "chase"), scoreKind("time:60", null, "calm"), scoreKind("everyday", "e-1", "flee")]).toEqual(["time:60", "time:60~calm", "everyday#e-1~flee"]);
    for (let i = 0; i < SCORE.keep + 5; i += 1) recordScore(save, "custom#" + i, 1, true);
    expect([Object.keys(save.bestScore).length, save.bestScore["time:60"]]).toEqual([SCORE.keep + 1, 4500]);
    expect(upgrade(JSON.parse(JSON.stringify({ ...save, bestScore: { a: 5, b: "x" } })))!.bestScore).toEqual({ a: 5 });
  });
});
