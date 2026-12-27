import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { CameraPunch } from "../../src/view/camera-punch";
import { HalfFire } from "../../src/view/skills/forge/meteor/meteor-fall-half";
import { SoftFire as Earth } from "../../src/view/skills/forge/earth/earth-soft";
import { SoftFire as Sea } from "../../src/view/skills/forge/sea/fire-sea-soft";

it.each(["meteor", "earth", "sea"])("releases %s even when an outer render hook leaves later", kind => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const initial = scene.onBeforeRender, after = scene.onAfterRender;
  for (let run = 0; run < 3; run++) {
    const layer = kind === "meteor" ? new HalfFire(scene, camera, [1, 2])
      : kind === "earth" ? new Earth(scene, camera, 1) : new Sea(scene, camera, 1);
    layer.hook(scene);
    const punch = new CameraPunch();
    punch.attach(scene, camera);
    punch.hit(.04, .3); punch.update(.04);
    const baseline = camera.projectionMatrix.elements[5]!;
    layer.dispose();
    (scene.onBeforeRender as () => void)();
    expect(camera.projectionMatrix.elements[5]).toBeGreaterThan(baseline);
    (scene.onAfterRender as () => void)();
    punch.dispose();
    expect(scene.onBeforeRender).toBe(initial);
    expect(scene.onAfterRender).toBe(after);
  }
});

it("does not revive the first of two Meteor Fall views when leaving prep", () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const original = vi.fn();
  scene.onBeforeRender = original;
  const one = new HalfFire(scene, camera, [1, 2]), two = new HalfFire(scene, camera, [1, 2]);
  one.hook(scene); two.hook(scene);
  one.dispose(); two.dispose();
  expect(scene.onBeforeRender).toBe(original);
});
