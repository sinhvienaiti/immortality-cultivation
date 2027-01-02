import { expect, it } from "vitest";
import { LINES, SCENES } from "../../src/scripture/data/talk";
import { Director, lasts, type Moment, type Road, type Said } from "../../src/scripture/sim/talk";

const road = (over: Partial<Road> = {}): Road => ({ metres: 20, seen: true, flee: false, running: true, busy: false, ...over });
/** Runs the clock at 60 frames a second. */
function play(director: Director, seconds: number, at: (t: number) => Road, told: readonly (readonly [number, Moment])[] = []): (Said & { at: number })[] {
  const out: (Said & { at: number })[] = [];
  const queue = [...told];
  for (let t = 0; t < seconds * 1000; t += 1000 / 60) {
    while (queue.length > 0 && queue[0]![0] <= t) director.tell(queue.shift()![1], t);
    const said = director.tick(t, at(t));
    if (said !== null) out.push({ ...said, at: t });
  }
  return out;
}

it("gives each of the three at least two hundred lines of their own, short enough to read in passing", () => {
  for (const [who, pools] of Object.entries(LINES)) {
    const own = Object.values(pools).flat() as string[];
    expect(own.length, who).toBeGreaterThanOrEqual(200);
    expect(new Set(own).size, who).toBe(own.length);
    for (const line of own) expect(line.length, line).toBeLessThanOrEqual(52);
  }
  for (const scene of Object.values(SCENES).flat()) {
    expect(scene.length).toBeGreaterThanOrEqual(2);
    for (const [who, line] of scene) { expect(["hero", "thief", "lady"]).toContain(who); expect(line.length, line).toBeLessThanOrEqual(60); }
  }
});

it("lets the bandit laugh at a fall at once, whoever is talking, but not at every slip", () => {
  let first = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const said = play(new Director(LINES, SCENES, seed), 12, () => road(), [[3_000, "fall"], [3_400, "fall"], [3_900, "fall"]]);
    const after = said.filter((line) => line.at >= 3_000);
    expect(after[0]!.at - 3_000).toBeLessThan(40);
    expect(after[0]!.cut).toBe(true);
    expect(said.filter((line) => line.cut)).toHaveLength(1);
    if (after[0]!.who === "thief") first += 1;
  }
  expect(first).toBeGreaterThan(40);
});

it("starts no chat while a coloured word is at the caret", () => {
  const said = play(new Director(LINES, SCENES, 7), 90, () => road({ busy: true }), [[5_000, "gift"], [20_000, "slain"]]);
  expect(said).toEqual([]);
});

it("shouts when the bandit comes into view, and is answered", () => {
  let answered = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const said = play(new Director(LINES, SCENES, seed), 9, (t) => road({ seen: t > 2_000, metres: 30 }));
    expect(said[0]!.at).toBeLessThan(2_700);
    const who = new Set(said.slice(0, 2).map((line) => line.who));
    if (who.has("hero") && who.size === 2) answered += 1;
  }
  expect(answered).toBe(40);
});

it("leaves air between the talks, more of it by default, and repeats nothing for a long time", () => {
  const spoken = (chatter: "some" | "often") => {
    const director = new Director(LINES, SCENES, 11);
    director.chatter = chatter;
    return play(director, 600, () => road());
  };
  const some = spoken("some");
  const often = spoken("often");
  const share = (said: readonly Said[]) => said.reduce((sum, line) => sum + lasts(line.text), 0) / 600_000;
  expect(share(some)).toBeLessThan(0.3);
  expect(share(often)).toBeGreaterThan(share(some) * 1.3);
  // A line comes back only after half of its pool has been heard.
  const seen = new Map<string, number>();
  some.forEach((line, i) => { const key = line.who + line.text; if (seen.has(key)) expect(i - seen.get(key)!).toBeGreaterThan(8); seen.set(key, i); });
});
