import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SURVIVAL } from "../../src/content/rules";
import { CameraZoom } from "../../src/view/camera-zoom";
import { bindEdgePan, type EdgePan, panHome } from "../../src/view/edge-pan";
import { FIELD_M, VIEW, followCameraBounds, followTarget, placeCamera } from "../../src/view/renderer";

const dead = { x: SURVIVAL.arena.cameraDeadZoneMm.x / 1000, z: SURVIVAL.arena.cameraDeadZoneMm.z / 1000 };
const bounds = { minX: -20, maxX: 20, minZ: -30, maxZ: 5 };
const fit = { tiltDeg: VIEW.tiltDeg, fovDeg: VIEW.fovDeg, distanceM: VIEW.distanceM, targetZ: VIEW.lookZM };

describe("survival camera", () => {
  it("seeds at the hero on the first frame and holds throughout the 4 × 3 m dead zone", () => {
    const prev = followTarget(null, { x: 6, z: -10 }, 1 / 60, dead, bounds);
    expect(prev).toEqual({ x: 6, z: -10 });
    expect(followTarget(prev, { x: 8, z: -8.5 }, 1 / 60, dead, bounds)).toEqual(prev);
    expect(followTarget(prev, { x: 4, z: -11.5 }, 1 / 60, dead, bounds)).toEqual(prev);
  });

  it("damps toward the nearest dead-zone edge and never jumps more than 1 m per 16 ms", () => {
    const prev = { x: 0, z: -10 };
    const moved = followTarget(prev, { x: 8, z: -10 }, .016, dead, bounds);
    expect(moved.x).toBeGreaterThan(0);
    expect(moved.x).toBeLessThan(6);
    expect(moved.z).toBe(-10);
    for (const hero of [{ x: 1000, z: -1000 }, { x: -1000, z: 1000 }]) {
      const next = followTarget(prev, hero, .016, dead, bounds);
      expect(Math.hypot(next.x - prev.x, next.z - prev.z)).toBeLessThanOrEqual(1);
    }
    expect(followTarget(prev, { x: 8, z: -10 }, 0, dead, bounds)).toEqual(prev);
  });

  it("keeps the walking lag below 0.25 s at 30, 60 and 144 Hz", () => {
    for (const hz of [30, 60, 144]) {
      let target = { x: 0, z: -10 };
      for (let i = 1; i <= hz * 2; i += 1) target = followTarget(target, { x: i * 5 / hz, z: -10 }, 1 / hz, dead, bounds);
      expect(10 - dead.x / 2 - target.x).toBeLessThan(5 * .25);
      expect(target.x).toBeGreaterThan(7.5);
    }
  });

  it("clamps the look-at point at all field edges", () => {
    expect(followTarget(null, { x: -100, z: 100 }, 1, dead, bounds)).toEqual({ x: bounds.minX, z: bounds.maxZ });
    let target = { x: 0, z: -10 };
    for (let i = 0; i < 120; i += 1) target = followTarget(target, { x: 100, z: -100 }, .016, dead, bounds);
    expect(target.x).toBeCloseTo(bounds.maxX, 5);
    expect(target.z).toBeCloseTo(bounds.minZ, 5);
  });

  it("clamps the ground footprint within field + 2 m where the fixed frustum fits", () => {
    const aspect = 1.2;
    const limits = followCameraBounds(fit, aspect, FIELD_M);
    const camera = new THREE.PerspectiveCamera(VIEW.fovDeg, aspect, VIEW.near, VIEW.far);
    for (const hero of [{ x: -100, z: -100 }, { x: 100, z: 100 }]) {
      const at = followTarget(null, hero, .016, dead, limits);
      placeCamera(camera, VIEW.tiltDeg, VIEW.distanceM, at.x, at.z);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const ray = new THREE.Vector3(x, y, .5).unproject(camera).sub(camera.position).normalize();
        const ground = camera.position.clone().addScaledVector(ray, -camera.position.y / ray.y);
        expect(ground.x).toBeGreaterThanOrEqual(FIELD_M.minX - 2 - 1e-6);
        expect(ground.x).toBeLessThanOrEqual(FIELD_M.maxX + 2 + 1e-6);
        expect(ground.z).toBeGreaterThanOrEqual(FIELD_M.minZ - 2 - 1e-6);
        expect(ground.z).toBeLessThanOrEqual(FIELD_M.maxZ + 2 + 1e-6);
      }
    }
  });

  it("centres an axis when the unchanged D48 frustum is wider than field + 2 m", () => {
    const limits = followCameraBounds(fit, 16 / 9, FIELD_M);
    expect(limits.minX).toBeGreaterThan(limits.maxX);
    expect(followTarget(null, { x: 20, z: -10 }, .016, dead, limits).x).toBe(0);
    expect(VIEW).toMatchObject({ tiltDeg: 42, fovDeg: 28, distanceM: 52.8 });
  });

  it("keeps D57 close zoom and its return origin on the follow target", () => {
    const camera = new THREE.PerspectiveCamera();
    const pan = { state: { ...panHome(), x: 5, z: -12 }, zoom: 0, cutIn: false } as EdgePan;
    bindEdgePan(camera, pan);
    const zoom = new CameraZoom();
    zoom.set(1);
    zoom.update(camera, fit, 0, 6, -13, .016);
    expect(camera.position.x).toBeCloseTo(6);
    zoom.set(0);
    zoom.update(camera, fit, 0, 6, -13, .016);
    expect(camera.position.x).toBeCloseTo(5);
    expect(camera.position.z).toBeCloseTo(-12 + Math.cos(VIEW.tiltDeg * Math.PI / 180) * VIEW.distanceM);
  });
});
