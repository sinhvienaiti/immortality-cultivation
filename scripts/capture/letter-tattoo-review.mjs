// xa65: keep native screenshots; assemble one second per image followed by real typing.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

const game = fileURLToPath(new URL("../../", import.meta.url));
const review = resolve(game, "../../../typing-game-review");
const work = join(review, "captures/tu-tien/letter-tattoo-game");
const out = join(review, "owner-review/2026-12-03/tu-tien/letter-tattoo-game");
const round = Number(process.argv[2] ?? 1);
const { files, clip } = JSON.parse(readFileSync(join(work, `r${round}-files.json`), "utf8"));
const run = (tool, args) => {
  const result = spawnSync(tool, args, { stdio: "inherit" });
  if (result.error || result.status) throw result.error ?? Error(`${tool}: ${result.status}`);
};
const ffmpeg = "/opt/homebrew/bin/ffmpeg", magick = "/opt/homebrew/bin/magick";
const list = join(work, `r${round}-stills.ffconcat`);
writeFileSync(list, "ffconcat version 1.0\n" + files.map(file => `file '${file}'\nduration 1\n`).join("") + `file '${files.at(-1)}'\n`);
const stills = join(work, `r${round}-stills.mp4`);
run(ffmpeg, ["-y", "-loglevel", "error", "-safe", "0", "-f", "concat", "-i", list, "-t", String(files.length), "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,fps=30", "-c:v", "libx264", "-threads", "4", "-crf", "23", "-pix_fmt", "yuv420p", stills]);
const concat = join(work, `r${round}-review.ffconcat`);
let detailClip;
if (round > 1) {
  const details = files.map((file, index) => {
    const detail = join(work, `r${round}-zoom-${index}.jpg`);
    // The source stays intact. These separate, labelled crops expose the letter face to the judge.
    const height = basename(file).includes("-1080-") ? 1080 : 720;
    run(magick, [file, "-crop", `${height === 1080 ? 960 : 640}x140+0+${height - 140}`, "+repage", "-resize", "1920x", "-background", "#0B0F16", "-gravity", "Center", "-extent", "1920x1080", "-gravity", "North", "-fill", "#F4EFE3", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-pointsize", "28", "-annotate", "+0+80", `Detail crop (${height === 1080 ? 2 : 3}x) | ${basename(file, ".jpg")}`, detail]);
    return detail;
  });
  const detailList = join(work, `r${round}-detail.ffconcat`);
  writeFileSync(detailList, "ffconcat version 1.0\n" + details.map(file => `file '${file}'\nduration 1\n`).join("") + `file '${details.at(-1)}'\n`);
  detailClip = join(work, `r${round}-detail.mp4`);
  run(ffmpeg, ["-y", "-loglevel", "error", "-safe", "0", "-f", "concat", "-i", detailList, "-t", String(details.length), "-vf", "fps=30", "-c:v", "libx264", "-threads", "4", "-crf", "23", "-pix_fmt", "yuv420p", detailClip]);
  details.forEach(file => rmSync(file));
}
writeFileSync(concat, `ffconcat version 1.0\nfile '${stills}'\n${detailClip ? `file '${detailClip}'\n` : ""}file '${clip}'\n`);
run(ffmpeg, ["-y", "-loglevel", "error", "-safe", "0", "-f", "concat", "-i", concat, "-c", "copy", "-movflags", "+faststart", join(out, `r${round}-review.mp4`)]);
for (const height of [1080, 720]) for (const style of ["classic", "imperial-gold", "sakura-dawn"]) {
  const group = files.filter(file => basename(file).includes(`-${height}-${style}-`));
  const tiles = group.map((file, index) => {
    const tile = join(work, `r${round}-tile-${index}.jpg`);
    run(magick, [file, "-gravity", "South", "-crop", `${height === 1080 ? 1920 : 1280}x170+0+0`, "+repage", "-resize", "1920x", "-background", "#0B0F16", "-fill", "#F4EFE3", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-splice", "0x26", "-pointsize", "18", "-annotate", "+0+4", basename(file, ".jpg"), tile]);
    return tile;
  });
  run(magick, ["montage", ...tiles, "-tile", "1x6", "-geometry", "+2+2", "-background", "#0B0F16", join(out, `r${round}-detail-${height}-${style}.jpg`)]);
  tiles.forEach(file => rmSync(file));
}
console.log(join(out, `r${round}-review.mp4`));
