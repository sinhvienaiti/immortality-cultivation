// Source: games/dragon-hold/src/ui/screen-zones.ts @06cd4e6 (adapted: Thanh Thạch Ải corridors, sky routes, mechanism slots, heart and Tâm nhãn from StageDef; fixed DOM zones that keep the Bàn Quyết clear; view insets)
/**
 * Screen zones: where HUD, wave card, shop and learning panels may sit so the
 * Bàn Quyết is never covered (canon §21.1 layers: the DOM lies over the
 * canvas, the Bàn Quyết at the bottom, outside it).
 * - `screenZones(width, height)`: the fixed DOM layout in CSS px (status top
 *   left, Core/Posture on its next row, notices on the right, a preparation
 *   card at a clear side, the shop drawer and the Bàn Quyết band);
 *   `viewInsets` gives the renderer the band to keep the field out of.
 * - `publishZones(root, stage, project)`: what a floating card must not cover
 *   on the field: the ground corridors gate → heart, the sky routes, the 6
 *   mechanism slots, the Trận Tâm and the Tâm nhãn, projected each frame;
 *   `chooseSpot` picks the first clear candidate spot (keeping the current
 *   one while it stays clear). Pure geometry, no allocation per call beyond
 *   the published lists.
 * Owner: Lane 6.
 */
import type { Projector, ScreenPoint } from "../app/contracts";
import { FIELD } from "../content/rules";
import type { MechSlotKind, StageDef } from "../content/types";
import { uiScale } from "../kit/ui/tokens";
import { FLY_DRAW_M } from "../view/actors";

// ── Fixed DOM zones ─────────────────────────────────────────────────────────

export interface ScreenZone {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** CSS px at --ui 1 (1600 × 900): the Bàn Quyết band (its cells are 28–32 px words + name + note, canon §24) and the panels. */
export const ZONE_PX = {
  margin: 12,
  /** Bàn Quyết band height at text scale 100 %: 12 px gap below, 8 + 8 padding, a cell of ~84 px. */
  quyet: 120,
  /** Extra band height per text-scale step above 100 % (the word line grows). */
  quyetPerScale: 40,
  hud: { y: 64, minHeight: 54, cardsY: 184 },
  notices: { width: 260, height: 24 },
  card: { width: 340, height: 230 },
  /** Keep the drawer to the right of slot 5, including at 1280 × 720. */
  drawer: { minWidth: 260, maxWidth: 400, viewWidth: .21 },
  /** The centre top edge contains slot 0 in Camera B. Keep the plaque in the left corner. */
  heart: { x: 8, y: 4, width: 360, height: 56 },
} as const;

// The camera keeps its original inset even when the DOM plaque grows.
const CAMERA_TOP = 64;
const hudScale = (width: number, height: number) => Math.max(1, uiScale(width, height));

/** The Bàn Quyết band height in CSS px for a viewport and text scale (100 / 125 / 150). */
export function quyetBand(width: number, height: number, textScale = 100): number {
  const ui = uiScale(width, height);
  return Math.round((ZONE_PX.quyet + ZONE_PX.quyetPerScale * Math.max(0, textScale / 100 - 1)) * ui);
}

/** Fixed edge layout: status above, preparation card at a side, shop right, words below. */
export function drawerBounds(width: number, height: number, top: number, keyboard = false) {
  const scale = hudScale(width, height);
  const {minWidth,maxWidth,viewWidth} = ZONE_PX.drawer;
  const w = keyboard ? Math.min(514, width * .2675) : Math.max(minWidth, Math.min(maxWidth, width * viewWidth));
  const y = (ZONE_PX.heart.y + ZONE_PX.heart.height + 8) * scale;
  return { x: width - 8 - w, y, width: w, height: Math.max(0, top - y - 8) };
}

export function quyetTop(doc: Document, fallback: number): number {
  return parseFloat(doc.documentElement?.style?.getPropertyValue?.("--ic-quyet-top")) || fallback;
}

export function slot4Bounds(width: number, top: number, slot: {left:number; width:number}, buttonHeight: number, panelWidth: number, ui: number) {
  const center = slot.left + slot.width / 2;
  const buttonTop = top - 6 * ui - buttonHeight;
  return { center, buttonTop, panelLeft: Math.max(8, Math.min(width - 8 - panelWidth, center - panelWidth / 2)), panelBottom: buttonTop - 10 * ui };
}

export function screenZones(width: number, height: number, textScale = 100, ownedCards = 0, bandTop = height - quyetBand(width,height,textScale), keyboard = false, drawerOpen = keyboard): readonly ScreenZone[] {
  const ui = uiScale(width, height);
  const quyet = height - bandTop;
  const scale = hudScale(width, height);
  const { heart, hud } = ZONE_PX;
  const hudW = heart.width * scale;
  // Two rows, with 14 px of padding and a 2 px gap. See .ic-hud__self.
  const rowFont = 14 * Math.max(1, .8 * textScale / 100);
  const cardW = Math.round(ZONE_PX.card.width * ui);
  const drawer = drawerBounds(width,height,bandTop,keyboard);
  const cards = ownedCardsLayout(width, height, ownedCards);
  return [
    { id: "hud", x: heart.x, y: hud.y * scale, width: hudW, height: Math.max(hud.minHeight, 16 + 2 * 1.3 * rowFont) * scale },
    { id: "top", x: heart.x, y: heart.y * scale, width: hudW, height: heart.height * scale },
    { id: "notices", x: (drawerOpen ? drawer.x - 10 * ui : width - 8) - ZONE_PX.notices.width, y: drawer.y, ...ZONE_PX.notices },
    { id: "owned-cards", ...cards },
    { id: "card", x: 8, y: cards.y + cards.height + (ownedCards > 0 ? 8 : 0), width: cardW, height: Math.round(230 * ui) },
    { id: "shop", ...drawer },
    { id: "quyet", x: 0, y: height - quyet, width, height: quyet },
  ];
}

/** A dedicated row below health; at most two visible rows, then scroll. */
export function ownedCardsLayout(width: number, height: number, count: number) {
  const cell = Math.max(40, Math.round(44 * uiScale(width, height)));
  const gap = 6;
  const columns = Math.max(1, Math.floor((Math.min(440, width - 16) + gap) / (cell + gap)));
  const rows = Math.min(2, Math.ceil(count / columns));
  return { x: ZONE_PX.heart.x, y: ZONE_PX.hud.cardsY * hudScale(width, height), width: Math.max(0, Math.min(count, columns) * (cell + gap) - gap),
    height: Math.max(0, rows * (cell + gap) - gap), cell, gap, columns };
}

/** Reserve the thin edge HUD and the word band so field landmarks stay clear. */
export function viewInsets(width: number, height: number, textScale = 100): { readonly top: number; readonly bottom: number } {
  return { top: CAMERA_TOP, bottom: quyetBand(width, height, textScale) };
}

// ── Field zones a floating card keeps off ───────────────────────────────────

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A corridor or route stretch on screen with its half-width in px. */
export interface LaneSegment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  half: number;
}

