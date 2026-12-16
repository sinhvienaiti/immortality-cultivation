// Crescent Barrage w1 (owner 16/12/2026): the approved lab's art and takes for the game. Nothing is generated.
// Art: resized to what the play camera can show, then WebP with the hidden RGB kept (the shaders read it).
// Sound: lead-in cut, the lab's fade, momentary loudness at the lab's target, mono Opus like the other components.
// All media stays in the ignored public/assets/**. Needs magick, cwebp and ffmpeg.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("public/assets/** must remain ignored");

const V = "art-src/lab/vfx/", T = "art-src/lab/tex/", R = V + "flying-sword-v3/rings-v1/", W = V + "flying-sword-v3/recolor/", C = V + "metal/cut-flash/";
/** [source, name, longest side]; no size keeps the source's. */
export const images = [
  ...["light_01", "star_05", "star_06", "spark_05", "smoke_01", "slash_03", "trace_06"].map(n => [`${T}${n}.png`, n]),
  ["art-src/vfx/frost-lance-demo2d/d2-ground-glow.png", "d2-ground-glow", 770],
  [`${V}metal/metal-cb-sparks.atlas.png`, "metal-cb-sparks.atlas"], [`${V}metal/metal-sparkle.atlas.png`, "metal-sparkle.atlas", 1024],
  [`${V}wind/wind-slash-arc.atlas.png`, "wind-slash-arc.atlas", 2048],
  ...["lens-0", "lens-1", "x-0", "x-1"].map(n => [`${C}cut-flash-${n}.v1-alpha.png`, `cut-flash-${n}`]), [`${C}cut-shards.v1-alpha.png`, "cut-shards", 512],
  ...["a", "b", "c", "d"].map(n => [`${R}shockring-${n}.v1.png`, `shockring-${n}`, 768]), [`${W}glint-white.png`, "glint-white"],
  ...["a", "b", "e", "f"].map(n => [`${W}crack-${n}.v1-white.png`, `crack-${n}-white`, 1024]),
  [`${V}metal-ult/explosion-01-nofire.atlas.png`, "explosion-01-nofire.atlas"],
  [`${V}fire/dragonhold-flame-trail.atlas.png`, "dragonhold-flame-trail.atlas"], [`${V}fire/dragonhold-ground-fire.atlas.png`, "dragonhold-ground-fire.atlas"],
];
const S = "art-src/lab/firefly-sprint-2026-11-05/sound/tt-sfx-";
/** [source, name, target LUFS-M, start s, fade from s, over s] (the lab's SPRINT_TAKES; hum and preverb as w1 calls them). */
export const takes = [
  ["sword-hum-loop/take1", "hum", -22, 0, .6, .21], ["ult-preverb-swell/take1", "preverb", -25, .0887, .6, .21],
  ["metal-flying-sword-launch/take4", "launch", -13, 0],
  ...[1, 2, 3, 4].map(n => [`whoosh-heavy/take${n}`, `whoosh-${n}`, -14, 0]), ...[1, 2, 3, 4].map(n => [`metal-qi-slash/take${n}`, `qislash-${n}`, -17, 0]),
  ...[2, 3, 4].map(n => [`flying-sword-flyby/take${n}`, `flyby-${n}`, -15, 0]), ...[1, 2, 3, 4].map(n => [`impact-flesh-heavy/take${n}`, `flesh-${n}`, -15, 0]),
  ["twin-fire-whoosh-a/take7", "fire-whoosh", -21, .0057], ["twin-fire-breath/take3", "fire-breath", -25, .0051],
  ["twin-glint-shimmer/take4", "shimmer", -25, .1349], ["ult-close-tail/take4", "close-tail", -25, .0315, 3.6315, 1.2],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [from] of images) await stat(resolve(root, from));
  for (const [from] of takes) await stat(resolve(root, S + from + ".wav"));
  const out = resolve(root, "public/assets/immortality-cultivation");
  const temp = await mkdtemp(join(tmpdir(), "crescent-w1-"));
  let bytes = 0;
  try {
    for (const [from, name, side] of images) {
      let source = resolve(root, from);
      if (side) {
        const small = join(temp, name + ".png");
        // Box halving per channel: atlas cells stay aligned and the RGB under clear pixels is not mixed with alpha.
        execFileSync("magick", [source, "-channel", "RGBA", "-filter", "box", "-resize", `${side}x${side}`, "-define", "png:color-type=6", small]);
        source = small;
      }
      const dest = resolve(out, "fx/crescent-w1", name + ".webp");
      await mkdir(dirname(dest), { recursive: true });
      execFileSync("cwebp", ["-quiet", "-exact", "-q", "92", "-alpha_q", "100", "-m", "6", "-sharp_yuv", source, "-o", dest]);
      bytes += (await stat(dest)).size;
    }
    const meter = (file, filter) => {
      const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", `${filter ? filter + "," : ""}apad=pad_dur=0.5,ebur128=peak=true`, "-f", "null", "-"], { encoding: "utf8" }).stderr;
      return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
    };
    const sources = {};
    for (const [from, name, target, start, fadeAt, fadeS] of takes) {
      const file = resolve(root, S + from + ".wav"), dest = resolve(out, "audio/sfx/crescent-w1", name + ".ogg");
      await mkdir(dirname(dest), { recursive: true });
      const whole = meter(file, ""), gain = Math.min(target - whole.loud, -1.5 - whole.peak);
      const end = fadeAt === undefined ? "areverse,afade=t=in:d=0.03,areverse" : `afade=t=out:st=${fadeAt - start}:d=${fadeS},atrim=end=${fadeAt + fadeS - start}`;
      execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain}dB,${end}`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
      const made = meter(dest, "");
      sources[name] = { source: S + from + ".wav", targetLufsM: target, gainDb: +gain.toFixed(2), lufsM: made.loud, truePeakDb: made.peak };
      if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
      bytes += (await stat(dest)).size;
    }
    await writeFile(resolve(out, "audio/sfx/crescent-w1/SOURCES.json"), JSON.stringify(sources, null, 2) + "\n");
  } finally { await rm(temp, { recursive: true, force: true }); }
  console.log(`Crescent Barrage w1: ${images.length} images, ${takes.length} takes, ${(bytes / 1e6).toFixed(1)} MB.`);
}
