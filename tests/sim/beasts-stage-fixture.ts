import { vi } from "vitest";

/**
 * Lane 5's beasts on the real Thanh Thạch Ải with Lane 2's real flow field
 * (fixed, field, events, pace are not mocked); only the lanes still being
 * built are faked (formation, wards: Lane 4; words: Lane 3; the beast store).
 * Skipped while Lane 2's field or stage is still a step-0 stub.
 */
vi.mock("../../src/sim/world", () => import("./beasts-fixture").then((f) => f.fakeWorld));
vi.mock("../../src/sim/spawn", () => import("./beasts-fixture").then((f) => f.fakeSpawn));
vi.mock("../../src/sim/formation", () => import("./beasts-fixture").then((f) => f.fakeFormation));
vi.mock("../../src/sim/wards", () => import("./beasts-fixture").then((f) => f.fakeWards));
vi.mock("../../src/sim/words", () => import("./beasts-fixture").then((f) => f.fakeWords));

import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import type { FieldRuntime, PointU, StageDef, World } from "../../src/content/types";
import { initBeast, stepBeasts } from "../../src/sim/beasts";
import { stepBoss } from "../../src/sim/boss";
import { createField } from "../../src/sim/field";
import { stepPosture } from "../../src/sim/posture";
import { stepBeastAttacks } from "../../src/sim/pressure";
import { U, hooks, makeWorld } from "./beasts-fixture";

hooks.initBeast = initBeast;

function realField(): FieldRuntime | null {
  try {
    return THANH_THACH_AI.field === undefined ? null : createField(THANH_THACH_AI);
  } catch {
    return null;
  }
}
const FIELD_RT = realField();
const STEPS = [stepBeasts, stepBeastAttacks, stepBoss, stepPosture];

/** A fixture world on the real stage: its field, its Tâm nhãn and Trận Trụ. */
function stageWorld(options: { phase?: World["phase"]; wave?: number } = {}) {
  const fixture = makeWorld({ ...options, node: null });
  const world = fixture.world as unknown as { stage: StageDef; field: FieldRuntime } & World;
  const stage = THANH_THACH_AI;
  world.stage = stage;
  world.field = createField(stage);
  for (const node of stage.field.nodes) {
    world.formation.nodes.push({ id: node.id, at: { x: U(node.at.xMm / 1000), z: U(node.at.zMm / 1000) }, on: true, capturedBy: null, captureFrom: -1, relightAt: -1, cleanse: -1 });
  }
  for (const pillar of stage.field.pillars) {
    world.formation.pillars.push({ id: pillar.id, at: { x: U(pillar.at.xMm / 1000), z: U(pillar.at.zMm / 1000) }, radiusU: U(pillar.radiusMm / 1000), rams: 0, cracked: false });
  }
  return { ...fixture, world };
}

/** Gate A's spawn point, half a cell inside the field (Lane 2's gatePoint). */
const GATE_A: PointU = { x: U(-2), z: U(-43.5) };
const GATE_B: PointU = { x: U(2), z: U(-43.5) };

export { FIELD_RT, STEPS, stageWorld, GATE_A, GATE_B };
