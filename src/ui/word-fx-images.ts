import type { WordStyleSetting } from "../app/storage";
import type { LetterSprite } from "./word-fx-effect";
export interface LetterImage { source: CanvasImageSource; width: number; height: number; ready: boolean }
const libraries = new WeakMap<Document, Map<LetterSprite, LetterImage>>();

// Private image-library keys travel through the existing sprite renderer. Keep its
// public effect ABI unchanged; these aliases belong only to the two spirit recipes.
export const SPIRIT_ART = Object.fromEntries(["glow", "core", "silk", "ring", "glint", "dust"].map(
  key => [key, ("spirit-" + key) as LetterSprite],
)) as Record<"glow" | "core" | "silk" | "ring" | "glint" | "dust", LetterSprite>;

/** The ember source is RGB on black. Extract its existing luminance as alpha once, without changing its shape. */
export function keyEmberPixels(pixels: Uint8ClampedArray): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const value = Math.max(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    if (value <= 6) { pixels[i + 3] = 0; continue; }
    const alpha = pixels[i + 3]! * value / 255;
    pixels[i] = pixels[i]! * 255 / value;
    pixels[i + 1] = pixels[i + 1]! * 255 / value;
    pixels[i + 2] = pixels[i + 2]! * 255 / value;
    pixels[i + 3] = alpha;
  }
}

