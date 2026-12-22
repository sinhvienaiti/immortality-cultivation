// Ice Meteor Rain v13 (owner 22/12/2026, "Đạt"): the lab's own 18 maps and 2 stones, byte for byte, same tree.
// The three ice sigils already ship under fx/formation/sigils/ice. Media stays in ignored public/assets/**.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const sword = "vfx/flying-sword-v3/";
export const files = [
  "vfx/ice-ult/cracked-surface.png", "vfx/ice-ult/dust.png",
  "vfx/ice/mist-blender-xm36/atlas/m1a_8x6.png",
  ...["smoke_01", "trace_06", "star_07", "circle_05", "flare_01"].map(n => `tex/${n}.png`),
  ...["a", "b", "e", "f"].map(n => `${sword}recolor/crack-${n}.v1-white.png`), `${sword}recolor/rays-white.png`,
  `${sword}rings-v1/shockring-d.v1.png`, `${sword}rings-v1/dustring-a.v1.png`,
  ...["snowflakes-atlas", "snowflakes-soft-atlas", "snow-puff-atlas"].map(n => `vfx/ice-snow/${n}.png`),
  ...["cliff-rock-a", "cliff-rock-b"].map(n => `models/stress-props/${n}.glb`),
];
/** Already public; the view reads them where they are. */
export const reused = ["ice-arcs", "ice-crack", "ice-hex"].map(n => `fx/formation/sigils/ice/${n}.png`);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
  const from = resolve(root, "art-src/lab"), out = resolve(root, "public/assets/immortality-cultivation");
  const sha = async file => createHash("sha256").update(await readFile(file)).digest("hex");
  for (const file of files) await stat(resolve(from, file));
  for (const file of reused) await stat(resolve(out, file)).catch(() => { throw Error(`${file}: run scripts/copy-formation-assets.mjs first`); });
  let bytes = 0;
  for (const file of files) {
    const dest = resolve(out, "fx/ice-meteor-v13", file);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(resolve(from, file), dest);
    if (await sha(dest) !== await sha(resolve(from, file))) throw Error(`${file}: the copy differs from its source`);
    bytes += (await stat(dest)).size;
  }
  console.log(`Ice Meteor Rain v13: ${files.length} files, ${(bytes / 1e6).toFixed(2)} MB, SHA-256 equal to art-src; ${reused.length} sigils reused.`);
}
