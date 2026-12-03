import type { LetterTattooSetting } from "../app/storage";
import { textContrast } from "./hud-legibility";

export const LETTER_TATTOO_NAMES: Record<LetterTattooSetting, string> = {
  none: "None", "peach-blossom": "Peach Blossom", lotus: "Lotus", cloud: "Cloud",
  flame: "Flame", frost: "Frost", butterfly: "Butterfly",
};
export const LETTER_TATTOO_SOURCES = {
  "peach-blossom": "T-A", lotus: "T-C", cloud: "T-E", flame: "T-H", frost: "T-I", butterfly: "T-J",
} as const;
const masks = new Map<LetterTattooSetting, HTMLImageElement>();
let loading: Promise<void> | undefined;

// The existing bar is 90% lacquer plus a 4% ivory cell wash. This also covers
// that composition over pure white, rather than relying on the glyph's dark rim.
export const TATTOO_BACKGROUND = "#30343f";
function liftTattooColour(hex: string, minimum: number): string {
  if (textContrast(hex, TATTOO_BACKGROUND) >= minimum) return hex;
  const channels = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  for (let mix = .025; mix <= 1; mix += .025) {
    const colour = "#" + channels.map(c => Math.round(c + (255 - c) * mix).toString(16).padStart(2, "0")).join("");
    if (textContrast(colour, TATTOO_BACKGROUND) >= minimum) return colour;
  }
  return "#ffffff";
}

/** Leave tonal room for the recess above the 7:1 reading floor. */
export function tattooFaceColour(hex: string): string {
  return liftTattooColour(hex, 11);
}

/** Loaded once; mask completion invalidates the same cache as font completion. */
export function loadLetterTattoos(doc: Document, changed: () => void): Promise<void> {
  return loading ??= Promise.all(Object.entries(LETTER_TATTOO_SOURCES).map(([id, source]) => new Promise<void>(resolve => {
    const image = doc.createElement("img");
    image.onload = () => { masks.set(id as LetterTattooSetting, image); changed(); resolve(); };
    image.onerror = () => resolve();
    image.src = `/assets/immortality-cultivation/ui/letter-tattoo/${source}-mask.png`;
  }))).then(() => undefined);
}

/** The same letter and position always produce the same engraving, including in flight. */
export function letterTattooPlacement(letter: string, index: number): { height: number; x: number; y: number; angle: number } | null {
  if (!/\p{L}/u.test(letter) || /^[ilItjſ]$/u.test(letter)) return null;
  const seed = Math.imul((letter.codePointAt(0) ?? 0) + 17, 2654435761) ^ Math.imul(index + 1, 2246822519);
  // Put the incision on a stroke rather than the empty counter of a/b/d/o/p/q.
  const anchor = /^[abcdeghnopqru]$/i.test(letter) ? -.17 : 0;
  return { height: .55 + (seed >>> 0) % 26 / 100, x: anchor + ((seed >>> 7) % 11 - 5) / 100,
    y: ((seed >>> 12) % 9 - 4) / 100, angle: ((seed >>> 18) % 17 - 8) * Math.PI / 180 };
}

type Context = OffscreenCanvasRenderingContext2D;
/** Two local ink values, clipped to the exact fill mask. No outside alpha, shadow or halo. */
export function engraveLetter(c: Context, glyph: OffscreenCanvas, tattoo: LetterTattooSetting, letter: string, index: number,
  bounds: { x: number; top: number; width: number; height: number }, dark: string, light: string, dpr: number): void {
  const source = masks.get(tattoo), placement = letterTattooPlacement(letter, index);
  if (!source || !placement) return;
  const stamp = new OffscreenCanvas(glyph.width, glyph.height), s = stamp.getContext("2d")!;
  const h = bounds.height * placement.height, w = h * source.naturalWidth / source.naturalHeight;
  s.scale(dpr, dpr); s.translate(bounds.x + bounds.width * (.5 + placement.x), bounds.top + bounds.height * (.52 + placement.y));
  s.rotate(placement.angle); s.drawImage(source, -w / 2, -h / 2, w, h);
  // The lower lip catches the face's own light; the recessed body multiplies its ink.
  s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = light; s.fillRect(0, 0, stamp.width, stamp.height);
  const lip = new OffscreenCanvas(glyph.width, glyph.height), l = lip.getContext("2d")!;
  l.drawImage(stamp, 0, .65 * dpr); l.globalCompositeOperation = "destination-out"; l.drawImage(stamp, 0, 0);
  l.globalCompositeOperation = "destination-in"; l.drawImage(glyph, 0, 0);
  s.globalCompositeOperation = "source-in"; s.fillStyle = dark; s.fillRect(0, 0, stamp.width, stamp.height);
  s.globalCompositeOperation = "destination-in"; s.drawImage(glyph, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "multiply"; c.globalAlpha = .55;
  c.drawImage(stamp, 0, 0); c.globalCompositeOperation = "source-over"; c.globalAlpha = .85; c.drawImage(lip, 0, 0); c.restore();
}

/** Keep the opaque face at 7:1 against the bar, including recessed pixels. */
export function protectTattooContrast(c: Context, glyph: OffscreenCanvas): void {
  const face = glyph.getContext("2d")!.getImageData(0, 0, glyph.width, glyph.height).data;
  const pixels = c.getImageData(0, 0, glyph.width, glyph.height), data = pixels.data;
  const lifted = new Map<string, string>();
  for (let i = 0; i < data.length; i += 4) {
    if (face[i + 3]! < 250) continue;
    const hex = "#" + [data[i]!, data[i + 1]!, data[i + 2]!].map(v => v.toString(16).padStart(2, "0")).join("");
    let colour = lifted.get(hex);
    if (!colour) { colour = liftTattooColour(hex, 7); lifted.set(hex, colour); }
    for (let channel = 0; channel < 3; channel++) data[i + channel] = parseInt(colour.slice(1 + channel * 2, 3 + channel * 2), 16);
  }
  c.putImageData(pixels, 0, 0);
}
