import * as THREE from "three";
import { boundsSteps, moveSteps } from "./geometry-steps";

/** Extract only the approved cauldron/ring triangles from the combined skinned body. */
export function taotieCauldron(source: THREE.Object3D): THREE.BufferGeometry {
  const steps = taotieCauldronSteps(source);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}
/** The same, with a place to stop every few thousand vertices: the body has 80 000 of them. */
export function* taotieCauldronSteps(source: THREE.Object3D): Generator<void, THREE.BufferGeometry, undefined> {
  let body: THREE.SkinnedMesh | undefined;
  source.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name !== "boss-outline") body ??= o as THREE.SkinnedMesh; });
  if (!body) throw new Error("Taotie cauldron needs its skinned body");
  const mesh = body, geometry = mesh.geometry, joints = geometry.getAttribute("skinIndex"), weights = geometry.getAttribute("skinWeight");
  const bones = new Set(mesh.skeleton.bones.flatMap((b, i) => b.name === "cauldron" || b.name === "ring" ? [i] : []));
  const selected = new Uint8Array(joints.count);
  for (let v = 0; v < joints.count; v++) {
    if (v % 4096 === 4095) yield;
    let weight = 0;
    for (let c = 0; c < 4; c++) if (bones.has(joints.getComponent(v, c))) weight += weights.getComponent(v, c);
    selected[v] = weight >= .5 ? 1 : 0;
  }
  const indices: number[] = [], index = geometry.index;
  for (let t = 0; t < (index?.count ?? joints.count); t += 3) {
    if (t % 24576 === 24573) yield;
    const a = index?.getX(t) ?? t, b = index?.getX(t + 1) ?? t + 1, c = index?.getX(t + 2) ?? t + 2;
    if (selected[a] && selected[b] && selected[c]) indices.push(a, b, c);
  }
  if (!indices.length) throw new Error("Taotie cauldron has no isolated triangles");
  yield;
  // geometry.clone().setIndex(indices).toNonIndexed(), without copying the whole body and its skin first.
  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name === "skinIndex" || name === "skinWeight") continue;
    const { itemSize, normalized } = attribute, Kind = attribute.array.constructor as new (length: number) => THREE.TypedArray;
    const picked = new Kind(indices.length * itemSize);
    const packed = !(attribute instanceof THREE.InterleavedBufferAttribute);
    const from = packed ? attribute.array : attribute.data.array, stride = packed ? itemSize : attribute.data.stride, offset = packed ? 0 : attribute.offset;
    for (let i = 0; i < indices.length; i++) {
      if (i % 16384 === 16383) yield;
      for (let c = 0; c < itemSize; c++) picked[i * itemSize + c] = from[indices[i]! * stride + offset + c]!;
    }
    result.setAttribute(name, new THREE.BufferAttribute(picked, itemSize, normalized));
    yield;
  }
  const box = yield* boundsSteps(result), size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  yield* moveSteps(result, new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
  yield* moveSteps(result, new THREE.Matrix4().makeScale(2.8 / size.x, 2.8 / size.x, 2.8 / size.x));
  yield* boundsSteps(result);
  return result;
}
/** The films' copy: centred, one unit across its mouth (what TaotieRig.over computes in one go). */
export function* unitCauldronSteps(cauldron: THREE.BufferGeometry): Generator<void, THREE.BufferGeometry, undefined> {
  const unit = cauldron.clone();
  try {
    yield;
    const box = yield* boundsSteps(unit), size = box.getSize(new THREE.Vector3()), k = 1 / Math.max(size.x, size.z), centre = box.getCenter(new THREE.Vector3());
    yield* moveSteps(unit, new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z));
    yield* moveSteps(unit, new THREE.Matrix4().makeScale(k, k, k));
    yield* boundsSteps(unit);
    return unit;
  } catch (error) { unit.dispose(); throw error; }
}
