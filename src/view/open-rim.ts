/** xa314 metres, baked once with rai.py. Independent of the match RNG. */
import * as THREE from "three";
import plan from "./mep-san.json";

const sides = ["N", "E", "S", "W"] as const;
export const outline = sides.flatMap(side => plan.ground.outlineXZ[side]);

/** Keep the regular interior for the floor's vertex UV noise. Triangulate only
 * the four narrow strips, joining each to the next across the corner bevel.
 * No apron triangles survive behind the cliff. Duplicate the lip for hard normals. */
export function openFloorGeometry(): THREE.BufferGeometry {
  const [x0, z0, x1, z1] = plan.playXZ as [number, number, number, number];
  const cols = 80, rows = 76, stride = cols + 1;
  const xyz: number[] = [], uv: number[] = [], indices: number[] = [];
  function vertex(x: number, y: number, z: number, u = x / 8, v = z / 8) {
    uv.push(u, v);
    return xyz.push(x, y, z) / 3 - 1;
  }
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const p = vertex(THREE.MathUtils.lerp(x0, x1, i / cols), 0, THREE.MathUtils.lerp(z0, z1, j / rows));
      if (i && j) indices.push(p-stride-1, p-1, p-stride, p-stride, p-1, p);
    }
  }

  const outer = outline.map(([x,z]) => vertex(x!, 0, z!));
  const corners = [0, cols, rows * stride + cols, rows * stride];
  const steps = [1, stride, -1, -stride];
  // Each side is monotone along its long axis. Pair its notches with a
  // straight seam 20 cm out (the closest notch is 41 cm out). Join the
  // seam to the grid in order, so no long face skips a grid UV sample.
  const seam = sides.flatMap(side => plan.ground.outlineXZ[side].map(([x,z]) => {
    if (side === "N" || side === "S") return vertex(x!, 0, side === "N" ? z0 - .2 : z1 + .2);
    return vertex(side === "W" ? x0 - .2 : x1 + .2, 0, z!);
  }));
  let start = 0;
  for (const [s, side] of sides.entries()) {
    const last = start + plan.ground.outlineXZ[side].length - 1;
    const next = (last + 1) % outer.length;
    const corner = corners[(s + 1) % 4]!, step = steps[s]!;
    const along = (p: number) => xyz[3*p + (s % 2)*2]! * Math.sign(step);
    let p = corners[s]!;
    for (let i = start; i < last; i++) {
      while (p !== corner && along(p + step) <= along(seam[i+1]!)) {
        indices.push(p, p+step, seam[i]!);
        p += step;
      }
      indices.push(p, seam[i+1]!, seam[i]!);
      indices.push(seam[i]!, seam[i+1]!, outer[i]!, outer[i]!, seam[i+1]!, outer[i+1]!);
    }
    indices.push(corner, seam[next]!, seam[last]!,
      seam[last]!, seam[next]!, outer[last]!, outer[last]!, seam[next]!, outer[next]!);
    start = last + 1;
  }
  let u = 0;
  for (let i = 0; i < outline.length; i++) {
    const [x,z] = outline[i]!, [a,b] = outline[(i+1) % outline.length]!;
    const next = u + Math.hypot(a! - x!, b! - z!) / 8;
    const k = vertex(x!, 0, z!, u, 0);
    vertex(a!, 0, b!, next, 0);
    vertex(x!, -1.65, z!, u, 1.65/8);
    vertex(a!, -1.65, b!, next, 1.65/8);
    indices.push(k, k+1, k+2, k+1, k+3, k+2);
    u = next;
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
  mesh.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export function edgeLayout() {
  const boxes = new Map(plan.assets.map(({id, bounds}) => [id, new THREE.Box3(
    new THREE.Vector3().fromArray(bounds.min), new THREE.Vector3().fromArray(bounds.max))]));
  const card = new THREE.Box3(new THREE.Vector3(-0.5,0,0), new THREE.Vector3(0.5,1,0));
  return plan.positions.map(row => {
    const [side, group, id, x,y,z, yaw, sx,sy,sz, pitch,roll] = row as
      [typeof sides[number], string, string, number,number,number,number,number,number,number,number,number];
    const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,yaw,roll,"YXZ"));
    // Negative determinants are unsupported by InstancedMesh. A half turn
    // about local Y mirrors an XY cutout exactly, including rolled pillars.
    if (sx < 0) rotation.multiply(new THREE.Quaternion(0,1,0,0));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x,y,z), rotation, new THREE.Vector3(Math.abs(sx),sy,sz));
    const bounds = (boxes.get(id) ?? card).clone().applyMatrix4(matrix);
    return { side, group, id, matrix, bounds, hidden: false };
  });
}
