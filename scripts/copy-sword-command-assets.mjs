// The same destinations as copy-sword-fx-assets, without regenerating any LOD.
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(join(root, ".gitignore"), "utf8"))) throw Error("Assets must stay ignored");
const files = [
  "lab/tex/star_07.png",
  "lab/vfx/metal-components/caster-seal.v1-try1.alpha.png",
  "lab/vfx/metal-components/core-burst.v1-try1.alpha.png",
  "lab/vfx/metal-components/sheath.v1-try1.png",
  "lab/vfx/metal-components/shockring.v1-try1-round.png",
  "lab/vfx/metal-components/sword-streak.v1-try3.alpha.png",
  "lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
];
for (const file of files) {
  const from = join(root, "art-src", file);
  const to = join(root, "public/assets/immortality-cultivation/fx/sword/mass", file);
  await mkdir(dirname(to), { recursive: true });
  await copyFile(from, to);
  if (!(await readFile(from)).equals(await readFile(to))) throw Error(file);
  console.log(to);
}
