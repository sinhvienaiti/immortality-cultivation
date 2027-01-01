import * as THREE from "three";

/** Vertices handled between two places to stop: about half a millisecond. */
const RUN = 4096;
/** One run of a tightly packed xyz attribute as an attribute of its own, on the same numbers. */
const run = (attribute: THREE.BufferAttribute, from: number): THREE.BufferAttribute =>
  new THREE.BufferAttribute(attribute.array.subarray(from * 3, Math.min(attribute.count, from + RUN) * 3), 3);

/** BufferGeometry.applyMatrix4 (positions and normals), a run of vertices a step. */
export function* moveSteps(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): Generator<void, void, undefined> {
  const position = geometry.getAttribute("position") as THREE.BufferAttribute, normal = geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
  const turn = new THREE.Matrix3().getNormalMatrix(matrix);
  for (let from = 0; from < position.count; from += RUN) { run(position, from).applyMatrix4(matrix); if (normal) run(normal, from).applyNormalMatrix(turn); yield; }
  position.needsUpdate = true; if (normal) normal.needsUpdate = true;
}
/** computeBoundingBox and computeBoundingSphere: the first draw would measure the sphere in one go. */
export function* boundsSteps(geometry: THREE.BufferGeometry): Generator<void, THREE.Box3, undefined> {
  const position = geometry.getAttribute("position") as THREE.BufferAttribute, box = new THREE.Box3(), at = new THREE.Vector3(), sphere = new THREE.Sphere();
  for (let i = 0; i < position.count; i++) { if (i % RUN === RUN - 1) yield; box.expandByPoint(at.fromBufferAttribute(position, i)); }
  box.getCenter(sphere.center);
  let far = 0;
  for (let i = 0; i < position.count; i++) { if (i % RUN === RUN - 1) yield; far = Math.max(far, sphere.center.distanceToSquared(at.fromBufferAttribute(position, i))); }
  sphere.radius = Math.sqrt(far);
  geometry.boundingBox = box; geometry.boundingSphere = sphere;
  return box;
}
