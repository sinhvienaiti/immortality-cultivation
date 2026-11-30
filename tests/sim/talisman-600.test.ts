/** Ticket 600: real answer grading, event snapshots, and paired inference. */
import { describe, expect, it } from "vitest";
import { BotTrial, TalismanMeter } from "../../scripts/balance/survival-trial";
import { fourSlotGates, pairedWinInterval, trialControlMatrix } from "../../scripts/balance/survival-four-slot";
import { evaluateTalismans, key, talismanMatrix } from "../../scripts/balance/survival-gates";
import type { SurvivalRun } from "../../scripts/balance/survival-bot";
import type { TrialSheet } from "../../src/app/trial-build";
import { emit } from "../../src/sim/events";
import { setup } from "./realm-fixture";
import { TALISMAN_RULES, SURVIVAL, SLOTS } from "../../src/content/rules";
import { onCastSettled, slotEntry } from "../../src/sim/words";
import { resolveCast } from "../../src/sim/skills";
import { spawnBeast } from "../../src/sim/spawn";
import { unlockSlot, upgradeSlot, slotUpgradeFactors } from "../../src/sim/talismans";
import { kiemSkill } from "../../src/content/data/school-kiem";
import { msToTicks, mulDiv } from "../../src/sim/fixed";

describe("600 forced answers use real keys and scorer", () => {
  it.each(["scripture", "question", "mend", "truth"] as const)("models both grades for %s, with exactly the allowed slips", kind => {
    const sheet: TrialSheet = { kind, items: kind === "scripture" ? [{ prompt: "", answer: "water earth wind cloud fire" }]
      : [{ prompt: "", answer: "water", ...(kind === "question" ? { choices: ["water", "earth"] } : {}) }, { prompt: "", answer: "fire" }], expectedMs: 10000, limitMs: 16000, allowedSlips: 1 };
    for (const mode of ["always-novice", "always-heaven"] as const) {
      const a = new BotTrial(1, "standard", 0, mode).answer(sheet, []);
      expect(a.score.slips).toBe(mode === "always-novice" ? sheet.allowedSlips : 0);
      expect(a.achievedGrade).toBe(a.desiredGrade);
      expect(a.elapsedMs).toBeLessThanOrEqual(sheet.limitMs);
      expect(a.keys.every(k => k.atMs! <= a.elapsedMs)).toBe(true);
      expect(a.score.speedBps).toBe(mode === "always-novice" ? 6250 : 12000);
    }
  });
  it("keeps Heaven at or above 1.2x even when expected time is fractional after division", () => {
    for (let expectedMs = 5000; expectedMs < 5200; expectedMs++) {
      const a = new BotTrial(1, "standard", 0, "always-heaven").answer({ kind: "truth", items: [{ prompt: "", answer: "water" }], expectedMs, limitMs: 10000, allowedSlips: 0 }, []);
      expect(a.score.speedBps).toBeGreaterThanOrEqual(12000);
    }
  });
  it("reports an impossible heaven grade instead of forging a score", () => {
    const a = new BotTrial(1, "standard", 0, "always-heaven").answer({ kind: "truth", items: [{ prompt: "", answer: "water" }], expectedMs: 2000, limitMs: 1000, allowedSlips: 0 }, []);
    expect(a.desiredGrade).toBe("heaven-sent"); expect(a.achievedGrade).toBe("backlash"); expect(a.score.timedOut).toBe(true);
  });
});

it("600 snapshots unlock tick/wave at the event, without changing hashes/state", () => {
  const w = setup(), meter = new TalismanMeter(w); w.tick = 123; w.waves.index = 3;
  emit(w, { type: "slot-unlocked", seat: 0, slot: 3, uid: 42 });
  w.tick = 456; w.waves.index = 4;
  expect(meter.slotUnlocks).toEqual([{ seat: 0, slot: 3, tick: 123, wave: 3 }]);
  expect(w.talismans!.slotState[0]![3]!.unlocked).toBe(false);
});

