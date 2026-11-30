/** Authored images only: crop, placement and a deterministic playback clock. */
export interface Atlas {
  cols: number; rows: number; frames: number; fps: number; loop: boolean; padding: number;
  originPx: readonly [number, number]; frameWidth: number; frameHeight: number;
  cellWidth: number; cellHeight: number;
}
export interface Flipbook { image: HTMLImageElement | HTMLCanvasElement; atlas: Atlas }
export function readAtlas(value: unknown): Atlas {
  const source = value as Atlas & { cell?: number[]; pivot?: number[] };
  const a = source?.cell && source?.pivot ? { ...source, padding: 0,
    frameWidth: source.cell[0]!, frameHeight: source.cell[1]!,
    cellWidth: source.cell[0]!, cellHeight: source.cell[1]!,
    originPx: [source.pivot[0]! * source.cell[0]!, source.pivot[1]! * source.cell[1]!] as const } : source;
  if (!a || ![a.cols, a.rows, a.frames, a.frameWidth, a.frameHeight, a.cellWidth, a.cellHeight].every(n => Number.isInteger(n) && n > 0)
    || !Number.isFinite(a.fps) || a.fps <= 0 || typeof a.loop !== "boolean"
    || !Number.isInteger(a.padding) || a.padding < 0 || a.frames > a.cols * a.rows
    || !Array.isArray(a.originPx) || a.originPx.length !== 2 || !a.originPx.every(Number.isFinite)
    || a.cellWidth < a.frameWidth + 2 * a.padding || a.cellHeight < a.frameHeight + 2 * a.padding)
    throw new Error("Invalid Thunder Seal atlas metadata");
  return a;
}
/** One-shots expire instead of holding their last frame; reduced motion freezes the middle. */
export function atlasFrame(a: Atlas, ageMs: number, reduced = false, phaseFrames = 0): number | null {
  if (!Number.isFinite(ageMs) || ageMs < 0) return null;
  if (!a.loop && ageMs >= a.frames * 1000 / a.fps) return null;
  if (reduced) return Math.floor(a.frames / 2);
  const frame = Math.floor(ageMs * a.fps / 1000 + 1e-9);
  return a.loop ? (frame + phaseFrames) % a.frames : frame;
}
export function atlasRect(a: Atlas, frame: number) {
  return { x: frame % a.cols * a.cellWidth + a.padding,
    y: Math.floor(frame / a.cols) * a.cellHeight + a.padding, width: a.frameWidth, height: a.frameHeight };
}
/** Place JSON originPx exactly on the chosen world-space anchor. */
export function atlasPlacement(a: Atlas, x: number, y: number, width: number, height = width * a.frameHeight / a.frameWidth) {
  return { x: x - a.originPx[0] * width / a.frameWidth,
    y: y - a.originPx[1] * height / a.frameHeight, width, height };
}
export function drawFlipbook(ctx: CanvasRenderingContext2D, book: Flipbook, frame: number, x: number, y: number, width: number, height?: number) {
  const s = atlasRect(book.atlas, frame), d = atlasPlacement(book.atlas, x, y, width, height);
  ctx.drawImage(book.image, s.x, s.y, s.width, s.height, d.x, d.y, d.width, d.height);
}
