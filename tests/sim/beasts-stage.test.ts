import { FIELD_RT, STEPS, stageWorld, GATE_A, GATE_B } from "./beasts-stage-fixture";
import { describe, expect, it } from "vitest";

import { FIELD } from "../../src/content/rules";
import type { BeastState, PointU, SpeciesId, World } from "../../src/content/types";
import { U, addBeast, calls, run } from "./beasts-fixture";

const meters = (b: { x: number; z: number }, p: PointU = { x: 0, z: 0 }) => Math.hypot(b.x - p.x, b.z - p.z) / 60_000;

/** Lane 2's FIELD.clearanceMm (room kept round obstacles; 0.4 m when this file was written). */
const CLEARANCE_MM = (FIELD as { readonly clearanceMm?: number }).clearanceMm ?? 400;

/** No beast ever stands inside a Trận Trụ (radius + the field's clearance, less one cell of slack for the pulled path). */
function outsidePillars(world: World, beast: BeastState): boolean {
  return world.formation.pillars.every((p) => meters(beast, p.at) >= p.radiusU / 60_000 + CLEARANCE_MM / 1000 - FIELD.cellMm / 1000);
}

describe.skipIf(FIELD_RT === null)("beasts on the real Thanh Thạch Ải field (Lane 2's flow field)", () => {
  it("each family from its gate reaches its attack: bite, 11 m throw (~17 s), dive, ram then the node; never inside a pillar", () => {
    const { world, of } = stageWorld();
    const add = (species: SpeciesId, at: PointU, gate: "A" | "B" | "sky" = "A") => addBeast(world, species, { x: at.x, z: at.z, gate });
    const lang = add("phong-lang", GATE_A);
    // Serials 2 and 3: the even one aims at the heart, the odd one at the Tâm nhãn.
    const vienB = add("nham-vien", GATE_B, "B");
    const vienA = add("nham-vien", GATE_A);
    const nha = add("hoa-nha", { x: U(-24), z: U(-44) }, "sky");
    const tru = add("thiet-giap-tru", GATE_B, "B");
    const vienes = [vienB, vienA];
    const firstThrow: Record<number, number> = {};
    const overlaps: string[] = [];
    for (let t = 0; t < 60 * 40; t += 1) {
      run(world, 1, STEPS);
      for (const beast of [lang, vienB, vienA, tru]) {
        if (!outsidePillars(world, beast)) overlaps.push(beast.species + " at " + meters(beast) + ", tick " + t);
      }
      for (const vien of vienes) if (firstThrow[vien.serial] === undefined && vien.telegraph >= 0) firstThrow[vien.serial] = world.tick;
    }
    expect(overlaps).toEqual([]);
    expect(lang.mode).toBe("bite");
    expect(meters(lang)).toBeLessThanOrEqual(2.02);
    expect(vienes.map((v) => v.target!.kind).sort()).toEqual(["heart", "node"]);
    for (const vien of vienes) {
      const target = vien.target!.kind === "node" ? world.formation.nodes[0]!.at : { x: 0, z: 0 };
      expect(meters(vien, target)).toBeLessThanOrEqual(11);
      expect(meters(vien, target)).toBeGreaterThan(10.9);
    }
    // The heart thrower walks ~32.5 m from the new gate at 1.9 m/s (~17.1 s).
    const heartVien = vienes.find((v) => v.target!.kind === "heart")!;
    expect(firstThrow[heartVien.serial]! / 60).toBeGreaterThan(16);
    expect(firstThrow[heartVien.serial]! / 60).toBeLessThan(18);
    expect(of("telegraph").some((e) => e.def === "hoa-nha-dive-heart" || e.def === "hoa-nha-dive-node")).toBe(true);
    expect(nha.cell).toBe(-1);
    expect(of("telegraph").some((e) => e.def === "thiet-giap-tru-ram")).toBe(true);
    expect(tru.target).toEqual({ kind: "node", node: "tam-nhan" });
    expect(tru.mode).toBe("capture");
    expect([tru.x, tru.z]).toEqual([world.formation.nodes[0]!.at.x, world.formation.nodes[0]!.at.z]);
  });

  it("the Vương walks in from gate A, cones the Tâm nhãn in P1, then charges from 12 m inside the field in P2", () => {
    const { world, of } = stageWorld({ phase: "boss", wave: 0 });
    const vuong = addBeast(world, "thiet-boi-lang-vuong", { x: GATE_A.x, z: GATE_A.z, gate: "A", wave: 0 });
    run(world, 60 * 40, STEPS);
    expect(world.boss.phase).toBe(1);
    expect(of("telegraph").some((e) => e.def === "vuong-vo-xe" && e.stage === "strike")).toBe(true);
    expect(outsidePillars(world, vuong)).toBe(true);
    vuong.hp = Math.round(vuong.hpMax * 0.59);
    let charge = -1;
    for (let t = 0; t < 60 * 30 && charge < 0; t += 1) {
      run(world, 1, STEPS);
      if (vuong.telegraph >= 0 && vuong.mode === "ram") charge = vuong.telegraph;
    }
    expect(world.boss.phase).toBe(2);
    expect(charge).toBeGreaterThan(0);
    const start = of("telegraph").find((e) => e.id === charge && e.stage === "start")!;
    expect(Math.hypot(start.x, start.z)).toBeGreaterThan(11.9);
    expect(Math.hypot(start.x, start.z)).toBeLessThan(12.1);
    expect(start.z).toBeGreaterThanOrEqual(-18);
    expect(Math.hypot(start.toX, start.toZ)).toBeCloseTo(2, 2);
    // It lands: on a Trận Trụ (answer (b)) or at the heart edge (−8 %).
    run(world, start.strikeTick - world.tick + 1, STEPS);
    expect(calls.pillarHits.length + calls.formation.filter((c) => c.source === "thiet-boi-xung").length).toBe(1);
  });
});
