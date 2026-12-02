import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import type { SurvivalOptions, SurvivalRun } from "../../scripts/balance/survival-bot";
import type { BossMetrics } from "../../scripts/balance/xa45-observe";

const options: SurvivalOptions = { seed: 1, preset: "balanced", bot: "standard", policy: "stand", arena: "open", slot4: "frost-lance" };
const observed = (boss: "tuong-lieu" | "taotie" | null) => JSON.parse(execFileSync(process.execPath,
  ["--import", "tsx", "scripts/balance/xa45-worker.ts", JSON.stringify({ boss, options })], { encoding: "utf8" })) as { run: SurvivalRun; boss: BossMetrics };

describe("xa45 balance measurement", () => {
  it("keeps every production checkpoint and result unchanged with the observer attached", () => {
    const original = JSON.parse(execFileSync(process.execPath,
      ["--import", "tsx", "scripts/balance/survival-bot.ts", JSON.stringify(options)], { encoding: "utf8" })) as SurvivalRun;
    const probe = observed(null);
    expect(probe.run).toEqual(original);
    expect(probe.boss.spawnedAt).not.toBeNull();
    expect(probe.boss.frostDamage).toBe(original.damage.typedBySlot[4]);
    expect(probe.boss.hpDamage + probe.boss.shieldDamage).toBe(probe.boss.dealt);
  }, 30_000);

  it("changes only the final boss fixture and accounts for actual incoming HP and shield loss", () => {
    const xiangliu = observed("tuong-lieu");
    const taotie = observed("taotie");
    const spawn = taotie.boss.spawnedAt!;
    expect(spawn).toBe(xiangliu.boss.spawnedAt);
    expect(taotie.run.checkpoints.filter(p => p.tick < spawn)).toEqual(xiangliu.run.checkpoints.filter(p => p.tick < spawn));
    expect(taotie.boss.hpDamage).toBeGreaterThan(0);
    expect(Object.keys(taotie.boss.byAttack).every(id => id.startsWith("taotie-"))).toBe(true);
    expect(Object.values(taotie.boss.byAttack).reduce((n, hit) => n + hit.hp + hit.shield, 0)).toBe(taotie.boss.dealt);
    expect(taotie.boss.frostDamage).toBe(taotie.run.damage.typedBySlot[4]);
  }, 30_000);
});