it.each([2, 3, 4] as const)("600 cooldown knob affects only talisman slot %i, composed after upgrades", slot => {
  const original = TALISMAN_RULES.slotCooldownPm[slot];
  try {
    // Exercise a non-default knob without changing the shipped tuning table.
    (TALISMAN_RULES.slotCooldownPm as Record<number, number>)[slot] = 800;
    const w = setup(); unlockSlot(w, 0, slot); upgradeSlot(w, 0, slot, "mastery");
    const b = spawnBeast(w, "lang-dau-dan", "A", { wave: 1, x: 50000, z: 0 }); b.hp = b.hpMax = 100000;
    const def = kiemSkill(slot);
    expect(resolveCast(w, { seat: 0, slot, actionId: 1, wordId: "test", tick: 0, channel: "typing", quality: "good", origin: { x: 0, z: 0 }, aim: { x: 50000, z: 0 }, state: "held", heldUntil: -1, target: null, node: null })).toBe(true);
    const ms = slot === 3 ? SURVIVAL.ward.cooldownMs : def.cooldownMs;
    expect(w.skills.seats[0]!.cooldownUntil[slot]).toBe(msToTicks(mulDiv(mulDiv(ms, slotUpgradeFactors(w, 0, slot).cooldownPm, 1000), 800, 1000)));
  } finally { (TALISMAN_RULES.slotCooldownPm as Record<number, number>)[slot] = original; }
});

it("600 fallback word cooldown applies the knob once, while legacy cooldown ignores it", () => {
  const original = TALISMAN_RULES.slotCooldownPm[2];
  try {
    (TALISMAN_RULES.slotCooldownPm as Record<number, number>)[2] = 1200;
    for (const talisman of [true, false]) {
      const w = setup(); w.tick = 100;
      if (!talisman) delete (w as { talismans?: unknown }).talismans;
      onCastSettled(w, { seat: 0, slot: 2, heldUntil: -1 }, "resolved");
      expect(slotEntry(w, 0, 2)!.until).toBe(100 + msToTicks(mulDiv(SLOTS[2].cooldownMs, talisman ? 1200 : 1000, 1000)));
    }
  } finally { (TALISMAN_RULES.slotCooldownPm as Record<number, number>)[2] = original; }
});

describe("600 gates and paired seeds", () => {
  it("has 370 unique runs, including 50 per trial mode without collisions", () => {
    const tasks = [...talismanMatrix(), ...trialControlMatrix()];
    expect(new Set(tasks.map(key)).size).toBe(370);
    expect(trialControlMatrix().filter(r => !r.trialMode)).toHaveLength(50);
  });
  it("bootstrap preserves pairs when the same seed wins in both modes", () => {
    const rows = Array.from({ length: 50 }, (_, i) => ({ seed: i + 1, outcome: i < 30 ? "victory" : "defeat" }) as SurvivalRun);
    expect(pairedWinInterval(rows, [...rows].reverse())).toEqual({ pairs: 50, wins: [30, 30], gap: 0, ci90: [0, 0] });
    expect(pairedWinInterval(rows, rows.slice(1)).pairs).toBe(49);
  });
  it("requires the confidence bounds, not just the point gap, for NĐ10", () => {
    const standard = Array.from({ length: 50 }, (_, i) => ({ seed: i + 1, outcome: i < 30 ? "victory" : "defeat" }) as SurvivalRun);
    const novice = standard.map((r, i) => ({ ...r, trialMode: "always-novice" as const, outcome: i < 10 ? "victory" as const : "defeat" as const }));
    const heaven = standard.map(r => ({ ...r, trialMode: "always-heaven" as const }));
    const gates = fourSlotGates([], 20, [...standard, ...novice, ...heaven]).filter(g => g.id.startsWith("NĐ10"));
    expect(gates.map(g => g.pass)).toEqual([true, true]);
    const weakNovice = standard.map((r, i) => ({ ...r, trialMode: "always-novice" as const, outcome: i < 24 ? "victory" as const : "defeat" as const }));
    const gate = fourSlotGates([], 20, [...standard, ...weakNovice, ...heaven]).find(g => g.id === "NĐ10 · always-novice")!;
    expect(gate.value).toContain("Δ 12.00"); expect(gate.pass).toBe(false);
  });
  it("counts unopened slots after the boss, even in early defeats; never passes missing data", () => {
    const rows = Array.from({ length: 20 }, (_, seed) => ({ seed: seed + 1, outcome: "defeat", slotUnlocks: [], bossTick: null, slotGrades: [[0, 0, 1, 1, 1]], damage: { typed: 100, total: 110, auto: 10, typedBySlot: [0, 60, 20, 0, 20, 0] } }) as unknown as SurvivalRun);
    const lines = fourSlotGates(rows, 20, []);
    expect(lines.find(g => g.id === "NĐ7")).toMatchObject({ pass: false });
    expect(lines.find(g => g.id === "NĐ7")!.value).toContain("7.00");
    expect(lines.find(g => g.id === "NĐ8")!.pass).toBe(true);
    expect(lines.find(g => g.id === "NĐ9")!.pass).toBe(true);
    expect(evaluateTalismans([], 20, true).every(g => !g.pass)).toBe(true);
    expect(evaluateTalismans([], 20, true).some(g => g.id === "NĐ6" || g.id === "CB3")).toBe(false);
  });
});
