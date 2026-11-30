import { describe, expect, it } from "vitest";
import { CARDS } from "../../src/content/data/cards";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { CARDS_RULES, SIM } from "../../src/content/rules";
import type { CardOffer } from "../../src/content/types";
import { HumanTypist, botParams } from "../../src/kit/balance/typist";
import { createRng } from "../../src/kit/platform/rng";
import { createLocal } from "../../src/local/index";
import { createWorld } from "../../src/sim/world";
import { CardHand, DAMAGE_ORDER, SUSTAIN_ORDER, chooseCard, runSurvival, survivalHeader } from "../../scripts/balance/survival-bot";
import { cardMatrix, cardSummary } from "../../scripts/balance/survival-gates";

const options = { seed: 1, preset: "balanced", bot: "standard", policy: "stand" } as const;
const offer: CardOffer = { seat: 0, pick: 1, renewsThisBreak: 0,
  ids: ["iron-skin", "piercing-thread", "jade-dew"],
  words: [{ wordId: "water", text: "water" }, { wordId: "brush", text: "brush" }, { wordId: "guard", text: "guard" }] };
const setup = () => {
  const world = createWorld(THANH_THACH_AI, 1, survivalHeader(options));
  world.cardOffer = offer;
  return world;
};

describe("C5 card hand and measurement", () => {
  it("ranks all 39 cards once, chooses damage/sustain, and random is seeded", () => {
    for (const order of [DAMAGE_ORDER, SUSTAIN_ORDER]) {
      expect([...order].sort()).toEqual(Object.keys(CARDS).sort());
    }
    const rng = createRng(9).ai;
    expect(chooseCard(offer, "greedy-damage", rng)).toBe("piercing-thread");
    expect(chooseCard(offer, "sustain-first", rng)).toBe("jade-dew");
    expect(chooseCard(offer, "none", rng)).toBe("pass");
    const a = createRng(8).ai, b = createRng(8).ai;
    const picks = Array.from({ length: 100 }, () => chooseCard(offer, "random", a));
    expect(picks).toEqual(Array.from({ length: 100 }, () => chooseCard(offer, "random", b)));
    expect(new Set(picks).size).toBe(3);
  });

  it("sends card only after the lock and the actual HumanTypist final letter", () => {
    const world = setup();
    const hand = new CardHand({ ...options, cardPolicy: "none" });
    const typist = new HumanTypist(botParams("standard"), createRng((1 ^ 0xca4d_7a9) >>> 0).ai);
    const lock = Math.ceil(CARDS_RULES.inputLockMs * SIM.tickHz / 1000);
    const plan = typist.word("pass", { familiarity: "known", live: 3, minute: lock / 3600 });
    expect(plan.abandoned).toBe(false);
    for (world.tick = 0; world.tick < lock + plan.ticks; world.tick += 1) expect(hand.tick(world)).toBeUndefined();
    expect(hand.tick(world)).toEqual({ type: "card", seat: 0, pick: 1, choice: "pass" });
    expect(hand.stats.attempts[0]).toMatchObject({ typed: "pass", commandAt: lock + plan.ticks, plannedTicks: plan.ticks, synthetic: false });
    expect(hand.tick(world)).toBeUndefined();
  });

  it("no-type never types or chooses a card; its administrative pass waits 600 ticks", () => {
    const world = setup();
    const hand = new CardHand({ ...options, bot: "no-type", policy: "no-type", cardPolicy: "random" });
    for (world.tick = 0; world.tick < 600; world.tick += 1) expect(hand.tick(world)).toBeUndefined();
    expect(hand.tick(world)).toEqual({ type: "card", seat: 0, pick: 1, choice: "pass" });
    expect(hand.stats.attempts[0]).toMatchObject({ synthetic: true, typed: "", keys: 0, commandAt: 600 });
    expect(hand.stats.chosen).toEqual({});
  });

  it("charges mistakes and abandoned attempts before completing a matched card word", () => {
    let wrong = 0, abandoned = 0;
    for (let seed = 1; seed <= 100; seed += 1) {
      const world = setup();
      const hand = new CardHand({ ...options, seed, bot: "child", cardPolicy: "sustain-first" });
      let command;
      while (world.tick < 5000 && !command) { command = hand.tick(world); world.tick += 1; }
      expect(command).toMatchObject({ type: "card", choice: "jade-dew" });
      const attempt = hand.stats.attempts[0]!;
      expect(attempt.typed).toBe("guard");
      expect(attempt.commandAt! - attempt.startedAt).toBeGreaterThanOrEqual(attempt.plannedTicks);
      wrong += attempt.wrongKeys; abandoned += attempt.abandons;
    }
    expect(wrong).toBeGreaterThan(0);
    expect(abandoned).toBeGreaterThan(0);
  });

  it("counts each offer once, including a renewed offer at the same pick", () => {
    const world = setup(), hand = new CardHand(options);
    hand.tick(world); hand.tick(world);
    expect(hand.stats.offered["jade-dew"]).toBe(1);
    world.cardOffer = { ...offer, renewsThisBreak: 1 };
    hand.tick(world);
    expect(hand.stats.offered["jade-dew"]).toBe(2);
    expect(hand.stats.attempts).toHaveLength(2);
  });

  it("samples exact integer total healing caps and includes zero-heal waves", () => {
    const world = setup(), hand = new CardHand(options);
    const local = createLocal(0, THANH_THACH_AI, world.gPm, "survival");
    local.survival!.wave = 2;
    hand.stats.healing.push({ wave: 2, completed: false, healX10000: 0, capX10000: 0, hitCap: false });
    hand.sampleHealing(world, local);
    const row = hand.stats.healing[0]!;
    expect(row).toMatchObject({ healX10000: 0, hitCap: false });
    local.survival!.cards = { healX10000: row.capX10000 - 1, lifeX10000: 0, jadeX10000: 0, lifeSecondX10000: 0,
      lifeSecond: -1, overflowX10000: 0, shieldGranted: 0, shieldParts: [], goldenUsed: false, shieldActive: false };
    hand.sampleHealing(world, local); expect(row.hitCap).toBe(false);
    local.survival!.cards.healX10000 += 1;
    hand.sampleHealing(world, local); expect(row.hitCap).toBe(true);
    world.cards!.owned.push("blood-ink");
    hand.sampleHealing(world, local);
    expect(row.capX10000).toBe(local.hpMax * 300 * 10);
    expect(row.hitCap).toBe(false);
  });

  it("runs actual card commands without feeding card letters to the combat router", () => {
    let opened: { keys: number; tick: number } | undefined;
    let selected = false;
    const opts = { ...options, cardPolicy: "sustain-first", maxTicks: 6000 } as const;
    const run = runSurvival(opts, world => {
      if (world.cardOffer && !opened) opened = { keys: world.stats.keys, tick: world.tick };
      if (opened && !selected) {
        expect(world.stats.keys).toBe(opened.keys);
        if (!world.cardOffer) { selected = true; return true; }
      }
      return false;
    });
    expect(selected).toBe(true);
    expect(run.cards.attempts[0]!.commandAt).toBeGreaterThan(opened!.tick + 36);
    expect(Object.values(run.cards.chosen).reduce((s, n) => s + n!, 0)).toBe(1);
    expect(run.stats.rejected).toEqual({});
    const profile = runSurvival({ ...opts, profileStep: true }, world => world.cards!.owned.length === 1);
    expect(profile.checkpoints).toEqual(run.checkpoints);
  });

  it("preserves the 200 baseline runs and adds three independent 20-seed populations", () => {
    const tasks = cardMatrix();
    expect(tasks).toHaveLength(260);
    expect(tasks.filter(t => t.cardPolicy === "none")).toHaveLength(200);
    for (const policy of ["greedy-damage", "sustain-first", "random"] as const) {
      const rows = tasks.filter(t => t.cardPolicy === policy);
      expect(rows.map(t => t.seed)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
      expect(rows.every(t => t.preset === "balanced" && t.bot === "standard" && t.policy === "stand")).toBe(true);
    }
    expect(cardSummary([], "random").gates.every(g => !g.pass)).toBe(true);
  });

  it("uses chosen/offered per card and all started waves for the healing denominator", () => {
    const run = runSurvival({ ...options, cardPolicy: "random", maxTicks: 600 });
    run.cards.offered = { "jade-dew": 4, "iron-skin": 2 };
    run.cards.chosen = { "jade-dew": 1 };
    run.cards.healing = [
      { wave: 1, completed: true, healX10000: 2000000, capX10000: 2000000, hitCap: true },
      { wave: 2, completed: false, healX10000: 0, capX10000: 2000000, hitCap: false },
    ];
    const summary = cardSummary([run], "random", 1);
    expect(summary.selection.find(r => r.id === "jade-dew")).toMatchObject({ chosen: 1, offered: 4, pct: 25 });
    expect(summary.selection.find(r => r.id === "iron-skin")).toMatchObject({ chosen: 0, offered: 2, pct: 0 });
    expect(summary.selection.find(r => r.id === "blood-drinker")?.pct).toBeNull();
    expect(summary).toMatchObject({ cappedWaves: 1, totalWaves: 2, cappedPct: 50 });
  });
});
