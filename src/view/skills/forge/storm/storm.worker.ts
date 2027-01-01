import type * as THREE from "three";
import { bakeBlades } from "./storm-bake";
import type { Batch, BladeData } from "./storm-blades";
import { Sheaths } from "./storm-forge";

self.onmessage = async ({ data }: MessageEvent<string[]>) => {
  try {
    const sheaths = new Sheaths();
    const blades = await bakeBlades(data, sheaths);
    const outlines = sheaths.texture.image.data as unknown as Uint16Array;
    const transfer: Transferable[] = [outlines.buffer as ArrayBuffer];
    function pack(g: THREE.BufferGeometry): BladeData {
      const index = g.index!.array;
      const attributes = Object.entries(g.attributes).map(([name, a]) => ({ name, data: a.array, size: a.itemSize }));
      transfer.push(index.buffer as ArrayBuffer, ...attributes.map(a => a.data.buffer as ArrayBuffer));
      return { half: g.userData.half, index, attributes };
    }
    const models = blades.map(m => ({ fine: pack(m.fine), plain: pack(m.plain) }));
    self.postMessage({ models, outlines } satisfies Batch, { transfer });
  } catch (error) { self.postMessage({ error: String(error) }); }
};
