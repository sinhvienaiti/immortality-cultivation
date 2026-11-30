/** 583c: approved §5.2 laws, specified before implementation. */
import { describe, expect, it } from "vitest";
import { setup, queue, result } from "./realm-fixture";
import { TALISMAN_RULES } from "../../src/content/rules";
import { drawTalisman, dropTalisman, stepTalismans, consumeTalisman, onTalismanKill, onTalismanBossDamage } from "../../src/sim/talismans";
import { allocBeast, step } from "../../src/sim/world";
import { mmToU } from "../../src/sim/fixed";
import { drawTrial, gradeTrial } from "../../src/sim/realm";
import { RngStream } from "../../src/kit/platform/rng";
import { scoreTrial, scoreItems } from "../../src/app/trial-score";
import type { TrialSheet } from "../../src/app/trial-build";
import { BotTrial, talismanReady } from "../../scripts/balance/survival-trial";
import { runSurvival, rebuildSurvival } from "../../scripts/balance/survival-bot";
import { rebuild } from "../../src/app/match";
import { createLocal } from "../../src/local/index";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";

const farDrop = (w: ReturnType<typeof setup>) => { dropTalisman(w, "cloudpiercer", mmToU(12000), 0, "elite"); return w.talismans!.ground.at(-1)!; };
describe("583c automatic pickup", () => {
  it("starts at landTick + 90 and takes exactly 15 more ticks", () => {
    const w = setup(); w.tick = 37; const item = farDrop(w);
    expect(item).toMatchObject({ landTick: 37 });
    for (w.tick = 37; w.tick < 127; w.tick++) stepTalismans(w);
    expect(item.magnetSeat).toBeUndefined();
    stepTalismans(w); expect(item).toMatchObject({ magnetStartTick: 127, magnetSeat: 0 });
    for (w.tick = 128; w.tick < 142; w.tick++) { stepTalismans(w); expect(w.talismans!.pouch[0]).toHaveLength(0); }
    stepTalismans(w); expect(w.talismans!.pouch[0]![0]!.uid).toBe(item.uid);
  });
  it("marks a full pouch once, retries when it changes, and flies for 15 ticks", () => {
    const w = setup();
    for (let i = 0; i < 3; i++) { dropTalisman(w, "cloudpiercer", 0, 0, "elite"); stepTalismans(w); }
    const item = farDrop(w); w.tick = 90; stepTalismans(w);
    for (w.tick = 91; w.tick < 110; w.tick++) stepTalismans(w);
    expect(item).toMatchObject({ blocked: true }); expect(item.magnetSeat).toBeUndefined();
    expect(w.events.drain().filter(e => e.type === "talisman-blocked")).toHaveLength(1);
    consumeTalisman(w, 0, w.talismans!.pouch[0]![0]!.uid); stepTalismans(w);
    expect(item).toMatchObject({ magnetStartTick: 110, magnetSeat: 0 });
    w.tick = 124; stepTalismans(w); expect(w.talismans!.ground).toContain(item);
    w.tick = 125; stepTalismans(w); expect(w.talismans!.ground).not.toContain(item);
  });
  it("keeps tier replacement and the one-Heaven limit on automatic pickup", () => {
    const w = setup();
    for (let i=0;i<3;i++) { dropTalisman(w, "cloudpiercer", 0, 0, "elite"); stepTalismans(w); }
    dropTalisman(w, "celestial-sword-rain", mmToU(12000), 0, "boss");
    w.tick=90; stepTalismans(w); w.tick=105; stepTalismans(w);
    expect(w.talismans!.pouch[0]!.filter(p=>p.talisman==="celestial-sword-rain")).toHaveLength(1);
    dropTalisman(w, "celestial-sword-rain", mmToU(12000), 0, "boss");
    const second=w.talismans!.ground.at(-1)!;
    w.tick=195; stepTalismans(w); expect(second.blocked).toBe(true);
    consumeTalisman(w,0,w.talismans!.pouch[0]!.find(p=>p.talisman==="celestial-sword-rain")!.uid);
    stepTalismans(w); expect(second.magnetSeat).toBe(0);
    w.tick=210; stepTalismans(w); expect(w.talismans!.pouch[0]!.some(p=>p.uid===second.uid)).toBe(true);
  });
  it("chooses the nearest living seat, resolving ties to the smaller seat", () => {
    for (const [x0, x1, down, expected] of [[0, 9000, false, 1], [9000, 9000, false, 0], [0, 9000, true, 0]] as const) {
      const w = setup(2); w.heroes![0]!.x = mmToU(x0); w.heroes![1]!.x = mmToU(x1);
      if (down) w.seats[1]!.downUntil = 1000;
      const item = farDrop(w); w.tick = 90; stepTalismans(w); expect(item.magnetSeat).toBe(expected);
    }
  });
});

