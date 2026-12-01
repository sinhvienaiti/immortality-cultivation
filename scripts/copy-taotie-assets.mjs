// Taotie reuses approved Xiangliu ash and library earth components, unchanged on disk.
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const assets = [
  ...["ash", "fire"].map(n => [`art-src/kings/xiangliu-v4/fx/flipbook/blast-${n}.atlas.png`, `blast/blast-${n}.atlas.png`]),
  ...["earth-ring-burst-v2", "earth-release", "earth-ground-impact"].map(n => [`art-src/lab/vfx/earth/${n}.atlas.png`, `earth/${n}.atlas.png`]),
];
for (const [from, to] of assets) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu", to);
  await mkdir(dirname(dest), { recursive: true }); await copyFile(resolve(root, from), dest);
}
