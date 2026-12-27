// Sword Ward v17 (owner-approved round 1, 22/12/2026): the three sword models of the locked round, byte for byte.
// Cracks, scorch, smoke, stones and the mineral are the files Cloudpiercer v3 and Ice Meteor Rain v13 already ship.
import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all"), out = resolve(root, "public/assets/immortality-cultivation/fx");
/** Source, sha256. */
const swords = {
  "thunder.glb": ["src/lab/sword-galaxy-v6/thunder.glb", "994504882fa23f2a5052461b84edc7a3193137556de0c989110e3f00c1ed156b"],
  "ember-vow.runtime.glb": ["art-src/3d/weapons/ember-vow.runtime.glb", "461f544837716c712dfe9046da0f5bf758bc0746daef395bcfcde15769b916d5"],
  "royal.glb": ["src/lab/sword-galaxy-v6/royal.glb", "6a34358e49cd21847a3ead33fb1d004c8c714f4264e64853f19374484528ab6b"],
};
const shared = [
  ...["a", "e", "f"].map(n => `ice-meteor-v13/vfx/flying-sword-v3/recolor/crack-${n}.v1-white.png`),
  ...["scorch_02", "smoke_01"].map(n => `cloudpiercer-v3/lab/tex/${n}.png`),
  ...["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(n => `cloudpiercer-v3/lab/models/stress-props/${n}.glb`),
  "cloudpiercer-v3/third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
];
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
for (const file of shared) await stat(resolve(out, file)).catch(() => { throw Error(`${file}: run the Cloudpiercer v3 and Ice Meteor Rain v13 asset scripts first`); });
const dir = resolve(out, "sword-guard-v17/swords");
await mkdir(dir, { recursive: true });
let bytes = 0;
for (const [name, [from, sha]] of Object.entries(swords)) {
  const data = await readFile(resolve(lab, from));
  if (createHash("sha256").update(data).digest("hex") !== sha) throw Error(`${from} is not the approved file`);
  await writeFile(resolve(dir, name), data);
  bytes += data.length;
}
console.log(`Sword Ward v17: ${Object.keys(swords).length} swords, ${(bytes / 1e6).toFixed(1)} MB, ${shared.length} shared files.`);