describe("583c thinking and item scores", () => {
  it("adds 1500 ms per non-scripture item before the profile-scaled deadline", () => {
    const w = setup(), seen = new Set<string>();
    for (let i = 0; i < 100; i++) for (const quick of [false, true]) {
      const d = drawTrial(w, "heaven", quick)!; seen.add(`${quick}:${d.kind}`);
      const chars = d.kind === "scripture" ? d.sentenceWords * 6 : d.wordIdx.reduce((n, j) => n + w.header.deck[j]!.text.length + 1, 0);
      const thinking = d.kind === "scripture" ? 0 : d.wordIdx.length * 1500;
      expect(d.expectedMs).toBe(Math.floor(chars * 12000 / w.talismans!.trialE) + 2000 + thinking);
      expect(d.limitMs).toBe(Math.min(quick ? 12000 : 28000, Math.floor(d.expectedMs * 1600 / 1000)));
    }
    expect(seen).toEqual(new Set(["false:scripture", "false:mend", "false:question", "false:truth", "true:question", "true:truth"]));
  });
  it.each([[2, 20, 4, 9000, "adept"], [3, 20, 3, 9500, "mastery"], [4, 25, 2, 9800, "mastery"]] as const)("scores %i items by final positions at %i letters", (count, length, misses, bps, grade) => {
    const items = Array.from({ length: count }, (_, i) => ({ wordId: `w${i}`, prompt: "Type.", answer: "a".repeat(length) }));
    const sheet: TrialSheet = { kind: "truth", items, expectedMs: 10000, limitMs: 28000, allowedSlips: 4 };
    const keys = items.flatMap((item, i) => [...(i === 0 ? item.answer.slice(0, -misses) + "x".repeat(misses) : item.answer), "Enter"]);
    const score = scoreTrial(sheet, keys, 8000);
    expect(score).toMatchObject({ accBps: bps, questionErrors: 1, slips: 1, timedOut: false });
    expect(scoreItems(sheet, keys).map(i => i.correct)).toEqual(items.map((_, i) => i !== 0));
    expect(gradeTrial([{ type: "trial-result", seat: 0, uid: 1, quit: false, ...score }], { kind: "truth", tier: "heaven", allowedSlips: 4 }).grade).toBe(grade);
    const repaired = [..."a".repeat(length - 1), "x", "Backspace", "a", "Enter", ...items.slice(1).flatMap(i => [...i.answer, "Enter"])];
    expect(scoreTrial(sheet, repaired, 8000)).toMatchObject({ accBps: 10000, questionErrors: 0 });
  });
  it("weights all final strings by answer length and missing items as zero", () => {
    const sheet: TrialSheet = { kind: "question", expectedMs: 10000, limitMs: 28000, allowedSlips: 4, items: [
      { prompt: "Choose", answer: "cat", choices: ["cat", "dog", "ant", "bird"] }, { prompt: "Type", answer: "abcdefgh" }] };
    expect(scoreTrial(sheet, [..."dog", ..."abcdefgh"], 8000)).toMatchObject({ accBps: 7272, questionErrors: 1 });
    expect(scoreTrial(sheet, [..."cat"], 28000)).toMatchObject({ accBps: 2727, questionErrors: 1, timedOut: true });
    expect(scoreTrial({ ...sheet, items: [sheet.items[1]!] }, [..."abcdefgxzz", "Enter"], 8000).accBps).toBe(8750);
  });
  it.each(["question", "mend", "truth"] as const)("bot thinks for each %s item and calls the shared scorer", kind => {
    const sheet: TrialSheet = { kind, items: [{ prompt: "Type", answer: "water" }], expectedMs: 8000, limitMs: 20000, allowedSlips: 1 };
    const a = new BotTrial(18, "standard").answer(sheet, []);
    expect(a.keys[0]!.atMs).toBeGreaterThanOrEqual(3500);
    expect(a.score).toEqual(scoreTrial(sheet, a.keys, a.elapsedMs));
  });
});

