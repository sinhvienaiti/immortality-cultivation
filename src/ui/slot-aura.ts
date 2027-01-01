// Source: games/.wt-ic-lab-all/src/lab/slot-sparkle.ts @deb5902 (adapted: five DOM slots, cached art layers, shared rAF, cooldown and reduced motion)
import { BASE_SKILLS, SKILL_REGISTRY, skillById, type AnySkillEntry } from "../content/data/skill-registry";
import type { BaseSkillId, SkillDef, SkillId, SlotId } from "../content/types";

export type SlotEffect = SkillDef["effect"]["kind"];
export type SlotShape = "round" | "square";
export type SlotTier = "common" | "rare" | "legendary";

const BASE = "/assets/immortality-cultivation/ui/slots/";
export const SLOT_AURA = {
  cols: 8, frames: 64, cell: 512, fps: 12.8,
  centreX: 0.5, centreY: 0.5948, rim: 0.1724, frameRim: 0.402,
  padding: 1.85, iconCrop: 0.72, metal: [0.80, 0.86, 0.95],
} as const;

/** A skill of the registry: its row, its id, or (older callers) its effect kind. */
export type SlotSkill = AnySkillEntry | SkillId | BaseSkillId | SlotEffect;

function entryOf(skill: SlotSkill): AnySkillEntry {
  if (typeof skill !== "string") return skill;
  const entry = skillById(skill) ?? [...BASE_SKILLS, ...SKILL_REGISTRY].find((row) => row.def.effect.kind === skill);
  if (entry === undefined) throw new Error("slot-aura: no skill " + skill);
  return entry;
}

/** Frame, tier and icon follow the skill (its role and its registry icon), never the slot that holds it. */
export function skillAuraStyle(skill: SlotSkill) {
  const { role, icon } = entryOf(skill);
  const shape: SlotShape = role === "energy" ? "square" : "round";
  const tier: SlotTier = role === "basic" ? "common" : role === "energy" ? "legendary" : "rare";
  return {
    shape, tier,
    frame: `${BASE}slot-${shape}.v1-a.png`,
    atlas: tier === "common" ? null : `${BASE}slot-energy-v8medium-${shape}${tier === "rare" ? "-grey" : ""}.atlas.png`,
    edge: tier === "common" ? null : `${BASE}slot-edge-${shape}.v1.png`,
    icon: `${BASE}icons/${icon}`,
  };
}

/** `skillAuraStyle` for callers that still name the slot. */
export const slotAuraStyle = (_slot: SlotId, skill: SlotSkill): ReturnType<typeof skillAuraStyle> => skillAuraStyle(skill);

/** Atlas coordinates relative to the frame centre, in backing pixels. */
export function slotAuraGeometry(width: number) {
  const diameter = width * SLOT_AURA.frameRim / SLOT_AURA.rim;
  return { diameter, x: -SLOT_AURA.centreX * diameter, y: -SLOT_AURA.centreY * diameter };
}

export function slotAuraPhase(timestamp: number, reduced: boolean) {
  return {
    frame: reduced ? 0 : Math.floor(timestamp * SLOT_AURA.fps / 1000) % SLOT_AURA.frames,
    rotation: reduced ? 0 : (timestamp % 4000) / 4000 * Math.PI * 2,
  };
}

/** An energy skill's aura waits for its own readiness; `energy` defaults to ô 5 for older loadouts. */
export function slotAuraLevels(slot: SlotId, cooling: boolean, ultimateReady: boolean, energy: boolean = slot === 5) {
  return { opacity: cooling ? 0.5 : 1, aura: energy && !ultimateReady ? 0.35 : 1 };
}

// Share successful and in-flight reads. A failed image can be requested again.
type SlotImage = HTMLImageElement | ImageBitmap;
const images = new Map<string, Promise<SlotImage | null>>();
async function decodeAtlas(src: string): Promise<ImageBitmap> {
  // Passing a decoded <img> still forces a synchronous 4K copy on first open.
  // With a Blob, Chrome can do the full decode away from the animation frame.
  return createImageBitmap(await (await fetch(src)).blob());
}
function loadImage(src: string): Promise<SlotImage | null> {
  let pending = images.get(src);
  if (!pending) {
    pending = typeof createImageBitmap === "function" && src.endsWith(".atlas.png")
      ? decodeAtlas(src).catch(() => null)
      : new Promise(resolve => {
      const image = new Image();
      // Decode off the main thread before first use: a lazy decode inside drawImage stalled break frames 50-117 ms (xa93).
      image.onload = () => { (image.decode ? image.decode() : Promise.resolve()).then(() => resolve(image), () => resolve(image)); };
      image.onerror = () => resolve(null);
      image.src = src;
    });
    images.set(src, pending);
    void pending.then(image => { if (!image) images.delete(src); });
  }
  return pending;
}

