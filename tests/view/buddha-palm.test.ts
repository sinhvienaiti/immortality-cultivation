import * as T from "three";
import { expect, it } from "vitest";
import { ForgeView } from "../../src/view/skills/forge/view";
import { BUDDHA_LOOK } from "../../src/view/skills/forge/buddha-look";
import type { FrameInfo } from "../../src/app/contracts";
import { makeWorld } from "../sim/combat-fixture";
import { field, installFiles } from "./lifecycle/field";

it("returns the court, camera, overlay and private GPU handles on interruption, recast and a second match", async () => {
  const restore = installFiles();
  try {
    for (let round = 0; round < 2; ++round) {
      const f = field(), { world } = makeWorld({ mode: "survival" });
      const floor = new T.Group(); floor.name = "ground"; floor.layers.enable(4);
      f.host.scene.add(floor);
      const mask = floor.layers.mask, lens = f.host.camera.fov;
      const fx = new ForgeView(f.host, "nhu-lai", BUDDHA_LOOK);
      try {
        await fx.ready;
        for (const stop of [50, 450, 846]) {
          fx.begin(world, stop, 0, 0, 0, 0, 0, -1, 1);
          expect(floor.layers.mask).toBe(0);
          for (let i = 0; i < stop; i += 35) {
            world.tick = Math.min(i + 35, stop);
            fx.frame(world, { alpha: 0 } as FrameInfo);
            fx.frameCamera(f.host.camera); f.draw();
          }
          if (stop === 846) expect(fx.live).toBe(false);
          fx.clear(false);
          expect(floor.layers.mask).toBe(mask);
          expect(f.host.camera.fov).toBe(lens);
        }
      } finally {
        fx.dispose(); fx.dispose(); floor.removeFromParent(); f.dispose();
      }
      expect(Object.values(f.counts()).every(n => n === 0), JSON.stringify(f.counts())).toBe(true);
    }
  } finally { restore(); }
});
