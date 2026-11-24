#!/usr/bin/env node
// Copies the owner-approved slot art; never generates or uploads media.
import { access, copyFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const lab = resolve(root, "../.wt-ic-lab-all/art-src/lab");
const target = join(root, "public/assets/immortality-cultivation/ui/slots");
const fx = join(lab, "vfx/slot-sparkle");
const frames = join(root, "art-src/ui/slot-frames-v1");
const icons = [
  ["flying-sword", "try1"],
  ["sword-qi-strike", "try1"],
  ["crescent-metal", "try2"],
  ["returning-sword-guard", "try1"],
  ["flowing-light-step", "try2"],
  ["falling-sword-array", "try1"],
  ["myriad-edges-hear-the-edict", "try1"],
].map(([id, take]) => `jewel-crest-${id}.v1-${take}.png`);
const files = ["round", "square"].flatMap(shape => [
  [frames, `slot-${shape}.v1-a.png`],
  [fx, `slot-edge-${shape}.v1.png`],
  ...["", "-grey"].flatMap(tint => [
    [fx, `slot-energy-v8medium-${shape}${tint}.atlas.png`],
    [fx, `slot-energy-v8medium-${shape}${tint}__v1.json`],
  ]),
]);
files.push([fx, "slot-sweep-comet.v1.png"]);
const magick = process.env.ART_MAGICK ?? "magick";

// Check every source and ImageMagick before writing any destination.
await Promise.all([
  ...files.map(([dir, name]) => access(join(dir, name))),
  ...icons.map(name => access(join(lab, "ui/skill-icons", name))),
]);
execFileSync(magick, ["-version"], { stdio: "ignore" });
await mkdir(join(target, "icons"), { recursive: true });
for (const [dir, name] of files) await copyFile(join(dir, name), join(target, name));
for (const name of icons) {
  execFileSync(magick, [join(lab, "ui/skill-icons", name), "-resize", "192x192", join(target, "icons", name)], { stdio: "inherit" });
}
console.log(`Copied ${files.length} frame/aura files and ${icons.length} icons (192×192) to ${target}`);
