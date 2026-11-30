import { COMPLETE_GLINT_MS, KEY_GLINT_MS, IDLE_SHIMMER_MS, SECONDARY_ALPHA, completeLayers, completionFade, layerFade, letterLayers, type WordState } from "./timeline";
import { atlasFrame, atlasRect, drawFlipbook, readAtlas, type Flipbook } from "./flipbook";

export const FLIPBOOK_ROOT = "/art-src/lab/vfx/thunder/";
export const FLIPBOOK_NAMES = ["thunder-ribbon-loop", "thunder-sparkle", "thunder-caster-seal", "thunder-ring-burst"];
export const ASSET_ROOT = "/assets/immortality-cultivation/ui/thunder-seal/";
// The 78 px b needs a wider dev-only word area; preserve the original centre.
export const FRAME = { width: 1920, height: 1080, x: 710.5, y: 707, widthTyping: 500, heightTyping: 166 } as const;
export const GEOMETRY = { bodyHeight: 78, baseline: 821, padding: 12, gap: 8, caretHeight: 3,
  burstGap: 8, glyphGap: 3, textureDensity: 2.5 } as const;
// Dev-only source URLs reuse the approved library without copying art into public/.
export const ASSET_CONFIG = {
  images: new Map([...["letter-gold-material", "caret-thunder-alpha", "glint-star-alpha"]
    .map(name => [name, `${ASSET_ROOT}${name}.png`] as const),
    ["motes-gold", "/assets/immortality-cultivation/fx/still-mind-b/motes-gold.png"]]),
  flipbooks: new Map(FLIPBOOK_NAMES.map(name => [name, {
    image: `${FLIPBOOK_ROOT}${name}.atlas.png`, atlas: `${FLIPBOOK_ROOT}${name}.json`,
  }])),
};
export const IMAGE_SOURCES = ASSET_CONFIG.images;
export const ERROR_FACE = "#ff2a3a";
export const ARC_BRIGHTNESS = 1;
export const ARC_HALO_BRIGHTNESS = .9;
export const GOLD_STOPS: Record<"normal" | "lit", [number, string][]> = {
  normal: [[0, "#d8d8cc"], [.16, "#d3d3c7"], [.43, "#cccdc1"], [.54, "#d5d5c9"], [1, "#cacbbf"]],
  lit: [[0, "#fffceb"], [.16, "#fff8d8"], [.43, "#ffedbc"], [.54, "#fff8d0"], [1, "#ffe5a8"]],
};
export type Assets = Map<string, HTMLImageElement | HTMLCanvasElement> & { flipbooks: Map<string, Flipbook> };
export async function loadAssets(): Promise<Assets> {
  const images = await Promise.all([...IMAGE_SOURCES].map(async ([name, path]) => {
    const image = new Image(); image.src = path; await image.decode(); return [name, image] as const;
  }));
  const flipbooks = new Map(await Promise.all([...ASSET_CONFIG.flipbooks].map(async ([name, paths]) => {
    const response = await fetch(paths.atlas);
    if (!response.ok) throw new Error(`Cannot load ${name} atlas: ${response.status}`);
    const atlas = readAtlas(await response.json()), image = new Image();
    image.src = paths.image; await image.decode();
    if (image.naturalWidth !== atlas.cols * atlas.cellWidth || image.naturalHeight !== atlas.rows * atlas.cellHeight)
      throw new Error(`Wrong ${name} atlas dimensions`);
    return [name, { image, atlas }] as const;
  })));
  return Object.assign(new Map(images), { flipbooks }) as Assets;
}
export interface BranchRoot { x: number; y: number; dy: -1 | 1 }
/** Top/bottom exterior of each occupied mask column; counters cannot become roots. */
export function maskContour(rgba: Uint8ClampedArray, width: number, height: number): BranchRoot[] {
  const result: BranchRoot[] = [];
  for (let x = 0; x < width; x++) {
    let top = -1, bottom = -1;
    for (let y = 0; y < height; y++) if (rgba[4 * (y * width + x) + 3]! >= 128) {
      if (top < 0) top = y;
      bottom = y;
    }
    if (top >= 0) result.push({ x: x + .5, y: top + .5, dy: -1 }, { x: x + .5, y: bottom + .5, dy: 1 });
  }
  return result;
}
/** Pure mask-local roots, cached contour only: no canvas reads, time or random input. */
export function branchRoots(glyph: Pick<Glyph, "contour">, index: number): BranchRoot[] {
  const columns = glyph.contour.length / 2;
  if (!columns) return [];
  return Array.from({ length: 5 }, (_, sample) => {
    const fraction = .1 + .2 * sample + (index % 3 - 1) * .025;
    const column = Math.min(columns - 1, Math.floor(columns * fraction));
    return [glyph.contour[2 * column]!, glyph.contour[2 * column + 1]!];
  }).flat();
}
/** Smallest y among the inherited branch roots: the bolt always rises from the upper edge. */
export function lightningAnchor(glyph: PlacedGlyph, index: number) {
  const root = branchRoots(glyph, index).reduce<BranchRoot | undefined>((best, p) => !best || p.y < best.y ? p : best, undefined);
  return root ? { x: glyph.x - GEOMETRY.padding + root.x, y: glyphBounds(glyph).top - GEOMETRY.glyphGap, root } : undefined;
}
export function glyphBounds(g: PlacedGlyph) {
  return { left: g.x - GEOMETRY.padding + Math.min(...g.contour.map(p => p.x)) - .5,
    right: g.x - GEOMETRY.padding + Math.max(...g.contour.map(p => p.x)) + .5,
    top: g.y + Math.min(...g.contour.map(p => p.y)) - .5,
    bottom: g.y + Math.max(...g.contour.map(p => p.y)) + .5 };
}
export function completionGeometry(letters: readonly PlacedGlyph[], age = 0) {
  const boxes = letters.map(glyphBounds);
  const left = Math.min(...boxes.map(b => b.left)), right = Math.max(...boxes.map(b => b.right));
  const top = Math.min(...boxes.map(b => b.top)), bottom = Math.max(...boxes.map(b => b.bottom));
  const sealScale = completeLayers({ completeAge: age } as WordState, false).sealScale;
  const sealWidth = Math.max(260, (right - left) * 1.18), sealHeight = sealWidth * 288 / 512;
  const sealY = (top + bottom) / 2;
  return { left, right, top, bottom, sealX: (left + right) / 2, sealY, sealWidth, sealHeight,
    sealBottom: sealY + sealHeight * sealScale / 2,
    burstX: (left + right) / 2, burstY: (top + bottom) / 2,
    burstWidth: 2 * (right - left + 2 * GEOMETRY.burstGap), burstHeight: 2.6 * (bottom - top + 2 * GEOMETRY.burstGap),
    burstHole: { x: left - GEOMETRY.burstGap, y: top - GEOMETRY.burstGap,
      width: right - left + 2 * GEOMETRY.burstGap, height: bottom - top + 2 * GEOMETRY.burstGap } };
}
/** The animated array sits behind the word, centered in both axes. */
export function sealPlacement(finish: ReturnType<typeof completionGeometry>, scale: number) {
  const width = finish.sealWidth * scale, height = finish.sealHeight * scale;
  return { x: finish.sealX - width / 2, y: finish.sealY - height / 2, width, height };
}
export interface Glyph {
  char: string; width: number; baseline: number; bodyHeight: number;
  contour: readonly BranchRoot[]; normal: HTMLCanvasElement; lit: HTMLCanvasElement; mask: HTMLCanvasElement;
  edge: HTMLCanvasElement; glow: HTMLCanvasElement; goldGlow: HTMLCanvasElement; errorFace: HTMLCanvasElement;
}
export interface PlacedGlyph extends Glyph { x: number; y: number }
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const context = (c: HTMLCanvasElement) => c.getContext("2d", { willReadFrequently: true })!;

