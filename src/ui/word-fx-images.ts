import type { LetterSprite } from "./word-fx-effect";
export interface LetterImage { source: CanvasImageSource; width: number; height: number; ready: boolean }
const libraries = new WeakMap<Document, Map<LetterSprite, LetterImage>>();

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
