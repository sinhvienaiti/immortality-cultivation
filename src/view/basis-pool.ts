import { selectLevels, textureTier } from "./texture-budget";
import { FileLoader, type CompressedTexture, type Source } from "three";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { textureTranscoder } from "../kit/three/model-loader";

const configured = new WeakSet<KTX2Loader>();
/** Buffers whose SHA-256 a worker has taken already: hashing here would copy the file on the main thread again. */
const digests = new WeakMap<ArrayBuffer, string>();
export function knownDigest(buffer: ArrayBuffer, key: string): void { digests.set(buffer, key); }

// KTX2Loader.parse receives only bytes. Mark the particular request, never
// change the pool's tier while other textures are being decoded.
const fullSize = new WeakSet<ArrayBuffer>();
export async function loadFullMap(loader: KTX2Loader, file: string): Promise<CompressedTexture> {
  const reader = new FileLoader(loader.manager).setResponseType("arraybuffer").setWithCredentials(loader.withCredentials);
  const data = await reader.loadAsync(file);
  if (!(data instanceof ArrayBuffer)) throw new Error("Expected KTX2 bytes");
  fullSize.add(data);
  return new Promise((resolve, reject) => loader.parse(data, resolve, reject));
}

// Our single-face UASTC files use independent Zstd blocks ordered
// smallest first. Keep their original offsets and metadata. Shortening
// the level table before Basis runs avoids decoding discarded levels.
export function mipInput(buffer: ArrayBuffer, limit: number): ArrayBuffer {
  if (!Number.isFinite(limit) || buffer.byteLength < 128) return buffer;
  const view = new DataView(buffer);
  const u = (i: number) => view.getUint32(i, true);
  if (u(0) !== 0x58544bab || u(4) !== 0xbb303220 || u(8) !== 0x0a1a0a0d ||
      u(12) || u(28) || u(32) || u(36) !== 1 || u(44) !== 2 || u(64) || u(68)) return buffer;
  const levels = u(40), indexEnd = 80 + 24 * levels;
  if (levels < 2 || levels > 32 || indexEnd > buffer.byteLength || u(48) < indexEnd ||
      u(48) + u(52) > buffer.byteLength || u(52) < 16 || view.getUint8(u(48) + 12) !== 166) return buffer;
  let w = u(20), h = u(24), skip = 0;
  while (Math.max(w, h) > limit && skip + 1 < levels) {
    w = Math.max(1, w >>> 1); h = Math.max(1, h >>> 1); skip++;
  }
  if (!skip || w % 4 || h % 4) return buffer;
  let end = buffer.byteLength;
  const metadata = Math.max(u(48) + u(52), u(56) + u(60));
  for (let i = 80; i < indexEnd; i += 24) {
    if (u(i + 4) || u(i + 12) || u(i) < metadata || !u(i + 8) || u(i) + u(i + 8) > end) return buffer;
    end = u(i);
  }
  const first = 80 + skip * 24;
  const out = buffer.slice(0, u(first) + u(first + 8));
  const head = new DataView(out);
  head.setUint32(20, w, true); head.setUint32(24, h, true); head.setUint32(40, levels - skip, true);
  new Uint8Array(out).copyWithin(80, first, indexEnd).fill(0, indexEnd - skip * 24, indexEnd);
  return out;
}

/** A GLB creates new blob URLs even for byte-identical KTX2 maps. Join those
 * jobs before Three transfers their buffers. Each caller owns its sampler.
 * Keeping the template by Source lets the last owner release all mip levels. */
export function shareTranscodes(loader: KTX2Loader): void {
  if (configured.has(loader)) return;
  configured.add(loader);
  const parse = loader.parse.bind(loader);
  // Basis keeps the peak WASM heap of each worker. Recycle idle workers
  // between batches, keeping the loader, worker factory and live textures.
  let idle: ReturnType<typeof setTimeout> | undefined;
  function retire() {
    const pool = loader.workerPool;
    if (pool && pool.workerStatus === 0 && !pending.size) pool.dispose();
  }
  const buffers = new WeakMap<ArrayBuffer, Promise<CompressedTexture>>();
  const pending = new Map<string, Promise<CompressedTexture>>();
  const sources = new Map<string, WeakRef<Source>>();
  const templates = new WeakMap<Source, CompressedTexture>();
  async function transcode(buffer: ArrayBuffer): Promise<CompressedTexture> {
    const tier = textureTier();
    const limit = tier === "ultra" ? Infinity : tier === "high" ? 1024 : tier === "medium" ? 512 : 256;
    const header = new DataView(buffer);
    const large = buffer.byteLength >= 28 && Math.max(header.getUint32(20, true), header.getUint32(24, true)) > 2048;
    const bound = fullSize.has(buffer) ? Infinity : large ? limit * 2 : limit;
    const decode = (input: ArrayBuffer) => new Promise<CompressedTexture>((resolve, reject) => parse(input, resolve, reject));
    let key = digests.get(buffer);
    if (key === undefined) {
      if (!globalThis.crypto?.subtle) {
        // Plain HTTP on a LAN has no subtle crypto. Keep the same size
        // budget even when content-based deduplication is unavailable.
        const map = await decode(buffer);
        selectLevels(map, bound);
        return map;
      }
      const digest = await crypto.subtle.digest("SHA-256", buffer);
      key = String.fromCharCode(...new Uint8Array(digest));
    }
    key = tier + ":" + bound + ":" + key;
    const source = sources.get(key)?.deref();
    const template = source && templates.get(source);
    if (template) return template;
    const active = pending.get(key);
    if (active) return active;
    const input = mipInput(buffer, bound);
    const job = input === buffer ? decode(buffer) : decode(input).catch(() => decode(buffer));
    pending.set(key, job);
    try {
      const map = await job;
      // Also trim layouts that required a full decode.
      selectLevels(map, bound);
      sources.set(key, new WeakRef(map.source));
      templates.set(map.source, map);
      return map;
    } finally {
      pending.delete(key);
      if (!pending.size && loader.workerPool) {
        clearTimeout(idle);
        idle = setTimeout(retire, 1500);
      }
    }
  }
  loader.parse = (buffer, loaded, failed) => {
    let job = buffers.get(buffer);
    if (!job) {
      job = transcode(buffer);
      buffers.set(buffer, job);
    }
    void job.then(map => loaded?.(map.clone())).catch(failed);
  };
}

/** Begin the WASM fetch during stage imports. Leave cores for layout and rendering. */
export function primeBasis(): void {
  void textureTranscoder()?.then(loader => {
    if (configured.has(loader)) return;
    shareTranscodes(loader);
    loader.setWorkerLimit(Math.max(2, Math.min(3, navigator.hardwareConcurrency - 2 || 4)));
    return loader.init();
  }).catch(error => console.warn("Basis preload failed", error));
}