/** Font silhouettes and material treatment only; all ornaments use the authored 613i kit. */
export function createGlyphs(assets: Assets): Map<string, Glyph> {
  const result = new Map<string, Glyph>(), chars = [...new Set("bladethunrj")];
  const probe = context(canvas(1, 1)); probe.font = '700 100px "Cormorant Garamond"';
  const m = probe.measureText("b");
  const fontPx = 100 * GEOMETRY.bodyHeight / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  probe.font = `700 ${fontPx}px "Cormorant Garamond"`;
  const measurements = chars.map(c => probe.measureText(c));
  const baseline = Math.ceil(Math.max(...measurements.map(m => m.actualBoundingBoxAscent))) + GEOMETRY.padding;
  const height = baseline + Math.ceil(Math.max(...measurements.map(m => m.actualBoundingBoxDescent))) + GEOMETRY.padding;
  for (const [index, char] of chars.entries()) {
    const metrics = measurements[index]!, width = Math.ceil(metrics.width) + 2;
    const mask = canvas(width + 2 * GEOMETRY.padding, height), ctx = context(mask);
    ctx.font = probe.font; ctx.fillStyle = "white"; ctx.fillText(char, GEOMETRY.padding, baseline);
    const tinted = (color: string) => {
      const c = canvas(mask.width, height), g = context(c);
      g.drawImage(mask, 0, 0); g.globalCompositeOperation = "source-in";
      g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c;
    };
    const paint = (lit: boolean) => {
      const c = canvas(mask.width, height), g = context(c);
      // Tight, blurred grain contributes only 12%; the solid gold face controls readability.
      g.fillStyle = lit ? "#fff4cb" : "#d0d1c5"; g.fillRect(0, 0, c.width, height);
      g.save(); g.globalAlpha = .12; g.filter = "blur(1px)";
      const tw = c.width / GEOMETRY.textureDensity, th = height / GEOMETRY.textureDensity;
      for (let y = -th; y < height + th; y += th) for (let x = -tw; x < c.width + tw; x += tw)
        g.drawImage(assets.get("letter-gold-material")!, x, y, tw, th);
      g.restore();
      const gradient = g.createLinearGradient(0, baseline - GEOMETRY.bodyHeight, 0, baseline);
      for (const [at, color] of GOLD_STOPS[lit ? "lit" : "normal"])
        gradient.addColorStop(at, color);
      g.globalAlpha = .92; g.fillStyle = gradient; g.fillRect(0, 0, c.width, height); g.globalAlpha = 1;
      g.globalCompositeOperation = "destination-in"; g.drawImage(mask, 0, 0);
      return c;
    };
    // Dark 1.5 px silhouette dilation, separate from the opaque face and its soft shadow.
    const edge = canvas(mask.width, height), e = context(edge), dark = tinted("#302018");
    for (let i = 0; i < 8; i++) e.drawImage(dark, 1.5 * Math.cos(i * Math.PI / 4), 1.5 * Math.sin(i * Math.PI / 4));
    result.set(char, { char, width, baseline, bodyHeight: metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent,
      mask, contour: maskContour(ctx.getImageData(0, 0, mask.width, height).data, mask.width, height),
      edge, glow: tinted("#62e0b5"), goldGlow: tinted("#e5bd67"), errorFace: tinted(ERROR_FACE), normal: paint(false), lit: paint(true) });
  }
  return result;
}
export function layout(word: string, glyphs: Map<string, Glyph>): PlacedGlyph[] {
  const total = [...word].reduce((sum, c) => sum + glyphs.get(c)!.width + GEOMETRY.gap, -GEOMETRY.gap);
  let x = FRAME.x + FRAME.widthTyping / 2 - total / 2;
  return [...word].map(c => { const g = glyphs.get(c)!; const placed = { ...g, x, y: GEOMETRY.baseline - g.baseline };
    x += g.width + GEOMETRY.gap; return placed; });
}

