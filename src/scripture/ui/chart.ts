/** Speed and mistakes over the seconds of one run: one WPM axis, a crosshair, a table for readers who want numbers. */
import type { RunSummary } from "../sim/engine";
import { el } from "./dom";
import { inUnit, unitName } from "./units";

const NS = "http://www.w3.org/2000/svg";
const W = 720;
const H = 200;
const PAD = { left: 40, right: 14, top: 12, bottom: 34 };

function svg(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A round axis top with three steps. */
export function axisTop(max: number): number {
  const step = [5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100, 150, 200].find((s) => s * 3 >= max) ?? Math.ceil(max / 300) * 100;
  return step * 3;
}

const dayText = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Speed of page after page of one kind; the pages themselves are in the table under it. */
export function historyChart(pages: readonly { readonly at: number; readonly wpm: number; readonly accuracy: number }[]): HTMLElement {
  const runs = pages.map((page) => ({ ...page, wpm: inUnit(page.wpm) }));
  const unit = unitName();
  const long = unit === "CPM" ? "Characters per minute" : "Words per minute";
  const top = axisTop(Math.max(10, ...runs.map((run) => run.wpm)));
  const last = Math.max(1, runs.length - 1);
  const x = (i: number) => (runs.length === 1 ? W / 2 : PAD.left + 6 + (i / last) * (W - PAD.left - PAD.right - 12));
  const y = (v: number) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const chart = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": long + " of each page, oldest first" });
  for (let n = 0; n <= 3; n += 1) {
    const v = (top / 3) * n;
    chart.append(svg("line", { class: "sa-grid", x1: PAD.left, x2: W - PAD.right, y1: y(v), y2: y(v) }), svg("text", { class: "sa-tick", x: PAD.left - 8, y: y(v) + 4, "text-anchor": "end" }, String(v)));
  }
  chart.append(svg("text", { class: "sa-tick", x: PAD.left, y: H - 6 }, dayText(runs[0]!.at)));
  if (runs.length > 1) chart.append(svg("text", { class: "sa-tick", x: W - PAD.right, y: H - 6, "text-anchor": "end" }, dayText(runs.at(-1)!.at)));
  chart.append(svg("path", { class: "sa-wpm", d: runs.map((run, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(run.wpm).toFixed(1)).join("") }));
  // Past this many the marks would touch.
  if (runs.length <= 60) runs.forEach((run, i) => chart.append(svg("circle", { class: "sa-dot", cx: x(i), cy: y(run.wpm), r: 4 })));
  const mark = svg("circle", { class: "sa-dot sa-dot-on", r: 6, visibility: "hidden" });
  chart.append(mark);
  const tip = el("div", "sa-tip");
  tip.hidden = true;
  const plot = el("div", "sa-plot", chart as unknown as Node, tip);
  plot.addEventListener("pointermove", (event) => {
    const rect = plot.getBoundingClientRect();
    const at = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.min(runs.length - 1, Math.max(0, Math.round(((at - x(0)) / Math.max(1, x(last) - x(0))) * last)));
    const run = runs[i]!;
    for (const [key, value] of [["cx", x(i)], ["cy", y(run.wpm)], ["visibility", "visible"]] as const) mark.setAttribute(key, String(value));
    tip.hidden = false;
    tip.textContent = Math.round(run.wpm) + " " + unit + " · " + Math.round(run.accuracy) + "% · " + dayText(run.at);
    tip.style.left = Math.min(78, Math.max(22, (x(i) / W) * 100)) + "%";
  });
  plot.addEventListener("pointerleave", () => { tip.hidden = true; mark.setAttribute("visibility", "hidden"); });
  return el("figure", "sa-chart", el("figcaption", "sa-legend", long + ", page by page"), plot);
}

export function runChart(run: RunSummary["seconds"]): HTMLElement {
  const seconds = run.map((s) => ({ ...s, raw: inUnit(s.raw), wpm: inUnit(s.wpm) }));
  const unit = unitName();
  const box = el("figure", "sa-chart");
  // Three-second means: single seconds of raw speed are mostly noise.
  const raw = seconds.map((_, i) => { const part = seconds.slice(Math.max(0, i - 1), i + 2); return part.reduce((a, s) => a + s.raw, 0) / part.length; });
  const top = axisTop(Math.max(10, ...raw, ...seconds.map((s) => s.wpm)));
  const last = Math.max(1, seconds.length - 1);
  const x = (i: number) => PAD.left + (i / last) * (W - PAD.left - PAD.right);
  const y = (v: number) => H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const chart = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Speed in " + unit + " and mistakes for each second of the page" });
  for (let n = 0; n <= 3; n += 1) {
    const v = (top / 3) * n;
    chart.append(svg("line", { class: "sa-grid", x1: PAD.left, x2: W - PAD.right, y1: y(v), y2: y(v) }), svg("text", { class: "sa-tick", x: PAD.left - 8, y: y(v) + 4, "text-anchor": "end" }, String(v)));
  }
  const every = [5, 10, 15, 30, 60, 120].find((s) => seconds.length / s <= 6) ?? 300;
  for (let s = every; s <= seconds.length; s += every) chart.append(svg("text", { class: "sa-tick", x: x(s - 1), y: H - 6, "text-anchor": "middle" }, s + "s"));
  const path = (values: readonly number[]) => values.map((v, i) => (i === 0 ? "M" : "L") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
  chart.append(svg("path", { class: "sa-raw", d: path(raw) }), svg("path", { class: "sa-wpm", d: path(seconds.map((s) => s.wpm)) }));
  seconds.forEach((s, i) => {
    if (s.errors > 0) { const cx = x(i); const cy = H - PAD.bottom + 9; chart.append(svg("path", { class: "sa-error", d: `M${cx - 4} ${cy - 4}l8 8m0 -8l-8 8` })); }
  });
  const cross = svg("line", { class: "sa-cross", y1: PAD.top, y2: H - PAD.bottom, x1: 0, x2: 0, visibility: "hidden" });
  chart.append(cross);
  const tip = el("div", "sa-tip");
  tip.hidden = true;
  const plot = el("div", "sa-plot", chart as unknown as Node, tip);
  plot.addEventListener("pointermove", (event) => {
    const rect = plot.getBoundingClientRect();
    const at = ((event.clientX - rect.left) / rect.width) * W;
    const i = Math.min(seconds.length - 1, Math.max(0, Math.round(((at - PAD.left) / (W - PAD.left - PAD.right)) * last)));
    const s = seconds[i]!;
    cross.setAttribute("x1", String(x(i)));
    cross.setAttribute("x2", String(x(i)));
    cross.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.textContent = "Second " + (i + 1) + " · " + Math.round(s.wpm) + " " + unit + " · raw " + Math.round(raw[i]!) + (s.errors > 0 ? " · " + s.errors + (s.errors === 1 ? " mistake" : " mistakes") : "");
    tip.style.left = Math.min(78, Math.max(22, (x(i) / W) * 100)) + "%";
  });
  plot.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  const legend = el("figcaption", "sa-legend", el("span", "sa-key-wpm", unit + " so far"), el("span", "sa-key-raw", "Raw speed"), el("span", "sa-key-error", "Mistake"));
  const table = el("table", "", el("thead", "", el("tr", "", ...["Second", unit, "Raw", "Mistakes"].map((t) => el("th", "", t)))),
    el("tbody", "", ...seconds.map((s, i) => el("tr", "", ...[i + 1, Math.round(s.wpm), Math.round(raw[i]!), s.errors].map((v) => el("td", "", String(v)))))));
  box.append(legend, plot, el("details", "sa-table", el("summary", "", "Show as a table"), el("div", "", table)));
  return box;
}
