import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { TIERS } from "../../src/kit/feedback/tiers";
import type { ScreenPoint } from "../../src/app/contracts";
import type { Overlay, Renderer3D } from "../../src/view/renderer";
import { IC_NUMBERS, RANDOM_SIZE, STYLE, createDamageNumbers, createHitFx, createInkSmoke, randomTable } from "../../src/view/hitfx";

interface FakeRenderer extends Renderer3D {
  overlays: Overlay[];
}

/** The renderer parts hitfx touches (no WebGL in node): layers, a projector, overlays. */
function fakeRenderer(): FakeRenderer {
  const overlays: Overlay[] = [];
  const project = (x: number, y: number, z: number, out: ScreenPoint): ScreenPoint => {
    out.x = 800 + x * 20;
    out.y = 450 - y * 20 + z * 5;
    out.visible = Math.abs(x) < 30;
    return out;
  };
  return {
    layers: { ground: new THREE.Group(), actors: new THREE.Group(), fx: new THREE.Group() },
    project,
    overlays,
    addOverlay: (overlay: Overlay) => {
      overlays.push(overlay);
      return () => overlays.splice(overlays.indexOf(overlay), 1);
    },
  } as unknown as FakeRenderer;
}

describe("hit sparks (canon §20.3: instanced additive quads, one draw call)", () => {
  it("spawns the tier's sparks and one flash; they die within half a second", () => {
    const renderer = fakeRenderer();
    const fx = createHitFx(renderer, { capacity: 200 });
    fx.spark(0, 1, -5, 2);
    fx.update(1 / 60);
    expect(fx.live).toBe(TIERS[2]!.sparks + 1);
    expect(fx.drawCalls()).toBe(1);
    for (let k = 0; k < 40; k += 1) fx.update(1 / 60);
    expect(fx.live).toBe(0);
    expect(fx.drawCalls()).toBe(0);
    fx.dispose();
    expect(renderer.layers.fx.children.length).toBe(0);
  });

  it("L1 spawns half the sparks; a full pool reuses its oldest slots", () => {
    const fx = createHitFx(fakeRenderer(), { capacity: 200, share: 0.5 });
    fx.spark(0, 1, -5, 3);
    fx.update(1 / 60);
    expect(fx.live).toBe(Math.round(TIERS[3]!.sparks * 0.5) + 1);
    const small = createHitFx(fakeRenderer(), { capacity: 16 });
    for (let k = 0; k < 10; k += 1) small.spark(k, 1, -5, 5);
    small.update(1 / 60);
    expect(small.live).toBeLessThanOrEqual(16);
    fx.dispose();
    small.dispose();
  });
});

describe("one damage overlay", () => {
  it("merges from the last beat, never across targets or casts", () => {
    const renderer = fakeRenderer(), numbers = createDamageNumbers(renderer, 64);
    expect(IC_NUMBERS.numbers.mergeS).toBe(.35);
    expect(renderer.overlays.length).toBe(1);
    for (let i=0;i<20;i++) {
      numbers.show(1,10,1,1,1,0);
      numbers.update(.3);
    }
    expect(numbers.rows[0]).toMatchObject({count:20,value:200});
    numbers.show(2,1,1,1,1,0);
    numbers.show(1,2,1,1,1,2,STYLE.normal,2);
    numbers.update(.06);
    numbers.show(1,3,1,1,1,0);
    // The first small number has gone (0.35 s); the late blow starts a new one instead of joining it.
    expect(numbers.live).toBe(3);
    expect(numbers.rows.filter(r=>r.live&&r.target===1).map(r=>r.value).sort()).toEqual([2,3]);
    expect(numbers.drawCalls()).toBe(1);
    numbers.dispose();
    expect(renderer.overlays).toHaveLength(0);
  });
  it("keeps T0 and evicts the smallest then oldest, preserving major targets", () => {
    const n=createDamageNumbers(fakeRenderer(),5);
    for(let i=0;i<5;i++) n.show(i,i===4?500:i<2?1:10,0,1,0,0,0,0,0,0,i===0?3:i===1?2:0);
    n.show(8,2,0,1,0,0);
    n.show(9,11,0,1,0,0);
    expect(n.rows.slice(0,5).map(r=>r.target)).toEqual([0,1,9,3,4]);
    n.show(30,11,99,1,0,2);
    n.layout(1600,900);
    expect(n.rows.find(r=>r.target===30)?.visible).toBe(false);
    n.update(1);
    expect(n.live).toBe(0);
    n.dispose();
  });
});

describe("ink smoke (canon §10.9: ink, never blood)", () => {
  it("a death puffs 5 soft blots that swell, rise and fade within 1.5 s", () => {
    const renderer = fakeRenderer();
    const smoke = createInkSmoke(renderer, 40, 3);
    smoke.puff(2, 0, -6, 1.2);
    smoke.update(1 / 60);
    expect(smoke.live).toBe(5);
    expect(smoke.drawCalls()).toBe(1);
    for (let k = 0; k < 90; k += 1) smoke.update(1 / 60);
    expect(smoke.live).toBe(0);
    expect(smoke.drawCalls()).toBe(0);
    // A full pool reuses its oldest blots.
    for (let k = 0; k < 20; k += 1) smoke.puff(k, 0, -6, 1);
    smoke.update(1 / 60);
    expect(smoke.live).toBeLessThanOrEqual(40);
    smoke.dispose();
  });
});

describe("view randomness", () => {
  it("a table of xorshift draws in [0, 1), the same for the same seed", () => {
    const a = randomTable(42);
    expect(a.length).toBe(RANDOM_SIZE);
    expect(Array.from(a)).toEqual(Array.from(randomTable(42)));
    expect(Array.from(a)).not.toEqual(Array.from(randomTable(43)));
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...a)).toBeLessThan(1);
    const mean = a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean).toBeCloseTo(0.5, 1);
  });
});
