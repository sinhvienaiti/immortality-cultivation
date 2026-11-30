import "@fontsource/cormorant-garamond/700.css";
import "./word-style/style.css";
import { createGlyphs, drawWord, FRAME, loadAssets } from "./word-style/renderer";
import { measureRecipe, measureStyle } from "./word-style/measure";
import { CYCLE_MS, percentile, stateAt } from "./word-style/timeline";

const host = document.querySelector<HTMLElement>("#ws-lab")!;
const frame = document.createElement("div"); frame.className = "ws-frame";
const background = new Image(); background.alt = "";
// Vite serves the owner's source frame only in this dev entry; nothing is copied into game art.
background.src = new URL("../../art-src/ui/mockups/hud-frameless-v1/play-frame.png", import.meta.url).href;
const canvas = document.createElement("canvas"); canvas.width = FRAME.width; canvas.height = FRAME.height;
canvas.setAttribute("aria-label", "Automatically typing blade, thunder and jade");
const controls = document.createElement("div"); controls.className = "ws-controls";
controls.innerHTML = '<span>Thunder Seal · Motion study</span><button type="button">Pause</button><button type="button">Restart</button><label><input type="checkbox">Reduced motion</label>';
const status = document.createElement("div"); status.className = "ws-status";
frame.append(background, canvas, controls, status); host.append(frame);
const resize = () => { frame.style.transform = `scale(${Math.min(innerWidth / FRAME.width, innerHeight / FRAME.height)})`; };
addEventListener("resize", resize); resize();
const media = matchMedia("(prefers-reduced-motion: reduce)");
const checkbox = controls.querySelector("input")!; checkbox.checked = media.matches;
media.addEventListener("change", () => { checkbox.checked = media.matches; });
let elapsed = 0, paused = false, previous: number | undefined, rendered = 0;
const renderMs: number[] = [], rafMs: number[] = [];
const wallNow = window.__wsRealNow ?? performance.now.bind(performance);
const ctx = canvas.getContext("2d")!;
await Promise.all([background.decode(), document.fonts.load('700 100px "Cormorant Garamond"')]);
const assets = await loadAssets(), glyphs = createGlyphs(assets);
const materialMeasurement = measureStyle(background, glyphs), recipeMeasurement = measureRecipe(assets, glyphs, background);
let recipe: ReturnType<typeof drawWord>;
const render = () => {
  const stamp = wallNow(), state = stateAt(elapsed);
  recipe = drawWord(ctx, state, checkbox.checked, assets, glyphs, background); rendered++;
  status.textContent = `${state.word} · ${state.wpm} WPM · ${state.error ? "Correct with Backspace" : state.typed === state.word.length ? "Complete" : `${state.typed}/${state.word.length}`} · ${checkbox.checked ? "Reduced motion" : "Full motion"}`;
  renderMs.push(wallNow() - stamp); if (renderMs.length > 2400) renderMs.shift();
};
controls.querySelectorAll("button")[0]!.onclick = () => { paused = !paused; controls.querySelector("button")!.textContent = paused ? "Play" : "Pause"; };
controls.querySelectorAll("button")[1]!.onclick = () => { elapsed = 0; render(); };
checkbox.onchange = render;
window.__wsLab = {
  ready: true, cycleMs: CYCLE_MS,
  state: () => ({ ...stateAt(elapsed), reduced: checkbox.checked, rendered, recipe }),
  seek: (ms: number) => { elapsed = ms; render(); return window.__wsLab!.state(); },
  pause: (value = true) => { paused = value; previous = undefined; },
  reduce: (value: boolean) => { checkbox.checked = value; render(); },
  metrics: () => ({ materialMeasurement, ...recipeMeasurement, mode: window.__wsRealNow ? "virtual-rAF; render CPU is real wall time" : "live-rAF",
    render: { samples: renderMs.length, medianMs: percentile(renderMs, .5), p95Ms: percentile(renderMs, .95) },
    raf: { samples: rafMs.length, medianMs: percentile(rafMs, .5), p95Ms: percentile(rafMs, .95) }, viewport: [innerWidth, innerHeight] }),
  clearMetrics: () => { renderMs.length = 0; rafMs.length = 0; },
};
render();
const loop = (now: number) => {
  if (previous !== undefined) {
    const dt = now - previous;
    if (!paused) elapsed += dt;
    rafMs.push(dt); if (rafMs.length > 2400) rafMs.shift();
  }
  previous = now; render(); requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

declare global {
  interface Window {
    __wsRealNow?: () => number;
    __wsLab?: {
      ready: boolean; cycleMs: number; state(): unknown; seek(ms: number): unknown;
      pause(value?: boolean): void; reduce(value: boolean): void; clearMetrics(): void;
      metrics(): unknown;
    };
  }
}