interface Cell {
  slot: SlotId;
  style: ReturnType<typeof slotAuraStyle>;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tint: HTMLCanvasElement;
  tintCtx: CanvasRenderingContext2D;
  edge: HTMLCanvasElement;
  edgeCtx: CanvasRenderingContext2D;
  sweep: HTMLCanvasElement;
  sweepCtx: CanvasRenderingContext2D;
  frame: number;
  edgeReady: boolean;
  vignette: CanvasGradient | null;
  aura: number;
}

const METAL = `rgb(${SLOT_AURA.metal.map(channel => Math.round(channel * 255)).join(",")})`;

/** One animation loop and reusable buffers for the bar's five icons. */
export class SlotAura {
  private readonly cells = new Map<SlotId, Cell>();
  private readonly art = new Map<string, SlotImage | null>();
  private readonly win: Window | null;
  private readonly motion: MediaQueryList | undefined;
  private readonly observer: ResizeObserver | null;
  private raf: number | null = null;
  private resize = true;
  private forcedReduced = false;
  private disposed = false;

  constructor(private readonly doc: Document) {
    this.win = doc.defaultView;
    this.motion = this.win?.matchMedia?.("(prefers-reduced-motion: reduce)");
    this.observer = !this.win?.requestAnimationFrame || typeof ResizeObserver === "undefined" ? null : new ResizeObserver(this.onResize);
    if (!this.win?.requestAnimationFrame) return;
    this.win.addEventListener("online", this.onOnline);
    this.win?.addEventListener("resize", this.onResize);
    this.motion?.addEventListener("change", this.onMotion);
    doc.addEventListener("visibilitychange", this.onVisibility);
  }

  add(slot: SlotId, skill: SlotSkill): HTMLCanvasElement {
    const canvas = this.doc.createElement("canvas");
    canvas.className = "ic-bq__slot-icon";
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText = "display:block;width:calc(52px * 1.85 * var(--ui, 1));height:calc(52px * 1.85 * var(--ui, 1));margin:calc(-22px * var(--ui, 1)) 0;pointer-events:none"; // frame 52px; the padding holds the aura
    // The picker samples a single cell of a 4096² atlas into these small canvases.
    // Keep the intermediate surfaces CPU-side instead of uploading both sheets on first draw.
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return canvas;
    const tint = this.doc.createElement("canvas"), edge = this.doc.createElement("canvas"), sweep = this.doc.createElement("canvas");
    const tintCtx = tint.getContext("2d", { willReadFrequently: true }), edgeCtx = edge.getContext("2d", { willReadFrequently: true }), sweepCtx = sweep.getContext("2d", { willReadFrequently: true });
    if (!tintCtx || !edgeCtx || !sweepCtx) return canvas;
    const style = skillAuraStyle(skill);
    this.cells.set(slot, { slot, style, canvas, ctx, tint, tintCtx, edge, edgeCtx, sweep, sweepCtx, frame: -1, edgeReady: false, vignette: null, aura: style.tier === "legendary" ? 0.35 : 1 });
    canvas.dataset.shape = style.shape;
    canvas.dataset.tier = style.tier;
    canvas.dataset.icon = style.icon;
    this.observer?.observe(canvas);
    this.prepare(style);
    this.resize = true;
    this.request();
    return canvas;
  }

  update(slot: SlotId, skill: SlotSkill, cooling: boolean, ultimateReady: boolean): void {
    const cell = this.cells.get(slot);
    if (!cell) return;
    const style = skillAuraStyle(skill);
    const levels = slotAuraLevels(slot, cooling, ultimateReady, style.tier === "legendary");
    const opacity = String(levels.opacity);
    if (cell.canvas.style.opacity !== opacity || cell.aura !== levels.aura) {
      cell.canvas.style.opacity = opacity;
      cell.aura = levels.aura;
      this.request();
    }
    if (cell.style.icon === style.icon && cell.style.tier === style.tier) return;
    if (cell.style.tier !== style.tier) {
      // Another frame, vignette strength and tint: the cached layers belong to the old tier.
      cell.vignette = null;
      cell.frame = -1;
      cell.edgeReady = false;
      this.resize = true;
    }
    cell.style = style;
    cell.canvas.dataset.icon = style.icon;
    cell.canvas.dataset.shape = style.shape;
    cell.canvas.dataset.tier = style.tier;
    this.prepare(style);
    this.request();
  }

