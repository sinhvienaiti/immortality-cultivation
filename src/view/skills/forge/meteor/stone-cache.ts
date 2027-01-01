import { backstage } from "../../../backstage";
import * as THREE from "three";
import { boulders, fragments, stoneSteps, type bakeStones, type StoneMesh } from "./stone-data";

let whole: THREE.BufferGeometry[] | undefined;
let broken: StoneMesh[] | undefined;
let task: Promise<void> | undefined;

function restore(mesh: StoneMesh, source?: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  // All four pieces share the uncut stone's index and original position.
  g.setIndex(source?.index ?? new THREE.BufferAttribute(mesh.index, 1));
  for (const { name, data, size } of mesh.attributes) {
    g.setAttribute(name, name === "aO" && source ? source.getAttribute("position") : new THREE.BufferAttribute(data, size));
  }
  return g;
}

export function prepareStones() {
  if (whole) return;
  return task ??= load();
}

async function load() {
  if (typeof Worker !== "undefined") await new Promise<void>(resolve => {
    let worker: Worker;
    try { worker = new Worker(new URL("./stone.worker.ts", import.meta.url), { type: "module" }); }
    catch { resolve(); return; }
    const finish = () => { worker.terminate(); resolve(); };
    worker.onerror = worker.onmessageerror = finish;
    worker.onmessage = ({ data }: MessageEvent<ReturnType<typeof bakeStones>["data"]>) => {
      if (!whole) {
        whole = data.whole.map(mesh => restore(mesh));
        broken = data.broken;
      }
      finish();
    };
  });
  if (whole) return;
  const { data } = await backstage.steps(stoneSteps());
  if (!whole) {
    whole = data.whole.map(mesh => restore(mesh));
    broken = data.broken;
  }
}

export function stones() { return whole ??= boulders(); }

// The split mesh belongs to its own scene. Keep only immutable CPU arrays between matches.
export function splitStones(source: THREE.BufferGeometry) {
  return broken && source === whole?.[1] ? broken.map(mesh => restore(mesh, source)) : fragments(source);
}
