import * as THREE from "three";
import type { MechanismId } from "../content/types";
import { disposeTree } from "./dispose-tree";
import { loadGameModel } from "./game-assets";

type PostId = Exclude<MechanismId, "kiem-thung">;
export type PostLoader = (url: string) => Promise<THREE.Group>;
type Gem = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

// GLTFLoader can resolve a GLB with missing textures after an image decode failure.
function prepareMaterials(root: THREE.Group, id: PostId): boolean {
  let valid = true, gems = 0;
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const m = mesh.material;
    if (!(m instanceof THREE.MeshStandardMaterial) || !m.map || !m.normalMap || !m.roughnessMap || !m.metalnessMap) {
      valid = false;
      return;
    }
    // The field has no studio reflection map. Recover diffuse gold under the existing key.
    const gem = m.name === "glow";
    const pillar = id === "loi-phu-tru";
    m.metalness *= gem ? .25 : pillar ? .48 : .35;
    m.color.multiplyScalar(gem ? 2.25 : pillar ? 1.47 : 1.87);
    if (!pillar && !gem) m.color.g *= 1.15;
    if (gem && m.emissiveMap) {
      mesh.name = "top";
      gems++;
    }
  });
  return valid && gems === 1;
}

/** Hidden masters join the same offscreen warmup as Sword stakes. */
export function preparePosts(stage: THREE.Group, load: PostLoader = async url => (await loadGameModel(url)).scene) {
  const masters = new Map<PostId, THREE.Group>();
  let closed = false;
  async function preload(id: PostId) {
    const name = id + "-preload";
    const manager = THREE.DefaultLoadingManager;
    manager.itemStart(name);
    try {
      const scene = await load(`/assets/immortality-cultivation/mechanisms/${id}.glb`);
      if (closed || !prepareMaterials(scene, id)) {
        disposeTree([scene]);
        if (!closed) console.warn("Incomplete mechanism", id);
        return;
      }
      const master = new THREE.Group();
      master.name = name;
      master.visible = false;
      master.add(scene);
      masters.set(id, master);
      stage.add(master);
    } catch (error) {
      if (!closed) console.warn("Mechanism unavailable", id, error);
    } finally {
      manager.itemEnd(name);
    }
  }
  void preload("loi-phu-tru");
  void preload("phong-an-vong");

  return {
    build(id: PostId) {
      // Move the wrapper only. The quantized node carries the mesh's scale and offset.
      const group = masters.get(id)?.clone();
      if (!group) return null;
      group.visible = true;
      const gem = group.getObjectByName("top") as Gem;
      gem.material = gem.material.clone();
      return group;
    },
    dispose(): void {
      closed = true;
      for (const master of masters.values()) master.removeFromParent();
      disposeTree(masters.values());
      masters.clear();
    },
  };
}

/** All geometry, maps and non-emissive materials stay with the master. */
export function releasePost(group: THREE.Group): void {
  (group.getObjectByName("top") as Gem).material.dispose();
}
