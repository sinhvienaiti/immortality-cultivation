import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const files = [
  "taotie-a.rig-ours.glb", "xuanwu-turtle.rig-ours.glb", "xuanwu-snake.runtime.glb",
  "ninetails-body.rig-m2m.glb", "ninetails-tail.runtime.glb", "baihu.rig-m2m.glb",
  "chiyou.rig-m2m.glb", "zhulong.runtime.glb",
];
// The media store owns these ignored files; media.md5 is updated only by its verified push.
const ignore = await readFile(resolve(root, ".gitignore"), "utf8");
if (!/^public\/assets\/\*\*\s*$/m.test(ignore) || !/^\*\.glb\s*$/m.test(ignore)) {
  throw new Error("Boss assets must remain excluded by public/assets/** and *.glb");
}
const dest = resolve(root, "public/assets/immortality-cultivation/beasts/kings");
await mkdir(dest, { recursive: true });
for (const file of files) {
  await copyFile(resolve(root, "art-src/3d/kings", file), resolve(dest, file));
  console.log(file + "\t" + (await stat(resolve(dest, file))).size + " bytes");
}
