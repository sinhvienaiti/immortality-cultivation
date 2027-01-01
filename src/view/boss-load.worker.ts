import { packedGlb, splitGlb, roughnessPicture, type GlbPicture, type UnpackedGlb, type UnpackOptions } from "./glb-unpack";
import { packChannels } from "./model-rg";
import { neckTube, type NeckTubeInput } from "./neck-tube";
import { fitSize } from "./xiangliu-fx/preload";

/** The boss load's heavy, picture-free arithmetic: files taken apart, maps decoded and resized, necks welded. */
export type BossJob = { id: number; unpack: string; options: UnpackOptions } | { id: number; neck: NeckTubeInput } | { id: number; read: string } | { id: number; decode: string; flipY: boolean; resize?: number };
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

export type UnpackResult = UnpackedGlb | { missing: string } | null;

async function unpack(url: string, { maxSize = Infinity, channels = false }: UnpackOptions): Promise<UnpackResult> {
  const file = await fetchBytes(url), packed = packedGlb(file), parts = packed ?? splitGlb(file);
  if (!parts) return null;
  let buffers: (ArrayBuffer | null)[] | undefined;
  if (packed) {
    const base = new URL(url, globalThis.location?.href);
    try {
      buffers = await Promise.all(packed.buffers.map(async ({ uri, byteLength }) => {
        const bytes = await fetchBytes(new URL(uri!, base).href);
        if (bytes.byteLength !== byteLength) throw new Error(`Wrong size: ${uri}`);
        return bytes;
      }));
    } catch (error) {
      // Let loadBlade fall back to the original. Three can silently accept missing maps.
      return { missing: String(error) };
    }
  }
  const rough = channels ? roughnessPicture(parts.json) : -1;
  const pictures = await Promise.all(parts.images.map(async ({ mime, at, length }, i): Promise<GlbPicture> => {
    const index = packed?.images[i]?.buffer;
    const source = buffers && index !== undefined ? buffers[index]! : file;
    if (buffers && index !== undefined) buffers[index] = null;
    if (mime === "image/ktx2") {
      const bytes = length === source.byteLength ? source : source.slice(at, at + length);
      return { mime, ...await hashed(bytes) };
    }
    const bytes = new Uint8Array(source, at, length);
    let bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    if (Math.max(bitmap.width, bitmap.height) > maxSize) {
      const { w, h } = fitSize(bitmap.width, bitmap.height, maxSize), full = bitmap;
      try { bitmap = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" }); } finally { full.close(); }
    }
    if (i !== rough) return { mime, bitmap };
    try { return { mime, bitmap, channels: packChannels(bitmap) }; } catch { return { mime, bitmap }; }
  }));
  return { glb: parts.glb, pictures, buffers };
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
      const bitmap = await createImageBitmap(await response.blob(), {
        imageOrientation: data.flipY ? "flipY" : "from-image", premultiplyAlpha: "none", colorSpaceConversion: "none",
        ...(data.resize ? { resizeWidth: data.resize, resizeHeight: data.resize, resizeQuality: "high" } : {}),
      });
      self.postMessage({ id: data.id, value: bitmap }, { transfer: [bitmap] });
      return;
    }
    if ("read" in data) {
      const file = await hashed(await fetchBytes(data.read));
      self.postMessage({ id: data.id, value: file }, { transfer: [file.bytes] });
      return;
    }
    const value = await unpack(data.unpack, data.options);
    if (!value || "missing" in value) {
      self.postMessage({ id: data.id, value });
      return;
    }
    const transfer: Transferable[] = [value.glb];
    for (const buffer of value.buffers ?? []) if (buffer) transfer.push(buffer);
    for (const picture of value.pictures) {
      if (picture?.bytes) transfer.push(picture.bytes);
      if (picture?.bitmap) transfer.push(picture.bitmap);
      if (picture?.channels) transfer.push(picture.channels.buffer);
    }
    self.postMessage({ id: data.id, value }, { transfer });
  } catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
};
