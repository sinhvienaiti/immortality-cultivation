import type { TrialKind } from "../../content/types";

// Rounded RGB means of the shipped title-band and stats-strip pixels (607b).
export const REALM_PAPER = { title: "#dead74", stats: "#f3d2ae" } as const;
export const REALM_INK = "#51320f";
export const PAPER_METRIC_COLORS = { ivory: REALM_INK, jade: "#24553d", amber: "#754a10", cinnabar: "#8b2e21", gold: "#6d4610" } as const;
export const REALM_FINISH_MS = 1100;
export const REALM_BACKLASH_MS = 800;

export interface RealmBox { x: number; y: number; w: number; h: number }
export const SHELL_SLICES = { left: 47, right: 47, top: 47, bottom: 47 } as const;
export function overlaps(a: RealmBox, b: RealmBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
/** All boxes are viewport pixels; the DOM consumes these same boxes. */
export function layoutRealm(viewportW: number, viewportH: number, kind: TrialKind) {
  const shell = { x: viewportW * .11, y: viewportH * .2, w: viewportW * .78, h: viewportH * .72 };
  const scale = Math.min(1, shell.w / 1440, shell.h / 740), border = 47 * scale;
  const inner = { x: shell.x + border, y: shell.y + border, w: shell.w - 2 * border, h: shell.h - 2 * border };
  const title = { ...inner, h: inner.h * .14 };
  const field = { ...inner, y: title.y + title.h, h: inner.h * .64 };
  const strip = { ...inner, y: field.y + field.h, h: inner.h * .22 };
  const icon = { x: shell.x - 14 * scale, y: shell.y - 72 * scale, w: 100 * scale, h: 100 * scale };
  const bubble = { x: icon.x + icon.w - 8 * scale, y: shell.y - 61 * scale, w: Math.min(inner.w * .73, 740 * scale), h: 50 * scale };
  const gap = 18 * scale, colW = (strip.w - gap * 4) / 3;
  const columns = Array.from({ length: 3 }, (_, i) => ({ x: strip.x + gap + i * (colW + gap), y: strip.y + 5 * scale, w: colW, h: strip.h - 10 * scale }));
  const timerColumn = columns[kind === "scripture" ? 1 : 0]!;
  const ringW = Math.min(132 * scale, timerColumn.w * .42), ringH = ringW * 244 / 272;
  const timerRing = { x: timerColumn.x + (timerColumn.w - ringW) / 2, y: timerColumn.y + 32 * scale, w: ringW, h: ringH };
  const timerNumber = { x: timerRing.x + ringW * .1, y: timerRing.y + (ringH - 64 * scale) / 2, w: ringW * .8, h: 64 * scale };
  const markW = Math.max(80, 96 * scale), markH = Math.max(18, 22 * scale);
  const timerBar = { x: timerColumn.x + 12 * scale, y: timerNumber.y + 26 * scale, w: timerColumn.w - 24 * scale, h: 44 * scale };
  const marks = kind === "question" ? [50, 80].map(at => ({ x: timerBar.x + timerBar.w * at / 100 - 20, y: timerColumn.y + 36 * scale + 2, w: 40, h: 14, font: 14 })) : [
    { x: timerRing.x - markW - 4, y: timerRing.y, w: markW, h: markH, font: Math.max(14, 16 * scale) },
    { x: timerRing.x + ringW + 4, y: timerRing.y + ringH * .24, w: markW, h: markH, font: Math.max(14, 16 * scale) },
    { x: timerRing.x + ringW + 4, y: timerRing.y + ringH * .7, w: markW, h: markH, font: Math.max(14, 16 * scale) },
  ];
  return { shell, title, field, strip, icon, bubble, columns, timerRing, timerBar, timerNumber, marks, scale, border, slices: SHELL_SLICES };
}

export function layoutCutin(viewportW: number, viewportH: number) {
  const w = Math.min(viewportW, viewportH * 16 / 9), h = w * 9 / 16;
  const band = { x: (viewportW - w) / 2, y: (viewportH - h) / 2, w, h };
  const size = Math.min(240, w * .15);
  const badge = { x: band.x + w * .79, y: band.y + h * .61, w: size, h: size * 244 / 272 };
  return { band, badge };
}

export function placeBox(el: HTMLElement, box: RealmBox, parent: Pick<RealmBox, "x" | "y"> = { x: 0, y: 0 }): void {
  Object.assign(el.style, { position: "absolute", left: `${box.x - parent.x}px`, top: `${box.y - parent.y}px`, width: `${box.w}px`, height: `${box.h}px`, boxSizing: "border-box" });
}
