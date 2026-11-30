import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { LocalState, SimEvent, World } from "../../src/content/types";
import { NumberField, STYLE } from "../../src/kit/feedback/numbers";
import { DEATH_REDUCED_S, DEATH_S } from "../../src/view/actors";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { DamageNumbers } from "../../src/view/hitfx";
import type { Renderer3D } from "../../src/view/renderer";

const death: SimEvent = { type: "death", tick: 1, beast: { slot: 3, serial: 42 }, species: "phong-lang",
  by: "slot2", x: 0, z: -10, cluster: -1, clusterDone: false, tier: 1 };
const world = { tick: 1, beasts: { list: [] }, skills: { zones: [] } } as unknown as World;
const info = (now: number, dt: number): FrameInfo => ({ now: now * 1000, dt, worldDt: 0, alpha: 1, local: {} as LocalState });

function fixture(field: NumberField | null, reduced = false) {
  const renderer = { quality: "high", layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
  const silent = { spark() {}, puff() {}, volley: () => 0, update() {}, dispose() {} };
  const deps = { hitFx: () => silent, inkSmoke: () => silent, swords: () => silent,
    damageNumbers: () => {
      if (field === null) throw new Error("TODO(lane-1): damage numbers");
      return { field, show() {}, update(dt: number) { field.update(dt); }, dispose() {} } as unknown as DamageNumbers;
    } } as unknown as FxDeps;
  return createFx(renderer, { deps, reduced: () => reduced, shake: false });
}

function alpha(field: NumberField, slot: number): number {
  return field.alive[slot] === 0 ? 0 : Math.max(0, Math.min(1, (1 - field.age[slot]! / field.life[slot]!) * 3.5));
}

describe("damage numbers follow their beast's death", () => {
  for (const reduced of [false, true]) for (const fps of [60, 144]) {
    it(`keeps alpha continuous, monotone and within 0.2/frame at ${fps} Hz, reduced=${reduced}`, () => {
      const duration = reduced ? DEATH_REDUCED_S : DEATH_S;
      // All kit lifetimes, plus a long rolled-up number; young, plateau-edge and already fading ages.
      for (const life of [0.45, 0.6, 0.8, 0.9, 1.1, 8]) for (const ratio of [0, 0.3, 0.72, 0.94]) {
        const field = new NumberField();
        const a = field.spawn(42, 100, 100, 37, STYLE.normal, 3, 1, life, 0, -1, 0);
        const b = field.spawn(42, 500, 100, 9, STYLE.crit, 3, 1, life, 0, -1, 0);
        const other = field.spawn(99, 900, 100, 21, STYLE.normal, 3, 1, 8, 0, -1, 0);
        field.age[a] = life * ratio;
        field.age[b] = life * 0.94;
        field.age[other] = 0.1;
        const otherAge = field.age[other]!, otherLife = field.life[other]!;
        const before = [alpha(field, a), alpha(field, b)];
        const fx = fixture(field, reduced);
        fx.onEvents([death], world);
        const last = [alpha(field, a), alpha(field, b)];
        for (let k = 0; k < 2; k += 1) {
          const slot = k === 0 ? a : b;
          expect(last[k]!).toBeLessThanOrEqual(before[k]!);
          expect(before[k]! - last[k]!).toBeLessThan(1e-6);
          expect(field.life[slot]!).toBeLessThanOrEqual(Math.fround(life));
          expect(field.life[slot]! - field.age[slot]!).toBeLessThan(duration);
        }
        expect(field.life[other]).toBe(otherLife); expect(field.age[other]).toBe(otherAge);
        // A repeated death must neither reset nor brighten an existing fade.
        fx.onEvents([death], world);
        for (let k = 0; k < 2; k += 1) expect(alpha(field, k === 0 ? a : b)).toBeLessThanOrEqual(last[k]!);
        const expectedOther = new Float32Array([otherAge]);
        for (let frame = 1; frame / fps < duration; frame += 1) {
          fx.frame(world, info(frame / fps, 1 / fps));
          expectedOther[0] = expectedOther[0]! + 1 / fps;
          expect(field.age[other]).toBe(expectedOther[0]); expect(field.life[other]).toBe(otherLife);
          for (let k = 0; k < 2; k += 1) {
            const next = alpha(field, k === 0 ? a : b);
            expect(next).toBeLessThanOrEqual(last[k]!);
            expect(last[k]! - next).toBeLessThanOrEqual(0.2);
            last[k] = next;
          }
        }
        expect(last).toEqual([0, 0]);
        fx.dispose();
      }
    });
  }

  it("handles the NULL_NUMBERS stand-in with no field", () => {
    const fx = fixture(null);
    expect(fx.missing).toContain("createDamageNumbers");
    expect(() => fx.onEvents([death], world)).not.toThrow();
    fx.dispose();
  });
});
