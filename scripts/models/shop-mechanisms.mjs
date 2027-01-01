// Run from the game folder: node scripts/models/shop-mechanisms.mjs
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { importDependency } from "../../../../scripts/models/lib/options.mjs";

const load = name => importDependency(name, resolve("../space-typing"));
const { NodeIO } = await load("@gltf-transform/core");
const { ALL_EXTENSIONS } = await load("@gltf-transform/extensions");
const { meshopt } = await load("@gltf-transform/functions");
const { MeshoptEncoder } = await load("meshoptimizer");
const { default: sharp } = await load("sharp");
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const out = "public/assets/immortality-cultivation/mechanisms";
await mkdir(out, { recursive: true });
for (const id of ["loi-phu-tru", "phong-an-vong"]) {
  const doc = await io.read(`art-src/3d/mechanisms/xa305/${id}.glb`);
  // Full chroma resolution matters for packed metal/roughness and tangent normals.
  for (const texture of doc.getRoot().listTextures()) {
    const bytes = await sharp(texture.getImage()).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toBuffer();
    texture.setImage(bytes).setMimeType("image/jpeg");
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeTexcoord: 16 }));
  const path = `${out}/${id}.glb`;
  await io.write(path, doc);
  console.log(path, (await stat(path)).size, "bytes");
}
