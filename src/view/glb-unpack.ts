/**
 * A GLB taken apart away from the main thread. GLTFLoader copies the file, the binary chunk, every image and its blob:
 * for a 49 MB king that held frames for tens of milliseconds. Here the pictures leave the file as their own buffers or
 * bitmaps, and what stays is a small GLB with the geometry, bones and clips.
 */
export interface GlbPicture {
  mime: string;
  /** KTX2 blocks, with the SHA-256 the transcoder pool shares them by. */
  bytes?: ArrayBuffer; key?: string;
  /** Anything else, decoded with GLTFLoader's own options, inside `maxSize`. */
  bitmap?: ImageBitmap;
  /** The metallic-roughness picture's two channels, when asked for. */
  channels?: Uint8Array<ArrayBuffer>;
}
export interface UnpackedGlb {
  glb: ArrayBuffer;
  pictures: (GlbPicture | null)[];
  /** External geometry, indexed as in the header. Image buffers leave as pictures instead. */
  buffers?: (ArrayBuffer | null)[];
}
export interface UnpackOptions { maxSize?: number; channels?: boolean }

interface View { buffer: number; byteOffset?: number; byteLength: number }
interface GlbJson {
  buffers?: { byteLength: number; uri?: string }[];
  bufferViews?: View[];
  images?: { bufferView?: number; mimeType?: string }[];
  textures?: { source?: number }[];
  materials?: { occlusionTexture?: unknown; pbrMetallicRoughness?: { metallicRoughnessTexture?: { index: number } } }[];
}
const JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942, MAGIC = 0x46546c67;

/** Only the JSON-only layout emitted for kings by tools/pack-large-glb.mjs.
 * Each picture owns a separate BIN, possibly followed by alignment bytes. */
export function packedGlb(file: ArrayBuffer) {
  const head = new DataView(file);
  if (file.byteLength < 20 || head.getUint32(0, true) !== MAGIC || head.getUint32(4, true) !== 2 ||
      head.getUint32(8, true) !== file.byteLength || head.getUint32(16, true) !== JSON_CHUNK ||
      head.getUint32(12, true) + 20 !== file.byteLength) return null;
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20))) as GlbJson;
  const { buffers, bufferViews, images } = json;
  if (!buffers?.length || !bufferViews || !images?.length ||
      buffers.some(b => !/^\.\.\/\.\.\/model-buffers\/[a-f0-9]{64}\.bin$/.test(b.uri ?? "") ||
        b.byteLength <= 0 || b.byteLength > 25 * 1024 * 1024)) return null;
  const used = new Set<number>();
  const pictures = [];
  for (const { bufferView, mimeType } of images) {
    const view = bufferView === undefined ? undefined : bufferViews[bufferView];
    if (!view || !mimeType || view.byteOffset || used.has(view.buffer) || !buffers[view.buffer] ||
        view.byteLength > buffers[view.buffer]!.byteLength) return null;
    used.add(view.buffer);
    pictures.push({ mime: mimeType, at: 0, length: view.byteLength, buffer: view.buffer });
  }
  if (bufferViews.filter(v => used.has(v.buffer)).length !== images.length) return null;
  return { glb: file, json, images: pictures, buffers };
}

/** The file without its pictures, and where each picture's bytes were. Null when the layout is not the usual one. */
export function splitGlb(file: ArrayBuffer): { glb: ArrayBuffer; json: GlbJson; images: { mime: string; at: number; length: number }[] } | null {
  const head = new DataView(file);
  if (file.byteLength < 28 || head.getUint32(0, true) !== MAGIC || head.getUint32(4, true) !== 2 || head.getUint32(16, true) !== JSON_CHUNK) return null;
  const jsonLength = head.getUint32(12, true), binHead = 20 + jsonLength;
  if (file.byteLength < binHead + 8 || head.getUint32(binHead + 4, true) !== BIN_CHUNK) return null;
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, jsonLength))) as GlbJson, body = binHead + 8;
  const views = json.bufferViews ?? [];
  if (json.buffers?.length !== 1 || json.buffers[0]!.uri !== undefined || !json.images?.length || json.images.some(image => image.bufferView === undefined || !image.mimeType)) return null;
  const images = json.images.map(image => { const view = views[image.bufferView!]!; return { mime: image.mimeType!, at: body + (view.byteOffset ?? 0), length: view.byteLength }; });
  const picture = new Set(json.images.map(image => image.bufferView!));
  let length = 0;
  const moved = views.map((view, i) => {
    if (picture.has(i)) return { ...view, byteOffset: 0, byteLength: 0 };
    const byteOffset = length; length += Math.ceil(view.byteLength / 8) * 8;
    return { ...view, byteOffset };
  });
  json.bufferViews = moved; json.buffers = [{ ...json.buffers[0]!, byteLength: length }];
  const text = new TextEncoder().encode(JSON.stringify(json)), textLength = Math.ceil(text.length / 4) * 4;
  const glb = new ArrayBuffer(20 + textLength + 8 + length), out = new DataView(glb), bytes = new Uint8Array(glb);
  out.setUint32(0, MAGIC, true); out.setUint32(4, 2, true); out.setUint32(8, glb.byteLength, true);
  out.setUint32(12, textLength, true); out.setUint32(16, JSON_CHUNK, true);
  bytes.fill(0x20, 20, 20 + textLength); bytes.set(text, 20);
  out.setUint32(20 + textLength, length, true); out.setUint32(24 + textLength, BIN_CHUNK, true);
  views.forEach((view, i) => {
    if (!picture.has(i)) bytes.set(new Uint8Array(file, body + (view.byteOffset ?? 0), view.byteLength), 28 + textLength + moved[i]!.byteOffset);
  });
  return { glb, json, images };
}

/** The picture that holds roughness and metalness, when the file has one material and nothing else reads that picture. */
export function roughnessPicture(json: GlbJson): number {
  const [material, more] = json.materials ?? [];
  if (!material || more || material.occlusionTexture) return -1;
  const index = material.pbrMetallicRoughness?.metallicRoughnessTexture?.index;
  return index === undefined ? -1 : json.textures?.[index]?.source ?? -1;
}
