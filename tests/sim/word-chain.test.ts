import { describe, expect, it } from "vitest";
import { rebuildSurvival, runSurvival, survivalHeader } from "../../scripts/balance/survival-bot";
import { optionsFromUrl } from "../../src/app/app";
import { createMatchRunner, replayCheck } from "../../src/app/match";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { SOULS, WORD_CHAIN } from "../../src/content/data/souls";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { ReplayHeader, World } from "../../src/content/types";
import { scaleHit } from "../../src/sim/combat";
import { hashedFloats, HASH_SKIP } from "../../src/sim/hash";
import { addBeast, at } from "./combat-fixture";
import { stepVanKiem, vanKiemBusy } from "../../src/sim/van-kiem";
import { advanceChain, finishChainWord, wordSpeed } from "../../src/sim/word-chain";
import { onSeatDown, releaseWord, stepWords } from "../../src/sim/words";
import { applyCommand, createWorld } from "../../src/sim/world";
import { expectedTicks } from "../../src/typing/grading";
import { harvestView } from "../../src/ui/results";

const options = { seed: 73, arena: "open", preset: "balanced", policy: "stand", bot: "standard", skills: DEFAULT_SKILLS,
  evenHits: 1, hitArea: 1, iceRain: "lotus", souls: 1, wordChain: 1 } as const;
