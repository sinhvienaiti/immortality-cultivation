import { describe, expect, it } from "vitest";
import { DEFAULT_SKILLS } from "../../src/content/data/skill-registry";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { LiveWord, SlotId, SpeciesId } from "../../src/content/types";
import { matchRulesHash, optionsFromUrl } from "../../src/app/app";
import { spawnBeast } from "../../src/sim/spawn";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { damageBeast } from "../../src/sim/combat";
import { counterFoes, stepFoes } from "../../src/sim/foes";
import { createWorld } from "../../src/sim/world";
import { testHeader } from "../local/fakes";
import { coldDeck } from "../typing/world-fixture";
import { rebuildSurvival, runSurvival } from "../../scripts/balance/survival-bot";

function arena(seed = 7, enabled = true) {
  return createWorld(THANH_THACH_AI, seed, testHeader({
    mode: "survival", arena: "open", seed, deck: coldDeck(), ...(enabled ? { foes: 2 } : {}),
    loadout: { guard: "ward", tamPhap: "kiem-tam", skills: DEFAULT_SKILLS },
  }));
}
const word = (slot: SlotId, text: string) => ({ seat: 0, slot, kind: "slot", text } as LiveWord);

describe("foes=2", () => {
  it("is opt-in and replayable only on the open field", () => {
    for (const query of ["", "?foes=2", "?mode=survival&foes=1", "?mode=survival&arena=fan&foes=2"])
      expect(optionsFromUrl(query, false).foes).toBeUndefined();
    expect(optionsFromUrl("?mode=survival&foes=2", false).foes).toBe(2);
    expect(matchRulesHash(THANH_THACH_AI, {foes: 2})).not.toBe(matchRulesHash(THANH_THACH_AI));
    const w = arena(1, false);
    const b = spawnBeast(w, "phong-lang", "A", {wave: 1, elite: "cuong"});
    expect(b).not.toHaveProperty("foeTells");
    expect(w).not.toHaveProperty("foeWaves");
    expect(w.events.drain().some(e => e.type === "foe-tell")).toBe(false);
  });
  it("rolls two distinct compatible tells, with stable and varying seeds", () => {
    function roll(seed: number) {
      const w = arena(seed);
      return (["phong-lang", "thiet-giap-tru", "nham-vien", "hoa-nha"] as SpeciesId[]).map(species => {
        const b = spawnBeast(w, species, "A", {wave: 3, elite: "thiet-bi"});
        const tells = b.foeTells!;
        const events = w.events.drain().filter(e => e.type === "foe-tell" && e.stage === "warn");
        expect(events).toHaveLength(2);
        expect(new Set(tells.map(t => t.rule)).size).toBe(2);
        expect(tells[0]!.due - w.tick).toBeGreaterThanOrEqual(60);
        expect(tells[1]!.due - tells[0]!.due).toBe(180);
        const pair = tells.map(t => t.rule);
        expect(pair.includes("swoop")).toBe(species === "hoa-nha");
        expect(pair.includes("shell") && pair.includes("nest")).toBe(false);
        return tells.map(t => t.rule);
      });
    }
    expect(roll(5)).toEqual(roll(5));
    expect(new Set([1,2,3,4].map(n => JSON.stringify(roll(n)))).size).toBeGreaterThan(1);
  });
  it("absorbs typed hits only after the warning expires", () => {
    const w = arena();
    const b = spawnBeast(w, "thiet-giap-tru", "A", {wave: 3});
    const hit = () => damageBeast(w, b, 5, "typed", {scaled:true, source:"slot1", seat:0, grade:null});
    w.tick = b.foeTells![0]!.due - 1;
    stepFoes(w);
    expect(hit()).toBe(5);
    w.tick++;
    stepFoes(w);
    expect(hit()).toBe(0);
    expect(w.events.drain().filter(e => e.type === "foe-tell" && e.stage === "strike")).toHaveLength(1);
  });
  it("uses the heavy attack instead of the stream and never targets bosses", () => {
    const w = arena();
    const b = spawnBeast(w, "thiet-giap-tru", "A", {wave: 3});
    const king = spawnBeast(w, "tuong-lieu", "A", {wave: 6});
    expect(king.foeTells).toBeUndefined();
    counterFoes(w, word(1,"arm"));
    expect(b.alive).toBe(true);
    counterFoes(w, word(4,"brave"));
    expect(b.alive).toBe(false);
    expect(king.hp).toBe(king.hpMax);
  });
  it("spends a missed ward on one long dive, with the usual area warning", () => {
    const w = arena();
    const hero = w.heroes![0]!;
    const b = spawnBeast(w, "hoa-nha", "sky", {wave: 2, x: hero.x, z: hero.z - 360000});
    stepBeastAttacks(w);
    expect(b.telegraph).toBe(-1);
    w.tick = b.foeTells![0]!.due;
    stepFoes(w);
    expect(b.longDive).toBe(true);
    stepBeastAttacks(w);
    expect(b.longDive).toBe(false);
    expect(w.telegraphs.active[0]!.strikeTick - w.tick).toBeGreaterThanOrEqual(60);
    const other = arena();
    const crow = spawnBeast(other, "hoa-nha", "sky", {wave: 2});
    counterFoes(other, word(3, "keep"));
    expect(crow.alive).toBe(false);
  });
  it("splashes only its own nest and leaves other clusters alone", () => {
    const w = arena();
    const [b, mate, other] = [1,1,2].map(cluster => spawnBeast(w, "thach-thu", "A", {wave: 1, cluster}));
    counterFoes(w, word(2, "grain"));
    expect(b!.alive).toBe(true);
    counterFoes(w, word(1, "star"));
    expect(b!.alive).toBe(false);
    expect(mate!.hp).toBeLessThan(mate!.hpMax);
    expect(other!.hp).toBe(other!.hpMax);
    expect(mate!.foeTells).toBeUndefined();
  });
  it("echo looks for a second occurrence, drains once and respects a full bar", () => {
    for (const start of [30000,100000]) {
      const w = arena();
      w.seats[0]!.chanNguyenPm = start;
      const b = spawnBeast(w, "lang-dau-dan", "A", {wave: 4, general:true});
      counterFoes(w, word(1, "star"));
      w.tick = b.foeTells![0]!.due;
      stepFoes(w);
      stepFoes(w);
      expect(w.seats[0]!.chanNguyenPm).toBe(start === 100000 ? start : start - 5000);
    }
    const w = arena();
    const b = spawnBeast(w, "lang-dau-dan", "A", {wave: 4, general:true});
    counterFoes(w, word(1, "level"));
    expect(b.hardUntil).toBeGreaterThan(w.tick);
    expect(b.hp).toBeLessThan(b.hpMax);
  });
  it("requires separate completions even when one word matches both tells", () => {
    const w = arena();
    const b = spawnBeast(w, "thiet-giap-tru", "A", {wave: 3, elite:"cuong"});
    counterFoes(w, word(4,"level"));
    expect(b.foeTells!.filter(t => t.resolved)).toHaveLength(1);
    counterFoes(w, word(4,"river"));
    expect(b.foeTells!.filter(t => t.resolved)).toHaveLength(2);
  });
  it("marks one ordinary carrier per wave and cancels its tell on death", () => {
    const w = arena();
    const first = spawnBeast(w, "hoa-nha", "sky", {wave: 2});
    const second = spawnBeast(w, "hoa-nha", "sky", {wave: 2});
    expect(second.foeTells).toBeUndefined();
    damageBeast(w, first, first.hpMax, "typed", {scaled: true, source: "slot1", seat: 0, grade: null});
    stepFoes(w);
    w.tick = first.foeTells![0]!.due;
    stepFoes(w);
    expect(first.longDive).toBeUndefined();
    const events = w.events.drain().filter(e => e.type === "foe-tell");
    expect(events.map(e => e.stage)).toEqual(["warn", "cancel"]);
    expect(spawnBeast(w, "hoa-nha", "sky", {wave: 3}).foeTells).toHaveLength(1);
  });
  it("takes a completion on the last tick, never one tick later", () => {
    for (const delay of [0, 1]) {
      const w = arena();
      const b = spawnBeast(w, "thiet-giap-tru", "A", {wave: 3});
      w.tick = b.foeTells![0]!.due + delay;
      counterFoes(w, word(4, "brave"));
      stepFoes(w);
      expect(b.alive).toBe(delay === 1);
      expect(Boolean(b.foeShield)).toBe(delay === 1);
    }
  });
  it("replays decisions without the bot", () => {
    const run = runSurvival({seed: 7, policy:"mobile", bot:"standard", arena:"open", preset:"balanced",
      skills:DEFAULT_SKILLS, iceRain:"lotus", foes:2, maxTicks:7200, recordLog:true});
    expect(rebuildSurvival(run)).toEqual(run.checkpoints.at(-1));
  });
});
