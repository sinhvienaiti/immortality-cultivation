import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/** Decode the published model, substituting only the browser's image decoder. */
export async function postLoader(url: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: "test-images", loadTexture: async () => new THREE.Texture() }));
  return (await loader.parseAsync(Uint8Array.from(readFileSync("public" + url)).buffer, "")).scene;
}

export const flushPosts = () => new Promise(resolve => setImmediate(resolve));
export type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
export const gem = (group: THREE.Object3D) => group.getObjectByName("top") as Part;
