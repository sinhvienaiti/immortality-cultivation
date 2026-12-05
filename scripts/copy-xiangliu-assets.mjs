// Copies the Xiangliu runtime assets (owner passed round 10, 28/11) from art-src into the ignored public/assets tree.
// Heads and sculpted necks: art-src/kings/xiangliu-v4/dark/tripo/head-N.{head,neck}.glb (Blender split + sculpt);
// pit: the owner-picked lava-pit-b v1 try1 with its cleaned edge; flipbooks: library art from art-src/lab/vfx.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const ignore = await readFile(resolve(root, ".gitignore"), "utf8");
if (!/^public\/assets\/\*\*\s*$/m.test(ignore) || !/^\*\.glb\s*$/m.test(ignore)) {
  throw new Error("Xiangliu assets must remain excluded by public/assets/** and *.glb");
}
const heads = ["head-1", "head-2", "head-3", "head-4", "head-5", "head-6", "head-7", "head-8", "head-9"];
const copies = [
  ...["fire", "poison", "dark"].map((el) => [
    `art-src/lab/vfx/sigils/${el}/${el}-hex.png`, `fx/xiangliu/sigils/${el}-hex.png`,
  ]),
  ...["fire", "venom", "shadow", "ash"].flatMap((el) => ["atlas.png", "json"].map((ext) => [
    `art-src/kings/xiangliu-v4/fx/flipbook/blast-${el}.${ext}`, `fx/xiangliu/blast/blast-${el}.${ext}`,
  ])),
  // Necks: the game LOD (64 x 12 per tile, Blender resample of the sculpted 128 x 24 segment) keeps the CPU deform cheap.
  ...heads.flatMap((h) => [[`${h}.head.glb`, `${h}.head.glb`], [`${h}.neck-lod.glb`, `${h}.neck.glb`]].map(([f, t]) => [`art-src/kings/xiangliu-v4/dark/tripo/${f}`, `beasts/kings/xiangliu/${t}`])),
  ["art-src/kings/xiangliu-v4/pit/lava-pit-b.v1-try1-alpha-clean.png", "beasts/kings/xiangliu/lava-pit.png"],
  ...["beast/beast-death-ink-smoke", "meta/meditation-heart-demon-smoke-loop", "boss/boss-death-ink-smoke-ring", "earth/earth-ground-impact", "fire/fire-spark-spray",
    "thunder/thunder-scorch-crack-top", "fire/fire-ring-burst", "cutin-mat/cutin-ember-drift",
    // Owner 06/12 emergence (src/view/xiangliu-fx/emerge-fx.ts): the earth burst and the lightning hidden in the dust, full size.
    "earth/earth-big-burst", "thunder/thunder-pillar"]
    .map((f) => [`art-src/lab/vfx/${f}.atlas.png`, `fx/xiangliu/${f}.atlas.png`]),
];
for (const [from, to] of copies) {
  const dest = resolve(root, "public/assets/immortality-cultivation", to);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(resolve(root, from), dest);
  console.log(to + "\t" + (await stat(dest)).size + " bytes");
}

// Owner 28/11 (spit orbs): library comet, orb, release and impact flipbooks per element, at half size (ffmpeg) so the
// five element kits stay near 70 MB of GPU memory. The art is the library's own; only the resolution changes.
const orbs = ["fire/fire-comet", "fire/fire-orb-loop", "fire/fire-impact-v2",
  "poison/poison-comet-v2", "poison/poison-orb-loop", "poison/poison-release", "poison/poison-impact",
  "earth/earth-comet-v2", "earth/earth-orb-loop", "earth/earth-release", "earth/earth-impact",
  "dark/dark-comet-v2", "dark/dark-orb-loop", "dark/dark-release", "dark/dark-impact",
  "dark/dark-comet-white", "dark/dark-impact-white",
  // Owner 28/11 charge-ups and explosions: a gathering swirl, a big burst and light rays.
  "fire/fire-charge-gather-w2", "fire/fire-big-burst-v2", "light/light-impact"];
for (const f of orbs) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu/orb", f.split("/")[1] + ".atlas.png");
  await mkdir(dirname(dest), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", resolve(root, `art-src/lab/vfx/${f}.atlas.png`), "-vf", "scale=iw/2:ih/2:flags=lanczos", dest]);
  console.log("fx/xiangliu/orb/" + f.split("/")[1] + ".atlas.png\t" + (await stat(dest)).size + " bytes");
}

// Owner 28/11: the approved telegraph decals (Codex image_gen: fan v2 ticket xm9d, lock ring xm9b), additive on black, full size.
for (const [from, to] of [["telegraph-fan.v2-try1.png", "telegraph-fan.png"], ["lock-ring.v1-try1-grey.png", "lock-ring-grey.png"], ["lock-ring.v1-try1.png", "lock-ring.png"]]) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu/telegraph", to);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(resolve(root, "art-src/kings/xiangliu-v4/fx", from), dest);
  console.log("fx/xiangliu/telegraph/" + to + "\t" + (await stat(dest)).size + " bytes");
}

