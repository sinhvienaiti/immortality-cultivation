import { expect, it } from "vitest";
import { sequence, playSeconds, speedAt, type Actor, type Motion, type Turn } from "../../src/ui/npc-sequence";
import type { Clip } from "../../src/ui/npc-layout";

const base: Clip[] = ["a","b","c","vui"];
const full: Clip[] = ["a","c","vui","o1","o2","o3","o4"];

function simulate(actor: Actor, clips: Clip[], seed: number) {
  const queue = sequence(actor,{clips},seed);
  const totals: Record<Motion,number> = {tho:0, yen:0, nhun:0, vui:0};
  const history: Clip[] = [];
  const seen = new Map<string, number>();
  const gaps: number[] = [], rests = new Set<number>();
  let elapsed = 0, last = -1, rest = 0, repeats = 0, triples = 0;
  while (elapsed<600) {
    const turn = queue.pick();
    queue.start(turn);
    if (!clips.includes(turn.key) || turn.key===history.at(-1)) throw Error("Invalid idle clip");
    if (history.slice(-3).includes(turn.key)) repeats++;
    history.push(turn.key);
    const key = history.slice(-3).join("/");
    if (elapsed-(seen.get(key) ?? -Infinity)<=60) triples++;
    seen.set(key,elapsed);
    if (turn.kind==="nhun") {
      if (last>=0) {
        gaps.push(elapsed-last);
        rests.add(rest);
      }
      rest = 0;
      last = elapsed;
    } else rest++;
    const duration = Math.min(playSeconds(turn)+turn.hold,600-elapsed);
    totals[turn.kind] += duration;
    elapsed += duration;
  }
  return { totals, history, repeats, triples, gaps, rests };
}

it("varies the shopkeeper over ten minutes of screen time", () => {
  for (let seed=0; seed<64; seed++) {
    const { totals, history, repeats, triples, gaps, rests } = simulate("F1",full,seed);
    expect(totals.nhun/600).toBeGreaterThanOrEqual(.20);
    expect(totals.nhun/600).toBeLessThanOrEqual(.30);
    expect(totals.vui).toBe(0);
    expect(totals.tho).toBeGreaterThan(0);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(25);
    expect(Math.max(...gaps)-Math.min(...gaps)).toBeGreaterThan(2);
    expect(rests.size).toBeGreaterThan(1);
    expect([...rests].every(n=>n>=1 && n<=3)).toBe(true);
    expect(new Set(history.slice(0,15))).toEqual(new Set(["a","c","o1","o2","o3","o4"]));
    const count = (key: Clip) => history.filter(k => k===key).length;
    expect(count("o3")).toBeLessThan(Math.min(count("o1"),count("o2")));
    expect(totals.yen).toBeGreaterThan(0);
    expect(repeats).toBe(0);
    expect(triples).toBe(0);
  }
});

it("plays only available idle footage and keeps a private seed per opening", () => {
  const run = (seed: number) => simulate("F1",full,seed);
  expect(run(31)).toEqual(run(31));
  expect(run(31).history).not.toEqual(run(32).history);
  expect(new Set(simulate("F1",base,31).history)).toEqual(new Set(["a","c"]));
  const single = sequence("F1",{clips:["a"]},1);
  single.start(single.pick());
  expect(single.pick(true).key).toBe("a");
  const short = simulate("F1",["a","o1"],42);
  expect(short.totals.vui).toBe(0);
});

it("eases both ends, varies rate and holds only the shared frame of yen", () => {
  const queue = sequence("F1",{clips:full,seconds:{o4:5.5}},331);
  const rates = new Set<number>(), holds = new Set<number>();
  for (let i=0;i<100;i++) {
    const turn = queue.pick();
    queue.start(turn);
    rates.add(turn.rate);
    expect(turn.rate).toBeGreaterThanOrEqual(.92);
    expect(turn.rate).toBeLessThanOrEqual(1.06);
    expect(speedAt(turn,0)).toBe(.92);
    expect(speedAt(turn,.125)).toBeCloseTo((turn.rate+.92)/2);
    expect(speedAt(turn,turn.seconds-.125)).toBeCloseTo((turn.rate+.92)/2);
    expect(speedAt(turn,turn.seconds)).toBe(.92);
    if (turn.key==="o4") {
      expect(turn.seconds).toBe(5.5);
      expect(turn.hold).toBeGreaterThanOrEqual(0);
      expect(turn.hold).toBeLessThanOrEqual(1.5);
      holds.add(turn.hold);
    } else expect(turn.hold).toBe(0);
  }
  expect(holds.size).toBeGreaterThan(1);
  expect(rates.size).toBe(100);
});

it("replaces the shopkeeper preview with a reaction, then breathes", () => {
  const queue = sequence("F1",{clips:full},331);
  const play = (turn: Turn) => { queue.start(turn); return turn.kind; };
  for (let i=0;i<10;i++) {
    for (let j=0;j<4;j++) play(queue.pick());
    queue.pick();
    expect(play(queue.pick(true))).toBe("vui");
    expect(play(queue.pick(true))).toBe("tho");
  }
});

it("keeps the seated master on the approved clip even if the reel lists b", () => {
  const master = sequence("M10", { clips:base }, 7);
  for (let i=0; i<16; i++) {
    const turn = master.pick(i%2 === 0);
    expect(turn.key).toBe("a");
    master.start(turn);
  }
});
