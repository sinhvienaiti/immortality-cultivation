import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SerpentSpine, SPINE_SEGMENTS } from "../../src/view/serpent-spine";

const L = 10;
function fixture(sine: boolean) {
  const trail = Array.from({ length: 4001 }, (_, i) => {
    const x = (i / 4000 - 1) * L * 2;
    return new THREE.Vector3(x, 0, sine ? L * 0.04 * Math.sin(x * Math.PI * 2 / (L * 0.38)) : 0);
  });
  const spine = new SerpentSpine(L);
  spine.setTrail(trail);
  const arc = [0];
  for (let i = 1; i < trail.length; i += 1) arc.push(arc[i - 1]! + trail[i]!.distanceTo(trail[i - 1]!));
  function nearest(p: THREE.Vector3) {
    let best = Infinity, station = 0;
    const ab = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1]!, b = trail[i]!;
      ab.copy(b).sub(a);
      const f = THREE.MathUtils.clamp(q.copy(p).sub(a).dot(ab) / ab.lengthSq(), 0, 1);
      const distance = q.copy(a).addScaledVector(ab, f).distanceTo(p);
      if (distance < best) { best = distance; station = arc[i - 1]! + (arc[i]! - arc[i - 1]!) * f; }
    }
    return { distance: best, station };
  }
  return { spine, nearest };
}

describe("serpent follow-the-leader", () => {
  for (const sine of [false, true]) it("keeps the rear 60% on a " + (sine ? "sine" : "straight") + " trail and arc spacing within 1%", () => {
    const { spine, nearest } = fixture(sine);
    const stations = spine.points.map((p, i) => {
      const hit = nearest(p);
      if (i / SPINE_SEGMENTS <= 0.6) expect(hit.distance).toBeLessThanOrEqual(L * 0.02);
      return hit.station;
    });
    for (let i = 1; i < stations.length; i += 1) {
      expect(Math.abs((stations[i]! - stations[i - 1]!) / (L / SPINE_SEGMENTS) - 1)).toBeLessThanOrEqual(0.01);
    }
  });

  it("strikes 18% straight ahead in 0.17s, with fixed rear, intact bones and lift at most 55 degrees", () => {
    const { spine } = fixture(true);
    const before = spine.points.map((p) => p.clone());
    const heading = before[48]!.clone().sub(before[47]!).normalize();
    spine.attack(1);
    spine.update(0.83);
    const rearHead = spine.points[48]!.clone();
    for (let i = 37; i <= 48; i += 1) {
      const d = spine.points[i]!.clone().sub(spine.points[i - 1]!);
      expect(Math.asin(d.y / d.length())).toBeLessThanOrEqual(55 * Math.PI / 180 + 1e-6);
    }
    for (let j = 0; j < 17; j += 1) {
      spine.update(0.01);
      for (let i = 0; i <= 36; i += 1) expect(spine.points[i]!.distanceTo(before[i]!)).toBeLessThan(1e-8);
      for (let i = 1; i <= 48; i += 1) expect(spine.points[i]!.distanceTo(spine.points[i - 1]!) / (L / 48)).toBeCloseTo(1, 4);
      const d = spine.points[48]!.clone().sub(rearHead);
      expect(Math.abs(d.x * heading.z - d.z * heading.x)).toBeLessThanOrEqual(L * 0.03);
    }
    expect(spine.points[48]!.clone().sub(rearHead).dot(heading)).toBeCloseTo(L * 0.18, 4);
    spine.update(0.3);
    expect(spine.attacking).toBe(false);
    for (let i = 0; i <= 48; i += 1) expect(spine.points[i]!.distanceTo(before[i]!)).toBeLessThan(1e-5);
  });

  it("stays finite across ring wrap, teleports, standing and attack cancellation", () => {
    const spine = new SerpentSpine(L);
    for (let i = 0; i < 4300; i += 1) spine.follow(i * L / 256, 0, Math.PI / 2);
    const stand = spine.points.map((p) => p.clone());
    spine.follow(4299 * L / 256, 0, Math.PI / 2);
    expect(spine.points).toEqual(stand);
    spine.attack(1); spine.update(0.4); spine.cancel(); spine.update(0.01);
    for (const p of spine.points) expect(p.toArray().every(Number.isFinite)).toBe(true);
    spine.update(0.3); spine.follow(1000, 0, Math.PI / 2);
    for (const p of spine.points) expect(p.toArray().every(Number.isFinite)).toBe(true);
  });
});
