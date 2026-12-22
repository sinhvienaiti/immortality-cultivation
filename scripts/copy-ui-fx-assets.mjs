// HUD effects from Firefly source layers (owner 16/12/2026, "Ghép rồi chấm"): flipbook atlases built from
// art-src/lab/firefly-ui-2026-12-16/flipbook, converted to WebP into the ignored public/assets/**. Needs cwebp.
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("public/assets/** must remain ignored");
const src = resolve(root, "art-src/lab/firefly-ui-2026-12-16/flipbook"), out = resolve(root, "public/assets/immortality-cultivation/ui-fx");
await mkdir(out, { recursive: true });
for (const name of ["hp-fire.atlas"]) {
  execFileSync("cwebp", ["-quiet", "-q", "82", "-m", "6", resolve(src, name + ".png"), "-o", resolve(out, name + ".webp")]);
  console.log("ui-fx", name + ".webp");
}
