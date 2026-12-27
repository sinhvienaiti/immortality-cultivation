// Source: art-src/ui/letter-effect-lab-v1/letter-effects.js, v10 (xa67).
// Approved dissolve recipe; all distances and sizes are CSS px at 1080p.
import type { WordStyleSetting } from "../app/storage";
import type { LetterEffect } from "./word-fx-effect";
import { dissolveArt, glowDissolveImage, type DissolveSprite } from "./word-fx-images";

export type DissolveKind = "petals" | "butterflies";
export const isDissolve = (id: string): id is DissolveKind => id === "petals" || id === "butterflies";
export const clampSpirit = (p: number): number => Math.max(0, Math.min(1, p));
export const easeSpirit = (p: number): number => { const t = clampSpirit(p); return t * t * (3 - 2 * t); };
const out = (t: number): number => 1 - (1 - clampSpirit(t)) ** 3;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const range = (r: readonly [number, number], t: number): number => lerp(r[0], r[1], t);
export const dissolveHash = (seed: number, k: number): number => { const x = Math.sin(seed * 127.1 + k * 311.7 + 74.7) * 43758.5453; return x - Math.floor(x); };
const bell = (t: number, peak: number): number => t <= 0 || t >= 1 ? 0 : t < peak ? easeSpirit(t / peak) : 1 - easeSpirit((t - peak) / (1 - peak));
export const DISSOLVE = {
  GLYPH_MS: 340, STAGES: 12, EDGE: 0.12, NOISE_CELL: 5,
  petals: { N: [11, 14], SIZE: [8, 16], LIFE: [700, 1000], IN: [90, 120], DIST: [18, 48], UP: 0.6, SPIN: [-2.2, 2.2], GLOW: 0.12, ALPHA: 0.95 },
  butterflies: { N: [4, 6], SIZE: [15, 23], LIFE: [850, 1150], IN: [90, 120], DIST: [24, 50], UP: 0.8, SPIN: [-0.5, 0.5], GLOW: 0.16, ALPHA: 1, FLAP_HZ: [7, 10] },
  FLASH_MS: 200, FLASH_SIZE: 1.7, FLASH_A: 0.3,
  SPARK_N: 7, SPARK_LIFE: 360, SPARK_SIZE: [5, 9],
  MOTE_N: 6, MOTE_LIFE: 720, MOTE_SIZE: [4, 7], MOTE_RISE: 26,
  AFTER_MS: 420, AFTER_A: 0.42,
  EDGE_HUE: { petals: "#FFD0E2", butterflies: "#E4F2C8" },
} as const;

