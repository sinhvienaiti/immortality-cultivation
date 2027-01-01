// Sword Ward v17's own takes, at the lab's level and fade (.wt-ic-lab-all/src/lab/sound.ts SPRINT_TAKES).
// The other fifteen takes of the approved mix are already in the game's banks and are reused (src/audio/sword-guard-v17.ts).
// The level follows copy-sword-guard-r16-assets.mjs: momentary maximum to the target, never past −1.5 dBTP, mono Opus.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const lab = resolve(root, "../.wt-ic-lab-all/art-src/lab"), bank = resolve(root, "public/assets/immortality-cultivation/audio/sfx");
const S = "firefly-sprint-2026-11-05/sound/tt-sfx-";
// Relative source, id, target LUFS-M, fade [from, over] in seconds.
const takes = [
  ["twin-fire-whoosh-b/take6", "twin-fire-whoosh-b", -21],
  ["twin-ember-crackle/take1", "twin-ember-crackle", -26],
  ["twin-deep-boom/take1", "twin-deep-boom", -22],
  ["cutin-power-burst/take3", "cutin-power-burst", -21, 3.6, 1.2],
];
const reused = {
  "sword-array-v3": ["ult-preverb-swell", "guard-body", "fs-hum", "fs-launch", "fs-whoosh-4", "fs-stake-1", "fs-stake-2", "fs-stake-4", "ult-release-instant", "ult-climax-boom", "boss-phase-shockwave", "ult-close-tail"],
  "sword-guard-r16": ["fs-flyby-3", "twin-glint-shimmer", "confirm-stone"],
  "crescent-w1": ["fire-breath", "fire-whoosh"],
};
if (!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root, ".gitignore"), "utf8"))) throw Error("Media must remain ignored");
for (const [name, files] of Object.entries(reused)) for (const file of files) await stat(resolve(bank, name, file + ".ogg")).catch(() => { throw Error(`${name}/${file}: run scripts/copy-${name}-assets.mjs first`); });
const meter = file => {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "apad=pad_dur=0.5,ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  return { loud: Math.max(...[...log.matchAll(/ M:\s*(-?[\d.]+)/g)].map(m => +m[1])), peak: +[...log.matchAll(/Peak:\s*(-?[\d.]+) dBFS/g)].at(-1)[1] };
};
const out = resolve(bank, "sword-guard-v17"), sources = {};
await mkdir(out, { recursive: true });
let bytes = 0;
for (const [from, name, target, fadeAt, fadeS] of takes) {
  const file = resolve(lab, S + from + ".wav"), dest = resolve(out, name + ".ogg");
  const whole = meter(file), gain = Math.min(target - whole.loud, -1.5 - whole.peak);
  const end = fadeAt === undefined ? "areverse,afade=t=in:d=0.03,areverse" : `afade=t=out:st=${fadeAt}:d=${fadeS},atrim=end=${fadeAt + fadeS}`;
  const encode = down => {
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", file, "-af", `volume=${gain - down}dB,${end}`, "-ar", "48000", "-ac", "1", "-c:a", "libopus", "-b:a", "96k", dest]);
    return meter(dest);
  };
  // Opus overshoots on a sharp crackle: that file is written lower and its card plays it back up by the same `downDb`.
  let down = 0, made = encode(0);
  while (made.peak > -1 && down < 4) made = encode(down += .5);
  if (made.peak > -1) throw Error(`${name}: ${made.peak} dBTP`);
  const seconds = +execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dest], { encoding: "utf8" });
  sources[name] = { source: S + from + ".wav", targetLufsM: target, gainDb: +gain.toFixed(2), downDb: down, lufsM: made.loud, truePeakDb: made.peak, seconds: +seconds.toFixed(3) };
  bytes += (await stat(dest)).size;
}
await writeFile(resolve(out, "SOURCES.json"), JSON.stringify({ ...sources, reused: Object.entries(reused).flatMap(([name, files]) => files.map(file => `${name}/${file}.ogg`)) }, null, 2) + "\n");
console.log(`Sword Ward v17: ${takes.length} takes, ${(bytes / 1e3).toFixed(0)} kB.`);