export interface ScreenZones {
  readonly lanes: LaneSegment[];
  readonly slots: Rect[];
  /** Bumped on every update (readers can tell a stale set). */
  stamp: number;
}

export interface FieldZoneOptions {
  readonly survival: boolean;
  /** Current drawn hero position in metres. */
  readonly hero: { readonly x: number; readonly z: number };
}

/** Conservative screen bounds around the hero's 3.5 m escort circle. */
export function heroZone(project: Projector, hero: FieldZoneOptions["hero"]): Rect {
  const point: ScreenPoint = { x: 0, y: 0, visible: false };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const dx of [-3.5, 3.5]) for (const dz of [-3.5, 3.5]) {
    project(hero.x + dx, 0.2, hero.z + dz, point);
    minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
    minY = Math.min(minY, point.y); maxY = Math.max(maxY, point.y);
  }
  return { x: minX, y: minY, w: Math.max(16, maxX - minX), h: Math.max(16, maxY - minY) };
}

/** Ground size of a slot mark (metres, view/stage.ts) plus a margin; the heart disc and the node spot. */
const SLOT_SIZE_M: Readonly<Record<MechSlotKind, number>> = { strip: 4.0, post: 1.6 };
const SLOT_MARGIN_M = 0.6;
const HEART_M = FIELD.heartEdgeMm / 1000;
const NODE_M = 0.9;
/** A ground corridor's drawn half-width (view/ground.ts) and a sky route's (a flyer's body). */
export const corridorHalfM = (stage: StageDef): number => (stage.field.lane?.halfWidthMm ?? 2200) / 1000;
const SKY_HALF_M = 1.6;

const registry = new WeakMap<HTMLElement, ScreenZones>();

/** The zones published for `root` (null before the first publish). */
export function zonesFor(root: HTMLElement): ScreenZones | null {
  return registry.get(root) ?? null;
}

