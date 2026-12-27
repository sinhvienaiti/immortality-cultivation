import { createHash } from "node:crypto";
import { Session } from "node:inspector/promises";
import type { HeapProfiler } from "node:inspector";
import * as T from "three";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";

// Attribute allocations inside Three to the closest view frame on the stack.
// Include nursery garbage, not only objects still alive after frame 600.
export async function sample() {
  const session = new Session();
  session.connect();
  const options = { samplingInterval: 32768, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true };
  await session.post("HeapProfiler.startSampling", options);
  return async () => {
    const { profile } = await session.post("HeapProfiler.stopSampling");
    session.disconnect();
    const bytes: Record<string, number> = {};
    function visit(n: HeapProfiler.SamplingHeapProfileNode, parent = "") {
      const frame = n.callFrame, file = frame.url.split("/src/view/")[1];
      if (frame.url.includes("/tests/")) parent = "";
      const key = file ? file + ":" + frame.functionName + "@" + (frame.lineNumber + 1) : parent;
      if (key && n.selfSize) bytes[key] = (bytes[key] ?? 0) + n.selfSize;
      for (const c of n.children ?? []) visit(c, key);
    }
    visit(profile.head);
    return bytes;
  };
}

// Compare full precision transforms, live instance buffers and uniform values.
// Texture identities use their file/shape, not random UUIDs.
export function frameHash(scene: T.Scene, camera: T.Camera, passes: Pass[], offscreen: Set<T.Object3D>) {
  const h = createHash("sha256"), seen = new Set<T.Material>();
  const values = new Float64Array(4096);
  let used = 0;
  const flush = () => { h.update(Buffer.from(values.buffer, 0, used * 8)); used = 0; };
  function value(v: unknown) {
    if (typeof v === "number") { values[used++] = v; if (used === values.length) flush(); }
    else if (v instanceof T.Texture) {
      h.update("map:" + v.name + ":" + v.image?.width + ":" + v.image?.height);
      const data: unknown = v instanceof T.DataTexture ? v.image.data : null;
      if (data instanceof Float32Array && data.length <= 65536) value(data);
    }
    else if (v instanceof T.Matrix4 || v instanceof T.Matrix3) value(v.elements);
    else if (v instanceof T.Vector2 || v instanceof T.Vector3 || v instanceof T.Vector4 || v instanceof T.Color || v instanceof T.Quaternion) value(v.toArray());
    else if (Array.isArray(v)) { value(v.length); for (const item of v) value(item); }
    else if (ArrayBuffer.isView(v)) h.update(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    else if (v && typeof v === "object") for (const [key, item] of Object.entries(v)) { h.update(key); value(item); }
    else h.update(String(v));
  }
  function material(m: T.Material) {
    if (seen.has(m)) return;
    seen.add(m);
    if (m instanceof T.ShaderMaterial) for (const [k, u] of Object.entries(m.uniforms)) { h.update(k); value(u?.value); }
  }
  function node(o: T.Object3D) {
    h.update(o.name); value(o.visible); value(o.matrix); value(o.matrixWorld);
    if (o instanceof T.InstancedMesh) { value(o.count); value(o.instanceMatrix.array.subarray(0, 16 * o.count)); }
    const g = (o as T.Mesh).geometry;
    if (g && o.name.startsWith("space-cut-")) {
      for (const attr of Object.values(g.attributes)) value(attr.array);
    }
    if (g instanceof T.InstancedBufferGeometry && g.attributes.i0 && g.attributes.i2) {
      value(g.instanceCount);
      for (const attr of Object.values(g.attributes)) if (attr instanceof T.InstancedBufferAttribute)
        value(attr.array.subarray(0, attr.itemSize * g.instanceCount));
    }
    if (g instanceof T.InstancedBufferGeometry && g.attributes.iA && g.attributes.iB) {
      value(g.instanceCount);
      for (const attr of [g.attributes.iA, g.attributes.iB]) value(attr.array.subarray(0, attr.itemSize * g.instanceCount));
    }
    const m = (o as T.Mesh).material;
    if (Array.isArray(m)) m.forEach(material); else if (m) material(m);
  }
  scene.updateMatrixWorld(); scene.traverse(node); node(camera); value(camera.projectionMatrix);
  for (const p of passes) for (const v of Object.values(p)) {
    if (v instanceof T.Material) material(v);
    if (v instanceof T.Scene && v !== scene) v.traverse(node);
  }
  offscreen.forEach(node);
  flush(); return h.digest("hex");
}

// Count frames with each kind of temporary and retain the heaviest call sites.
export function expressions() {
  const rows = { array: new Set<number>(), vector: new Set<number>(), string: new Set<number>() };
  const sites = { array: new Map<string, number>(), vector: new Map<string, number>(), string: new Map<string, number>() };
  let frame = 0;
  const key = "__skillExpr";
  Reflect.set(globalThis, key, (v: unknown, site: string) => {
    const kind = Array.isArray(v) ? "array" : typeof v === "string" ? "string" :
      v instanceof T.Vector2 || v instanceof T.Vector3 || v instanceof T.Vector4 ? "vector" : undefined;
    if (!kind) return;
    rows[kind].add(frame);
    sites[kind].set(site, (sites[kind].get(site) ?? 0) + 1);
  });
  return {
    tick(i: number) { frame = i; },
    stop(id: string) {
      Reflect.deleteProperty(globalThis, key);
      for (const kind of Object.keys(rows) as (keyof typeof rows)[]) {
        const all = [...sites[kind]].sort((a, b) => b[1] - a[1]);
        console.log("EXPR", id, kind, rows[kind].size, all.reduce((n, [, x]) => n + x, 0), JSON.stringify(all.slice(0, 5)));
      }
      // Guard the measured inner loops, without pinning line numbers or V8 byte samples.
      for (const kind of [sites.array, sites.vector]) for (const [site, count] of kind) {
        if (count > 10000 && /(?:^|\/)(kunpeng-flight|gale4-clouds|one-thought-world|heaven-bell-guard|sword-galaxy-v6|sword-guard-v17-kit|light-sword\/kit)\.ts:/.test(site))
          throw Error("Temporary values at " + site + " x " + count);
      }
    },
  };
}