describe("583c drop provenance and guards", () => {
  it.each(["elite", "general", "boss", "forced-low-hp"] as const)("does not spend pity on %s", reason => {
    const w = setup(); w.talismans!.pityHalf = 300;
    const b = allocBeast(w); b.tier = reason === "general" ? "general" : reason === "boss" ? "boss" : "small";
    b.killedBySeat = 0; b.elite = reason === "elite" ? "cuong" : null;
    if (reason === "forced-low-hp") w.talismans!.hpBand[0] = 2;
    if (reason === "boss") { b.hp = 0; b.hpMax = 100; onTalismanBossDamage(w, b); }
    else onTalismanKill(w, b);
    expect(w.talismans!.pityHalf).toBe(reason === "boss" ? 300 : 301);
    const drops=w.events.drain().filter(e => e.type === "talisman-drop");
    expect(drops.length).toBeGreaterThan(0);
    expect(drops.every(e => e.reason === reason)).toBe(true);
  });
  it("spends random and pity drops, and classifies forced rolls even if chance also succeeds", () => {
    const w = setup(); const rng = w.talismans!.rng;
    while (drawTalisman("small", new RngStream(rng.state)) === null) rng.next();
    w.talismans!.pityHalf = 100; const b = allocBeast(w); b.tier = "small"; onTalismanKill(w, b);
    expect(w.talismans!.pityHalf).toBe(0); expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "talisman-drop", reason: "random" }));
    w.talismans!.pityHalf = TALISMAN_RULES.pity.maxHalfPoints; onTalismanKill(w, b);
    expect(w.talismans!.pityHalf).toBe(0); expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "talisman-drop", reason: "pity" }));
    const zero = { int: () => 0 };
    expect(drawTalisman("small", zero, { forceGuard: true, guaranteed: true })).toMatchObject({ reason: "forced-low-hp" });
    expect(drawTalisman("elite", zero, { guaranteed: true })).toMatchObject({ reason: "elite" });
  });
  it("599 uses guard tier for upgrades at full HP, ignoring tells and expiry", () => {
    const w = setup(), local = createLocal(0, THANH_THACH_AI, w.gPm, "survival");
    for (const hp of [local.hpMax, local.hpMax * 0.6, 1]) {
      local.hp = hp; expect(talismanReady(w, local, "sword-ward")).toBe(true);
      w.talismans!.quickCooldownUntil = w.tick + 1; expect(talismanReady(w, local, "sword-ward")).toBe(false);
      w.talismans!.quickCooldownUntil = w.tick;
    }
    const uid = queue(w, "sword-ward"); step(w); step(w, [result(uid)]);
    expect(w.events.drain()).toContainEqual(expect.objectContaining({ type: "talisman-consumed", uid }));
    expect(w.talismans!.slotState[0]![2]!.grades).toEqual(["heaven-sent"]);
    expect(w.wards.list).toEqual([]);
  });
});

it("583c live log and both rebuilds have identical hashes", () => {
  const run = runSurvival({ seed: 2, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman", recordLog: true });
  expect(run.grades!.length).toBeGreaterThan(0);
  expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  expect(rebuild(run.header, run.log!, run.endTick, false).hashes()).toEqual({ world: run.checkpoints.at(-1)!.world, local: run.checkpoints.at(-1)!.local });
});