// Owner 28/11: the approved sphere cores for the shadow, ash and ember orbs (Codex image_gen, ticket xm9c), at 512 px.
for (const name of ["orb-shadow", "orb-ash", "orb-ember"]) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu/orb", name + ".png");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", resolve(root, `art-src/kings/xiangliu-v4/fx/${name}.v2-try1.png`), "-vf", "scale=512:512:flags=lanczos", dest]);
  console.log("fx/xiangliu/orb/" + name + ".png\t" + (await stat(dest)).size + " bytes");
}

// Owner 29/11 skill VFX power pass (src/view/xiangliu-fx/skill-fx.ts): library trail, coil flow, light-column core,
// twinkles (sparks, embers, glints), shock-band wave, ground burst and lava crack mark. Wide strips at half size.
for (const [f, half] of [["fire/dragonhold-flame-trail", true], ["fire/strip-fire-sheath-flow-w2", true], ["light/light-column-loop-w2", false],
  ["fire/fire-twinkle-set", false], ["fire/fire-wave", true], ["fire/fire-ground-impact", false], ["fire/fire-ground-mark", true],
  // Round 2 (29/11): the charge seal (gathering halo ring) and the bite's claw rend.
  ["fire/fire-halo-ring", true], ["foe-i2v/foe-boss-rend-claw", true],
  // Round 3 (29/11): the impact's vertical eruption, the bite's slash arc and the fire heads' lingering burn patches.
  ["fire/fire-pillar", true], ["fire/fire-slash-arc", true], ["fire/fire-ground-burn-loop-w2", true],
  ["poison/poison-impact", true], ["dark/dark-impact", true],
  // v4 (owner 29/11 "nổ to"): the explosion's lit smoke body (Unity Labs CC0, library metal-ult; 1024 px, full size).
  ["metal-ult/explosion-01-nofire", false],
  // v7 (29/11 blind judges): the shadow head's lingering arcs (library thunder-five-lingering-arcs-wg, half size).
  ["thunder/thunder-five-lingering-arcs-wg", true]]) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu", f + ".atlas.png");
  await mkdir(dirname(dest), { recursive: true });
  if (half) execFileSync("ffmpeg", ["-v", "error", "-y", "-i", resolve(root, `art-src/lab/vfx/${f}.atlas.png`), "-vf", "scale=iw/2:ih/2:flags=lanczos", dest]);
  else await copyFile(resolve(root, `art-src/lab/vfx/${f}.atlas.png`), dest);
  console.log("fx/xiangliu/" + f + ".atlas.png\t" + (await stat(dest)).size + " bytes");
}

// Round 2 (29/11): the boss mark, the metal-ult radial crack and its soft glow (library stills, re-tinted per element).
// Round 3 (29/11): the shadow head's lingering void cracks (void-ult ground-cracks still).
// v7 (29/11): the green heads' roots, leaves, sprouts and spores (library wood-ult sprites, ticket 395, RGBA 512 px).
for (const f of ["cloud-puffs/cloud01.png", // owner 06/12 emergence dust column (Unity Labs CC0 Cloud01 flipbook, 8 × 8)
  "metal-ult/impact-crack-b.png", "metal-ult/impact-crack-b-glow.png", "void-ult/ground-cracks.png",
  "wood-ult/leaf.png", "wood-ult/sprout-leaf.png", "wood-ult/spore.png", "wood-ult/root-0.png", "wood-ult/root-1.png", "wood-ult/root-2.png", "wood-ult/root-3.png"]) {
  const dest = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu", f);
  await mkdir(dirname(dest), { recursive: true });
  await copyFile(resolve(root, "art-src/lab/vfx", f), dest);
  console.log("fx/xiangliu/" + f + "\t" + (await stat(dest)).size + " bytes");
}

// v8 (owner 29/11 "make dedicated art per element", board xm11): the element blasts (1024², black, the main shape of each
// orb and bite hit, full size) and the tileable bite bands (2048 × 512 → 1024 × 256), Codex image_gen stills.
for (const [el, blast, band] of [["fire", "v1-try2", "v1-try2"], ["shadow", "v1-try1", "v1-try2"], ["venom", "v1-try1", "v1-try2"], ["ash", "v1-try1", "v1-try2"]]) {
  const dir = resolve(root, "public/assets/immortality-cultivation/fx/xiangliu/xm11");
  await mkdir(dir, { recursive: true });
  await copyFile(resolve(root, `art-src/kings/xiangliu-v4/fx/blast-${el}.${blast}.png`), resolve(dir, `blast-${el}.png`));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", resolve(root, `art-src/kings/xiangliu-v4/fx/bite-band-${el}.${band}.png`), "-vf", "scale=1024:256:flags=lanczos", resolve(dir, `bite-band-${el}.png`)]);
  for (const f of [`blast-${el}.png`, `bite-band-${el}.png`]) console.log("fx/xiangliu/xm11/" + f + "\t" + (await stat(resolve(dir, f))).size + " bytes");
}
