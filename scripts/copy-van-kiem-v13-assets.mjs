// Myriad Swords v13 (owner-approved 22/12/2026): the five sword models of the locked round, byte for byte.
// Cracks, scorch, smoke, stones and the mineral are the files Cloudpiercer v3 and Ice Meteor Rain v13 already ship.
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all/src/lab/sword-galaxy-v13"), out = resolve(root, "public/assets/immortality-cultivation/fx");
const swords = {
  c003: "f9ae6805ef04bdbcd4b9eabeeed547f6523dcc6605471e7cb033858ee3fb99f1",
  c009: "da581593621e518e5f9b285ce3f300a329f555b9ced11e4d815c540500d25fa9",
  c010: "990f2ebc9991987175ea3b1eb42bbe8ca7dccac5dfd350112eb3675b89b72057",
  c017: "57beab10b4cd120ef5cdc3f2121060f2f720b8218d2aaeb2c56cd4508555b86e",
  c064: "d5e546717a7db4fbfa668bf335d41cab808e326b7348e7cd25ee9e6f6365b339",
};
const shared = [
  ...["a", "e", "f"].map(n => `ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-${n}.v1-white.png`),
  ...["scorch_02", "smoke_01"].map(n => `cloudpiercer-v3/lab/tex/${n}.png`),
  ...["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(n => `cloudpiercer-v3/lab/models/stress-props/${n}.glb`),
  "cloudpiercer-v3/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
];
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
for (const file of shared) await stat(resolve(out, file)).catch(() => { throw Error(`${file}: run the Cloudpiercer v3 and Ice Meteor Rain v13 asset scripts first`); });
let bytes = 0;
for (const [name, sha] of Object.entries(swords)) {
  const data = await readFile(resolve(lab, name + ".glb"));
  if (createHash("sha256").update(data).digest("hex") !== sha) throw Error(`${name}.glb is not the approved file`);
  const dest = resolve(out, "van-kiem-v13/swords", name + ".glb");
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, data);
  bytes += data.length;
}
console.log(`Myriad Swords v13: ${Object.keys(swords).length} swords, ${(bytes / 1e6).toFixed(1)} MB, ${shared.length} shared files.`);
