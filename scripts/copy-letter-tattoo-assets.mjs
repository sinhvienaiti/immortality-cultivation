// xa65: package only the six owner-selected masks; media stays outside Git.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const game = fileURLToPath(new URL("../", import.meta.url));
const source = join(game, "art-src/ui/letter-tattoo-v1");
const target = join(game, "public/assets/immortality-cultivation/ui/letter-tattoo");
mkdirSync(target, { recursive: true });
for (const id of ["T-A", "T-C", "T-E", "T-H", "T-I", "T-J"]) {
  const result = spawnSync(process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick", [
    join(source, id + ".v1-try1-mask.png"), "-alpha", "off", "-trim", "+repage", "-resize", "192x192",
    "(", "+clone", ")", "-alpha", "off", "-compose", "CopyOpacity", "-composite", join(target, id + "-mask.png"),
  ], { stdio: "inherit" });
  if (result.error || result.status) throw result.error ?? Error("Mask copy failed: " + id);
}
