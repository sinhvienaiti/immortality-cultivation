// xa166 · r8 cleave. The two existing sound banks already contain the exact eight lab takes.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all/art-src");
const out = resolve(root, "public/assets/immortality-cultivation");
const art = [
  "vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
  ...["caster-seal.v1-try2", "sword-streak.v1-try2", "core-burst.v1-try1"].map(n => "vfx/metal-components/" + n + ".alpha.png"),
  ...["glint", "rays", "crack-a.v1", "crack-b.v1"].map(n => "vfx/flying-sword-v3/recolor/" + n + "-white.png"),
  ...["dust", "shock"].map(n => "vfx/flying-sword-v3/rings-v1/" + n + "ring-a.v1.png"),
  ...["trace_01", "trace_06", "star_05", "star_06", "scorch_02", "smoke_01"].map(n => "tex/" + n + ".png"),
  ...["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(n => "models/stress-props/" + n + ".glb"),
].map(path => "lab/" + path);
art.push("third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg");
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
for (const [bank, names] of Object.entries({
  "sword-array-v3": ["ult-preverb-swell", "fs-hum", "fs-whoosh-2", "fs-stake-1", "ult-climax-boom", "boss-phase-shockwave", "ult-close-tail"],
  "crescent-w1": ["qislash-1"],
})) {
  const dir = resolve(out, "audio/sfx", bank);
  const manifest = JSON.parse(await readFile(resolve(dir, "SOURCES.json"), "utf8"));
  for (const name of names) {
    await stat(resolve(lab, "lab", manifest[name].source.replace("art-src/lab/", "")));
    await stat(resolve(dir, name + ".ogg"));
  }
}
for (const file of art) {
  const dest = resolve(out, "fx/cloudpiercer-v3", file);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(resolve(lab, file), dest);
}
console.log("Cloudpiercer r8:", art.length, "art files, 8 shared takes.");
