import { backstage } from "../../backstage";
import * as THREE from "three";
import { forMatch } from "../../match-resources";
import { cloud, flat, volume, cloudSteps, flatSteps, volumeSteps } from "./grain-data";

let plane: Uint8Array<ArrayBuffer> | undefined, cube: Uint8Array<ArrayBuffer> | undefined;
let heaps: Uint8Array<ArrayBuffer> | undefined;
let job: Promise<void> | undefined, clouds: Promise<void> | undefined;

export const usesFilmGrain = (skill: string): boolean => skill === "nhat-niem" || skill === "mua-kiem" ||
  skill === "van-phong-van" || skill === "thien-thach";

/** A single CPU copy per page. No Three resources cross a match boundary via the worker. */
export async function prepareGrain(skill?: string): Promise<void> {
  job ??= bake("grain");
  if (skill === "van-phong-van") clouds ??= bake("cloud");
  if (skill === "thien-thach") {
    // Import only for Meteor Fall. Failure leaves the normal synchronous builder available.
    await import("./meteor/stone-cache").then(m => m.prepareStones()).catch(() => {});
  }
  await job;
  if (skill === "van-phong-van") await clouds;
}

async function bake(kind: "grain" | "cloud"): Promise<void> {
  if (typeof Worker !== "undefined") await new Promise<void>(resolve => {
    let worker: Worker;
    try { worker = new Worker(new URL("./grain.worker.ts", import.meta.url), { type: "module" }); }
    catch { resolve(); return; }
    const finish = () => { worker.terminate(); resolve(); };
    worker.onerror = worker.onmessageerror = finish;
    worker.onmessage = ({ data }) => {
      if (kind === "cloud") heaps ??= data.heaps;
      else {
        plane ??= data.plane;
        if (!grain3) cube = data.cube;
      }
      finish();
    };
    try { worker.postMessage(kind); } catch { finish(); }
  });
  // A blocked module worker must not put the entire field back on one frame.
  if (kind === "cloud") heaps ??= await backstage.steps(cloudSteps());
  else {
    plane ??= await backstage.steps(flatSteps(256));
    if (!grain3 && !cube) cube = await backstage.steps(volumeSteps());
  }
}

export function cloudPixels() { return heaps ??= cloud(); }

export function grainPixels(size: number) {
  return size === 256 ? plane ??= flat(size) : flat(size);
}

/** 64³ tileable: R smooth fbm, G billows (1 on the bumps, 0 in the creases), B fine billows, A ridged threads. Built once. */
let grain3: THREE.Data3DTexture | null = null;
export function volumeNoise(): THREE.Data3DTexture {
  if (grain3) return forMatch(grain3);
  const S = 64, px = cube ?? volume();
  cube = undefined;
  const t = new THREE.Data3DTexture(px, S, S, S);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return forMatch(grain3 = t);
}