/** Recomputes the zones of `root` from the stage and the projector (once a frame, by the card that needs them). */
export function publishZones(root: HTMLElement, stage: StageDef, project: Projector, options?: FieldZoneOptions): ScreenZones {
  let zones = registry.get(root);
  if (zones === undefined) {
    zones = { lanes: [], slots: [], stamp: 0 };
    registry.set(root, zones);
  }
  const out = zones;
  out.lanes.length = 0;
  out.slots.length = 0;
  if (options?.survival) {
    out.slots.push(heroZone(project, options.hero));
    out.stamp += 1;
    return out;
  }
  const a: ScreenPoint = { x: 0, y: 0, visible: false };
  const b: ScreenPoint = { x: 0, y: 0, visible: false };
  const c: ScreenPoint = { x: 0, y: 0, visible: false };
  const addSegment = (ax: number, az: number, bx: number, bz: number, y: number, halfM: number): void => {
    project(ax, y, az, a);
    project(bx, y, bz, b);
    if (a.x < -1e3 || b.x < -1e3) return;
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    project(mx + ((bz - az) / len) * halfM, y, mz - ((bx - ax) / len) * halfM, c);
    const half = Math.max(6, Math.hypot(c.x - (a.x + b.x) / 2, c.y - (a.y + b.y) / 2));
    out.lanes.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, half });
  };
  const addSpot = (x: number, z: number, r: number): void => {
    project(x, 0.2, z, a);
    if (a.x < -1e3) return;
    project(x + r, 0.2, z, b);
    project(x, 0.2, z + r, c);
    const rx = Math.max(8, Math.abs(b.x - a.x));
    const ry = Math.max(8, Math.abs(c.y - a.y));
    out.slots.push({ x: a.x - rx, y: a.y - ry, w: rx * 2, h: ry * 2 });
  };
  const field = stage.field;
  if (field.lane) {
    const points = field.lane.pointsMm;
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      addSegment(a.xMm / 1000, a.zMm / 1000, b.xMm / 1000, b.zMm / 1000, 0.3, corridorHalfM(stage));
    }
  } else for (const gate of field.gates) {
    if (!gate.ground) continue;
    addSegment(gate.at.xMm / 1000, gate.at.zMm / 1000, 0, 0, 0.3, corridorHalfM(stage));
  }
  for (const entry of field.skyEntries) addSegment(entry.xMm / 1000, entry.zMm / 1000, 0, 0, FLY_DRAW_M, SKY_HALF_M);
  for (const slot of field.mechSlots) addSpot(slot.at.xMm / 1000, slot.at.zMm / 1000, SLOT_SIZE_M[slot.kind] / 2 + SLOT_MARGIN_M);
  addSpot(0, 0, HEART_M + SLOT_MARGIN_M);
  for (const node of field.nodes) addSpot(node.at.xMm / 1000, node.at.zMm / 1000, NODE_M + SLOT_MARGIN_M);
  out.stamp += 1;
  return out;
}

/** Overlap area of two rects (px²). */
export function overlapArea(p: Rect, q: Rect): number {
  const ox = Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x));
  const oy = Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y));
  return ox * oy;
}

/** Length (px) of segment a→b inside `rect` grown by `pad` on every side (Liang–Barsky clip). */
export function segmentInside(rect: Rect, s: LaneSegment, pad = s.half): number {
  const x0 = rect.x - pad;
  const y0 = rect.y - pad;
  const x1 = rect.x + rect.w + pad;
  const y1 = rect.y + rect.h + pad;
  const dx = s.bx - s.ax;
  const dy = s.by - s.ay;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (!clip(-dx, s.ax - x0) || !clip(dx, x1 - s.ax) || !clip(-dy, s.ay - y0) || !clip(dy, y1 - s.ay)) return 0;
  return Math.max(0, t1 - t0) * Math.hypot(dx, dy);
}

/** What covering things at `rect` costs: route px inside it, slot area, panel area, any part off the view. */
export function spotCost(rect: Rect, zones: ScreenZones | null, keepouts: readonly Rect[], view: { w: number; h: number }): { lanes: number; slots: number; panels: number; total: number } {
  let lanes = 0;
  let slots = 0;
  let panels = 0;
  if (zones !== null) {
    for (const segment of zones.lanes) lanes += segmentInside(rect, segment);
    for (const slot of zones.slots) slots += overlapArea(rect, slot);
  }
  for (const keep of keepouts) panels += overlapArea(rect, keep);
  const off = rect.w * rect.h - overlapArea(rect, { x: 0, y: 0, w: view.w, h: view.h });
  // Slots weigh most (a card over a mechanism slot hides where to build), then routes, then panels.
  const total = slots * 4 + lanes * 40 + panels + off * 8;
  return { lanes, slots, panels, total };
}

