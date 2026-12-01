import { CubicBezierCurve3, CurvePath, LineCurve3, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { retainCurveScratch } from "../../src/view/curve-scratch";

function path(): CurvePath<Vector3> {
  const p = new CurvePath<Vector3>();
  p.add(new LineCurve3(new Vector3(0, -3, 0), new Vector3()));
  p.add(new CubicBezierCurve3(new Vector3(), new Vector3(0, 3, 1), new Vector3(2, 5, -2), new Vector3(4, 6, 0)));
  return p;
}

it("matches Three's points, lengths and finite-difference tangents across changing poses exactly", () => {
  const reference = path(), pooled = retainCurveScratch(path());
  const a = new Vector3(), b = new Vector3();
  let cache: number[] | undefined;
  for (let pose = 0; pose < 8; pose++) {
    for (const p of [reference, pooled]) {
      (p.curves[1] as CubicBezierCurve3).v2.set(2 + pose * .3, 5 - pose * .1, -2 + pose * .4);
      p.updateArcLengths();
    }
    expect(pooled.getLengths()).toEqual(reference.getLengths());
    if (cache) expect(pooled.getLengths()).toBe(cache);
    cache = pooled.getLengths();
    for (let i = 0; i <= 256; i++) {
      reference.getPointAt(i / 256, a); pooled.getPointAt(i / 256, b); expect(b.toArray()).toEqual(a.toArray());
      reference.getTangentAt(i / 256, a); pooled.getTangentAt(i / 256, b); expect(b.toArray()).toEqual(a.toArray());
    }
  }
  expect(pooled.getLengths(64)).toEqual(reference.getLengths(64));
});

it("supplies reusable point targets while rebuilding lengths and sampling tangents", () => {
  const pooled = retainCurveScratch(path()), getPoint = vi.spyOn(pooled, "getPoint");
  pooled.getLengths(); pooled.getTangent(.5, new Vector3());
  expect(getPoint.mock.calls.length).toBeGreaterThan(200);
  expect(getPoint.mock.calls.every(([, target]) => target instanceof Vector3)).toBe(true);
  expect(new Set(getPoint.mock.calls.map(([, target]) => target)).size).toBe(4);
});
