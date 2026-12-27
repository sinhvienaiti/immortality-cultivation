import { splitGlb, roughnessPicture, type GlbPicture, type UnpackedGlb, type UnpackOptions } from "./glb-unpack";
import { packChannels } from "./model-rg";
import { neckTube, type NeckTubeInput } from "./neck-tube";
import { fitSize } from "./xiangliu-fx/preload";

/** The boss load's heavy, picture-free arithmetic: files taken apart, maps decoded and resized, necks welded. */
export type BossJob = { id: number; unpack: string; options: UnpackOptions } | { id: number; neck: NeckTubeInput } | { id: number; read: string } | { id: number; decode: string; flipY: boolean };
export interface ReadFile { bytes: ArrayBuffer; key?: string }

async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.arrayBuffer();
}
/** A KTX2 file with the SHA-256 the transcoder pool shares it by. */
async function hashed(bytes: ArrayBuffer): Promise<ReadFile> {
  if (!globalThis.crypto?.subtle) return { bytes };
  return { bytes, key: String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))) };
}

async function unpack(url: string, { maxSize = Infinity, channels = false }: UnpackOptions): Promise<UnpackedGlb | null> {
  const file = await fetchBytes(url), parts = splitGlb(file);
  if (!parts) return null;
  const rough = channels ? roughnessPicture(parts.json) : -1;
  const pictures = await Promise.all(parts.images.map(async ({ mime, at, length }, i): Promise<GlbPicture> => {
    const bytes = file.slice(at, at + length);
    if (mime === "image/ktx2") return { mime, ...await hashed(bytes) };
    let bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    if (Math.max(bitmap.width, bitmap.height) > maxSize) {
      const { w, h } = fitSize(bitmap.width, bitmap.height, maxSize), full = bitmap;
      try { bitmap = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" }); } finally { full.close(); }
    }
    if (i !== rough) return { mime, bitmap };
    try { return { mime, bitmap, channels: packChannels(bitmap) }; } catch { return { mime, bitmap }; }
  }));
  return { glb: parts.glb, pictures };
}

self.onmessage = async ({ data }: MessageEvent<BossJob>) => {
  try {
    if ("neck" in data) {
      const tube = neckTube(data.neck);
      self.postMessage({ id: data.id, value: tube }, { transfer: [tube.rest.buffer, tube.uv.buffer, tube.normal.buffer, tube.index.buffer] });
      return;
    }
    if ("decode" in data) {
      const response = await fetch(data.decode, { cache: "force-cache" });
      if (!response.ok) throw new Error(`${response.status} ${data.decode}`);
      const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: data.flipY ? "flipY" : "from-image", premultiplyAlpha: "none", colorSpaceConversion: "none" });
      self.postMessage({ id: data.id, value: bitmap }, { transfer: [bitmap] });
      return;
    }
    if ("read" in data) {
      const file = await hashed(await fetchBytes(data.read));
      self.postMessage({ id: data.id, value: file }, { transfer: [file.bytes] });
      return;
    }
    const value = await unpack(data.unpack, data.options), transfer: Transferable[] = value ? [value.glb] : [];
    for (const picture of value?.pictures ?? []) {
      if (picture?.bytes) transfer.push(picture.bytes);
      if (picture?.bitmap) transfer.push(picture.bitmap);
      if (picture?.channels) transfer.push(picture.channels.buffer);
    }
    self.postMessage({ id: data.id, value }, { transfer });
  } catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
};
