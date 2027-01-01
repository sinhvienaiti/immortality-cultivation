import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { Sheaths } from "../../src/view/skills/forge/storm/storm-forge";

afterEach(() => vi.unstubAllGlobals());

it("fills independent, consistently wound triangles once and writes only the selected sheath", () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0,  0, 0, .0625,  0, .25, 0,  0, 0, -.0625,
  ], 3));
  g.setAttribute("aBlade", new THREE.Float32BufferAttribute([0, 0, 0, 1], 1));
  // Opposite winding, shared edge and a collapsed triangle.
  g.setIndex([0, 1, 2, 0, 3, 2, 0, 0, 2]);
  const calls: unknown[][] = [];
  const ctx = {
    beginPath() { calls.push(["begin"]); },
    moveTo(x: number, y: number) { calls.push(["move", x, y]); },
    lineTo(x: number, y: number) { calls.push(["line", x, y]); },
    closePath() { calls.push(["close"]); },
    fill(rule: string) { calls.push(["fill", rule]); },
    getImageData(x: number, y: number, w: number, h: number) {
      expect([x, y, w, h]).toEqual([0, 0, 320, 840]);
      const data = new Uint8ClampedArray(w * h * 4).fill(127);
      for (const i of [20, 21]) for (const j of [20, 21]) data[(j * w + i) * 4] = 128;
      return { data };
    },
  };
  vi.stubGlobal("OffscreenCanvas", class { getContext() { return ctx; } });
  const sheaths = new Sheaths();
  sheaths.bake(g, 4, 2);
  const high = (.25 + .5 + .05) / 1.10 * 840;
  expect(calls).toEqual([
    ["begin"],
    ["move", 160, 420], ["line", (.125 / .42 + .5) * 320, 420], ["line", 160, high],
    ["move", 160, 420], ["line", 160, high], ["line", (-.0625 / .42 + .5) * 320, 420],
    ["move", 160, 420], ["line", 160, 420], ["line", 160, high],
    ["fill", "nonzero"],
  ]);
  const data = sheaths.texture.image.data as unknown as Uint16Array;
  const area = 160 * 420, center = 4 * area + 10 * 160 + 10;
  expect(data[center]).toBe(THREE.DataUtils.toHalfFloat(-.42 / 320));
  expect(data[center + 1]).toBe(THREE.DataUtils.toHalfFloat(1.5 * (.42 / 320)));
  expect(data.subarray(0, 4 * area).some(Boolean)).toBe(false);
  expect(data.subarray(5 * area).some(Boolean)).toBe(false);
});
