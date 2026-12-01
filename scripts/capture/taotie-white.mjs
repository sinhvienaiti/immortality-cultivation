/** Frame-by-frame screen coverage; near-white means every RGB channel is >= 235. */
import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
const [clip, output] = process.argv.slice(2);
if (!clip || !output) throw Error("Usage: node taotie-white.mjs <clip.mp4> <output.json>");
const width = 480, height = 270, bytes = width * height * 3;
const child = spawn("/opt/homebrew/bin/ffmpeg", ["-v", "error", "-threads", "2", "-i", clip, "-vf", `scale=${width}:${height}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"]);
let pending = Buffer.alloc(0), frame = 0, maxWhitePct = 0;
const brightFrames = [];
child.stderr.pipe(process.stderr);
for await (const chunk of child.stdout) {
  pending = Buffer.concat([pending, chunk]);
  while (pending.length >= bytes) {
    const rgb = pending.subarray(0, bytes); pending = pending.subarray(bytes);
    let white = 0;
    for (let i = 0; i < bytes; i += 3) if (rgb[i] >= 235 && rgb[i + 1] >= 235 && rgb[i + 2] >= 235) white++;
    const whitePct = white / (width * height) * 100;
    if (whitePct > .1) brightFrames.push({ frame, whitePct });
    maxWhitePct = Math.max(maxWhitePct, whitePct); frame++;
  }
}
const exit = await new Promise(resolve => child.exitCode === null ? child.once("close", resolve) : resolve(child.exitCode));
if (exit !== 0 || !frame || pending.length) throw Error("White coverage decode failed");
const result = { frames: frame, sampledResolution: `${width}x${height}`, threshold: "all RGB channels >= 235", maxWhitePct, pass: maxWhitePct <= 12, brightFrames };
await writeFile(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ frames: frame, maxWhitePct, pass: result.pass }));
if (!result.pass) process.exitCode = 1;
