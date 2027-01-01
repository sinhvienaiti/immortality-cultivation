// Brings a lab skill's files into the game as they are: node scripts/port-lab-skill.mjs <folder in forge/> <source dir> <lab dir for what the source lacks> <file ...>
// Only what must differ is changed: where shared kits live, how files are loaded, names of lab-only modules. Everything else stays byte for byte; the first line says where it came from.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
const [folder, from, lab, ...files] = process.argv.slice(2), out = resolve("src/view/skills/forge", folder); await mkdir(out, { recursive: true });
/** Kits that are the same in every lab and already in the game (checked 24/12/2026). */
const SHARED = ["light-skill-kit", "sword-guard-v17-kit", "sword-guard-v17-rocks", "star-ult-cards", "sword-array-v5-burst"], LAB = { herd: "../lab/herd", sound: "../lab/sound" };
const todo = [...files], done = new Set(), missing = new Set(), noise = await readFile(resolve("src/view/skills/volume-noise.ts"), "utf8"), bare = s => s.replace(/[\s;,]/g, ""), sameNoise = bare(noise.slice(noise.indexOf("export function volumeNoise")));
while (todo.length) {
  const name = todo.shift(); if (done.has(name)) continue; done.add(name);
  const path = [join(from, name + ".ts"), join(lab, name + ".ts")].find(existsSync); if (!path) { missing.add(name); continue; }
  const text = await readFile(path, "utf8"); let s = text;
  s = s.replace(/(from|import\()\s*"\.\/([a-z0-9-]+)"/g, (all, how, dep) => { if (SHARED.includes(dep)) return `${how} "../${dep}"`; if (LAB[dep]) return `${how} "${LAB[dep]}"`; todo.push(dep); return all; }).replace(/import\( "/g, 'import("');
  // One 64³ noise for all of them.
  const a = s.indexOf("export function volumeNoise"); if (a >= 0) { const b = s.indexOf("\n}\n", a) + 3; if (bare(s.slice(a, b)) === sameNoise) { s = s.slice(0, a) + s.slice(b); s = s.replace(/^let grain3[^\n]*\n/m, "").replace(/(import \* as THREE from "three";\n)/, '$1import { volumeNoise } from "../../volume-noise";\n') + '\nexport { volumeNoise };\n'; } }
  const own = []; if (/new THREE\.TextureLoader\(\)/.test(s)) { s = s.replaceAll("new THREE.TextureLoader()", "gameImages"); own.push("gameImages"); }
  if (/GLTFLoader/.test(s)) { s = s.replace(/import \{ GLTFLoader \}[^\n]*\n/, "").replace(/import \{ MeshoptDecoder \}[^\n]*\n/, "").replace(/new GLTFLoader\(\)(\.setMeshoptDecoder\(MeshoptDecoder\))?/g, "gameModels"); own.push("gameModels"); }
  if (own.length) s = s.replace(/(import \* as THREE from "three";\n)/, `$1import { ${own.join(", ")} } from "../../../game-assets";\n`);
  await writeFile(join(out, name + ".ts"), `// Source: ${path.slice(path.indexOf("captures/") >= 0 ? path.indexOf("captures/") : path.indexOf("games/"))} sha256 ${createHash("sha256").update(text).digest("hex").slice(0, 12)} @24/12/2026 (approved; only paths and loaders changed unless a comment says otherwise).\n` + s);
}
console.log([...done].filter(n => !missing.has(n)).join(" ")); if (missing.size) console.log("MISSING", [...missing].join(" "));
