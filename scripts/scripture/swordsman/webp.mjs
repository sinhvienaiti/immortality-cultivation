/** Turns the scenery pages into WebP in a real Chrome (no library): about a sixth of the PNG's weight. Run after world/build.mjs --public:
 *  node src/kit/tools/cdp-run.mjs scripts/scripture/swordsman/webp.mjs   (ONLY=world,scene-ghost for some of them, QUALITY=0.9) */
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";

const dest = new URL("../../../public/assets/scripture/swordsman/", import.meta.url);
const ONLY = (process.env.ONLY ?? "world,scene-town,scene-wisteria,scene-rice,scene-palace,scene-city,scene-ghost").split(",");
const QUALITY = Number(process.env.QUALITY ?? .9);

export default async function (page) {
  await page.goto("about:blank", { settle: 100 });
  const out = {};
  for (const name of ONLY) {
    const json = new URL(name + ".json", dest);
    if (!existsSync(json)) { out[name] = "absent"; continue; }
    const map = JSON.parse(readFileSync(json, "utf8"));
    const sets = [(map.world ?? map).images, map.cast?.images ?? {}];
    for (const [images, sheet, file] of sets.flatMap((set) => Object.entries(set).map(([key, file]) => [set, key, file]))) {
      const png = new URL(file, dest);
      if (!file.endsWith(".png") || !existsSync(png)) continue;
      await page.eval("window.__in = []; 0");
      const text = readFileSync(png).toString("base64");
      for (let i = 0; i < text.length; i += 4e6) await page.eval(`window.__in.push(${JSON.stringify(text.slice(i, i + 4e6))}); 0`);
      const length = await page.eval(`(async () => {
        const bytes = await (await fetch("data:image/png;base64," + window.__in.join(""))).blob();
        window.__in = [];
        const picture = await createImageBitmap(bytes);
        const canvas = new OffscreenCanvas(picture.width, picture.height);
        canvas.getContext("2d").drawImage(picture, 0, 0);
        const blob = await canvas.convertToBlob({ type: "image/webp", quality: ${QUALITY} });
        if (blob.type !== "image/webp") throw Error("no WebP here");
        window.__out = await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result.split(",")[1]); r.readAsDataURL(blob); });
        return window.__out.length;
      })()`);
      if (typeof length !== "number") throw Error(file + ": " + JSON.stringify(length));
      let back = "";
      while (back.length < length) back += await page.eval(`window.__out.slice(${back.length}, ${back.length + 4e6})`);
      const webp = file.replace(/png$/, "webp");
      const before = statSync(png).size;
      writeFileSync(new URL(webp, dest), Buffer.from(back, "base64"));
      images[sheet] = webp;
      out[webp] = (before / 1e6).toFixed(1) + " MB → " + (statSync(new URL(webp, dest)).size / 1e6).toFixed(1) + " MB";
      unlinkSync(png);
    }
    writeFileSync(json, JSON.stringify(map) + "\n");
  }
  return out;
}
