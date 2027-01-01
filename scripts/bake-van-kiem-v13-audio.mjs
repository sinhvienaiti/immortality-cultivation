// Myriad Swords v13's own takes, at the lab's level, lead and fade (.wt-ic-lab-all/src/lab/sound.ts SPRINT_TAKES).
// The other takes of the approved mix are already in the game's banks and are reused (src/audio/van-kiem-v13.ts).
// The level follows copy-sword-guard-r16-assets.mjs: momentary maximum to the target, never past −1.5 dBTP, mono Opus.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all/art-src/lab"), bank = resolve(root, "public/assets/immortality-cultivation/audio/sfx");
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-";
// Relative source, id, target LUFS-M, lead, fade [from, over] in seconds of the file.
const takes = [
  ["cutin-sword-swarm/take1", "cutin-sword-swarm", -25, .2694, 3.8694, 1.2],
  ["twin-bronze-bell-high/take4", "twin-bronze-bell-high", -13.5, .0144],
  ["twin-bell-giant/take6", "twin-bell-giant", -11.5, .0147],
  ["twin-fire-whoosh-b/take6", "twin-fire-whoosh-b", -21, 0],
  ["twin-deep-boom/take1", "twin-deep-boom", -22, 0],
  ["cutin-power-burst/take3", "cutin-power-burst", -21, 0, 3.6, 1.2],
  ["twin-ember-crackle/take1", "twin-ember-crackle", -26, 0],
];
const reused = {
  "sword-array-v3": ["ult-preverb-swell", "fs-hum", "fs-launch", "ult-release-instant", "fs-whoosh-2", "fs-whoosh-4", "fs-stake-1", "fs-stake-2", "fs-stake-4", "ult-climax-boom", "boss-phase-shockwave", "ult-close-tail", "twin-pearl-shimmer"],
  "sword-guard-r16": ["fs-flyby-3", "twin-glint-shimmer", "confirm-stone"],
  "crescent-w1": ["whoosh-1", "whoosh-3", "fire-whoosh"],
};
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
for (const [name, files] of Object.entries(reused)) for (const file of files) await stat(resolve(bank, name, file + ".ogg")).catch(() => { throw Error(`${name}/${file}: run scripts/copy-${name}-assets.mjs first`); });
const meter = file => {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "apad=pad_dur=0.5,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
};
const out = resolve(bank, "van-kiem-v13"), sources = {};
await mkdir(out, { recursive: true });
let bytes = 0;
for (const [from, name, target, start, fadeAt, fadeS] of takes) {
  const file = resolve(lab, S + from + ".wav"), dest = resolve(out, name + ".ogg");
  const whole = meter(file), gain = Math.min(target - whole.loud, -1.5 - whole.peak);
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
await writeFile(resolve(out, "SOURCES.json"), JSON.stringify({ ...sources, reused: Object.entries(reused).flatMap(([name, files]) => files.map(file => `${name}/${file}.ogg`)) }, null, 2) + "\n");
console.log(`Myriad Swords v13: ${takes.length} takes, ${(bytes / 1e3).toFixed(0)} kB.`);
