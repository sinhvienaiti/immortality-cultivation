import { cpuMs, reference } from "../perf";
import { renderer, beast, hit } from "./beast-reactions-fixture";
import * as THREE from "three";
import { expect, it } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { LocalState, World } from "../../src/content/types";
import { createActors } from "../../src/view/actors";

it("reports median actors.frame CPU for 100 beasts / 30 hits per frame, without timing assertions", () => {
  function bench(enabled: boolean) {
    const r = renderer(), texture = new THREE.Texture();
    const actors = createActors(r, { capacity: 100, hitReactions: enabled, moteTexture: texture });
    const list = Array.from({ length: 100 }, (_, i) => beast(i, { x: (i % 10 - 5) * 60_000, z: -(5 + Math.floor(i / 10)) * 60_000 }));
    const w = { tick: 1, beasts: { list } } as unknown as World;
    const info = { now: 0, dt: 1 / 60, worldDt: 1 / 60, alpha: 1, local: {} as LocalState } satisfies FrameInfo;
    const events = list.slice(0, 30).map(b => hit(b));
    const unit = reference();
    const timings = new Float64Array(200);
    actors.frame(w, info);
    const meshes = actors.crowd.group.children.filter(o => o instanceof THREE.InstancedMesh) as THREE.InstancedMesh[];
    const buffers = meshes.map(o => [o.instanceMatrix, o.geometry.getAttribute("aHit"), o.geometry.getAttribute("aState")]);
    const objectBefore = new THREE.Object3D(), geometryBefore = new THREE.BufferGeometry(), materialBefore = new THREE.Material();
    for (let i = 0; i < 220; i += 1) {
      info.now = (i + 1) * 1000 / 60;
      actors.onEvents(events, w);
      const start = cpuMs(); actors.frame(w, info); const elapsed = cpuMs() - start;
      if (i >= 20) timings[i - 20] = elapsed;
    }
    const objectAfter = new THREE.Object3D(), geometryAfter = new THREE.BufferGeometry(), materialAfter = new THREE.Material();
    expect(objectAfter.id - objectBefore.id).toBe(1); expect(geometryAfter.id - geometryBefore.id).toBe(1); expect(materialAfter.id - materialBefore.id).toBe(1);
    for (let i = 0; i < meshes.length; i += 1) {
      expect(meshes[i]!.instanceMatrix).toBe(buffers[i]![0]);
      expect(meshes[i]!.geometry.getAttribute("aHit")).toBe(buffers[i]![1]);
      expect(meshes[i]!.geometry.getAttribute("aState")).toBe(buffers[i]![2]);
    }
    timings.sort(); const median = (timings[99]! + timings[100]!) / 2;
    actors.dispose(); texture.dispose(); geometryBefore.dispose(); geometryAfter.dispose(); materialBefore.dispose(); materialAfter.dispose();
    return median / unit;
  }
  const before = bench(false), after = bench(true);
  console.info(`565 CPU actors.frame: false=${before.toFixed(4)} units; true=${after.toFixed(4)} units; delta=${(after - before).toFixed(4)} units; 20 warmup / 200 samples`);
});
