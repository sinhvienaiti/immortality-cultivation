import type { CompressedTexture, Source } from "three";
import type { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { textureTranscoder } from "../kit/three/model-loader";

const configured = new WeakSet<KTX2Loader>();
/** Buffers whose SHA-256 a worker has taken already: hashing here would copy the file on the main thread again. */
const digests = new WeakMap<ArrayBuffer, string>();
export function knownDigest(buffer: ArrayBuffer, key: string): void { digests.set(buffer, key); }

/** A GLB creates new blob URLs even for byte-identical KTX2 maps. Join those
 * jobs before Three transfers their buffers. Each caller owns its sampler.
 * Keeping the template by Source lets the last owner release all mip levels. */
export function shareTranscodes(loader: KTX2Loader): void {
  if (configured.has(loader)) return;
  configured.add(loader);
  const parse = loader.parse.bind(loader);
  const buffers = new WeakMap<ArrayBuffer, Promise<CompressedTexture>>();
  const pending = new Map<string, Promise<CompressedTexture>>();
  const sources = new Map<string, WeakRef<Source>>();
  const templates = new WeakMap<Source, CompressedTexture>();
  async function transcode(buffer: ArrayBuffer): Promise<CompressedTexture> {
    const decode = () => new Promise<CompressedTexture>((resolve, reject) => parse(buffer, resolve, reject));
    let key = digests.get(buffer);
    if (key === undefined) {
      if (!globalThis.crypto?.subtle) return decode();
      const digest = await crypto.subtle.digest("SHA-256", buffer);
      key = String.fromCharCode(...new Uint8Array(digest));
    }
    const source = sources.get(key)?.deref();
    const template = source && templates.get(source);
    if (template) return template;
    const active = pending.get(key);
    if (active) return active;
    const job = decode();
    pending.set(key, job);
    try {
      const map = await job;
      sources.set(key, new WeakRef(map.source));
      templates.set(map.source, map);
      return map;
    } finally { pending.delete(key); }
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
    loader.setWorkerLimit(Math.max(2, Math.min(8, navigator.hardwareConcurrency - 2 || 4)));
    return loader.init();
  }).catch(error => console.warn("Basis preload failed", error));
}
