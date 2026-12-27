import * as THREE from "three";

// These fixed GLBs each have one material set. Share storage, never the disposable
// texture wrapper or the material (per-instance uniforms and transforms differ).
const sources = new Map<string, WeakRef<THREE.Source>>();
function shareModelSource(key: string, map: THREE.Texture): void {
  const cached = sources.get(key)?.deref();
  if (cached) map.source = cached;
  else sources.set(key, new WeakRef(map.source));
}

/** Channels the boss loader's worker packed beside the decoded picture. */
const packedChannels = new WeakMap<ImageBitmap, Uint8Array>();
export function knownChannels(image: ImageBitmap, bytes: Uint8Array): void { packedChannels.set(image, bytes); }

function readChannels(image: ImageBitmap): Promise<Uint8Array | null> {
  const known = packedChannels.get(image);
  if (known) return Promise.resolve(known);
  return new Promise(resolve => {
    const worker = new Worker(new URL("./model-rg.worker.ts", import.meta.url), { type: "module" });
    const finish = (bytes: Uint8Array | null) => { worker.terminate(); resolve(bytes); };
    worker.onmessage = e => finish(e.data);
    worker.onerror = worker.onmessageerror = () => finish(null);
    // Clone, so a failed conversion can still upload the original.
    try { worker.postMessage(image); } catch { finish(null); }
  });
}

export async function prepareModelMaps(root: THREE.Object3D, url: string, model: "xiangliu" | "hero" | "taotie"): Promise<void> {
  const materials = new Set<THREE.MeshStandardMaterial>();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (m instanceof THREE.MeshStandardMaterial && m.roughnessMap) materials.add(m);
    }
  });
  if (materials.size !== 1) return;
  const [m] = [...materials];
  if (!m) return;
  // Compressed maps already retain G/B and the complete mip chain. Never mix their
  // Source with an ImageBitmap from the original GLB on a failed sidecar load.
  if (m.roughnessMap instanceof THREE.CompressedTexture) return;
  // Xiangliu closes its own bitmaps on teardown. Only share its packed typed arrays.
  if (model !== "xiangliu") {
    for (const slot of ["map", "normalMap", "roughnessMap"] as const) {
      const t = m[slot];
      if (t?.image) shareModelSource(url + ":" + slot, t);
    }
    if (model === "taotie") return;
  }
  const t = m.roughnessMap;
  if (!t || t !== m.metalnessMap || m.aoMap || t.format !== THREE.RGBAFormat ||
      t.type !== THREE.UnsignedByteType || t.colorSpace !== THREE.NoColorSpace ||
      typeof ImageBitmap === "undefined" || !(t.image instanceof ImageBitmap) ||
      typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return;
  const { width, height } = t.image;
  const key = url + ":rg:" + width + "x" + height;
  const packed = new THREE.DataTexture();
  packed.copy(t);
  packed.format = THREE.RGFormat;
  packed.unpackAlignment = 1;
  const cached = sources.get(key)?.deref();
  if (cached) packed.source = cached;
  else {
    const data = await readChannels(t.image).catch(() => null);
    if (!data) return;
    packed.source = new THREE.Source({ data, width, height });
    shareModelSource(key, packed);
  }
  packed.needsUpdate = true;
  m.roughnessMap = m.metalnessMap = packed;
  usePackedMetalness(m);
}

// Material.clone() resets shader hooks. Call this on the final Xiangliu material too.
export function usePackedMetalness(m: THREE.MeshStandardMaterial): void {
  if (m.metalnessMap?.format !== THREE.RGFormat) return;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <metalnessmap_fragment>",
      THREE.ShaderChunk.metalnessmap_fragment.replace("texelMetalness.b", "texelMetalness.r"));
  };
  m.customProgramCacheKey = () => key + "-metal-r";
}