const build = (h: ReplayHeader) => createWorld(THANH_THACH_AI, h.seed, h);
const soul = (w: World, seat = 0) => w.souls![seat]!;
const chain = (w: World, seat = 0) => soul(w, seat).chain!;
function units(w: World) {
  return soul(w).balance * WORD_CHAIN.energyScale + chain(w).energyRemainder;
}
function field(wpm = 40, seats: 1 | 2 = 1) {
  const w = build(survivalHeader({ ...options, wpm, seats }));
  w.phase = "wave";
  stepWords(w);
  return w;
}
function wait(w: World, ticks: number) {
  for (let i = 0; i < ticks; i++) { w.tick++; stepWords(w); }
}
function keys(w: World, text: string, seat = 0) {
  for (const ch of text.toLowerCase().replace(/[',.?]/g, "")) {
    const ms = w.tick * 16;
    applyCommand(w, ch === " " ? { type: "golden-space", seat, ms } :
      { type: "key", seat, letter: ch.charCodeAt(0) - 97, ms, origin: w.heroes![seat]!, aim: null });
  }
}
function typo(w: World) {
  const text = soul(w).bubbles[0]!.text;
  keys(w, text[0]! + (text[1] === "x" ? "z" : "x"));
  return text;
}
function up(w: World, n: number) {
  for (let i = 0; i < n; i++) advanceChain(w, 0, "word");
}
function sample(w: World, wpm: number, errors = 0, length = 8) {
  const s = soul(w);
  chain(w).firstClock = s.clock;
  s.clock += expectedTicks(length, wpm * 1000);
  finishChainWord(w, 0, { ...s.bubbles[0]!, text: "abcdefgh".slice(0, length) }, errors);
}

describe("A6 · soul word chain", () => {
  it("defaults to word chains in Classic and fences incompatible replay headers", () => {
    const query = "?mode=survival&souls=1&chain=1";
    expect(optionsFromUrl("?mode=survival&souls=1", true).wordChain).toBe(1);
    expect(optionsFromUrl(query, true).wordChain).toBe(1);
    expect(optionsFromUrl(query, false).wordChain).toBe(1);
    for (const url of ["?mode=survival&souls=0&chain=1", query + "&path=sigil", query.replace("chain=1", "chain=0")])
      expect(optionsFromUrl(url, true)).not.toHaveProperty("wordChain");
    const h = survivalHeader({ ...options, wordChain: undefined });
    expect(h).not.toHaveProperty("wordChain");
    expect(h.rulesHash).not.toBe(survivalHeader(options).rulesHash);
    expect(soul(build(h))).not.toHaveProperty("chain");
    const legacy = createMatchRunner(h, THANH_THACH_AI);
    legacy.send({ type: "start" });
    for (let i = 0; i < 600; i++) legacy.tick();
    expect(replayCheck(legacy)).toMatchObject({ same: true, official: { same: true } });
    const w = field();
    chain(w).longest = 23;
    expect(harvestView(w, 0, "retreat", 0, null).learning).toContainEqual({ label: "Longest chain", value: "23" });
    expect(harvestView(build(h), 0, "retreat", 0, null)).not.toHaveProperty("longestChain");
    expect(() => build({ ...h, wordChain: 1 })).toThrow(/souls/);
    expect(() => build({ ...h, souls: undefined, wordChain: 1 })).toThrow(/chain/);
    expect(() => build({ ...h, wordChain: 2 } as unknown as ReplayHeader)).toThrow(/chain/);
  });

  it("pays and scales attacks exactly at each boundary, including repeat tiers", () => {
    const w = field();
    const s = soul(w);
    const base = scaleHit(w, 0, 10000, null, "slot1", null);
    for (const [index, at] of [5, 10, 20, 35, 50, 75, 100].entries()) {
      const row = WORD_CHAIN.milestones[Math.min(index, 4)]!;
      up(w, at - chain(w).count - 1);
      expect(chain(w)).toMatchObject({ count: at - 1, next: at });
      s.balance = 0;
      const before = units(w);
      up(w, 1);
      expect(units(w) - before).toBe(row.energy);
      expect(chain(w)).toMatchObject({ count: at, held: at, damagePm: row.damagePm });
      for (const slot of ["slot1", "slot4"] as const)
        expect(scaleHit(w, 0, 10000, null, slot, null)).toBe(Math.round(base * (1 + row.damagePm / 1000)));
      expect(scaleHit(w, 0, 10000, null, "auto", null)).toBe(10000);
      expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "chain-milestone", at, first: true, units: row.energy }));
    }
    expect(chain(w).next).toBe(125);
    expect(s.streak).toBe(0);
  });

  it.each([[4,0],[5,0],[9,0],[10,5],[19,5],[20,10],[23,10],[35,20],[50,35],[74,35],[75,50],[101,75]])(
    "drops %i to %i, resets on the second error and keeps the result", (from, to) => {
      const w = field();
      up(w, from);
      const balance = units(w);
      sample(w, 40, 1);
      expect(chain(w).count).toBe(to);
      expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: to ? "chain-drop" : "chain-reset", from, to }));
      sample(w, 40, 2);
      expect(chain(w)).toMatchObject({ count: 0, paidThrough: 0 });
      expect(units(w)).toBe(balance);
      expect(harvestView(w, 0, "defeat", 0, null).longestChain).toBe(from);
      expect(chain(field()).longest).toBe(0);
    });

  it("consumes even a capped award and re-arms only at zero", () => {
    const w = field();
    soul(w).balance = SOULS.limit;
    up(w, 23);
    expect(soul(w).balance).toBe(30);
    sample(w, 40, 1);
    soul(w).balance = 0;
    up(w, 10);
    expect(units(w)).toBe(0);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "chain-milestone", at: 20, first: false, gain: 0 }));
    sample(w, 40, 1);
    sample(w, 40, 1);
    up(w, 5);
    expect(units(w)).toBe(WORD_CHAIN.milestones[0].energy);
  });

  it("credits whole souls immediately and never stores excess at capacity", () => {
    const w = field();
    const s = soul(w);
    s.balance = SOULS.limit - 1;
    chain(w).energyRemainder = WORD_CHAIN.energyScale - 1;
    up(w, 5);
    expect(s.balance).toBe(SOULS.limit);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "soul-gain", amount: 1, balance: 30 }));
    up(w, 5);
    expect(chain(w).energyRemainder).toBe(0);
    s.balance--;
    up(w, 10);
    expect(chain(w).energyRemainder).toBe(WORD_CHAIN.milestones[2].energy % WORD_CHAIN.energyScale);
    keys(w, s.bubbles[0]!.text);
    expect(units(w)).toBe(SOULS.limit * WORD_CHAIN.energyScale);
  });

  it.each(["release","backspace"] as const)("charges a dirty %s once per bubble, even after re-lock", type => {
    const w = field();
    up(w, 23);
    const text = typo(w);
    expect(chain(w).count).toBe(23);
    applyCommand(w, { type, seat: 0 });
    expect(chain(w).count).toBe(10);
    keys(w, text[0]!);
    applyCommand(w, { type, seat: 0 });
    keys(w, text);
    expect(chain(w).count).toBe(10);
    expect(chain(w).speeds).toHaveLength(1);
    expect(w.events.drain().filter(e => e.type === "chain-drop" || e.type === "chain-reset")).toHaveLength(1);
  });

  it("settles completed errors once, even if two keys were wrong", () => {
    const w = field();
    up(w, 23);
    const text = typo(w);
    keys(w, text[1] === "y" ? "z" : "y");
    expect(chain(w).count).toBe(23);
    keys(w, text.slice(1));
    expect(chain(w)).toMatchObject({ count: 10, lastError: true });
    wait(w, SOULS.refillTicks);
    keys(w, typo(w).slice(1));
    expect(chain(w)).toMatchObject({ count: 0, longest: 23 });
    const events = w.events.drain();
    expect(events.filter(e => e.type === "chain-drop")).toHaveLength(1);
    expect(events.filter(e => e.type === "chain-reset")).toHaveLength(1);
  });

  it("keeps a protected miss in the two-error rule and clears it on a clean word", () => {
    const w = field();
    up(w, 23);
    chain(w).shield = true;
    sample(w, 40, 1);
    expect(chain(w)).toMatchObject({ count: 23, lastError: true, shield: false });
    sample(w, 40);
    sample(w, 40, 1);
    expect(chain(w).count).toBe(10);
  });

  it("keeps clean skips, expiry, system release and down neutral", () => {
    const w = field();
    up(w, 23);
    keys(w, soul(w).bubbles[0]!.text[0]!);
    applyCommand(w, { type: "release", seat: 0 });
    wait(w, 720);
    typo(w);
    onSeatDown(w, 0);
    releaseWord(w, soul(w).bubbles[0]!.word, "down");
    expect(chain(w)).toMatchObject({ count: 23, speeds: [], lastError: false });
  });

  it("counts golden completion even with a miss, crossing a mark without sampling the sentence", () => {
    const w = field();
    up(w, 8);
    const s = soul(w);
    s.streak = SOULS.golden.streak;
    s.nextGoldenAt = s.clock;
    wait(w, 1);
    expect(s.streak).toBe(0);
    const g = s.golden!;
    keys(w, g.text[0]! + (g.text[1] === "x" ? "z" : "x"));
    expect(chain(w).count).toBe(8);
    keys(w, g.text.slice(1));
    expect(chain(w)).toMatchObject({ count: 11, held: 10, speeds: [] });
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "chain-milestone", at: 10, first: true }));
  });

  it.each([3, 8])("matches expectedTicks at both speeds for length %i", length => {
    for (const e of [20, 90]) {
      const ticks = expectedTicks(length, e * 1000);
      expect(Math.abs(wordSpeed(length, ticks) / (e * 1000) - 1)).toBeLessThanOrEqual(0.51 / ticks);
      const w = field(e);
      for (let i = 0; i < 6; i++) sample(w, e, 0, length);
      expect(chain(w)).toMatchObject({ steady: true, shield: true });
      expect(Math.abs(chain(w).ratioPm - 1000)).toBeLessThanOrEqual(0.51 * 1000 / ticks + 1);
    }
  });

  it("omits recognition, shop, card and pause time from an interrupted real word", () => {
    const w = field();
    wait(w, 90);
    const text = soul(w).bubbles[0]!.text;
    keys(w, text[0]!);
    wait(w, 12);
    for (const phase of ["lull", "break", "prep"] as const) {
      w.phase = phase;
      wait(w, 500);
    }
    w.phase = "wave";
    w.cardOffer = { seat: 0 } as NonNullable<World["cardOffer"]>;
    wait(w, 500);
    delete w.cardOffer;
    wait(w, 8);
    keys(w, text.slice(1));
    expect(chain(w)).toMatchObject({ count: 1, speeds: [wordSpeed(text.length, 20)] });
    expect(soul(w).streak).toBe(1);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "chain-up", from: 0, to: 1 }));
  });

  it("ignores wall time across a paused runner and replays the active ticks", () => {
    const runner = createMatchRunner(survivalHeader(options));
    runner.send({ type: "start" });
    runner.tick();
    const w = runner.world;
    const text = soul(w).bubbles[0]!.text;
    for (const [i, ch] of [...text].entries()) {
      runner.send({ type: "key", letter: ch.charCodeAt(0) - 97, seat: 0,
        origin: w.heroes![0]!, aim: null, ms: i * 17 + (i ? 60000 : 0) });
      runner.tick();
    }
    expect(chain(w).speeds).toEqual([wordSpeed(text.length, text.length - 1)]);
    while (w.tick < 600) runner.tick();
    expect(replayCheck(runner)).toMatchObject({ same: true, official: { same: true } });
  });

  it("requires a qualifying median and floor, pays non-overlapping windows and never stacks", () => {
    const w = field();
    up(w, 20);
    for (let i = 0; i < 5; i++) sample(w, 40);
    expect(chain(w).steady).toBe(false);
    const before = units(w);
    sample(w, 40);
    expect(units(w) - before).toBe(WORD_CHAIN.rhythm.energy);
    for (let i = 0; i < 5; i++) sample(w, 40);
    expect(units(w) - before).toBe(WORD_CHAIN.rhythm.energy);
    sample(w, 40);
    expect(units(w) - before).toBe(2 * WORD_CHAIN.rhythm.energy);
    sample(w, 25, 1);
    expect(chain(w)).toMatchObject({ count: 32, shield: false, steady: false });
    sample(w, 40, 1);
    expect(chain(w).count).toBe(0);
    const events = w.events.drain().map(e => e.type);
    expect(events.filter(t => t === "rhythm-reward")).toHaveLength(2);
    for (const name of ["rhythm-start","rhythm-end","chain-shield-used"])
      expect(events.filter(t => t === name)).toHaveLength(1);
    const slow = field();
    for (let i = 0; i < 6; i++) sample(slow, 34);
    expect(chain(slow).steady).toBe(false);
  });

  it.each([[36000,26000,true],[35999,26000,false],[36000,25999,false]] as const)(
    "compares the median %i and minimum %i before rounding the HUD ratio", (middle, minimum, steady) => {
      const w = field(40);
      chain(w).speeds.push(minimum, 32000, middle, middle, 50000);
      sample(w, 45);
      expect(chain(w).ratioPm).toBe(900);
      expect(chain(w).steady).toBe(steady);
    });

  it("a new shield applies only after settling the sixth word, including at a full bank", () => {
    const w = field();
    up(w, 18);
    for (let i = 0; i < 5; i++) sample(w, 40);
    soul(w).balance = SOULS.limit;
    chain(w).energyRemainder = 0;
    sample(w, 40, 1);
    expect(chain(w)).toMatchObject({ count: 10, shield: true });
    const text = typo(w);
    applyCommand(w, { type: "release", seat: 0 });
    expect(chain(w)).toMatchObject({ count: 10, shield: false });
    keys(w, text);
    expect(chain(w).count).toBe(10);
    expect(soul(w).balance).toBe(SOULS.limit);
  });

  it("does not re-use the debit after a dirty bubble expires and the same slot is dealt again", () => {
    const w = field();
    up(w, 23);
    const first = soul(w).bubbles[0]!;
    typo(w);
    applyCommand(w, { type: "release", seat: 0 });
    wait(w, 720);
    const next = soul(w).bubbles.find(b => b.word === first.word)!;
    expect(next.id).not.toBe(first.id);
    keys(w, next.text);
    expect(chain(w).count).toBe(11);
  });

  it("switches on word 26 to the previous 20, excluding the current six, then rolls", () => {
    const w = field(25);
    for (let i = 0; i < 20; i++) sample(w, 60);
    for (let i = 0; i < 5; i++) sample(w, 40);
    expect(chain(w)).toMatchObject({ baselineMilliWpm: 25000, steady: true });
    sample(w, 40);
    expect(chain(w)).toMatchObject({ baselineMilliWpm: wordSpeed(8, expectedTicks(8, 60000)), steady: false });
    for (let i = 0; i < 11; i++) sample(w, 40);
    expect(chain(w)).toMatchObject({ ratioPm: 1000, steady: true });
    expect(chain(w).speeds).toHaveLength(26);
    expect(hashedFloats(w, HASH_SKIP)).toEqual([]);
  });

  it("credits a word while Myriad Swords is playing", () => {
    const w = field();
    Object.assign(w.heroes![0]!, at(0, 0));
    addBeast(w, "nham-vien", { x: 0, z: -6 });
    soul(w).balance = SOULS.costs.energy;
    applyCommand(w, { type: "soul-cast", seat: 0, slot: 5 });
    expect(vanKiemBusy(w, 0)).toBe(true);
    const text = soul(w).bubbles[0]!.text;
    keys(w, text[0]!);
    for (let i = 0; i < 30; i++) {
      stepVanKiem(w);
      wait(w, 1);
    }
    keys(w, text.slice(1));
    expect(vanKiemBusy(w, 0)).toBe(true);
    expect(chain(w)).toMatchObject({ count: 1, speeds: [wordSpeed(text.length, 30)] });
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "chain-up", from: 0, to: 1 }));
  });

  it("keeps both seats independent and replays their world and local hashes", () => {
    const w = field(40, 2);
    keys(w, soul(w, 1).bubbles[0]!.text, 1);
    expect(chain(w, 1).count).toBe(1);
    expect(chain(w).count).toBe(0);
    expect(chain(w).speeds).toEqual([]);
    const run = runSurvival({ ...options, wpm: 40, seats: 2, recordLog: true, maxTicks: 12000 });
    expect(rebuildSurvival(JSON.parse(JSON.stringify(run)))).toEqual(run.checkpoints.at(-1));
  });
});
