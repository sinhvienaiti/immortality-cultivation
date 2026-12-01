import * as THREE from "three";

/** Extract only the approved cauldron/ring triangles from the combined skinned body. */
export function taotieCauldron(source: THREE.Object3D): THREE.BufferGeometry {
  let body: THREE.SkinnedMesh | undefined;
  source.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name !== "boss-outline") body ??= o as THREE.SkinnedMesh; });
  if (!body) throw new Error("Taotie cauldron needs its skinned body");
  const mesh = body, geometry = mesh.geometry, joints = geometry.getAttribute("skinIndex"), weights = geometry.getAttribute("skinWeight");
  const bones = new Set(mesh.skeleton.bones.flatMap((b, i) => b.name === "cauldron" || b.name === "ring" ? [i] : []));
  const selected = new Uint8Array(joints.count);
  for (let v = 0; v < joints.count; v++) {
    let weight = 0;
    for (let c = 0; c < 4; c++) if (bones.has(joints.getComponent(v, c))) weight += weights.getComponent(v, c);
    selected[v] = weight >= .5 ? 1 : 0;
  }
  const indices: number[] = [], index = geometry.index;
  for (let t = 0; t < (index?.count ?? joints.count); t += 3) {
    const a = index?.getX(t) ?? t, b = index?.getX(t + 1) ?? t + 1, c = index?.getX(t + 2) ?? t + 2;
    if (selected[a] && selected[b] && selected[c]) indices.push(a, b, c);
  }
  if (!indices.length) throw new Error("Taotie cauldron has no isolated triangles");
  const subset = geometry.clone(); subset.setIndex(indices);
  const result = subset.toNonIndexed(); subset.dispose();
  result.deleteAttribute("skinIndex"); result.deleteAttribute("skinWeight");
  result.computeBoundingBox();
  const box = result.boundingBox!, size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  result.translate(-centre.x, -centre.y, -centre.z); result.scale(2.8 / size.x, 2.8 / size.x, 2.8 / size.x);
  return result;
}
