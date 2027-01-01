import * as THREE from "three";
import { disposeTree } from "./dispose-tree";
import { gameImages, loadGameModel } from "./game-assets";
import { OPEN_GROUND_URLS } from "./open-ground";

export const STAKE_SWORD = "/assets/immortality-cultivation/fx/forge/swords/c009.glb";

export interface StakeLoader {
  sword(path: string): Promise<THREE.Group>;
  disc(path: string): Promise<THREE.Texture>;
}
const files: StakeLoader = {
  sword: async path => (await loadGameModel(path)).scene,
  disc: path => gameImages.loadAsync(path),
};

type Row = THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

/** The published Tideglass GLB is one upright mesh, pommel at 0, point at +Y.
 * Two ranks, each with a high centre and a pair of splayed guards. */
function plant(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>, width: number, length: number): Row {
  const row = new THREE.InstancedMesh(mesh.geometry, mesh.material, 6);
  row.name = "stakes";
  const pose = new THREE.Object3D();
  for (let i = 0; i < row.count; i++) {
    const side = i % 3 - 1;
    const height = side === 0 ? 1.52 : 1.2;
    pose.scale.setScalar(height);
    pose.rotation.set(Math.PI, 0, side * .16);
    // Pivot about the buried point, not the hilt.
    pose.position.set(side * width * .24, -.08, (i < 3 ? -1 : 1) * length * .25);
    pose.translateY(-height);
    pose.updateMatrix();
    row.setMatrixAt(i, pose.matrix);
  }
  return row;
}

function seals(map: THREE.Texture, width: number, length: number) {
  const size = Math.min(width, length / 2);
  const geometry = new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: .42, depthWrite: false });
  const discs = new THREE.InstancedMesh(geometry, material, 2);
  discs.name = "stake-seals";
  discs.renderOrder = 1;
  discs.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, .026, -length / 4));
  discs.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, .026, length / 4));
  return discs;
}

/** One hidden master participates in the match's offscreen warmup. Purchases
 * copy only instance buffers and a private material for the trigger flash. */
export function prepareStakes(stage: THREE.Group, ground: THREE.Object3D, width: number, length: number,
  loader: StakeLoader = files) {
  const floor = ground.getObjectByName("open-formation-disc") as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  const borrowed = floor?.material.map;
  const master = new THREE.Group();
  master.name = "sword-stakes-preload";
  master.visible = false;
  let closed = false;
  let blades: Row | undefined;
  let marks: ReturnType<typeof seals> | undefined;

  const manager = THREE.DefaultLoadingManager;
  manager.itemStart(master.name);
  void Promise.allSettled([loader.sword(STAKE_SWORD), borrowed ?? loader.disc(OPEN_GROUND_URLS.disc)]).then(([model, image]) => {
    const sword = model.status === "fulfilled" ? model.value : undefined;
    const map = image.status === "fulfilled" ? image.value : undefined;
    const mesh = sword?.children[0];
    if (closed || !(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) {
      if (sword) disposeTree([sword]);
      if (!borrowed) map?.dispose();
      if (!closed) console.warn("Sword stakes unavailable", model.status === "rejected" ? model.reason : STAKE_SWORD);
      return;
    }
    blades = plant(mesh, width, length);
    master.add(blades);
    if (map) {
      if (!borrowed) map.colorSpace = THREE.SRGBColorSpace;
      marks = seals(map, width, length);
      master.add(marks);
    } else console.warn("Sword stakes missing formation art", OPEN_GROUND_URLS.disc);
    stage.add(master);
  }).finally(() => manager.itemEnd(master.name));

  return {
    build(): THREE.Group | null {
      if (closed || !blades) return null;
      const group = new THREE.Group();
      const row = blades.clone();
      row.material = blades.material.clone();
      group.add(row);
      if (marks) group.add(marks.clone());
      return group;
    },
    dispose(): void {
      if (closed) return;
      closed = true;
      master.removeFromParent();
      if (marks && borrowed) marks.material.map = null; // The open ground owns this sampler.
      disposeTree([master]);
      master.clear();
      blades = marks = undefined;
    },
  };
}

/** Geometry, maps and the unlit formation material belong to the master. */
export function releaseStakes(group: THREE.Group): void {
  for (const mesh of group.children) if (mesh instanceof THREE.InstancedMesh) {
    mesh.dispose();
    if (mesh.material instanceof THREE.MeshStandardMaterial) mesh.material.dispose();
  }
}
