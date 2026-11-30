/** 649h: cobra-style neck posing. A neck rises from its pit root on a cubic
 * S-curve to a raised head; the head stays level and faces the hero.
 * Pure THREE math, so the lab and its tests share one solver.
 */
import * as THREE from "three";

export interface CobraShape {
  /** World root of the neck chain (inside the pit). */
  root: THREE.Vector3;
  /** Horizontal unit vector from the root toward where the head should sit. */
  lean: THREE.Vector3;
  /** Horizontal reach of the head from the root, in metres. */
  reach: number;
  /** Rest-to-curve bulge: how far the mid neck bows back (fraction of length). */
  coil: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();

/** Cubic Bézier: vertical at the root, near-vertical under the head (cobra hood). */
export function cobraPoint(shape: CobraShape, height: number, t: number, out = new THREE.Vector3()): THREE.Vector3 {
  const p0 = a.copy(shape.root);
  const p3 = d.copy(shape.root).addScaledVector(shape.lean, shape.reach).addScaledVector(UP, height);
  // Root rises straight up; the upper neck bows back then hooks forward to the head.
  const p1 = b.copy(p0).addScaledVector(UP, height * .45).addScaledVector(shape.lean, -height * shape.coil);
  const p2 = c.copy(p3).addScaledVector(UP, -height * .42).addScaledVector(shape.lean, -height * shape.coil * .6);
  const u = 1 - t;
  return out.set(0, 0, 0)
    .addScaledVector(p0, u * u * u).addScaledVector(p1, 3 * u * u * t)
    .addScaledVector(p2, 3 * u * t * t).addScaledVector(p3, t * t * t);
}

export function cobraLength(shape: CobraShape, height: number, samples = 48): number {
  let length = 0; const prev = new THREE.Vector3(), next = new THREE.Vector3();
  cobraPoint(shape, height, 0, prev);
  for (let i = 1; i <= samples; i++) { cobraPoint(shape, height, i / samples, next); length += next.distanceTo(prev); prev.copy(next); }
  return length;
}

/** Height whose curve length equals the chain length, so bones land on the curve. */
export function cobraHeight(shape: CobraShape, chain: number, minHeight: number): number {
  let lo = minHeight, hi = chain * 1.2;
  if (cobraLength(shape, lo) >= chain) return lo;
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (cobraLength(shape, mid) < chain) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Arc-length sample: the point at distance s along the curve, plus its tangent. */
export function cobraAt(shape: CobraShape, height: number, s: number, point: THREE.Vector3, tangent: THREE.Vector3, samples = 64): void {
  const prev = new THREE.Vector3(), next = new THREE.Vector3();
  cobraPoint(shape, height, 0, prev);
  let walked = 0;
  for (let i = 1; i <= samples; i++) {
    cobraPoint(shape, height, i / samples, next);
    const step = next.distanceTo(prev);
    if (walked + step >= s || i === samples) {
      const f = step > 0 ? THREE.MathUtils.clamp((s - walked) / step, 0, 1) : 0;
      point.lerpVectors(prev, next, f); tangent.subVectors(next, prev).normalize();
      return;
    }
    walked += step; prev.copy(next);
  }
}

/** World rotation mapping a local (axis, side) pair onto a world (axis, side) pair. */
export function frameRotation(localAxis: THREE.Vector3, localSide: THREE.Vector3, worldAxis: THREE.Vector3, worldSide: THREE.Vector3, out = new THREE.Quaternion()): THREE.Quaternion {
  const basis = (y: THREE.Vector3, z: THREE.Vector3) => {
    const yy = y.clone().normalize();
    const zz = z.clone().addScaledVector(yy, -z.dot(yy)).normalize();
    const xx = new THREE.Vector3().crossVectors(yy, zz);
    return new THREE.Matrix4().makeBasis(xx, yy, zz);
  };
  const local = basis(localAxis, localSide), world = basis(worldAxis, worldSide);
  return out.setFromRotationMatrix(world.multiply(local.transpose()));
}

/** Snout direction that faces the target, kept within ±maxPitch of level. */
export function levelAim(from: THREE.Vector3, target: THREE.Vector3, maxPitch: number, out = new THREE.Vector3()): THREE.Vector3 {
  out.subVectors(target, from);
  const flat = Math.hypot(out.x, out.z);
  const pitch = THREE.MathUtils.clamp(Math.atan2(out.y, flat), -maxPitch, maxPitch);
  const yaw = Math.atan2(out.x, out.z);
  return out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}
