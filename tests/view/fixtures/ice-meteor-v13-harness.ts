/** Runs the lab's IceMeteorV13 without a GPU: loaders are stubbed, every instance the GPU would read is hashed. */
import { createHash } from "node:crypto";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { IceMeteorV13 } from "../../../src/lab/ice-meteor-v13";

export const round = (v: number): number => Math.round(v * 1e9) / 1e9;

/** Textures and stones without a DOM or network. Returns the URLs asked for and an undo. */
export function stubLoaders(): { urls: string[]; restore: () => void } {
  const urls: string[] = [];
  const load = THREE.TextureLoader.prototype.load, loadAsync = GLTFLoader.prototype.loadAsync;
  THREE.TextureLoader.prototype.load = function (url, onLoad) {
    const texture = new THREE.Texture(); urls.push(url); queueMicrotask(() => onLoad?.(texture as never)); return texture as never;
  };
  GLTFLoader.prototype.loadAsync = async function (url) {
    urls.push(url);
    const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, .8, 1.1), new THREE.MeshStandardMaterial()));
    return { scene } as never;
  };
  return { urls, restore: () => { THREE.TextureLoader.prototype.load = load; GLTFLoader.prototype.loadAsync = loadAsync; } };
}
export const fakeRenderer = (): THREE.WebGLRenderer => ({ initTexture() {}, capabilities: { maxTextureSize: 16384 }, properties: { has: () => false } }) as unknown as THREE.WebGLRenderer;

/** The lab's play camera: 55° down, 66 m from (0, 0, −6). */
export function labCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 1, 400), pitch = 55 * Math.PI / 180;
  camera.position.set(0, 66 * Math.sin(pitch), -6 + 66 * Math.cos(pitch)); camera.lookAt(0, 0, -6); camera.updateMatrixWorld(true);
  return camera;
}

interface Inside {
  drops: { start: number; hit: number; seed: number; size: number; from: THREE.Vector3; to: THREE.Vector3 }[];
  art: { batches: { mesh: THREE.InstancedMesh }[] }; rocks: THREE.InstancedMesh[]; lamp: THREE.PointLight;
}
export const inside = (fx: object): Inside => fx as unknown as Inside;

/** Hash of every live instance, the stones and the lamp. */
export function digest(fx: object): string {
  const { art, rocks, lamp } = inside(fx), h = createHash("sha256");
  const add = (a: ArrayLike<number>, n: number): void => { h.update(Buffer.from(Float32Array.from(a).buffer, 0, n * 4)); };
  for (const { mesh } of art.batches) {
    h.update(mesh.name + ":" + mesh.count);
    if (!mesh.count) continue;
    add(mesh.instanceMatrix.array, mesh.count * 16); add(mesh.geometry.getAttribute("tone").array, mesh.count * 4);
  }
  for (const m of rocks) { h.update("rock:" + m.count); if (m.count) add(m.instanceMatrix.array, m.count * 16); }
  if (lamp.intensity > 0) add([...lamp.position, lamp.intensity], 4);
  return h.digest("hex").slice(0, 16);
}

/** Two consecutive casts at 60 Hz: the 41 strikes, the callbacks and a hash each 11 ticks. */
export async function labCasts(reduced = false) {
  const stub = stubLoaders();
  try {
    const impacts: number[][] = [], launches: number[] = [], layer = new THREE.Group();
    let tick = 0;
    const fx = new IceMeteorV13({ layer, camera: labCamera(), hand: out => { out.set(.4, 1.6, -.3); }, release: () => { launches.push(-tick); },
      impact: (k, x, z) => { impacts.push([k, tick, round(x), round(z)]); } }, reduced, fakeRenderer(), () => { launches.push(tick); });
    await fx.ready;
    const casts = [];
    for (let n = 0; n < 2; n += 1) {
      impacts.length = launches.length = tick = 0;
      fx.cast();
      const strikes = inside(fx).drops.map(d => [d.start, d.hit, d.seed, d.size, d.to.x, d.to.z, d.from.x, d.from.y, d.from.z].map(round));
      const frames: string[] = [], audio: number[] = [];
      for (tick = 1; fx.time >= 0 && tick < 700; tick += 1) {
        fx.update(1 / 60);
        if (tick % 11 === 0 && fx.time >= 0) { frames.push(digest(fx)); audio.push(round(fx.audioTime())); }
      }
      casts.push({ strikes, impacts: impacts.map(i => [...i]), launches: [...launches], end: tick - 1, frames, audio });
    }
    fx.dispose();
    return casts;
  } finally { stub.restore(); }
}
