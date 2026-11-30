/** One-shot alpha-bounds measurement; never rewrites source art or the manifest. */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function measureCardIcons(root = process.cwd(), magick = process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick") {
  const art = JSON.parse(readFileSync(resolve(root, "public/assets/immortality-cultivation/ui/cards/manifest.json"), "utf8"));
  return Object.entries(art.icons).map(([id, url]) => {
    const result = spawnSync(magick, [resolve(root, "public" + url), "-alpha", "extract", "-threshold", "0", "-format", "%w %h %@", "info:"], { encoding: "utf8" });
    if (result.status !== 0) throw new Error(result.stderr || `Cannot measure ${id}`);
    const match = result.stdout.match(/^(\d+) (\d+) (\d+)x(\d+)\+(\d+)\+(\d+)$/);
    if (!match) throw new Error(`Invalid bounds for ${id}: ${result.stdout}`);
    const [, width, height, w, h, x, y] = match.map(Number);
    const coverage = Math.max(w / width, h / height);
    return { id, width, height, bounds: { x, y, w, h }, coverage, scale: Number((.88 / coverage).toFixed(4)) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.stdout.write(JSON.stringify(measureCardIcons(), null, 2) + "\n");
}
