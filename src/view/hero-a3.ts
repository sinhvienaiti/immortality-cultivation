import { prepareModelMaps } from "./model-maps";
/** A3's authored materials, +z front and clips, on the game's walker. */
import * as THREE from "three";
import { HERO_ASSETS } from "../content/hero-assets";
import type { GuardChoice, SlotId } from "../content/types";
import { loadGameModel as loadModel } from "./game-assets";
import { createWalker, type Walker } from "./walker-rig";

export const HERO_A3_SLOT_CLIPS = {
  auto: "A3_P7",
  1: "A3_K1",
  2: "A3_K2",
  3: { ward: "A3_P5", dash: null },
  4: "A3_P6",
  5: "A3_P8",
  seal: "A3_P4",
  cleanse: "A3_P4",
  other: "A3_P4",
} as const;

export function heroA3SlotClip(slot: SlotId | "seal" | "cleanse", guard: GuardChoice): string | null {
  if (slot === 3) return HERO_A3_SLOT_CLIPS[3][guard];
  return HERO_A3_SLOT_CLIPS[slot] ?? HERO_A3_SLOT_CLIPS.other;
}

/** Textures and skeletons are not released by Walker.dispose(). */
function disposeRigResources(root: THREE.Object3D): void {
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse((node) => {
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.isSkinnedMesh) skeletons.add(mesh.skeleton);
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

export function disposeHeroA3(walker: Walker): void {
  disposeRigResources(walker.root);
  walker.dispose();
}

export async function loadHeroA3(heightM: number): Promise<Walker> {
  const gltf = await loadModel(HERO_ASSETS.model);
  await prepareModelMaps(gltf.scene, HERO_ASSETS.model, "hero");
  // Measure the bind pose, before the mixer samples Idle or a replacement sword is attached.
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const height = box.max.y - box.min.y;
  if (!Number.isFinite(height) || height <= 0) {
    const invalid = createWalker(gltf.scene, []);
    disposeHeroA3(invalid);
    throw new Error("A3 has no measurable body");
  }
  const walker = createWalker(gltf.scene, gltf.animations, {
    clips: { idle: ["A3_Idle"], run: ["A3_Idle"], dash: ["A3_Idle"] },
    rates: { run: 1, dash: 1 },
  });
  walker.root.name = "hero-a3";
  walker.root.scale.setScalar(heightM / height);
  walker.root.position.y = -box.min.y * walker.root.scale.y;
  gltf.scene.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) node.castShadow = true;
  });

  try {
    const sword = await loadModel(HERO_ASSETS.sword);
    await prepareModelMaps(sword.scene, HERO_ASSETS.sword, "hero");
    const socket = walker.socket("sword_float");
    if (socket === null) {
      const unused = createWalker(sword.scene, []);
      disposeHeroA3(unused);
      console.info("A3: sword_float unavailable; keeping the authored sword.");
      return walker;
    }
    // A1/A3 grip (tilt 90°, roll 90°, yaw 0°), using the lab's tip/flat basis.
    // It is a half turn about +y: tip +y stays up and flat +z becomes -z.
    const grip = new THREE.Group();
    grip.name = "a3-sword-grip";
    grip.rotation.y = Math.PI;
    grip.add(sword.scene);
    socket.add(grip);
    gltf.scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && node.name.startsWith("placeholder_")) node.visible = false;
    });
  } catch {
    console.info("A3: optional sword unavailable; keeping the authored sword.");
  }
  return walker;
}
