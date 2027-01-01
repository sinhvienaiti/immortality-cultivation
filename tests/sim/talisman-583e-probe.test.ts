import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runSurvival } from "../../scripts/balance/survival-bot";
import { densestPack, attachFunnel, recordHit, finishFunnel } from "../../scripts/balance/583e-observe";
import { setup } from "./realm-fixture";
import { addBeast } from "./combat-fixture";
import { mToU } from "../../src/sim/fixed";

describe("583e script-only NĐ6 funnel", () => {
  it("keeps the timing worker's four E profiles and quick cap consistent under ordinary-only diagnostic scaling", () => {
    const job = { options: { seed: 1, preset: "balanced", bot: "standard", policy: "stand", skillMode: "talisman" }, timing: true, overrides: { trialTimeScale: 0.5 } };
    const child = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("../../scripts/balance/583b-worker.ts", import.meta.url)), JSON.stringify(job)], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    expect(child.status, child.stderr).toBe(0);
    const result = JSON.parse(child.stdout);
    expect(result.timing).toHaveLength(4800);
    expect(new Set(result.timing.map((t: { e: number }) => t.e))).toEqual(new Set([15, 25, 35, 60]));
    const mismatches = [];
    for (const [index, t] of result.timing.entries()) {
      const base = Math.min(t.quick ? 12000 : 28000, Math.floor(t.expectedMs * 1600 / 1000));
      const expected = t.quick ? base : Math.floor(base * 0.5);
      if (!Object.is(t.limitMs, expected)) mismatches.push({ index, expected, actual: t.limitMs });
    }
    expect(mismatches).toEqual([]);
  });
  it("finds the count-based 6m pack, breaks ties by serial and returns its centroid", () => {
    const w = setup();
    for (const x of [2, 3, 4, 20, 21]) addBeast(w, "thach-thu", { x, z: 0 });
    const pack = densestPack(w, { x: 0, z: 0 }, mToU(30))!;
    expect(pack.count).toBe(3);
    expect(pack.anchor).toEqual({ x: mToU(2), z: 0 });
    expect(pack.center).toEqual({ x: mToU(3), z: 0 });
    expect(densestPack(w, { x: 0, z: 0 }, mToU(1))).toBeNull();
  });
  it("counts positive strike IDs once, contacts separately, and excludes card tails", () => {
    const w = setup(); attachFunnel(w);
    const a = addBeast(w, "thach-thu", { x: 0, z: 0 }); a.hp = 2;
    const b = addBeast(w, "thach-thu", { x: 1, z: 0 }); b.hp = 1;
    w.talismans!.kills[b.serial] = { talisman: true, crowd: 6 };
    const by = { seat: 0, source: "slot2" as const, grade: null, talisman: true, strikeId: "skill:3" };
    recordHit(w, a, 1, by); recordHit(w, b, 1, by);
    recordHit(w, b, 0, { ...by, strikeId: "skill:4" });
    recordHit(w, a, 1, { ...by, talisman: false, strikeId: undefined });
    expect(finishFunnel(w).strikes).toEqual([{ strikeId: "skill:3", talisman: "cloudpiercer", seat: 0, firstTick: 0, contacts: 2, damage: 2, kills: 1, crowdKills: 1 }]);
  });
  it.each(["talisman", "slots"] as const)("keeps a full %s seed byte-identical with loader hooks", skillMode => {
    const options = { seed: 10, preset: "balanced", bot: "standard", policy: "stand", skillMode } as const;
    const plain = runSurvival(options);
    const child = spawnSync(process.execPath, ["--import", "tsx", fileURLToPath(new URL("../../scripts/balance/583e-worker.ts", import.meta.url)), JSON.stringify(options)], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    expect(child.status, child.stderr).toBe(0);
    const measured = JSON.parse(child.stdout);
    expect(measured.run).toEqual(plain);
    if (skillMode === "talisman") {
      expect(measured.funnel.casts.length).toBeGreaterThan(0);
      expect(measured.funnel.strikes).toEqual([]); // 599 emits slot changes, never talisman attacks.
      expect(measured.funnel.trialOpens.some((t: { quick: boolean }) => t.quick)).toBe(true);
      expect(measured.funnel.trialOpens.length).toBe(plain.grades!.length);
      expect(measured.funnel.strikes.reduce((n: number, s: { crowdKills: number }) => n + s.crowdKills, 0)).toBe(plain.talismanCrowdKills);
    } else expect(measured.funnel).toBeNull();
  });
});
