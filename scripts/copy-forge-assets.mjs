// Art of the lab modules run as they are (src/view/skills/forge; owner's films of 23/12/2026), byte for byte from the lab.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)), art = resolve(root, "../immortality-cultivation/art-src"), lab = resolve(root, "../.wt-ic-lab-all/src/lab/sword-guard-v17");
const out = resolve(root, "public/assets/immortality-cultivation/fx/forge");
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
const files = [
  // Coiling dragons r2 and Sky Whale r3. The other shared textures are below.
  ...["star_04", "circle_05"].map(n => [`lab/tex/${n}.png`, `tex/${n}.png`]),
  ...["presence-kit/sigil-formation", "sigils/light/light-spiral", "dragon/dragon-pearl-loop.atlas", "fire/strip-fire-sheath-flow-w2.atlas",
    "silk-wind/demo-2d-v2/G1.v1-try1-alpha", ...["G12", "G7", "G8"].map(n => `silk-wind/demo-2d-v3/${n}.v1-try1-alpha`),
    ...["wave", "big-burst", "vortex-loop", "ribbon-loop"].map(n => `water/water-${n}.atlas`)].map(n => [`lab/vfx/${n}.png`, `vfx/${n}.png`]),
  ...["crack-a.v1-white", "crack-b.v1-white", "crack-f.v1-white", "glint-white"].map(n => [`lab/vfx/flying-sword-v3/recolor/${n}.png`, `vfx/flying-sword-v3/recolor/${n}.png`]),
  ...["scorch_02", "smoke_01", "star_06", "trace_06"].map(n => [`lab/tex/${n}.png`, `tex/${n}.png`]),
  ...["caster-seal.v1-try2.alpha", "sword-streak.v1-try2.alpha"].map(n => [`lab/vfx/metal-components/${n}.png`, `vfx/metal-components/${n}.png`]),
  ["lab/vfx/fire/fire-impact-v2.atlas.png", "vfx/fire/fire-impact-v2.atlas.png"],
  // Crescents x1 (crescent-barrage-v7.ts `art`)
  ...["light_01", "star_05", "spark_05", "smoke_04", "slash_03"].map(n => [`lab/tex/${n}.png`, `tex/${n}.png`]),
  ["vfx/frost-lance-demo2d/d2-ground-glow.png", "vfx/frost-lance-demo2d/d2-ground-glow.png"],
  ...["metal/metal-cb-sparks.atlas", "metal/metal-sparkle.atlas", "wind/wind-slash-arc.atlas", "metal/cut-flash/cut-flash-lens-0.v1-alpha", "metal/cut-flash/cut-flash-lens-1.v1-alpha", "metal/cut-flash/cut-flash-x-0.v1-alpha",
    "metal/cut-flash/cut-flash-x-1.v1-alpha", "metal/cut-flash/cut-shards.v1-alpha", "flying-sword-v3/rings-v1/shockring-a.v1", "flying-sword-v3/rings-v1/shockring-b.v1", "flying-sword-v3/rings-v1/shockring-c.v1",
    "flying-sword-v3/rings-v1/shockring-d.v1", "flying-sword-v3/rings-v1/dustring-a.v1", "flying-sword-v3/recolor/rays-white", "flying-sword-v3/recolor/crack-e.v1-white", "flying-sword-v3/recolor/metal-big-burst-v2-white.atlas",
    "metal-ult/explosion-01-nofire.atlas", "metal-ult/rays", "metal-ult/impact-crack-b", "metal-components/core-burst.v1-try2.alpha", "fire/dragonhold-flame-trail.atlas", "fire/dragonhold-ground-fire.atlas"].map(n => [`lab/vfx/${n}.png`, `vfx/${n}.png`]),
  ...["rock-boulder", "cliff-rock-a", "cliff-rock-b"].map(n => [`lab/models/stress-props/${n}.glb`, `models/stress-props/${n}.glb`]),
  ["third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg", "../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg"],
  // Meteor Fall r14 (meteor/): sheets, ground glow, the rock's grain
  ["lab/vfx/fire/fire-ground-burn-loop-w2.atlas.png", "vfx/fire/fire-ground-burn-loop-w2.atlas.png"], ["lab/vfx/cutin-mat/cutin-ember-drift.atlas.png", "vfx/cutin-mat/cutin-ember-drift.atlas.png"],
  ["third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg", "../third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg"],
  // Void Sword r19 (space/): the other sky and its galaxy
  ["lab/vfx/world/night-sky/night-sky-storm.v1-try1.png", "vfx/world/night-sky/night-sky-storm.v1-try1.png"], ["lab/vfx/star-ult/stills/star-galaxy-vortex.v1-try1.png", "vfx/star-ult/stills/star-galaxy-vortex.v1-try1.png"],
  // Star rain (sword-galaxy-v6.ts `parts`, `collection`)
  ...["smoke_07", "spark_01"].map(n => [`lab/tex/${n}.png`, `tex/${n}.png`]), ["concept/sword-rain-v3/big/debris-alpha.png", "vfx/concept/sword-rain-v3/big/debris-alpha.png"],
  ...["world/world-cloud-sea-loop.atlas.png", "world/world-cloud-sea-loop.json", "world/world-light-shafts-loop.atlas.png", "world/world-light-shafts-loop.json", "world/night-sky/night-sky-storm.v1-try3.png", "sigils/sword/sword-core.v1-try2.png",
    "metal-components/sword-streak.v1-try2.png"].map(n => [`lab/vfx/${n}`, `vfx/${n}`]),
  ...["ember-vow", "swept-wing", "verdant-whisper", "violet-tempest"].map(n => [`3d/weapons/${n}.runtime.glb`, `swords/galaxy/${n}.glb`]),
].map(([from, to]) => [resolve(art, from), resolve(out, to)]);
// Heaven Bell r14 (bell/): its carving and its atlas of characters, made in the lab (heaven-bell/bell-forms.make.ts)
for (const n of ["bell-closed-a", "bell-closed-b", "bell-closed-c", "bell-marks"]) files.push([resolve(root, "../.wt-ic-lab-bell/src/lab/heaven-bell", n + ".png"), resolve(out, "vfx/heaven-bell", n + ".png")]);
// Earthsplitter r11 (earth/): the relief of its rock, half the size of ambientCG's 2K file (at play distance its third mip or a smaller one is read)
files.push([resolve(root, "../.wt-ic-lab-elem/src/lab/earth-art/Rock035_1K-JPG_NormalGL.jpg"), resolve(out, "../third-party/ambientcg/Rock035/Rock035_1K-JPG_NormalGL.jpg")]);
for (const n of ["willow-moon", "ring-needle", "royal"]) files.push([resolve(lab, "../sword-galaxy-v6", n + ".glb"), resolve(out, "swords/galaxy", n + ".glb")]);
for (const n of ["c003", "c009", "c010", "c013r", "c017", "c064r", /* Earthsplitter */ "c058"]) files.push([resolve(lab, n + ".glb"), resolve(out, "swords", n + ".glb")]);
for (const n of ["spikes", "womb", "cage"]) files.push([resolve(root, "../.wt-ic-lab-void/src/lab/blood-moon", n + ".glb"), resolve(out, "models/blood-moon", n + ".glb")]);
files.push([resolve(root, "../.wt-ic-lab-void/src/lab/sword-guard-v17/c064.glb"), resolve(out, "swords/c064.glb")]);
files.push([resolve(root, "../.wt-ic-lab-fire/src/lab/sword-guard-v17/c013.glb"), resolve(out, "swords/c013.glb")]);
// Storm Swords r6. The glint is the one baked for the rain, not the flying sword's.
files.push([resolve(root, "../.wt-ic-lab-meteor/src/lab/sword-galaxy-v6/holy.glb"), resolve(out, "swords/galaxy/holy.glb")]);
files.push([resolve(root, "../../../typing-game-review/captures/tu-tien/sword-storm/r6-src/storm-src/glint.png"), resolve(out, "vfx/storm/glint.png")]);
// Thousand Tempest Palms r6 (palms/): the golden hand and its script, silk, leaf, the two brush masks
for (const [from, to] of [["lab/models/sutra-palm/hand.json", "models/sutra-palm/hand.json"], ["lab/models/sutra-palm/hand.bin", "models/sutra-palm/hand.bin"], ["lab/models/sutra-palm-r7/script.png", "models/sutra-palm-r7/script.png"],
  ["lab/vfx/silk-wind/flipbook/silk-wind-v4.8x4-256x144.png", "vfx/silk-wind/flipbook/silk-wind-v4.8x4-256x144.png"], ["lab/vfx/wood-ult/leaf.png", "vfx/wood-ult/leaf.png"],
  ["skills/impact-tex/burst-star-mask.png", "vfx/palms/burst-star-mask.png"], ["skills/impact-tex/cracked-brush-burst-mask.png", "vfx/palms/cracked-brush-burst-mask.png"]]) files.push([resolve(root, "../.wt-ic-lab-cloudpalms/art-src", from), resolve(out, to)]);
for (const n of ["Ground037", "Moss001"]) {
  const file = "third-party/ambientcg/" + n + "/" + n + "_2K-JPG_Color.jpg";
  files.push([resolve(art, file), resolve(out, "..", file)]);
}
let bytes = 0;
for (const [from, to] of files) { await mkdir(dirname(to), { recursive: true }); await copyFile(from, to); bytes += (await stat(to)).size; }
console.log(`forge: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB`);
