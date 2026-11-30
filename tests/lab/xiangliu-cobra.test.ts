import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cobraAt, cobraHeight, frameRotation, levelAim, type CobraShape } from "../../src/lab/xiangliu-cobra";

const UP = new THREE.Vector3(0, 1, 0), SNOUT = new THREE.Vector3(1, 0, 0);
const chain = 5;
function headPose(root: THREE.Vector3, hero: THREE.Vector3, reach: number) {
  const lean = hero.clone().sub(root).setY(0).normalize();
  const shape: CobraShape = { root, lean, reach: reach * chain, coil: .2 };
  const height = cobraHeight(shape, chain, chain * .5);
  const head = new THREE.Vector3(), tangent = new THREE.Vector3();
  cobraAt(shape, height, chain, head, tangent);
  const aim = levelAim(head, hero, THREE.MathUtils.degToRad(20));
  const axis = UP.clone().addScaledVector(aim, -UP.dot(aim)).normalize();
  const q = frameRotation(new THREE.Vector3(0, 1, 0), SNOUT, axis, aim);
  return { head, snout: SNOUT.clone().applyQuaternion(q) };
}

describe("649h cobra neck", () => {
  for (const hero of [new THREE.Vector3(0, 1.1, 5.4), new THREE.Vector3(-6, 1.1, 4), new THREE.Vector3(7, 1.1, 2)]) {
    it(`every head aims at the hero within 10° and stays raised (${hero.x}, ${hero.z})`, () => {
      for (let i = 0; i < 9; i++) {
        const root = new THREE.Vector3(Math.sin(i) * 1.5, -.9, Math.cos(i) * 1.5);
        for (const reach of [.18, .36, .55, .9]) {
          const { head, snout } = headPose(root, hero, reach);
          const toHero = hero.clone().sub(head);
          const yaw = Math.abs(Math.atan2(snout.x * toHero.z - snout.z * toHero.x, snout.x * toHero.x + snout.z * toHero.z));
          expect(THREE.MathUtils.radToDeg(yaw)).toBeLessThanOrEqual(10);
          expect(Math.abs(THREE.MathUtils.radToDeg(Math.asin(snout.y)))).toBeLessThanOrEqual(20.01);
          expect(head.y - root.y).toBeGreaterThanOrEqual(chain * .4);
          expect(head.y).toBeGreaterThan(.5);
        }
      }
    });
  }
  it("the chain fills the curve so bones land on it", () => {
    const shape: CobraShape = { root: new THREE.Vector3(), lean: new THREE.Vector3(0, 0, 1), reach: 2, coil: .2 };
    const h = cobraHeight(shape, chain, chain * .5);
    expect(h).toBeGreaterThan(chain * .5);
  });
});
