// Sword Ward r16 (owner 13/12/2026, in game 20/12/2026): preserve the lab's source pixels, meshes and takes.
// The 14 takes Swordfall v3 already ships are reused (copy-sword-array-v3-assets.mjs); the three new takes follow its
// processing (peak limited mono Opus, sound.ts lead and level).
import { execFileSync, spawnSync } from "node:child_process";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all/art-src/lab");
const images = [
  "vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb",
  ...["core","blades","arcs"].map(n => `vfx/sigils/sword/sword-${n}.v1-try2.png`),
  ...["glint","rays","crack-a.v1","crack-f.v1"].map(n => `vfx/flying-sword-v3/recolor/${n}-white.png`),
  ...["dust","shock"].map(n => `vfx/flying-sword-v3/rings-v1/${n}ring-a.v1.png`),
  "vfx/metal-components/core-burst.v1-try2.alpha.png",
  ...["star_05","star_06","trace_06","scorch_02","smoke_01"].map(n => `tex/${n}.png`),
  ...["rock-boulder","cliff-rock-a","cliff-rock-b"].map(n => `models/stress-props/${n}.glb`),
  "../third-party/ambientcg/Rock035/Rock035_2K-JPG_Color.jpg",
];
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-";
// Relative source, id, target LUFS-M, lead (src/lab/sound.ts).
const takes = [
  ["flying-sword-flyby/take3","fs-flyby-3",-15,0],
  ["twin-glint-shimmer/take4","twin-glint-shimmer",-25,.1349],
  ["confirm-stone/take8","confirm-stone",-24,.0149],
];
const shared = ["fs-hum","ult-preverb-swell","guard-body","ult-release-instant","fs-launch","fs-whoosh-2","fs-whoosh-4",
  "fs-stake-1","fs-stake-2","fs-stake-4","ult-climax-boom","boss-phase-shockwave","ult-close-tail","twin-pearl-shimmer"];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
  for (const from of [...images, ...takes.map(([name]) => S + name + ".wav")]) await stat(resolve(lab, from));
  const out = resolve(root, "public/assets/immortality-cultivation");
  for (const name of shared) await stat(resolve(out, "audio/sfx/sword-array-v3", name + ".ogg")).catch(() => { throw Error(`${name}: run scripts/copy-sword-array-v3-assets.mjs first`); });
  let bytes = 0;
  for (const from of images) {
    const dest = resolve(out, "fx/sword-guard-r16", from.replace(/^\.\.\//, ""));
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(resolve(lab, from), dest);
    bytes += (await stat(dest)).size;
  }
  const meter = (file) => {
    const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "apad=pad_dur=0.5,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
  };
  const sources = {};
  for (const [from, name, target, start] of takes) {
    const file = resolve(lab, S + from + ".wav"), dest = resolve(out, "audio/sfx/sword-guard-r16", name + ".ogg");
    await mkdir(dirname(dest), { recursive: true });
    const whole = meter(file), gain = Math.min(target - whole.loud, -1.5 - whole.peak);
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain}dB,areverse,afade=t=in:d=0.03,areverse`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
    const made = meter(dest);
    sources[name] = { source: S + from + ".wav", targetLufsM: target, gainDb: +gain.toFixed(2), lufsM: made.loud, truePeakDb: made.peak };
    if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
    bytes += (await stat(dest)).size;
  }
  await writeFile(resolve(out, "audio/sfx/sword-guard-r16/SOURCES.json"), JSON.stringify({ ...sources, reused: shared.map(n => "sword-array-v3/" + n + ".ogg") }, null, 2) + "\n");
  console.log(`Sword Ward r16: ${images.length} art files, ${takes.length} new takes (+${shared.length} reused), ${(bytes/1e6).toFixed(1)} MB.`);
}
