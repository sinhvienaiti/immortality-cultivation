// The approved lab recordings, at the level and onset of coiling-dragon-elements, kunpeng-sea and sound.ts.
// Same Opus pipeline as bake-van-kiem-v13-audio. No synthesis.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "art-src/lab"), bank = resolve(root, "public/assets/immortality-cultivation/audio/sfx");
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-";
// Relative source, id, target LUFS-M, lead, fade [from, over] in seconds of the file.
const takes = [
  ["boss-entrance-roar/take6", "boss-entrance-roar", -13.5, .0094],
  ["flying-sword-flyby/take4", "fs-flyby-4", -15, 0],
  ["twin-dragon-roar-a/take5", "twin-dragon-roar-a", -13.5, .0165],
  ["twin-dragon-roar-b/take4", "twin-dragon-roar-b", -13.5, .0401],
  ["twin-dragon-roar-c/take3", "twin-dragon-roar-c", -13.5, .0295],
  ["twin-mountain-echo/take1", "twin-mountain-echo", -25, .0171],
  ["twin-sparkle-ticks/take2", "twin-sparkle-ticks", -28, .0576],
  ["twin-roar-rumble/take3", "twin-roar-rumble", -25, .0195],
  ["water-charge-long/take4", "draw", null, .38, 2.30, .10, .46],
  ["water-wave/take3", "suck", null, .38, .97, .18, .30],
  ["water-wave/take2", "rush", null, .012, 1.15, .8, .64],
  ["ult-water-sea/take3", "sea", null, .13, 2.42, 1.25, .23],
  ["water-big-burst/take1", "break", null, .04, 1.2, 1.45, .54],
  ["water-pillar/take4", "spray", null, .04, 1.17, 1.1, .32],
  ["water-tail/take3", "rain", null, .01, undefined, undefined, 1.35],
];
for (const voice of ["fire", "thunder", "water", "poison", "earth"]) {
  const add = (id, kind, take, gain, at, over) => takes.push([`${voice}-${kind}/take${take}`, voice + "-" + id, null, 0, at, over, gain]);
  add("charge", "charge-long", 1, .30, 1.7, .4);
  add("whirl", "vortex-loop", 1, .26, 5.2, 1.4);
  add("surge", "wave", 1, .30);
  add("surge-2", "wave", 2, .28);
  add("burst", "big-burst", 1, .42);
  add("tail", voice === "fire" ? "ring-burst" : "tail", 1, .24, 3.6, 1.6);
}
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
const meter = file => {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "apad=pad_dur=0.5,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
};
const out = resolve(bank, "forge-beasts"), sources = {};
await mkdir(out, { recursive: true });
let bytes = 0;
for (const [from, name, target, start, fadeAt, fadeS, linear] of takes) {
  const file = resolve(lab, S + from + ".wav"), dest = resolve(out, name + ".ogg");
  const whole = meter(file), gain = Math.min(linear ? 20 * Math.log10(linear) : target - whole.loud, -1.5 - whole.peak);
  const end = fadeAt === undefined ? "areverse,afade=t=in:d=0.03,areverse" : `afade=t=out:st=${fadeAt - start}:d=${fadeS},atrim=end=${fadeAt + fadeS - start}`;
  const encode = down => {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `atrim=start=${start},asetpts=PTS-STARTPTS,volume=${gain - down}dB,${end}`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
    return meter(dest);
  };
  // Opus overshoots on a bell's strike: that file is written lower and its card plays it back up by the same `downDb`.
  let down = 0, made = encode(0);
  while (made.peak > -1 && down < 4) made = encode(down += .5);
  const seconds = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dest], { encoding: "utf8" });
  sources[name] = { source: S + from + ".wav", targetLufsM: target, gainDb: +gain.toFixed(2), downDb: down, lufsM: made.loud, truePeakDb: made.peak, seconds: +seconds.toFixed(3) };
  if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
  bytes += (await stat(dest)).size;
}
await writeFile(resolve(out, "SOURCES.json"), JSON.stringify(sources, null, 2) + "\n");
console.log(`Forge beasts: ${takes.length} takes, ${(bytes / 1e3).toFixed(0)} kB.`);
await writeFile(resolve(root, "src/audio/forge-takes.json"), JSON.stringify(Object.fromEntries(Object.entries(sources).map(([id, row]) => [id, [Math.round(row.seconds * 1000), row.downDb]])), null, 1) + "\n");