/** Exclude each entire glyph box and a rounded-out 3 px margin, including counters. */
export function maskArcsFromGlyphs(ctx: CanvasRenderingContext2D, glyphs: readonly PlacedGlyph[], originX = 0, originY = 0) {
  for (const g of glyphs) {
    const b = glyphBounds(g), gap = GEOMETRY.glyphGap;
    const x = Math.floor(b.left - gap - originX), y = Math.floor(b.top - gap - originY);
    ctx.clearRect(x, y, Math.ceil(b.right + gap - originX) - x, Math.ceil(b.bottom + gap - originY) - y);
  }
}
// One transparent compositing plane; every luminous shape comes from an existing image.
const effectsCanvases = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>();
export interface AtlasLayer {
  name: string; frame: number; x: number; y: number; width: number; height: number;
  alpha: number; brightness: number; rotation: number; phase: number;
  role: "core" | "halo" | "branch" | "key-strike" | "complete-strike" | "burst" | "seal"; letter?: number;
}
/** Preserve the authored RGB; black contributes no alpha and every crop edge fades to zero. */
export function softenLightning(rgba: Uint8ClampedArray, width: number, height: number) {
  const smooth = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = 4 * (y * width + x);
    const light = Math.max(rgba[at]!, rgba[at + 1]!, rgba[at + 2]!) / 255;
    const edge = smooth(Math.min(x, width - 1 - x) / Math.max(24, width * .12))
      * smooth(Math.min(y, height - 1 - y) / Math.max(24, height * .3));
    rgba[at + 3] = rgba[at + 3]! * light * edge;
  }
  return rgba;
}
const softenedBooks = new WeakMap<Flipbook, Flipbook>();
function lightningBook(book: Flipbook): Flipbook {
  let prepared = softenedBooks.get(book);
  if (!prepared) {
    const a = book.atlas, c = canvas(a.cols * a.cellWidth, a.rows * a.cellHeight), ctx = context(c);
    ctx.drawImage(book.image, 0, 0);
    for (let frame = 0; frame < a.frames; frame++) {
      const r = atlasRect(a, frame), pixels = ctx.getImageData(r.x, r.y, r.width, r.height);
      softenLightning(pixels.data, r.width, r.height); ctx.putImageData(pixels, r.x, r.y);

    }
    prepared = { image: c, atlas: a }; softenedBooks.set(book, prepared);
  }
  return prepared;
}
// Fit the visible array at its rendered size: downsampling can erase asymmetric edge motes.
const centeredSeals = new WeakMap<Flipbook, Map<string, { image: HTMLCanvasElement; x: number; y: number }>>();
function centeredSeal(book: Flipbook, frame: number, width: number, height: number) {
  let cache = centeredSeals.get(book);
  if (!cache) { cache = new Map(); centeredSeals.set(book, cache); }
  const w = Math.round(width), h = Math.round(height), key = `${frame}:${w}:${h}`;
  let centered = cache.get(key);
  if (!centered) {
    const image = canvas(w + 4, h + 4), ctx = context(image);
    drawFlipbook(ctx, book, frame, image.width / 2, image.height / 2, w, h);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    let left = image.width, right = 0, top = image.height, bottom = 0;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++)
      if (pixels[4 * (y * image.width + x) + 3]! >= 26) {
        left = Math.min(left, x); right = Math.max(right, x + 1);
        top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
      }
    centered = { image, x: right > left ? (left + right) / 2 : image.width / 2,
      y: bottom > top ? (top + bottom) / 2 : image.height / 2 };
    if (cache.size >= 64) cache.delete(cache.keys().next().value!);
    cache.set(key, centered);
  }
  return centered;
}
export function paintAtlasLayer(ctx: CanvasRenderingContext2D, assets: Assets, layer: AtlasLayer) {
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  const cap = layer.role === "core" || layer.role === "key-strike" ? ARC_BRIGHTNESS : ARC_HALO_BRIGHTNESS;
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.alpha)); ctx.filter = `brightness(${Math.min(cap, layer.brightness)})`;
  ctx.translate(layer.x, layer.y); ctx.rotate(layer.rotation);
  const book = assets.flipbooks.get(layer.name)!;
  const prepared = lightningBook(book);
  if (layer.role === "seal") {
    const seal = centeredSeal(prepared, layer.frame, layer.width, layer.height);
    // This frame is already resized and antialiased; avoid a second half-pixel blur.
    ctx.imageSmoothingEnabled = false; ctx.drawImage(seal.image, -seal.x, -seal.y);
  } else drawFlipbook(ctx, prepared, layer.frame, 0, 0, layer.width, layer.height);
  ctx.restore();
}
/** One horizontal ribbon grows with the typed span; each key gets a small local sparkle. */
export function letterLightning(g: PlacedGlyph, index: number, state: WordState, reduced: boolean, assets: Assets,
  letters: readonly PlacedGlyph[] = [g]): AtlasLayer[] {
  if (index >= state.typed) return [];
  const box = completionGeometry(letters), result: AtlasLayer[] = [];
  const place = (name: string, age: number, x: number, width: number, height: number, alpha: number, role: AtlasLayer["role"]) => {
    const a = assets.flipbooks.get(name)!.atlas, frame = atlasFrame(a, age, reduced);
    if (frame === null || alpha <= 0) return;
    result.push({ name, frame, x, y: box.top - GEOMETRY.glyphGap - 2 - (1 - a.originPx[1] / a.frameHeight) * height,
      width, height, alpha, brightness: ARC_BRIGHTNESS, rotation: 0, phase: 0, role, letter: index });
  };
  if (index === 0) {
    const typed = letters.slice(0, state.typed).map(glyphBounds);
    const left = Math.min(...typed.map(b => b.left)), right = Math.max(...typed.map(b => b.right));
    const a = assets.flipbooks.get("thunder-ribbon-loop")!.atlas;
    const width = right - left, height = Math.min(32, GEOMETRY.bodyHeight * .4);
    // Respect asymmetric metadata pivots while keeping the drawn span exact.
    place("thunder-ribbon-loop", state.time - state.typedAt[0]!, left + a.originPx[0] / a.frameWidth * width,
      width, height, letterLayers(state, index, reduced).arcAlpha, "core");
  }
  const age = state.time - state.typedAt[index]!;
  if (age < KEY_GLINT_MS) {
    const b = glyphBounds(g), alpha = .6 * SECONDARY_ALPHA * completionFade(age, KEY_GLINT_MS);
    place("thunder-sparkle", age, (b.left + b.right) / 2, 26, 26, alpha, "key-strike");
  }
  return result;
}
export function maskBurstFromWord(ctx: CanvasRenderingContext2D, hole: ReturnType<typeof completionGeometry>["burstHole"]) {
  // Remove the baked central flash too; the stone stays untouched inside this transparent hole.
  const x = Math.floor(hole.x), y = Math.floor(hole.y);
  ctx.clearRect(x, y, Math.ceil(hole.x + hole.width) - x, Math.ceil(hole.y + hole.height) - y);
}
export function drawWord(ctx: CanvasRenderingContext2D, state: WordState, reduced: boolean, assets: Assets, glyphs: Map<string, Glyph>, background?: CanvasImageSource) {
  ctx.clearRect(0, 0, FRAME.width, FRAME.height);
  // Composite additive light against the actual stone, rather than source-over a separate DOM image.
  if (background) ctx.drawImage(background, 0, 0, FRAME.width, FRAME.height);
  const letters = layout(state.word, glyphs);
  const layers = letters.map((_, i) => letterLayers(state, i, reduced));
  // Keep every exclusion aligned with the error shake.
  const placed = letters.map((g, i) => ({ ...g, x: g.x + layers[i]!.offsetX }));
  const complete = completeLayers(state, reduced), age = state.completeAge;
  const sprite = (name: string, x: number, y: number, w: number, h: number, alpha = 1) => {
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.drawImage(assets.get(`${name}-alpha`)!, x - w / 2, y - h / 2, w, h); ctx.restore();
  };
  const finish = completionGeometry(placed, age);
  let effectsCanvas = effectsCanvases.get(ctx);
  if (!effectsCanvas) { effectsCanvas = canvas(FRAME.width, FRAME.height); effectsCanvases.set(ctx, effectsCanvas); }
  const effects = context(effectsCanvas);
  effects.clearRect(0, 0, FRAME.width, FRAME.height);
  const flipbooks: AtlasLayer[] = [];
  const variant = state.word === "blade" ? 1 : state.word === "thunder" ? 2 : 3;
  for (const [i, g] of placed.entries()) {
    for (const layer of letterLightning(g, i, state, reduced, assets, placed)) {
      paintAtlasLayer(effects, assets, layer); flipbooks.push(layer);
    }
  }
  const accents: { kind: "ring" | "flash"; x: number; y: number; width: number; height: number; alpha: number; duration: number }[] = [];
  if (complete.seal) {
    const name = "thunder-caster-seal", book = assets.flipbooks.get(name)!, frame = atlasFrame(book.atlas, age, reduced)!;
    const box = sealPlacement(finish, complete.sealScale);
    const seal: AtlasLayer = { name, frame, x: finish.sealX, y: finish.sealY, width: box.width, height: box.height,
      alpha: .22 * complete.sealAlpha, brightness: .9, rotation: 0, phase: 0, role: "seal" };
    paintAtlasLayer(ctx, assets, seal); flipbooks.push(seal);
  }
  const ring = assets.flipbooks.get("thunder-ring-burst")!, ringFrame = atlasFrame(ring.atlas, age, reduced);
  if (ringFrame !== null && !reduced) {
    const duration = ring.atlas.frames * 1000 / ring.atlas.fps, alpha = .75 * completionFade(age, duration);
    const burst: AtlasLayer = { name: "thunder-ring-burst", frame: ringFrame,
      x: finish.burstX, y: finish.burstY, width: finish.burstWidth, height: finish.burstHeight,
      alpha, brightness: .9, rotation: 0, phase: 0, role: "burst" };
    paintAtlasLayer(effects, assets, burst); flipbooks.push(burst);
    accents.push({ kind: "ring", x: finish.burstX, y: finish.burstY,
      width: finish.burstWidth, height: finish.burstHeight, alpha, duration });
    maskBurstFromWord(effects, finish.burstHole);
  }
  const glints: { kind: "key" | "complete"; x: number; y: number; size: number; age: number; duration: number;
    alpha: number; scale: number; rotation: number }[] = [];
  const glint = (kind: "key" | "complete", x: number, y: number, size: number, ms: number, duration: number, phase: number) => {
    if (ms < 0 || ms >= duration || !Number.isFinite(ms)) return;
    const fade = kind === "complete" ? completionFade(ms, duration) : layerFade(ms, duration);
    const rotation = reduced ? 0 : phase + ms / 1000 * .5;
    const alpha = .9 * fade * (kind === "key" ? SECONDARY_ALPHA : 1);
    effects.save(); effects.globalCompositeOperation = "lighter"; effects.globalAlpha = alpha;
    effects.translate(x, y); effects.rotate(rotation);
    const width = size * fade;
    effects.drawImage(assets.get("glint-star-alpha")!, -width / 2, -width / 2, width, width); effects.restore();
    glints.push({ kind, x, y, size, age: ms, duration, alpha, scale: fade, rotation });
  };
  if (complete.active && age < COMPLETE_GLINT_MS) {
    const count = variant + 3;
    for (let i = 0; i < count; i++) {
      const size = 26 + i % 2 * 6, margin = size / 2 + GEOMETRY.glyphGap;
      const x = finish.left + (finish.right - finish.left) * (.05 + .9 * i / (count - 1));
      const y = finish.top - margin - 6 - i % 2 * 6;
      glint("complete", x, y, size, age, COMPLETE_GLINT_MS, i * .9);
    }
  }
  const motes: { x: number; y: number; size: number; alpha: number; duration: number; tint: string }[] = [];
  if (complete.active && !reduced) for (let i = 0; i < 10 + variant * 2; i++) {
    const duration = 300 + i % 5 * 50;
    if (age >= duration) continue;
    const theta = -Math.PI + i * 2.399963229728653, seconds = age / 1000;
    const radius = 28 + i % 4 * 7, speed = 100 + i % 3 * 22;
    const x = finish.burstX + Math.cos(theta) * (radius + speed * seconds);
    const y = finish.burstY + Math.sin(theta) * (radius + speed * seconds) - 38 * seconds + 60 * seconds ** 2;
    const size = 22 + i % 3 * 6, alpha = .12 * completionFade(age, duration);
    effects.save(); effects.globalCompositeOperation = "lighter"; effects.globalAlpha = alpha;
    effects.drawImage(assets.get("motes-gold")!, x - size / 2, y - size / 2, size, size); effects.restore();
    motes.push({ x, y, size, alpha, duration, tint: "authored-gold" });
  }
  maskArcsFromGlyphs(effects, placed);
  // Gold treatment and separation shadow sit behind the solid gold face.
  for (const g of placed) {
    const x = g.x - GEOMETRY.padding;
    ctx.save(); ctx.filter = "blur(5px)"; ctx.globalAlpha = .1;
    ctx.drawImage(g.goldGlow, x, g.y); ctx.restore();
    ctx.save(); ctx.shadowColor = "rgba(8,12,14,.85)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
    ctx.drawImage(g.edge, x, g.y); ctx.restore();
  }
  ctx.save(); ctx.globalCompositeOperation = "lighter";
  ctx.drawImage(effectsCanvas, 0, 0); ctx.restore();
  for (const [i, g] of placed.entries()) {
    const layer = layers[i]!, x = g.x - GEOMETRY.padding;
    ctx.drawImage(i < state.typed ? g.lit : g.normal, x, g.y);
    if (layer.idleShimmer > 0) {
      const phase = ((state.time / IDLE_SHIMMER_MS - i * .7 / (2 * Math.PI) + .5) % 1 + 1) % 1;
      const sweepX = g.x - g.width * .3 + phase * g.width * 1.6;
      ctx.save(); ctx.beginPath(); ctx.rect(sweepX - g.width * .15, g.y, g.width * .3, g.mask.height); ctx.clip();
      ctx.globalAlpha = layer.idleShimmer; ctx.drawImage(g.lit, x, g.y); ctx.restore();
    }
    if (layer.errorFlash > 0) {
      ctx.save(); ctx.globalAlpha = layer.errorFlash; ctx.drawImage(g.errorFace, x, g.y); ctx.restore();
    }
    if (layer.underlineAlpha > 0) {
      ctx.save(); ctx.fillStyle = ERROR_FACE; ctx.globalAlpha = layer.underlineAlpha;
      ctx.shadowColor = ERROR_FACE; ctx.shadowBlur = 4;
      ctx.fillRect(g.x, GEOMETRY.baseline + 7, g.width, 3); ctx.restore();
    }
    if (layer.caret) sprite("caret-thunder", g.x + g.width / 2, GEOMETRY.baseline + 18,
      g.width * 512 / 464, GEOMETRY.caretHeight * 128 / 73, layer.caretAlpha);
  }
  return { letters: placed.map((g, i) => ({ char: g.char, x: g.x, y: g.y, width: g.width,
    roots: branchRoots(g, i), anchor: lightningAnchor(g, i),
    arcs: layers[i]!.arcs, arcAlpha: layers[i]!.arcAlpha,
    errorFlash: layers[i]!.errorFlash, offsetX: layers[i]!.offsetX, caretAlpha: layers[i]!.caretAlpha,
    caretFade: layers[i]!.caretFade, underlineAlpha: layers[i]!.underlineAlpha })), flipbooks, glints, motes, accents, ...complete, finish };
}
