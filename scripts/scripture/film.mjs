/** Films a minute of play with real keys: frames and their times go to FILM_DIR, for ffmpeg to join. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hands } from "./hands.mjs";

const DIR = process.env.FILM_DIR ?? "tmp/film";
const SECONDS = 60;

export default async function (page) {
  mkdirSync(DIR, { recursive: true });
  const hand = hands(page);
  await hand.open({ options: { mode: "words", words: 50, wordLevel: 2, textSize: 100, motion: "full", chase: true }, lifetime: 462 });
  const frames = [];
  let n = 0;
  let filming = true;
  const from = Date.now();
  const camera = (async () => {
    while (filming) {
      const shot = await page.send("Page.captureScreenshot", { format: "jpeg", quality: 85, optimizeForSpeed: true });
      const name = String(n += 1).padStart(5, "0") + ".jpg";
      writeFileSync(join(DIR, name), Buffer.from(shot.data, "base64"));
      frames.push([name, Date.now()]);
    }
  })();
  const text = await hand.text();
  const words = text.split(" ");
  await page.sleep(1200);
  const slipAt = words.slice(0, 31).join(" ").length + 1;
  await hand.type(text.slice(0, slipAt), 88, { jitter: 0.35, slip: 0.006 });
  await hand.type("x ", 88);
  await hand.type(text.slice(slipAt + words[31].length + 1), 88, { jitter: 0.35, slip: 0.006 });
  await page.sleep(3000);
  await hand.press("ArrowRight");
  await page.sleep(900);
  await hand.press("2");
  await page.sleep(1400);
  await hand.press("Enter");
  await page.sleep(500);
  await hand.type(await hand.text(), 72, { jitter: 0.35, until: async () => Date.now() - from > SECONDS * 1000 });
  filming = false;
  await camera;
  const lines = frames.map(([name, at], i) => `file '${name}'\nduration ${(((frames[i + 1]?.[1] ?? at + 40) - at) / 1000).toFixed(3)}`);
  writeFileSync(join(DIR, "frames.txt"), lines.join("\n") + "\n");
  return { frames: frames.length, seconds: (Date.now() - from) / 1000 };
}