/** Index of the spot to use among `spots`: `current` while it stays clear, else the first clear one, else the cheapest. */
export function chooseSpot(spots: readonly Rect[], zones: ScreenZones | null, keepouts: readonly Rect[], view: { w: number; h: number }, current = -1): number {
  const costs = spots.map((spot) => spotCost(spot, zones, keepouts, view).total);
  if (current >= 0 && current < spots.length && costs[current]! <= 0.5) return current;
  let best = 0;
  for (let k = 0; k < costs.length; k += 1) {
    if (costs[k]! <= 0.5) return k;
    if (costs[k]! < costs[best]!) best = k;
  }
  return best;
}

/** Visible panels under `root` a card keeps off (HUD, shop, learning frame, other cards), except `self`. */
export function keepoutRects(root: HTMLElement, self: HTMLElement): Rect[] {
  const out: Rect[] = [];
  for (const node of root.ownerDocument.querySelectorAll<HTMLElement>("[data-keepout], .kit-learning-frame, .ic-bq")) {
    if (node === self || self.contains(node) || node.contains(self) || node.closest("[hidden]") !== null) continue;
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return out;
}

/** Frameless anchors share one collision pass, including the pouch heading and scaled text. */
export function hudWingsLayout(width: number, height: number, capacity = 3, hero?: Rect, textScale = 1, extraCount = 0) {
  const scale = Math.min(width / 1920, height / 1080);
  const gap = 8, margin = 12;
  const occupied: Rect[] = hero ? [hero] : [];
  const touches = (a: Rect, b: Rect): boolean => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x
    && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
  const fit = <T extends Rect>(base: T, preferBelow = false): T => {
    const clampX = (x: number): number => Math.max(margin, Math.min(width - margin - base.w, x));
    const clampY = (y: number): number => Math.max(68, Math.min(height - margin - base.h, y));
    const home = { ...base, x: clampX(base.x), y: clampY(base.y) };
    const clear = (r: Rect): boolean => occupied.every(other => !touches(r, other));
    if (clear(home)) return home;
    const xs = [home.x, margin, width - margin - base.w, ...occupied.flatMap(r => [r.x - base.w - gap, r.x + r.w + gap])].map(clampX);
    // Keep the approved primary word below the hero whenever that row fits.
    if (preferBelow && hero && hero.y + hero.h + gap + base.h <= height - margin) {
      const below = xs.map(x => ({ ...base, x, y: hero.y + hero.h + gap }))
        .sort((a, b) => Math.abs(a.x - home.x) - Math.abs(b.x - home.x)).find(clear);
      if (below) return below;
    }
    const ys = [home.y, height * .42, height * .6, height - margin - base.h,
      ...occupied.flatMap(r => [r.y - base.h - gap, r.y + r.h + gap])].map(clampY);
    const candidates = xs.flatMap(x => ys.map(y => ({ ...base, x, y })))
      .sort((a, b) => Math.abs(a.x - home.x) + Math.abs(a.y - home.y) - Math.abs(b.x - home.x) - Math.abs(b.y - home.y));
    return candidates.find(clear) ?? home;
  };
  const pouchW = Math.max(100, 120 * scale, 112 * textScale);
  const pouchFrame = Math.max(64, 88 * scale), pouchFont = Math.max(18, 22 * scale);
  const pouchH = pouchFrame + 5 + pouchFont * textScale * 1.1 + 12;
  const count = Math.max(1, Math.min(4, capacity));
  const pouchRow = fit({ x: width / 2 - 140 * scale - count * pouchW, y: height * .79 - 24,
    w: count * pouchW, h: pouchH + 24 });
  occupied.push(pouchRow);
  const slot = (dx: number, y: number, main = false) => {
    const icon = main ? 44 : 34, font = main ? Math.max(32, 40 * scale) : 30;
    const base = { x: 0, y: height * y, w: Math.max(main ? 164 : 184, (main ? 240 : 180) * scale, 184 * textScale),
      h: icon + 14 + font * textScale * 1.1 + 16.8 * textScale + 2, icon, font };
    base.x = width / 2 + dx * scale - base.w / 2;
    const placed = fit(base, main); occupied.push(placed); return placed;
  };
  const slots = [slot(0, .67, true), slot(-390, .605), slot(300, .66), slot(525, .605)];
  const extras = Array.from({ length: extraCount }, () => {
    const r = fit({ x: margin, y: height * .9 - 80, w: 184 * textScale, h: 32 + 48 * textScale });
    occupied.push(r); return r;
  });
  return { scale, pouchFrame, pouchFont, pouchCount: { x: pouchRow.x, y: pouchRow.y, w: pouchRow.w, h: 20 }, slots, extras,
    pouch: Array.from({ length: 4 }, (_, i) => ({ x: pouchRow.x + i * pouchW, y: pouchRow.y + 24, w: pouchW, h: pouchH })) };
}
