import * as THREE from "three";
import type { Sheaths } from "./storm-forge";
import { bakeBlades } from "./storm-bake";

export interface BladeData {
  half: number;
  index: THREE.TypedArray;
  attributes: { name: string; data: THREE.TypedArray; size: number }[];
}
export interface Batch {
  models: { fine: BladeData; plain: BladeData }[];
  outlines: Uint16Array;
}

function geometry({ half, index, attributes }: BladeData) {
  const result = new THREE.BufferGeometry();
  result.userData.half = half;
  result.setIndex(new THREE.BufferAttribute(index, 1));
  for (const { name, data, size } of attributes) result.setAttribute(name, new THREE.BufferAttribute(data, size));
  return result;
}

export async function readStormBlades(urls: string[], sheaths: Sheaths) {
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap !== "undefined") {
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL("./storm.worker.ts", import.meta.url), { type: "module" });
      const batch = await new Promise<Batch>((resolve, reject) => {
        worker!.onmessage = ({ data }) => data.error ? reject(Error(data.error)) : resolve(data);
        worker!.onerror = worker!.onmessageerror = reject;
        worker!.postMessage(urls);
      });
      sheaths.copy(batch.outlines);
      return batch.models.map(m => ({ fine: geometry(m.fine), plain: geometry(m.plain) }));
    } catch (error) {
      console.warn("Storm Swords: retrying on the page", error);
    } finally { worker?.terminate(); }
  }
  return bakeBlades(urls, sheaths);
}
