import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const game = resolve(import.meta.dirname, "..");
const source = join(game, "art-src/lab/ui");
const out = join(game, "public/assets/immortality-cultivation/ui");
function convert(from, to) {
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from).filter(name => name.endsWith(".png"))) {
    execFileSync(process.env.ART_MAGICK ?? "magick", [
      join(from, file), "-define", "webp:lossless=true", "-quality", "100",
      join(to, file.replace(/\.png$/, ".webp")),
    ]);
  }
}
const slices = join(source, "theme-a-xu01/slices");
const lacquer = join(out, "themes/lacquer");
convert(slices, lacquer);
copyFileSync(join(slices, "slices.json"), join(lacquer, "slices.json"));
const bytes = readdirSync(lacquer).reduce((n, file) => n + statSync(join(lacquer, file)).size, 0);
console.log("themes/lacquer:", bytes, "bytes");
for (const size of ["32", "64", "128"]) {
  convert(join(source, "shared-icons-xu04", size), join(out, "icons-xu04", size));
}
if (bytes > 600 * 1024) throw new Error("Lacquer exceeds 600 KiB");
