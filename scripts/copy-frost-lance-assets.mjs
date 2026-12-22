// Source: owner-approved r9 library; media stays in ignored public/assets/**.
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const ignore = await readFile(resolve(root,".gitignore"),"utf8");
if (!/^public\/assets\/\*\*\s*$/m.test(ignore)) throw new Error("public/assets/** must remain ignored");
export const atlases = [
  "ice/ice-orb-loop",
  "ice/ice-vortex-loop",
  "ice/ice-caster-seal",
  "ice/ice-sheath-loop",
  "ice/frost-lance-head",
  "ice/ice-ribbon-loop",
  "ice/ice-release",
  "ice/ice-ring-burst",
  "ice/ice-impact",
  "ice/ice-ground-impact",
  "ice/ice-ground-mark",
  "world/world-cloud-sea-loop",
  "ice/ice-sparkle",
  "ice/ice-big-burst",
  "ice/ice-hit-affliction",
  "light/light-column-loop-w2",
  "light/light-impact",
  "frost-lance-ff/fl-shatter",
  // claude r7: the shipped ice-comet flipbook as the meteor's frost tail
  "ice/ice-comet"
];
export const stills = [
  "ice-rain/rain-lance.v1-try1.png",
  "ice-rain/rain-lance.v1-try2.png",
  "ice-rain/rain-lance.v1-try3.png",
  "ice-rain/rain-lance.v1-try4.png",
  "ice-rain/crystal-crown.v1-try1.png",
  // claude r7 (owner 02/12, "Trộn A và B"): the approved ice meteor stills (ticket xm18)
  "ice/stills-ice-meteor/ice-meteor.v1-tryA-alpha.png",
  "ice/stills-ice-meteor/ice-meteor.v1-tryB-alpha.png",
  // claude r4: geometry-only 3D crystals from the project's Tripo prop-crystal-{a,b,c} (space-typing art-src/models/items)
  "ice-rain/ice-crystal-a.glb",
  "ice-rain/ice-crystal-b.glb",
  "ice-rain/ice-crystal-c.glb",
  "ice-snow/snowflakes.v1-try1.png",
  "ice-snow/snow-puff.v1-try2.png",
  "world/night-sky/night-sky-storm.v1-try4.png",
  "sigils/ice/ice-hex.png",
  "ice-ult/dust.png",
  "ice-ult/glint.png",
  "ice-ult/sparkles.png",
  "ice-ult/shard-0.png",
  "ice-ult/shard-1.png",
  "ice-ult/shard-2.png",
  "ice-ult/cluster-0.png",
  "ice-ult/cluster-1.png",
  "ice-ult/cluster-2.png",
  "ice-ult/cluster-3.png",
  "ice-ult/cracked-surface.png",
  "metal-ult/impact-crack-b.png",
  "metal-ult/impact-crack-b-glow.png",
  "sigils/ice/ice-crack.png",
  "sigils/ice/ice-spiral.png",
  "sigils/ice/ice-arcs.png",
  "ice-ult/ice-block.png",
  "ice-snow/flake-0.png",
  "ice-snow/flake-1.png",
  "ice-snow/snow-puff.png",
  "ice-snow/snowflakes-atlas.png",
  "ice-snow/snow-puff-atlas.png",
  "ice-snow/snowflakes-soft-atlas.png"
];
export const files = [...atlases.flatMap(f => [f + ".atlas.png", f + ".json"]), ...stills];
export const demo2d = ["d2-block-fill.png", "d2-block.png", "d2-cracks-radial-glow.png", "d2-cracks-radial.png", "d2-flower.png", "d2-lance.png", "d2-mist-tail.png", "d2-wind-thick.png"];
const copies = files.map(f => ["art-src/lab/vfx/"+f,"fx/frost-lance/"+f]);
copies.push(...demo2d.map(f => ["art-src/vfx/frost-lance-demo2d/"+f,"fx/frost-lance/demo2d/"+f]));
copies.push(["art-src/lab/ui/skill-icons/jewel-crest-ult-ice-cold-silence.v1-try1.png","ui/slots/icons/jewel-crest-ult-ice-cold-silence.v1-try1.png"]);
// Validate every source before copying a batch.
for(const [from] of copies)await stat(resolve(root,from));
for(const [from,to] of copies){const dest=resolve(root,"public/assets/immortality-cultivation",to);await mkdir(dirname(dest),{recursive:true});await copyFile(resolve(root,from),dest);}
console.log(`Frost Lance: ${copies.length} library files copied; no generated media.`);
