// Owner-approved recipe §9; local media only, never required by the player build.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw new Error("Assets must stay ignored");
const elements = ["blood", "dark", "earth", "fire", "ice", "light", "poison", "star", "thunder", "void", "water", "wind", "wood", "metal"];
const source = resolve(root, "art-src/lab/vfx"), destination = resolve(root, "public/assets/immortality-cultivation/fx/formation");
const exists = async path => { try { return (await stat(resolve(source, path))).isFile(); } catch { return false; } };
const files = new Set(["ice-ult/dust.png", "ice-ult/glint.png"]);
for (const element of elements) {
  for (const layer of ["crack", "hex", "arcs"]) files.add(`sigils/${element === "metal" ? "" : element + "/"}${element}-${layer}.png`);
  const ring = `${element}/${element}-ring-burst`;
  const chosen = await exists(ring + ".atlas.png") && await exists(ring + ".json") ? ring : "ice/ice-ring-burst";
  // Keep the table's public URL stable when an element needs the ice fallback.
  for (const suffix of [".atlas.png", ".json"]) {
    await mkdir(dirname(resolve(destination, ring + suffix)), { recursive: true });
    await copyFile(resolve(source, chosen + suffix), resolve(destination, ring + suffix));
  }
}
for (const layer of ["core", "blades", "arcs"]) files.add(`sigils/sword/sword-${layer}.v1-try2.png`);
for (const path of files) await stat(resolve(source, path));
for (const path of files) { await mkdir(dirname(resolve(destination, path)), { recursive: true }); await copyFile(resolve(source, path), resolve(destination, path)); }
console.log(`Formation: ${files.size + elements.length * 2} approved library files copied.`);
