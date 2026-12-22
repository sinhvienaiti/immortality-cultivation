// xa165: preserve xa158c r7's source pixels, meshes and sound.ts takes.
// Audio processing follows copy-crescent-w1-assets.mjs (peak limited mono Opus).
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
  ...["star_06","trace_06","scorch_02","smoke_01"].map(n => `tex/${n}.png`),
  ...["rock-boulder","cliff-rock-a","cliff-rock-b"].map(n => `models/stress-props/${n}.glb`),
];
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-";
// Relative source, id, target LUFS-M, lead, optional fade start and length.
const takes = [
  ["sword-hum-loop/take1","fs-hum",-22,0,5,1],
  ["ult-preverb-swell/take1","ult-preverb-swell",-25,.0887,3.6887,1.2],
  ["metal-flying-sword-launch/take4","fs-launch",-13,0],
  ["ult-release-instant/take2","ult-release-instant",-21,0,3.6,1.2],
  ...[2,4].map(n=>[`whoosh-heavy/take${n}`,`fs-whoosh-${n}`,-14,0]),
  ["flying-sword-flyby/take2","fs-flyby-2",-15,0],
  ...[1,2,4].map(n=>[`kiem-sword-stake/take${n}`,`fs-stake-${n}`,-14,0]),
  ["guard-body/take3","guard-body",-18,.0096,.1696,.25],
  ["ult-climax-boom/take4","ult-climax-boom",-14,.0213,3.6213,1.2],
  ["boss-phase-shockwave/take1","boss-phase-shockwave",-22,.014],
  ["ult-close-tail/take4","ult-close-tail",-25,.0315,3.6315,1.2],
  ["twin-pearl-shimmer/take2","twin-pearl-shimmer",-26,0],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
  for (const from of [...images, ...takes.map(([name]) => S + name + ".wav")]) await stat(resolve(lab, from));
  const out = resolve(root, "public/assets/immortality-cultivation");
  let bytes = 0;
  for (const from of images) {
    const dest = resolve(out, "fx/sword-array-v3", from);
    await mkdir(dirname(dest), { recursive: true });
    await copyFile(resolve(lab, from), dest);
    bytes += (await stat(dest)).size;
  }
  const meter = (file, filter) => {
    const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", `${filter ? filter + "," : ""}apad=pad_dur=0.5,ebur128=peak=true`, "-f", "null", "-"], { encoding: "utf8" }).stderr;
    return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
  };
  const sources = {};
  for (const [from, name, target, start, fadeAt, fadeS] of takes) {
    const file = resolve(lab, S + from + ".wav"), dest = resolve(out, "audio/sfx/sword-array-v3", name + ".ogg");
    await mkdir(dirname(dest), { recursive: true });
    const whole = meter(file, ""), gain = Math.min(target - whole.loud, -1.5 - whole.peak);
    const end = fadeAt === undefined ? "areverse,afade=t=in:d=0.03,areverse" : `afade=t=out:st=${fadeAt - start}:d=${fadeS},atrim=end=${fadeAt + fadeS - start}`;
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain}dB,${end}`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
    const made = meter(dest, "");
    sources[name] = { source: S + from + ".wav", targetLufsM: target, gainDb: +gain.toFixed(2), lufsM: made.loud, truePeakDb: made.peak };
    if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
    bytes += (await stat(dest)).size;
  }
  await writeFile(resolve(out, "audio/sfx/sword-array-v3/SOURCES.json"), JSON.stringify(sources, null, 2) + "\n");
  console.log(`Sword Array v3: ${images.length} art files, ${takes.length} takes, ${(bytes/1e6).toFixed(1)} MB.`);
}