export function dissolveEffect(kind: DissolveKind): LetterEffect {
  return { id: kind, duration: DISSOLVE[kind].LIFE[1] + DISSOLVE[kind].IN[1] + DISSOLVE.GLYPH_MS,
    count: DISSOLVE[kind].N[1],
    glyph: (clock, _index, now) => ({ x: 0, y: 0, turn: 0, opacity: now - clock.startedAt < DISSOLVE.GLYPH_MS ? 1 : 0 }),
    // Stroke-bound pieces are drawn together with the cached glyph mask below.
    mote: () => ({ x: 0, y: 0, turn: 0, opacity: 0, scale: 0, sprite: "glint" }),
  };
}
export const BUTTERFLIES = dissolveEffect("butterflies");
export type StrokePoint = readonly [number, number, number];
export interface DissolveGlyph {
  readonly tile: DissolveSprite;
  readonly points: readonly StrokePoint[];
  readonly stages: readonly HTMLCanvasElement[];
  readonly glow: DissolveSprite;
}
const glyphCache = new WeakMap<CanvasImageSource, Map<DissolveKind, DissolveGlyph>>();
/** Rasterise once in CSS pixels, matching the lab's noise grid, not the ink tile's DPR. */
export function prepareDissolve(doc: Document, tile: DissolveSprite, kind: DissolveKind, hue: string): DissolveGlyph {
  let cache = glyphCache.get(tile.img); if (!cache) { cache = new Map(); glyphCache.set(tile.img, cache); }
  const previous = cache.get(kind); if (previous) return previous;
  const w = Math.ceil(tile.w), h = Math.ceil(tile.h), c = doc.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(tile.img, 0, 0, w, h);
  const base = ctx.getImageData(0, 0, w, h), cell = DISSOLVE.NOISE_CELL, gx = Math.ceil(w / cell) + 2, gy = Math.ceil(h / cell) + 2;
  const grid = new Float64Array(gx * gy), noise = new Float32Array(w * h), points: StrokePoint[] = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) grid[j * gx + i] = dissolveHash(i * 3.1 + w, j * 7.3 + h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), u = easeSpirit(fx - i), v = easeSpirit(fy - j);
    const n = lerp(lerp(grid[j * gx + i]!, grid[j * gx + i + 1]!, u), lerp(grid[(j + 1) * gx + i]!, grid[(j + 1) * gx + i + 1]!, u), v) * .8 + .2 * (1 - y / h);
    noise[y * w + x] = n;
    if (base.data[(y * w + x) * 4 + 3]! > .93 * 255) points.push([x - w / 2, y - h / 2, noise[y * w + x]!]);
  }
  const rgb = DISSOLVE.EDGE_HUE[kind].slice(1).match(/../g)!.map(s => parseInt(s, 16)), stages: HTMLCanvasElement[] = [];
  for (let s = 0; s < DISSOLVE.STAGES; s++) {
    const p = (s + 1) / (DISSOLVE.STAGES + 1) * (1 + DISSOLVE.EDGE), img = ctx.createImageData(w, h);
    for (let k = 0; k < w * h; k++) {
      const o = k * 4, keep = clampSpirit((noise[k]! - p + DISSOLVE.EDGE) / DISSOLVE.EDGE), rim = keep > 0 && keep < 1 ? Math.sin(Math.PI * keep) : 0;
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = lerp(base.data[o + ch]!, rgb[ch]!, rim);
      img.data[o + 3] = base.data[o + 3]! * easeSpirit(keep);
    }
    const stage = doc.createElement("canvas"); stage.width = w; stage.height = h; stage.getContext("2d")!.putImageData(img, 0, 0); stages.push(stage);
  }
  // The afterglow contains strokes only; discard the original tile's soft rectangle.
  const mask = ctx.createImageData(w, h); mask.data.set(base.data);
  for (let i = 3; i < mask.data.length; i += 4) mask.data[i] = mask.data[i]! < .93 * 255 ? 0 : 255;
  ctx.putImageData(mask, 0, 0);
  const glow = glowDissolveImage(doc, { img: c, w, h }, hue, 26, 11, 2);
  const core = glowDissolveImage(doc, { img: c, w, h }, hue, 0, 2, 1), g = (glow.img as HTMLCanvasElement).getContext("2d")!;
  g.globalCompositeOperation = "lighter"; g.globalAlpha = .18; g.drawImage(core.img, 26, 26);
  const result = { tile, points, stages, glow }; cache.set(kind, result); return result;
}
export interface DissolvePiece {
  readonly point: StrokePoint; readonly born: number; readonly life: number; readonly tin: number;
  readonly dx: number; readonly dy: number; readonly distance: number; readonly swayHz: number; readonly phase: number;
  readonly size: number; readonly variant: number; readonly turn: number; readonly spin: number; readonly flipHz: number; readonly flipPhase: number;
}
interface Accent { point: StrokePoint; born: number; x: number; size: number; turn: number }
export interface DissolveRun { readonly pieces: readonly DissolvePiece[]; readonly sparks: readonly Accent[]; readonly motes: readonly Accent[] }
/** Precompute the lab hashes at release, avoiding repeated random hashes in the paint path. */
export function dissolveRun(points: readonly StrokePoint[], kind: DissolveKind, seed: number): DissolveRun {
  const P = DISSOLVE[kind], rnd = (i: number, k: number): number => dissolveHash(seed * 13.7 + i * 1.91, k);
  const pieces: DissolvePiece[] = [], sparks: Accent[] = [], motes: Accent[] = [];
  const n = Math.round(range(P.N, dissolveHash(seed, 1)));
  for (let i = 0; i < n && points.length; i++) {
    const point = points[Math.floor(rnd(i, 2) * points.length)]!, len = Math.hypot(point[0], point[1]) || 1;
    const dx = point[0] / len + (rnd(i, 6) - .5) * .9 - .45, dy = point[1] / len * .4 - P.UP - rnd(i, 7) * .4, dl = Math.hypot(dx, dy) || 1;
    pieces.push({ point, born: point[2] * DISSOLVE.GLYPH_MS * .9 + rnd(i, 3) * 40, life: range(P.LIFE, rnd(i, 4)), tin: range(P.IN, rnd(i, 5)),
      dx: dx / dl, dy: dy / dl, distance: range(P.DIST, rnd(i, 8)), swayHz: 3 + rnd(i, 9) * 2, phase: rnd(i, 10) * 6,
      size: range(P.SIZE, rnd(i, 11)), variant: kind === "petals" ? Math.floor(rnd(i, 12) * 3) : [0, 0, 1, 1, 0, 2][Math.floor(rnd(i, 12) * 6)]!,
      turn: rnd(i, 13) * Math.PI * 2, spin: range(P.SPIN, rnd(i, kind === "petals" ? 14 : 15)),
      flipHz: kind === "petals" ? 2 + rnd(i, 15) * 2 : range(DISSOLVE.butterflies.FLAP_HZ, rnd(i, 13)), flipPhase: rnd(i, kind === "petals" ? 16 : 14) * (kind === "petals" ? 3 : 1) });
  }
  for (let i = 0; i < DISSOLVE.SPARK_N && points.length; i++) {
    const point = points[Math.floor(rnd(i + 40, 1) * points.length)]!;
    sparks.push({ point, born: point[2] * DISSOLVE.GLYPH_MS + rnd(i + 40, 2) * 120, x: (rnd(i + 40, 3) - .5) * 14, size: range(DISSOLVE.SPARK_SIZE, rnd(i + 40, 4)), turn: rnd(i + 40, 5) * 1.5 });
  }
  for (let i = 0; i < DISSOLVE.MOTE_N && points.length; i++) {
    const point = points[Math.floor(rnd(i + 80, 1) * points.length)]!;
    motes.push({ point, born: 40 + point[2] * DISSOLVE.GLYPH_MS + rnd(i + 80, 2) * 160, x: (rnd(i + 80, 3) - .5) * 20, size: range(DISSOLVE.MOTE_SIZE, rnd(i + 80, 4)), turn: 0 });
  }
  return { pieces, sparks, motes };
}
export function dissolvePose(p: DissolvePiece, age: number, kind: DissolveKind) {
  const t = age - p.born, u = clampSpirit(t / p.life), distance = p.distance * out(u * 1.1);
  const sway = Math.sin(t / 1000 * p.swayHz * Math.PI * 2 + p.phase) * 3 * u;
  const f = .5 - .5 * Math.cos(((t / 1000 * p.flipHz + p.flipPhase) % 1) * Math.PI * 2);
  return { x: p.point[0] + p.dx * distance + sway, y: p.point[1] + p.dy * distance,
    size: p.size * out(t / p.tin) * (1 - .35 * easeSpirit((u - .5) / .5)),
    alpha: t < 0 || t > p.life ? 0 : DISSOLVE[kind].ALPHA * Math.min(1, t / p.tin) * (1 - easeSpirit((u - .55) / .45)),
    turn: kind === "petals" ? p.turn + p.spin * t / 1000 : p.dx * .5 + p.spin * Math.sin(t / 300),
    sx: kind === "petals" ? .55 + .45 * Math.abs(Math.cos(t / 1000 * p.flipHz * Math.PI + p.flipPhase)) : 1 - .25 * f,
    frame: f < .4 ? 0 : f < .75 ? 1 : 2 };
}
export function pieceOpacity(box: DOMRect | undefined, x: number, y: number): number {
  return box && x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height ? .2 : 1;
}
function stamp(ctx: CanvasRenderingContext2D, sprite: DissolveSprite | undefined, x: number, y: number, size: number, alpha: number, turn = 0, sx = 1): void {
  if (!sprite || alpha <= .003 || size <= .2) return;
  const k = size / Math.max(sprite.w, sprite.h), w = sprite.w * k, h = sprite.h * k;
  ctx.globalAlpha = Math.min(1, alpha);
  if (turn === 0 && sx === 1) { ctx.drawImage(sprite.img, x - w / 2, y - h / 2, w, h); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(sx, 1); ctx.drawImage(sprite.img, -w / 2, -h / 2, w, h); ctx.restore();
}
export function drawDissolve(ctx: CanvasRenderingContext2D, doc: Document, kind: DissolveKind, gd: DissolveGlyph, run: DissolveRun, age: number, x: number, y: number, font: number, px: number, killA = 1, style: WordStyleSetting = "sakura-dawn", next?: DOMRect): void {
  const art = dissolveArt(doc, style);
  const D = DISSOLVE, P = D[kind], kit = art?.kit[kind];
  ctx.save();
  if (kit && age < D.FLASH_MS) { const t = age / D.FLASH_MS; ctx.globalCompositeOperation = "lighter"; stamp(ctx, kit.flash, x, y, font * D.FLASH_SIZE * px * (1 - .35 * t), D.FLASH_A * bell(t, .18) * killA); }
  if (age < D.AFTER_MS) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = D.AFTER_A * (1 - easeSpirit(age / D.AFTER_MS)) * easeSpirit(age / 60) * killA;
    ctx.drawImage(gd.glow.img, x - gd.glow.w / 2, y - gd.glow.h / 2, gd.glow.w, gd.glow.h); }
  ctx.globalCompositeOperation = "source-over";
  if (age < D.GLYPH_MS) {
    const f = clampSpirit(age / D.GLYPH_MS) * (D.STAGES + 1), i = Math.floor(f), r = f - i;
    const A = i === 0 ? gd.tile.img : gd.stages[i - 1], B = gd.stages[i];
    if (B) { ctx.globalAlpha = killA; ctx.drawImage(B, x - gd.tile.w / 2, y - gd.tile.h / 2, gd.tile.w, gd.tile.h); }
    if (A && 1 - r > .01) { ctx.globalAlpha = (1 - r) * killA; ctx.drawImage(A, x - gd.tile.w / 2, y - gd.tile.h / 2, gd.tile.w, gd.tile.h); }
  }
  if (!art || !kit) { ctx.restore(); return; }
  for (const piece of run.pieces) {
    const p = dissolvePose(piece, age, kind); if (p.alpha <= .003) continue;
    const alpha = p.alpha * killA * pieceOpacity(next, x + p.x * px, y + p.y * px);
    const images = kind === "petals" ? art.petals[piece.variant]! : art.butterflies[p.frame]![piece.variant]!;
    ctx.globalCompositeOperation = "lighter"; stamp(ctx, images.glow, x + p.x * px, y + p.y * px, p.size * px * (kind === "petals" ? 1.4 : 1.3), alpha * P.GLOW, p.turn, p.sx);
    ctx.globalCompositeOperation = "source-over"; stamp(ctx, images.art, x + p.x * px, y + p.y * px, p.size * px, alpha, p.turn, p.sx);
  }
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < run.sparks.length; i++) {
    const p = run.sparks[i]!, t = (age - p.born) / D.SPARK_LIFE; if (t < 0 || t > 1) continue;
    const a = bell(t, .25) * killA;
    const X = x + (p.point[0] + p.x) * px, Y = y + (p.point[1] - t * 12) * px;
    stamp(ctx, kit.spark[i % 2], X, Y, p.size * px * (.6 + .4 * a), a * .9 * pieceOpacity(next, X, Y), p.turn);
  }
  for (let i = 0; i < run.motes.length; i++) {
    const p = run.motes[i]!, t = (age - p.born) / D.MOTE_LIFE; if (t < 0 || t > 1) continue;
    const X = x + (p.point[0] + Math.sin(t * 5 + i) * 4 + p.x * t) * px, Y = y + (p.point[1] - out(t) * D.MOTE_RISE) * px;
    stamp(ctx, i % 2 ? kit.mote : kit.glint, X, Y, p.size * px, bell(t, .2) * .8 * killA * pieceOpacity(next, X, Y));
  }
  ctx.restore();
}