  setReducedMotion(reduced: boolean): void {
    if (this.forcedReduced === reduced) return;
    this.forcedReduced = reduced;
    this.request();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.observer?.disconnect();
    if (!this.win?.requestAnimationFrame) return;
    this.win.removeEventListener("online", this.onOnline);
    this.win?.removeEventListener("resize", this.onResize);
    this.motion?.removeEventListener("change", this.onMotion);
    this.doc.removeEventListener("visibilitychange", this.onVisibility);
    this.cells.clear();
    this.art.clear();
  }

  private readonly onOnline = (): void => {
    for (const cell of this.cells.values()) this.prepare(cell.style);
  };
  private readonly onResize = (): void => { this.resize = true; this.request(); };
  private readonly onMotion = (): void => { this.request(); };
  private readonly onVisibility = (): void => { if (this.doc.hidden) this.stop(); else this.request(); };

  private stop(): void {
    if (this.raf !== null) this.win?.cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  private request(): void {
    if (!this.disposed && !this.doc.hidden && this.raf === null && this.cells.size > 0 && this.win) {
      this.raf = this.win.requestAnimationFrame(this.draw);
    }
  }

  private prepare(style: ReturnType<typeof slotAuraStyle>): void {
    for (const src of [style.frame, style.icon, style.atlas, style.edge, `${BASE}slot-sweep-comet.v1.png`]) {
      if (!src || this.art.has(src)) continue;
      this.art.set(src, null);
      void loadImage(src).then(image => {
        if (this.disposed) return;
        if (!image) { this.art.delete(src); return; }
        this.art.set(src, image);
        this.request();
      });
    }
  }

  private resizeCell(cell: Cell): void {
    const px = Math.max(1, Math.round(cell.canvas.getBoundingClientRect().width * Math.min(2, this.win?.devicePixelRatio || 1)));
    if (cell.canvas.width === px && cell.canvas.height === px && cell.vignette) return;
    cell.canvas.width = cell.canvas.height = px;
    const width = px / SLOT_AURA.padding, diameter = Math.ceil(slotAuraGeometry(width).diameter);
    cell.tint.width = cell.tint.height = diameter;
    cell.edge.width = cell.edge.height = diameter;
    cell.sweep.width = cell.sweep.height = Math.ceil(width);
    cell.frame = -1;
    cell.edgeReady = false;
    const vg = cell.ctx.createRadialGradient(width / 2, width / 2, width * 0.38, width / 2, width / 2, width * 0.88);
    const alpha = cell.style.tier === "legendary" ? 0.55 : 0.4;
    for (const [offset, strength] of [[0, 1], [0.25, 0.82], [0.5, 0.5], [0.75, 0.2], [1, 0]] as const) {
      vg.addColorStop(offset, `rgba(4,5,8,${alpha * strength})`);
    }
    cell.vignette = vg;
  }

  private readonly draw = (timestamp: number): void => {
    this.raf = null;
    if (this.disposed || this.doc.hidden) return;
    const reduced = this.forcedReduced || (this.motion?.matches ?? false);
    const phase = slotAuraPhase(timestamp, reduced);
    for (const cell of this.cells.values()) {
      if (this.resize) this.resizeCell(cell);
      this.paint(cell, phase, reduced);
    }
    this.resize = false;
    if (!reduced) this.request();
  };

  private paint(cell: Cell, phase: ReturnType<typeof slotAuraPhase>, reduced: boolean): void {
    const { ctx: g, style } = cell;
    const px = cell.canvas.width, width = px / SLOT_AURA.padding, offset = (px - width) / 2;
    const frame = this.art.get(style.frame), icon = this.art.get(style.icon);
    const atlas = style.atlas && this.art.get(style.atlas), edge = style.edge && this.art.get(style.edge);
    const geometry = slotAuraGeometry(width);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.clearRect(0, 0, px, px);
    g.translate(offset, offset);
    if (style.tier !== "common" && cell.vignette) {
      g.fillStyle = cell.vignette;
      g.fillRect(-width * 0.4, -width * 0.4, width * 1.8, width * 1.8);
    }
    if (atlas) {
      g.save(); g.translate(width / 2, width / 2); g.globalCompositeOperation = "lighter";
      if (style.tier === "rare") {
        if (cell.frame !== phase.frame) {
          const t = cell.tintCtx, size = cell.tint.width;
          t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, size, size);
          this.atlasCell(t, atlas, phase.frame, 0, 0, size);
          t.globalCompositeOperation = "multiply"; t.fillStyle = METAL; t.fillRect(0, 0, size, size);
          // Multiply also paints transparent pixels; keep only the atlas's own alpha.
          t.globalCompositeOperation = "destination-in"; this.atlasCell(t, atlas, phase.frame, 0, 0, size);
          cell.frame = phase.frame;
        }
        g.globalAlpha = 0.6;
        g.drawImage(cell.tint, geometry.x, geometry.y, geometry.diameter, geometry.diameter);
        g.globalAlpha = 0.45;
        g.drawImage(cell.tint, geometry.x, geometry.y, geometry.diameter, geometry.diameter);
      } else {
        g.globalAlpha = 0.85 * cell.aura;
        this.atlasCell(g, atlas, phase.frame, geometry.x, geometry.y, geometry.diameter);
      }
      g.restore();
    }
    if (icon && "naturalWidth" in icon) {
      const radius = width * 0.36, crop = (1 - SLOT_AURA.iconCrop) / 2;
      g.save(); g.beginPath();
      if (style.shape === "round") g.arc(width / 2, width / 2, radius, 0, Math.PI * 2);
      else g.roundRect(width / 2 - radius, width / 2 - radius, radius * 2, radius * 2, radius * 0.22);
      g.clip();
      g.drawImage(icon, icon.naturalWidth * crop, icon.naturalHeight * crop, icon.naturalWidth * SLOT_AURA.iconCrop, icon.naturalHeight * SLOT_AURA.iconCrop,
        width / 2 - radius, width / 2 - radius, radius * 2, radius * 2);
      g.restore();
    }
    if (frame) g.drawImage(frame, 0, 0, width, width);
    const sweep = this.art.get(`${BASE}slot-sweep-comet.v1.png`);
    if (!reduced && frame && sweep) {
      const s = cell.sweepCtx, size = cell.sweep.width;
      s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = "source-over";
      s.clearRect(0, 0, size, size);
      s.translate(size / 2, size / 2); s.rotate(phase.rotation);
      const diameter = size * (style.shape === "round" ? 0.94 : 1.06);
      s.drawImage(sweep, -diameter / 2, -diameter / 2, diameter, diameter);
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = "destination-in"; s.drawImage(frame, 0, 0, size, size);
      g.save(); g.globalCompositeOperation = "lighter";
      g.globalAlpha = style.tier === "common" ? 0.5 : style.tier === "rare" ? 0.45 : 0.4;
      g.drawImage(cell.sweep, 0, 0, width, width); g.restore();
    }
    if (edge) {
      g.save(); g.translate(width / 2, width / 2); g.globalCompositeOperation = "lighter";
      g.globalAlpha = (style.tier === "legendary" ? 0.6 : 0.4) * cell.aura;
      if (style.tier === "rare") {
        if (!cell.edgeReady) {
          const e = cell.edgeCtx, size = cell.edge.width;
          e.globalCompositeOperation = "source-over"; e.clearRect(0, 0, size, size); e.drawImage(edge, 0, 0, size, size);
          e.globalCompositeOperation = "multiply"; e.fillStyle = METAL; e.fillRect(0, 0, size, size);
          e.globalCompositeOperation = "destination-in"; e.drawImage(edge, 0, 0, size, size);
          cell.edgeReady = true;
        }
        g.drawImage(cell.edge, geometry.x, geometry.y, geometry.diameter, geometry.diameter);
      } else g.drawImage(edge, geometry.x, geometry.y, geometry.diameter, geometry.diameter);
      g.restore();
    }
  }

  private atlasCell(ctx: CanvasRenderingContext2D, atlas: SlotImage, frame: number, x: number, y: number, size: number): void {
    ctx.drawImage(atlas, (frame % SLOT_AURA.cols) * SLOT_AURA.cell, Math.floor(frame / SLOT_AURA.cols) * SLOT_AURA.cell,
      SLOT_AURA.cell, SLOT_AURA.cell, x, y, size, size);
  }
}
