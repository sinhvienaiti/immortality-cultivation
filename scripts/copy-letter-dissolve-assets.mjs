// xa67: preserve the lab's crops and cache sizes; external art stays outside Git.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
const game = fileURLToPath(new URL("../", import.meta.url));
const source = join(game, "art-src/ui/word-finish-v2"), target = join(game, "public/assets/immortality-cultivation/ui/letter-dissolve");
mkdirSync(target, { recursive: true });
for (const [key, crop, side] of [
  ...["B1", "B1-half", "B1-edge", "B2", "B3"].map(key => [key, "864x640+80+170", 560]),
  ["P1", "721x553+151+213", 300], ["P2", "693x579+166+202", 300], ["P3", "729x560+149+187", 300],
]) {
  const result = spawnSync(process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick", [join(source, key + ".v1-try1-alpha.png"), "-crop", crop, "+repage", "-resize", `${side}x${Math.ceil(Number(crop.split("x")[1].split("+")[0]) / Number(crop.split("x")[0]) * side)}!`, join(target, key + ".png")], { stdio: "inherit" });
  if (result.error || result.status !== 0) throw result.error ?? new Error("Dissolve art copy failed: " + key);
}
