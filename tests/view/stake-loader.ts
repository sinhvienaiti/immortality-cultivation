import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { vi } from "vitest";
import { STAKE_SWORD } from "../../src/view/sword-stakes";

/** Keep the actual GLB geometry, axes and material. Only image decoding needs a browser. */
export async function stakeLoader() {
  const bytes = readFileSync("public" + STAKE_SWORD);
  const loader = new GLTFLoader().register(() => ({ name: "test-images", loadTexture: async () => new THREE.Texture() }));
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
  const texture = new THREE.Texture();
  return {
    scene, texture,
    sword: vi.fn(async (_url: string) => scene),
    disc: vi.fn(async (_url: string) => texture),
  };
}
