import { Curve, Vector3 } from "three";

/** Three r170's sampling arithmetic with retained arc-length and tangent scratch storage. */
export function retainCurveScratch<T extends Curve<Vector3>>(curve: T): T {
  const state = curve as T & { cacheArcLengths?: number[]; needsUpdate: boolean };
  const lengths: number[] = [];
  let last = new Vector3(), current = new Vector3();
  const before = new Vector3(), after = new Vector3();
  curve.getLengths = function (this: Curve<Vector3>, divisions = this.arcLengthDivisions): number[] {
    if (state.cacheArcLengths?.length === divisions + 1 && !state.needsUpdate) return state.cacheArcLengths;
    state.needsUpdate = false;
    lengths.length = divisions + 1;
    this.getPoint(0, last);
    let sum = 0; lengths[0] = 0;
    for (let i = 1; i <= divisions; i++) {
      this.getPoint(i / divisions, current);
      sum += current.distanceTo(last); lengths[i] = sum;
      const swap = last; last = current; current = swap;
    }
    state.cacheArcLengths = lengths;
    return lengths;
  };
  curve.getTangent = function (this: Curve<Vector3>, t, target = new Vector3()): Vector3 {
    this.getPoint(Math.max(0, t - .0001), before);
    this.getPoint(Math.min(1, t + .0001), after);
    return target.copy(after).sub(before).normalize();
  };
  return curve;
}
