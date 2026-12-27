import { gameModels } from "./game-assets";
/**
 * Reused beast models for the crowd (owner 23/11: "về quái tạm thời dùng quái
 * sẵn có"; MONSTER_MODEL_INVENTORY.md, ART_AUDIO_VFX_PLAN.md §7): Tripo
 * originals of other games, decimated to ~2 000–2 400 triangles in Blender
 * with their colour map at 1 024 px, tinted toward Tu Tiên's palettes by the
 * crowd's per-instance colour (never a semantic colour of canon §21.1).
 *
 * - Phong Lang ← Dragonhold blight-wolf (Lang Đầu Đàn draws on its layer × 1.4
 *   with the aura tint, actors.ts);
 * - Thạch Thử ← Wordwoven kamaitachi;
 * - Thiết Giáp Trư ← Dragonhold tusk-boar;
 * - Hỏa Nha ← Wordwoven alicanto (fire-winged bird, the closest flyer);
 * - Nham Viên ← Wordwoven troll (stone-skinned brute, the closest biped).
 *
 * The boss uses boss-model.ts; its crowd stand-in stays until that GLB is ready.
 * Files live under public/assets (Drive, never Git). Each geometry is
 * normalised to the crowd's unit body (feet at y = 0, nose +z, 1 × 1 × 1 box)
 * and gets its part masks (beast-life.ts), so the vertex shader breathes, looks
 * and walks it.
 */
import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { SpeciesId } from "../content/types";
import { addLifeMasks } from "./beast-life";

export const BEAST_MODEL_BASE = "/assets/immortality-cultivation/beasts/";

/** One loader implementation for crowd and rigged boss assets. */
export function loadBeastGltf(url: string): Promise<GLTF> {
  return gameModels.loadAsync(url);
}

export interface BeastModelDef {
  readonly file: string;
  /** Per-instance colour multiplied over the map (Tu Tiên palette tint). */
  readonly tint: string;
  /** Radians about +y that turn the file's nose onto +z (rotateY(−π/2) takes +x to +z). */
  readonly yaw: number;
}

export const BEAST_MODELS: Readonly<Partial<Record<SpeciesId, BeastModelDef>>> = {
  "phong-lang": { file: "blight-wolf.glb", tint: "#b4c2d6", yaw: -Math.PI / 2 },
  "lang-dau-dan": { file: "blight-wolf.glb", tint: "#9fb0cc", yaw: -Math.PI / 2 },
  "thach-thu": { file: "kamaitachi.glb", tint: "#c9b8a2", yaw: 0 },
  "thiet-giap-tru": { file: "tusk-boar.glb", tint: "#a8acb8", yaw: -Math.PI / 2 },
  "hoa-nha": { file: "alicanto.glb", tint: "#c08a7c", yaw: -Math.PI / 2 },
  "nham-vien": { file: "troll.glb", tint: "#b3bc9e", yaw: -Math.PI / 2 },
};

export interface BeastModel {
  /** Unit body: feet y = 0, x and z centred, every axis 0–1 wide (scaled back by `aspect`). */
  readonly geometry: THREE.BufferGeometry;
  readonly map: THREE.Texture | null;
  /** The model's width, height, length relative to its longest side (1). */
  readonly aspect: readonly [number, number, number];
  readonly tint: string;
}

let pending: Promise<Map<SpeciesId, BeastModel>> | null = null;

/** Loads every reused model once (later calls share the promise). Failures leave that species on its stand-in. */
export function loadBeastModels(base: string = BEAST_MODEL_BASE): Promise<Map<SpeciesId, BeastModel>> {
  if (pending !== null) return pending;
  pending = (async () => {
    const byFile = new Map<string, Promise<THREE.Group | null>>();
    const out = new Map<SpeciesId, BeastModel>();
    for (const [species, def] of Object.entries(BEAST_MODELS) as [SpeciesId, BeastModelDef][]) {
      let file = byFile.get(def.file);
      if (file === undefined) {
        file = loadBeastGltf(base + def.file).then(
          (gltf) => gltf.scene,
          (error: unknown) => {
            console.warn("beast model " + def.file + " not loaded; stand-in kept", error);
            return null;
          },
        );
        byFile.set(def.file, file);
      }
      const scene = await file;
      if (scene !== null) out.set(species, normalise(scene, def, species));
    }
    return out;
  })();
  return pending;
}

function normalise(scene: THREE.Group, def: BeastModelDef, species: SpeciesId): BeastModel {
  scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | null = null;
  scene.traverse((o) => {
    if (mesh === null && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
  });
  if (mesh === null) throw new Error("beast model " + def.file + ": no mesh");
  const src = mesh as THREE.Mesh;
  let geometry = src.geometry.clone();
  geometry.applyMatrix4(src.matrixWorld);
  geometry.rotateY(def.yaw);
  for (const name of Object.keys(geometry.attributes)) if (name !== "position" && name !== "normal" && name !== "uv") geometry.deleteAttribute(name);
  if (geometry.index === null) geometry = geometry.toNonIndexed();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const w = box.max.x - box.min.x;
  const h = box.max.y - box.min.y;
  const l = box.max.z - box.min.z;
  const longest = Math.max(w, h, l, 1e-6);
  geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  geometry.scale(1 / Math.max(w, 1e-6), 1 / Math.max(h, 1e-6), 1 / Math.max(l, 1e-6));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  addLifeMasks(geometry, species);
  const material = (Array.isArray(src.material) ? src.material[0] : src.material) as THREE.MeshStandardMaterial | undefined;
  const map = material?.map ?? null;
  if (map !== null) map.colorSpace = THREE.SRGBColorSpace;
  return { geometry, map, aspect: [w / longest, h / longest, l / longest], tint: def.tint };
}
