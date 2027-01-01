import * as THREE from "three";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { OPEN_CLOUD_BACKGROUND } from "../../src/view/cliff-altar";
import { OPEN_ENCLOSURE_ENABLED } from "../../src/view/open-ground";
import { createGround } from "../../src/view/ground";
import { createStageView } from "../../src/view/stage";
import { type Renderer3D } from "../../src/view/renderer";
import type { FrameInfo } from "../../src/app/contracts";
import { makeWorld } from "../sim/combat-fixture";

const stage = { ...THANH_THACH_AI, arena: "open" as const };
describe("647 disabled cliff altar", () => {
  it("647 keeps the old enclosure implementation behind a disabled flag", () => {
    const ground = createGround(stage);
    for (const name of ["open-cliff-altar", "open-organic-rim-a", "open-organic-corner-0", "open-edge-props-pineA", "open-cloud-sea", "ground-border"]) {
      expect(ground.getObjectByName(name)).toBeUndefined();
    }
    expect(ground.getObjectByName("open-scatter")).toBeDefined();
    expect(OPEN_ENCLOSURE_ENABLED).toBe(false);
    expect(readFileSync("src/view/open-ground.ts", "utf8")).toContain("if (OPEN_ENCLOSURE_ENABLED) group.add(createCliffAltar(seed,");
  });

  it("limits atmosphere to the open scene, including first-frame resolution, and restores it on disposal", () => {
    for (const arena of [undefined, "fan", "open"] as const) {
      const scene = new THREE.Scene(), original = new THREE.Color("#121234"), fog = new THREE.Fog("#121234", 60, 200);
      scene.background = original; scene.fog = fog;
      const renderer = { scene, layers: { ground: new THREE.Group() } } as unknown as Renderer3D;
      const view = createStageView(renderer, { ...THANH_THACH_AI, arena });
      if (arena === "open") {
        expect((scene.background as THREE.Color).getHexString()).toBe(new THREE.Color(OPEN_CLOUD_BACKGROUND).getHexString());
        expect(scene.fog).not.toBe(fog);
      } else { expect(scene.background).toBe(original); expect(scene.fog).toBe(fog); }
      view.dispose(); expect(scene.background).toBe(original); expect(scene.fog).toBe(fog);
    }
    const scene = new THREE.Scene();
    const view = createStageView({ scene, layers: { ground: new THREE.Group() } } as unknown as Renderer3D, THANH_THACH_AI);
    view.frame({ ...makeWorld({ mode: "survival", phase: "prep" }).world, arena: "open" }, { dt: 1 / 60 } as FrameInfo);
    expect(scene.background).toEqual(new THREE.Color(OPEN_CLOUD_BACKGROUND));
    view.dispose(); expect(scene.background).toBeNull(); expect(scene.fog).toBeNull();
  });
});
