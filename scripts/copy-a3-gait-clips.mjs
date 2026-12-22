// A3 gait clips for the in-game Animator (src/view/anim/hero-a3-animator.ts): Walk, Jog and Sprint (the Animator uses Walk and Jog) from the
// Mesh2Motion human set (CC0, docs/games/THIRD_PARTY.md) in art-src/lab/anim/, every other clip dropped and the
// unused accessors and buffer views pruned, written to the ignored public/assets/** (media never goes into Git).
// No dependencies: the GLB is read and rewritten here. Run: node scripts/copy-a3-gait-clips.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const ignore = await readFile(resolve(root, ".gitignore"), "utf8");
if (!/^public\/assets\/\*\*\s*$/m.test(ignore)) throw new Error("public/assets/** must remain ignored");
const src = resolve(root, "art-src/lab/anim/human-base-animations.glb");
const out = resolve(root, "public/assets/immortality-cultivation/hero/anim/a3-gait.glb");
const KEEP = new Set(["Walk", "Jog", "Sprint"]);

const glb = await readFile(src);
if (glb.readUInt32LE(0) !== 0x46546c67) throw new Error("not a GLB");
const jsonLen = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
const binStart = 20 + jsonLen + 8;
const bin = glb.subarray(binStart, binStart + glb.readUInt32LE(20 + jsonLen));

json.animations = (json.animations ?? []).filter((a) => KEEP.has(a.name));
if (json.animations.length !== KEEP.size) throw new Error("gait clips missing");

// Accessors still referenced (meshes, skins, kept animations), then their buffer views; everything renumbered.
const usedAcc = new Set();
for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
  for (const a of Object.values(prim.attributes)) usedAcc.add(a);
  if (prim.indices !== undefined) usedAcc.add(prim.indices);
  for (const t of prim.targets ?? []) for (const a of Object.values(t)) usedAcc.add(a);
}
for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) usedAcc.add(skin.inverseBindMatrices);
for (const anim of json.animations) for (const s of anim.samplers) { usedAcc.add(s.input); usedAcc.add(s.output); }
const accMap = new Map();
const accessors = [];
(json.accessors ?? []).forEach((a, i) => { if (usedAcc.has(i)) { accMap.set(i, accessors.length); accessors.push(a); } });
const usedView = new Set(accessors.map((a) => a.bufferView).filter((v) => v !== undefined));
for (const img of json.images ?? []) if (img.bufferView !== undefined) usedView.add(img.bufferView);
const viewMap = new Map();
const views = [];
const chunks = [];
let offset = 0;
(json.bufferViews ?? []).forEach((v, i) => {
  if (!usedView.has(i)) return;
  const data = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  const pad = (4 - (offset % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
  viewMap.set(i, views.length);
  views.push({ ...v, buffer: 0, byteOffset: offset });
  chunks.push(data);
  offset += data.length;
});
for (const a of accessors) if (a.bufferView !== undefined) a.bufferView = viewMap.get(a.bufferView);
for (const img of json.images ?? []) if (img.bufferView !== undefined) img.bufferView = viewMap.get(img.bufferView);
const remap = (i) => accMap.get(i);
for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
  for (const k of Object.keys(prim.attributes)) prim.attributes[k] = remap(prim.attributes[k]);
  if (prim.indices !== undefined) prim.indices = remap(prim.indices);
  for (const t of prim.targets ?? []) for (const k of Object.keys(t)) t[k] = remap(t[k]);
}
for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = remap(skin.inverseBindMatrices);
for (const anim of json.animations) for (const s of anim.samplers) { s.input = remap(s.input); s.output = remap(s.output); }
json.accessors = accessors;
json.bufferViews = views;
const binOut = Buffer.concat([...chunks, Buffer.alloc((4 - (offset % 4)) % 4)]);
json.buffers = [{ byteLength: binOut.length }];

let jsonBuf = Buffer.from(JSON.stringify(json), "utf8");
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binOut.length, 8);
const chunkHead = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
await mkdir(dirname(out), { recursive: true });
await writeFile(out, Buffer.concat([header, chunkHead(jsonBuf.length, 0x4e4f534a), jsonBuf, chunkHead(binOut.length, 0x004e4942), binOut]));
console.log("wrote", out, json.animations.map((a) => a.name), `${(binOut.length / 1024).toFixed(0)} KiB`);