/** One decoded source library per document, shared by the battle and Settings pools. */
export function letterImages(doc: Document): Map<LetterSprite, LetterImage> {
  const previous = libraries.get(doc); if (previous) return previous;
  const images = new Map<LetterSprite, LetterImage>(); libraries.set(doc, images);
  const root = "/assets/immortality-cultivation/";
  for (const [key, url] of Object.entries({
    glint: root + "ui/typing-fx/glint.png",
    ember: root + "fx/xiangliu/cutin-mat/cutin-ember-drift.atlas.png",
    spark: root + "ui/thunder-seal/spark-burst-alpha.png",
    star: root + "ui/thunder-seal/glint-star-alpha.png",
    sparkles: root + "fx/frost-lance/ice-ult/sparkles.png",
    [SPIRIT_ART.glow]: root + "ui/word-style/spirit-glow.png",
    [SPIRIT_ART.core]: root + "ui/word-style/spirit-glint.png",
    [SPIRIT_ART.silk]: root + "ui/word-style/spirit-silk.png",
    [SPIRIT_ART.ring]: root + "ui/word-style/seal-burst.png",
    [SPIRIT_ART.glint]: root + "ui/word-style/spirit-glint.png",
    [SPIRIT_ART.dust]: root + "fx/frost-lance/ice-ult/sparkles.png",
    ...Object.fromEntries(["butterfly-A", "butterfly-B", "butterfly-C", "butterfly-half", "petal-D", "petal-E", "petal-F"].map(key => [key, root + "ui/word-style/" + key + ".png"])),
  })) {
    const image = doc.createElement("img");
    const record: LetterImage = { source: image, width: 0, height: 0, ready: false };
    images.set(key as LetterSprite, record);
    image.onload = () => {
      record.width = image.naturalWidth; record.height = image.naturalHeight;
      if (key === "ember" && typeof OffscreenCanvas !== "undefined") {
        const sheet = new OffscreenCanvas(record.width, record.height), ctx = sheet.getContext("2d", { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height);
        keyEmberPixels(pixels.data); ctx.putImageData(pixels, 0, 0); record.source = sheet;
      } else if (key === "ember") return; // An opaque black source is never a visual fallback.
      record.ready = true;
    };
    if (key === "glint") image.crossOrigin = "anonymous";
    image.src = url;
  }
  return images;
}

const tints = new WeakMap<Document, Map<string, CanvasImageSource>>();
const hues: Record<WordStyleSetting, string> = {
  classic: "#FFDE9B", "carved-jade": "#66E8B2", "imperial-gold": "#FFD36A", "molten-gold": "#FFAD59",
  "lightning-runes": "#8CCBFF", "purple-qi": "#D395FF", "dragon-pearl": "#FFE1EF", "blood-moon": "#FFC077",
  "sakura-dawn": "#FFB4D2", "frost-crystal": "#ADF0FF",
};
/** Bounded sprite × ten-style cache; colour grading runs only once per sprite/style. */
export function tintedLetterImage(doc: Document, sprite: LetterSprite, style: WordStyleSetting): CanvasImageSource | null {
  const source = letterImages(doc).get(sprite); if (!source?.ready) return null;
  let cache = tints.get(doc); if (!cache) { cache = new Map(); tints.set(doc, cache); }
  const key = sprite + ":" + style, previous = cache.get(key); if (previous) return previous;
  const tile = doc.createElement("canvas"); tile.width = tile.height = 96;
  const ctx = tile.getContext("2d"); if (!ctx) return source.source;
  const painted = /^(butterfly|petal)-/.test(sprite);
  // A cached optical glow of the approved alpha follows the wings themselves.
  // This is image compositing, never a replacement silhouette or a per-frame blur.
  if (painted) { ctx.shadowColor = hues[style]; ctx.shadowBlur = 5; }
  ctx.drawImage(source.source, 0, 0, 96, 96);
  ctx.shadowBlur = 0;
  const spirit = String(sprite).startsWith("spirit-");
  ctx.globalCompositeOperation = spirit ? "source-in" : "source-atop"; ctx.globalAlpha = spirit ? 1 : painted ? .55 : .22;
  ctx.fillStyle = hues[style]; ctx.fillRect(0, 0, 96, 96);
  if (((spirit && sprite !== SPIRIT_ART.core) || painted) && "getImageData" in ctx) {
    const pixels = ctx.getImageData(0, 0, 96, 96);
    for (let i = 0; i < pixels.data.length; i += 4) {
      for (let c = 0; c < 3; c++) pixels.data[i + c] = Math.min(229, pixels.data[i + c]!);
    }
    ctx.putImageData(pixels, 0, 0);
  }
  cache.set(key, tile); return tile;
}

/** xa67: lab v10 art packaging. Shapes and three wing poses come from xm22. */
export interface DissolveSprite { readonly img: CanvasImageSource; readonly w: number; readonly h: number }
interface DissolveArt {
  petals: { art: DissolveSprite; glow: DissolveSprite }[];
  butterflies: { art: DissolveSprite; glow: DissolveSprite }[][];
  kit: Record<"petals" | "butterflies", { spark: DissolveSprite[]; flash: DissolveSprite; glint: DissolveSprite; mote: DissolveSprite }>;
}
const dissolveLibraries = new WeakMap<Document, { images: Map<string, HTMLImageElement>; art: Map<WordStyleSetting, DissolveArt> }>();
function surface(doc: Document, w: number, h: number): HTMLCanvasElement {
  const c = doc.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c;
}
function tintDissolveImage(doc: Document, sprite: DissolveSprite, hue: string, amount: number): DissolveSprite {
  const c = surface(doc, sprite.w, sprite.h), ctx = c.getContext("2d")!;
  ctx.drawImage(sprite.img, 0, 0); const mask = surface(doc, c.width, c.height); mask.getContext("2d")!.drawImage(c, 0, 0);
  ctx.globalCompositeOperation = "color"; ctx.globalAlpha = amount; ctx.fillStyle = hue; ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "destination-in"; ctx.globalAlpha = 1; ctx.drawImage(mask, 0, 0);
  return { img: c, w: c.width, h: c.height };
}
export function glowDissolveImage(doc: Document, sprite: DissolveSprite, hue: string, pad: number, blur: number, passes = 2): DissolveSprite {
  const c = surface(doc, sprite.w + pad * 2, sprite.h + pad * 2), ctx = c.getContext("2d")!, off = c.width + 50;
  ctx.shadowColor = hue; ctx.shadowBlur = blur; ctx.shadowOffsetX = off;
  for (let i = 0; i < passes; i++) ctx.drawImage(sprite.img, pad - off, pad);
  return { img: c, w: c.width, h: c.height };
}
/** Start decoding at pool creation, so no emission waits for a request. */
export function dissolveArt(doc: Document, style: WordStyleSetting = "sakura-dawn"): DissolveArt | null {
  let library = dissolveLibraries.get(doc);
  if (!library) {
    library = { images: new Map(), art: new Map() }; dissolveLibraries.set(doc, library);
    for (const key of ["B1", "B1-half", "B1-edge", "B2", "B3", "P1", "P2", "P3"]) {
      const img = doc.createElement("img"); img.src = "/assets/immortality-cultivation/ui/letter-dissolve/" + key + ".png"; library.images.set(key, img);
    }
  }
  const cached = library.art.get(style); if (cached) return cached;
  const sources = letterImages(doc), star = sources.get("star"), glint = sources.get("glint");
  if (!star?.ready || !glint?.ready || [...library.images.values()].some(img => !img.complete || !img.naturalWidth)) return null;
  const sprite = (key: string): DissolveSprite => { const img = library!.images.get(key)!; return { img, w: img.naturalWidth, h: img.naturalHeight }; };
  const butterflies = ["B1", "B1-half", "B1-edge"].map((key, pose) => [0, 1, 2].map(variant => {
    let art = sprite(pose === 0 ? ["B1", "B2", "B3"][variant]! : key);
    if (pose && variant) art = tintDissolveImage(doc, art, variant === 1 ? "#F0C878" : "#E4F2EE", variant === 1 ? .55 : .6);
    return { art, glow: glowDissolveImage(doc, art, "#E6C47E", 30, 15) };
  }));
  const petals = ["P1", "P2", "P3"].map(key => {
    const base = sprite(key), feather = 18, pad = Math.ceil(feather * 2);
    const tinted = tintDissolveImage(doc, base, hues[style], .06);
    const mask = glowDissolveImage(doc, tinted, "#fff", pad, feather, 3), c = surface(doc, base.w, base.h), ctx = c.getContext("2d")!;
    ctx.drawImage(tinted.img, 0, 0); ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(mask.img, -pad, -pad);
    // The lab's soft petal shape, followed by its peach wash. The tip pass is not used by drawDissolve.
    const soft = { img: c, w: c.width, h: c.height };
    return { art: tintDissolveImage(doc, soft, "#F4A0B4", .5), glow: glowDissolveImage(doc, soft, "#E6A2BC", 30, 12) };
  });
  const crop = (record: LetterImage, x: number, y: number, w: number, h: number, side: number): DissolveSprite => {
    const k = side / Math.max(w, h), c = surface(doc, w * k, h * k), ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(record.source, x, y, w, h, 0, 0, c.width, c.height); return { img: c, w: c.width, h: c.height };
  };
  const starSprite = crop(star, 0, 0, star.width, star.height, 96), glintSprite = crop(glint, 244, 136, 240, 240, 48);
  const kit = (kind: "petals" | "butterflies") => {
    const petal = kind === "petals", tint = (s: DissolveSprite, hue: string) => tintDissolveImage(doc, s, hue, .9);
    const dot = crop(glint, 244, 136, 240, 240, 48 * .3);
    return { spark: (petal ? ["#F7B0CE", "#FFD8E6"] : ["#9FE6C6", "#F2D48A"]).map(hue => tint(starSprite, hue)),
      glint: tint(glintSprite, petal ? "#FFE0EC" : "#E8F0C8"),
      flash: glowDissolveImage(doc, starSprite, petal ? "#E6A8C2" : "#D8E6B0", 24, 10, 3),
      mote: glowDissolveImage(doc, dot, petal ? "#E6A2BC" : "#C8E6A8", 48 * .2, 8 * .6, 3) };
  };
  const result = { petals, butterflies, kit: { petals: kit("petals"), butterflies: kit("butterflies") } }; library.art.set(style, result); return result;
}

/** Lab afterglow follows the letter style; painted pieces keep their source colours. */
export function dissolveHue(style: WordStyleSetting): string {
  return ({ "sakura-dawn": "#FF7AB2", "frost-crystal": "#4AB8FF", "blood-moon": "#FFC05A", "dragon-pearl": "#7FE8FF" } as Partial<Record<WordStyleSetting, string>>)[style] ?? hues[style];
}
