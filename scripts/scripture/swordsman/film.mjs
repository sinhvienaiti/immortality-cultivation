/** Plays the built test page in a real Chrome: frame times while it types, and sheets of consecutive frames. */
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const K = "tmp/shots/scripture/kiem-khach/", OUT = K + "chrome/";
mkdirSync(OUT, { recursive: true });

export default async function (page) {
  const out = {};
  const click = (q) => page.eval(`document.querySelector(${JSON.stringify(q)}).click()`);
  const sheet = async (name, shots, skip, cols) => {
    await page.eval(`(async () => { const src = document.querySelector("canvas"), o = document.createElement("canvas"), g = o.getContext("2d"), w = 300, h = 212; o.width = w * ${cols}; o.height = h * Math.ceil(${shots} / ${cols});
      g.fillStyle = document.body.dataset.theme === "night" ? "#14172b" : "#f2f6ff"; g.fillRect(0, 0, o.width, o.height);
      for (let i = 0; i < ${shots}; i += 1) { for (let j = 0; j < ${skip}; j += 1) await new Promise(requestAnimationFrame); g.drawImage(src, 0, 0, src.width, src.height, (i % ${cols}) * w, Math.floor(i / ${cols}) * h, w, h); }
      o.id = "sheet"; o.style.cssText = "position:fixed;left:0;top:0;z-index:9;margin:0;aspect-ratio:auto;width:" + o.width + "px;height:" + o.height + "px"; document.body.append(o); })()`);
    await page.shot(OUT + name); await page.eval("document.getElementById('sheet').remove()");
  };
  const times = () => page.eval(`(async () => { const d = []; let p = await new Promise(requestAnimationFrame); for (let i = 0; i < 240; i += 1) { const n = await new Promise(requestAnimationFrame); d.push(n - p); p = n; } d.sort((a, b) => a - b); return { p50: +d[120].toFixed(1), p99: +d[237].toFixed(1), worst: +d[239].toFixed(1) }; })()`);

  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  // Keeps the last picture readable, for the sheets only.
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: "const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, o) { return get.call(this, k, k === \"webgl\" ? { ...o, preserveDrawingBuffer: true } : o); };" });
  await page.goto(pathToFileURL(K + (process.env.PAGE ?? "go-thu.html")).href); await page.sleep(500);
  await page.shot(OUT + "page.png");
  for (const wpm of [45, 80, 130]) { await click(`[data-wpm="${wpm}"]`); await page.sleep(700); out["frames " + wpm] = await times(); if (wpm !== 80) await sheet(`go-${wpm}.png`, 24, 2, 6); await click(`[data-wpm="${wpm}"]`); await page.sleep(1500); }
  await click('[data-wpm="80"]'); await page.sleep(900); await click("#miss"); await sheet("miss.png", 18, 2, 6); await click('[data-wpm="80"]');
  await click("#night"); await sheet("night.png", 6, 4, 6);
  return out;
}
