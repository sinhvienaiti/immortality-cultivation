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
    glint: root + "fx/frost-lance/ice-ult/glint.png",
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
