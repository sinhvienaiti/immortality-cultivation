import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { SimEvent, World } from "../../src/content/types";
import type { ScreenPoint } from "../../src/app/contracts";
import { DamageNumbers, Kind } from "../../src/view/damage-numbers";
import { createFx, type FxDeps } from "../../src/view/fx";
import type { Renderer3D } from "../../src/view/renderer";

const death: SimEvent = {
  type: "death",
  tick: 1,
  beast: { slot: 3, serial: 42 },
  species: "phong-lang",
  by: "slot2",
  x: 0,
  z: -10,
  cluster: -1,
  clusterDone: false,
  tier: 1,
};
const world = { tick: 1, beasts: { list: [] }, skills: { zones: [] } } as unknown as World;
function fixture() {
  const renderer = { quality: "high", layers: { fx: new THREE.Group() } } as unknown as Renderer3D;
  const silent = { spark() {}, puff() {}, volley: () => 0, update() {}, dispose() {} };
  const deps = {
    hitFx: () => silent,
    inkSmoke: () => silent,
    swords: () => silent,
    damageNumbers: () => {
      throw new Error("TODO(lane-1): damage numbers");
    },
  } as unknown as FxDeps;
  return createFx(renderer, { deps, shake: false });
}

describe("a finished crowd", () => {
  for (const reduced of [false, true])
    for (const fps of [60, 144]) {
      it("holds a finished crowd's number before cutting it at " + fps + "Hz, reduced=" + reduced, () => {
        const n = new DamageNumbers({ addOverlay: () => () => {}, project: (_x: number, _y: number, _z: number, out: ScreenPoint) => Object.assign(out, { x: 800, y: 400, visible: true }) } as unknown as Renderer3D);
        n.configure("full", reduced);
        for (let i = 0; i < 4; i++) n.show(i, 300, i * 0.5, 1, 0, 2, 0, 1, Kind.Skill, undefined, 0, true);
        const p = n.packs[0]!;
        expect(p).toMatchObject({ n: 4, dead: 4, killed: true, value: 1200 });
        let gone = 0;
        for (let i = 0; i < fps * 2 && p.live; i++) {
          n.update(1 / fps);
          n.layout(1600, 900);
          const t = i / fps;
          if (t < 0.39) expect([p.split, p.fall]).toEqual([0, -1]);
          if (p.fall >= 0) expect(p.split > 0).toBe(!reduced);
          if (reduced) expect([p.pop, p.heat, p.ghost, p.sheen, p.front]).toEqual([1, 0, 0, 99, 99]);
          gone = t;
        }
        expect(p.live).toBe(false);
        expect(gone).toBeLessThan(1.6);
      });
    }

  it("handles the NULL_NUMBERS stand-in with no field", () => {
    const fx = fixture();
    expect(fx.missing).toContain("createDamageNumbers");
    expect(() => fx.onEvents([death], world)).not.toThrow();
    fx.dispose();
  });
});
