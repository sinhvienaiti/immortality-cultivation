// xn34: preserve the source alpha, size and authored nine-slice coordinates.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const game = resolve(import.meta.dirname, "..");
const source = join(game, "art-src/lab/ui/buttons-xm146d");
const out = join(game, "public/assets/immortality-cultivation/ui/action-buttons-a");
mkdirSync(out, { recursive: true });
for (const family of ["primary", "secondary", "choice"]) {
  const slice = family + "-A.slice.json";
  copyFileSync(join(source, slice), join(out, slice));
  const states = family === "choice" ? ["normal", "selected"] : ["normal", "hover", "disabled"];
  for (const state of states) {
    const stem = family + "-A-" + state;
    execFileSync(process.env.ART_MAGICK ?? "magick", [
      join(source, stem + ".png"), "-quality", "96", "-define", "webp:alpha-quality=100", join(out, stem + ".webp"),
    ]);
  }
}
