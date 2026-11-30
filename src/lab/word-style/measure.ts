import { atlasFrame } from "./flipbook";
import { COMPLETE_MS, SEAL_IN_MS, SEAL_OUT_MS, FLASH_RING_MS, SECONDARY_ALPHA, completeLayers, stateAt, TAKES, type WordState } from "./timeline";
import { branchRoots, glyphBounds, lightningAnchor, completionGeometry, sealPlacement, drawWord, FRAME, GEOMETRY, layout, letterLightning, paintAtlasLayer, maskArcsFromGlyphs, type Assets, type Glyph, type PlacedGlyph } from "./renderer";

export function relativeLuminance(rgb: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = rgb.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b;
}
export function lightness(y: number): number {
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : 24389 / 27 * y;
}
/** Independent raster bounds: report the art that was painted, not its declared anchor. */
export function alphaBounds(rgba: Uint8ClampedArray, width: number, threshold = 1) {
  let left = width, right = -1, top = rgba.length / 4 / width, bottom = -1;
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3]! >= threshold) {
    const x = i / 4 % width, y = Math.floor(i / 4 / width);
    left = Math.min(left, x); right = Math.max(right, x + 1); top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
  }
  return right < 0 ? null : { left, right, top, bottom, centerX: (left + right) / 2, centerY: (top + bottom) / 2 };
}
/** Count clipped white in an outward-rounded word box, after compositing. */
export function whiteout(rgba: Uint8ClampedArray, width: number, box: { left: number; right: number; top: number; bottom: number }) {
  let pixels = 0, whitePixels = 0;
  const height = rgba.length / 4 / width;
  for (let y = Math.max(0, Math.floor(box.top)); y < Math.min(height, Math.ceil(box.bottom)); y++)
    for (let x = Math.max(0, Math.floor(box.left)); x < Math.min(width, Math.ceil(box.right)); x++) {
      const at = 4 * (y * width + x); pixels++;
      if (rgba[at]! >= 250 && rgba[at + 1]! >= 250 && rgba[at + 2]! >= 250) whitePixels++;
    }
  return { pixels, whitePixels, ratio: pixels ? whitePixels / pixels : 0 };
}
/** Detect abrupt horizontal/vertical light steps in the outer 12% of a sprite. Transparent RGB is neutral. */
export function longestPerimeterEdge(rgba: Uint8ClampedArray, width: number, height: number) {
  const light = (x: number, y: number) => {
    const at = 4 * (y * width + x);
    return Math.max(rgba[at]!, rgba[at + 1]!, rgba[at + 2]!) * rgba[at + 3]! / 255;
  };
  let longest = 0;
  for (let y = 1; y < height; y++) {
    if (Math.min(y, height - y) > Math.ceil(height * .12)) continue;
    let run = 0;
    for (let x = 0; x < width; x++) {
      run = Math.abs(light(x, y) - light(x, y - 1)) >= 18 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  for (let x = 1; x < width; x++) {
    if (Math.min(x, width - x) > Math.ceil(width * .12)) continue;
    let run = 0;
    for (let y = 0; y < height; y++) {
      run = Math.abs(light(x, y) - light(x - 1, y)) >= 18 ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }
  return longest;
}
/** Same opaque face pixels, same stone beneath, no arcs/caret/seal in either sample. */
export function measureStyle(background: HTMLImageElement, glyphs: Map<string, Glyph>, word = "blade") {
  const c = document.createElement("canvas"); c.width = FRAME.width; c.height = FRAME.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(background, 0, 0, c.width, c.height);
  const stone = ctx.getImageData(0, 0, c.width, c.height).data;
  const samples = { normal: { lightness: 0, contrast: 0 }, lit: { lightness: 0, contrast: 0 } };
  let pixels = 0, backgroundLightness = 0, normalBackgroundMinDelta = Infinity;
  for (const g of layout(word, glyphs)) {
    const mask = g.mask.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
    const faces = { normal: g.normal.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data,
      lit: g.lit.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data };
    for (let i = 0; i < mask.length; i += 4) {
      if (mask[i + 3]! < 250) continue;
      const x = Math.round(g.x - GEOMETRY.padding + (i / 4) % g.mask.width);
      const y = Math.round(g.y + Math.floor(i / 4 / g.mask.width));
      const offset = 4 * (y * FRAME.width + x), bg = [stone[offset]!, stone[offset + 1]!, stone[offset + 2]!];
      const bgY = relativeLuminance(bg); pixels++; backgroundLightness += lightness(bgY);
      for (const key of ["normal", "lit"] as const) {
        const face = faces[key], alpha = face[i + 3]! / 255;
        const rgb = bg.map((value, channel) => face[i + channel]! * alpha + value * (1 - alpha));
        const Y = relativeLuminance(rgb);
        if (key === "normal") normalBackgroundMinDelta = Math.min(normalBackgroundMinDelta, lightness(Y) - lightness(bgY));
        samples[key].lightness += lightness(Y);
        samples[key].contrast += (Math.max(Y, bgY) + .05) / (Math.min(Y, bgY) + .05);
      }
    }
  }
  for (const sample of Object.values(samples)) { sample.lightness /= pixels; sample.contrast /= pixels; }
  const thunder = layout("thunder", glyphs);
  return { method: `D65 sRGB; ${word}; Glyph.mask alpha >=250; identical background pixels; mean per-pixel contrast`,
    pixels, bodyHeightB: glyphs.get("b")!.bodyHeight, glyphCanvasHeight: glyphs.get("b")!.mask.height,
    baselineOffset: glyphs.get("b")!.baseline, gap: GEOMETRY.gap, widthTyping: FRAME.widthTyping,
    thunderWidth: thunder.at(-1)!.x + thunder.at(-1)!.width - thunder[0]!.x,
    ...samples, deltaLightness: samples.lit.lightness - samples.normal.lightness,
    ratioL: samples.normal.lightness / samples.lit.lightness,
    backgroundLightness: backgroundLightness / pixels,
    normalBackgroundDelta: samples.normal.lightness - backgroundLightness / pixels, normalBackgroundMinDelta,
    litBackgroundDelta: samples.lit.lightness - backgroundLightness / pixels,
    typedContrastAtLeastIdle: samples.lit.contrast >= samples.normal.contrast };
}

/** Raster-check every glyph box, including counters and its margin, on the real light plane. */
export function measureLightningExclusion(assets: Assets, glyphs: Map<string, Glyph>) {
  const samples = TAKES.flatMap(take => {
    const correct = take.events.filter(e => e.key !== "Backspace" && e.key !== "x");
    return [correct[0]!, correct.at(-2)!, correct.at(-1)!].map(event => {
      const at = event.at + 100, state = stateAt(at), letters = layout(take.word, glyphs), box = completionGeometry(letters);
      const x = Math.floor(box.left - 100), y = Math.floor(box.top - 180);
      const c = document.createElement("canvas"); c.width = Math.ceil(box.right + 100) - x; c.height = Math.ceil(box.bottom + 80) - y;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      const layers = letters.flatMap((g, i) => letterLightning(g, i, state, false, assets, letters));
      ctx.save(); ctx.translate(-x, -y);
      for (const layer of layers) paintAtlasLayer(ctx, assets, layer);
      ctx.restore(); maskArcsFromGlyphs(ctx, letters, x, y);
      const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
      let leakedPixels = 0, visiblePixels = 0;
      // Opaque black is neutral in additive library strips, not visible light.
      for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] && (rgba[i] || rgba[i + 1] || rgba[i + 2])) visiblePixels++;
      for (const g of letters) {
        const b = glyphBounds(g), gap = GEOMETRY.glyphGap;
        for (let row = Math.floor(b.top - gap - y); row < Math.ceil(b.bottom + gap - y); row++)
          for (let col = Math.floor(b.left - gap - x); col < Math.ceil(b.right + gap - x); col++)
            if (rgba[4 * (row * c.width + col) + 3]) leakedPixels++;
      }
      const painted = alphaBounds(rgba, c.width, 4);
      return { word: take.word, at, visiblePixels, leakedPixels,
        centerErrorPx: painted ? Math.abs(painted.centerX + x - (glyphBounds(letters[0]!).left + glyphBounds(letters[state.typed - 1]!).right) / 2) : 0,
        glyphClearancePx: painted ? box.top - (painted.bottom + y) : null,
        maxAlpha: Math.max(0, ...layers.map(l => l.alpha)) };
    });
  });
  return { samples, leakedPixels: samples.reduce((sum, s) => sum + s.leakedPixels, 0), secondaryAlphaCap: SECONDARY_ALPHA,
    method: "Real atlas RGBA; blade/thunder/jade; first, penultimate and final key +100 ms; each glyph box plus rounded-out 3 px margin" };
}

export function hue(rgb: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = rgb, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo;
  if (!d) return 0;
  return ((hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360;
}

/** Compare opaque interiors with a one-pixel margin for fractional draw positions. */
export function measureFaceChanges(withSeal: Uint8ClampedArray, noSeal: Uint8ClampedArray, glyphs: readonly PlacedGlyph[], width: number) {
  let facePixels = 0, changedFacePixels = 0;
  for (const glyph of glyphs) {
    const m = glyph.mask.getContext("2d")!.getImageData(0, 0, glyph.mask.width, glyph.mask.height).data;
    for (let y = 1; y < glyph.mask.height - 1; y++) for (let x = 1; x < glyph.mask.width - 1; x++) {
      if (![-1, 0, 1].every(dy => [-1, 0, 1].every(dx => m[4 * ((y + dy) * glyph.mask.width + x + dx) + 3] === 255))) continue;
      const i = 4 * (Math.round(glyph.y + y) * width + Math.round(glyph.x - GEOMETRY.padding + x));
      facePixels++;
      if ([0, 1, 2, 3].some(channel => withSeal[i + channel] !== noSeal[i + channel])) changedFacePixels++;
    }
  }
  return { facePixels, changedFacePixels };
}

/** Isolated 1080p sprites and actual error-frame face pixels, never inferred from CSS. */
export function measureRecipe(assets: Assets, glyphs: Map<string, Glyph>, background: HTMLImageElement) {
  const c = document.createElement("canvas"); c.width = FRAME.width; c.height = FRAME.height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const state = stateAt(TAKES[0]!.events[2]!.at + 50);
  const recipe = drawWord(ctx, state, false, assets, glyphs), g = layout(state.word, glyphs)[state.typed]!;
  const placed = recipe.letters[state.typed]!;
  const pixels = ctx.getImageData(Math.round(placed.x - GEOMETRY.padding), Math.round(g.y), g.mask.width, g.mask.height).data;
  const mask = g.mask.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
  const hues: number[] = [], lightnesses: number[] = [];
  for (let i = 0; i < pixels.length; i += 4) if (mask[i + 3]! >= 250 && pixels[i + 3]! >= 250) {
    const rgb = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const h = hue(rgb); hues.push(h > 180 ? h - 360 : h);
    lightnesses.push(lightness(relativeLuminance(rgb)));
  }
  const errorHue = (hues.reduce((a, b) => a + b, 0) / hues.length + 360) % 360;
  ctx.clearRect(0, 0, c.width, c.height);
  const anchors = [];
  for (const word of ["blade", "thunder", "jade"]) {
    const letters = layout(word, glyphs);
    for (const [index, glyph] of letters.entries()) {
      const mask = glyph.mask.getContext("2d")!.getImageData(0, 0, glyph.mask.width, glyph.mask.height).data;
      const edge: { x: number; y: number }[] = [];
      for (let y = 1; y < glyph.mask.height - 1; y++) for (let x = 1; x < glyph.mask.width - 1; x++) {
        if (mask[4 * (y * glyph.mask.width + x) + 3]! < 128) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => mask[4 * ((y + dy!) * glyph.mask.width + x + dx!) + 3]! < 128))
          edge.push({ x: x + .5, y: y + .5 });
      }
      const roots = branchRoots(glyph, index), anchor = lightningAnchor(glyph, index)!;

      anchors.push({ word, char: glyph.char, roots: roots.length,
        edgeDistancePx: Math.min(...edge.map(p => Math.hypot(p.x - anchor.root.x, p.y - anchor.root.y))),
        topRoot: anchor.root.y === Math.min(...roots.map(r => r.y)), heightPx: Math.min(32, GEOMETRY.bodyHeight * .4) });
    }
  }
  // Compare every word's opaque face with/without its seal; all other layers stay identical.
  const sealBook = assets.flipbooks.get("thunder-caster-seal")!;
  const empty = document.createElement("canvas");
  empty.width = sealBook.atlas.cols * sealBook.atlas.cellWidth; empty.height = sealBook.atlas.rows * sealBook.atlas.cellHeight;
  const without = Object.assign(new Map(assets), { flipbooks: new Map(assets.flipbooks) });
  without.flipbooks.set("thunder-caster-seal", { image: empty, atlas: sealBook.atlas });
  const byWord = TAKES.map(take => {
    const completeState = stateAt(take.events.at(-1)!.at + 350);
    drawWord(ctx, completeState, false, assets, glyphs);
    const withSeal = ctx.getImageData(0, 0, c.width, c.height).data;
    drawWord(ctx, completeState, false, without, glyphs);
    const noSeal = ctx.getImageData(0, 0, c.width, c.height).data;
    const { facePixels, changedFacePixels } = measureFaceChanges(withSeal, noSeal, layout(completeState.word, glyphs), c.width);
    const finish = completionGeometry(layout(take.word, glyphs), completeState.completeAge);
    ctx.clearRect(0, 0, c.width, c.height);
    const box = sealPlacement(finish, completeLayers(completeState, false).sealScale);
    paintAtlasLayer(ctx, assets, { name: "thunder-caster-seal", frame: atlasFrame(sealBook.atlas, completeState.completeAge)!,
      x: finish.sealX, y: finish.sealY, width: box.width, height: box.height,
      alpha: 1, brightness: .9, rotation: 0, phase: 0, role: "seal" });
    const painted = alphaBounds(ctx.getImageData(0, 0, c.width, c.height).data, c.width, 26)!;
    return { word: take.word, facePixels, changedFacePixels, sealGapPx: finish.top - painted.bottom,
      sealCenterErrorPx: Math.hypot(painted.centerX - (finish.left + finish.right) / 2, painted.centerY - (finish.top + finish.bottom) / 2),
      burstCenterErrorPx: Math.hypot(finish.burstX - (finish.left + finish.right) / 2, finish.burstY - (finish.top + finish.bottom) / 2),
      burstGapPx: GEOMETRY.burstGap };
  });
  const finish = completionGeometry(layout("blade", glyphs));
  let maxSealAlphaStep = 0, maxSealEntryScale = 0;
  const sealMotion = (age: number) => completeLayers({ completeAge: age } as WordState, false);
  for (let age = -1000 / 60; age <= COMPLETE_MS + 1000 / 60; age += .25) {
    maxSealAlphaStep = Math.max(maxSealAlphaStep, Math.abs(sealMotion(age + 1000 / 60).sealAlpha - sealMotion(age).sealAlpha));
    if (age >= 0 && age <= SEAL_IN_MS) maxSealEntryScale = Math.max(maxSealEntryScale, sealMotion(age).sealScale);
  }
  const wordWhiteout = TAKES.flatMap(take => take.events.flatMap(event => [0, 60, 100, 199].map(offset => {
    const at = event.at + offset, state = stateAt(at);
    const rendered = drawWord(ctx, state, false, assets, glyphs, background);
    const box = rendered.finish, x = Math.floor(box.left), y = Math.floor(box.top);
    const width = Math.ceil(box.right) - x, height = Math.ceil(box.bottom) - y;
    return { word: state.word, at, ...whiteout(ctx.getImageData(x, y, width, height).data, width,
      { left: 0, top: 0, right: width, bottom: height }) };
  })));
  return { wordWhiteout: { samples: wordWhiteout, maxRatio: Math.max(...wordWhiteout.map(s => s.ratio)) },
    lightningExclusion: measureLightningExclusion(assets, glyphs), completion: { flashMs: FLASH_RING_MS, secondaryAlphaCap: SECONDARY_ALPHA },
    sealAnimation: { enterMs: SEAL_IN_MS, exitMs: SEAL_OUT_MS, maxAlphaStep60Hz: maxSealAlphaStep,
      maxEntryScale: maxSealEntryScale, placement: "word center, behind opaque glyphs" },
    branchAnchors: anchors, burst: { widthPx: finish.burstWidth, heightPx: finish.burstHeight, innerGapPx: GEOMETRY.burstGap },
    errorHue, errorLightness: { mean: lightnesses.reduce((a, b) => a + b, 0) / lightnesses.length, min: Math.min(...lightnesses) },
    errorMeasurement: { ageMs: state.errorAge, pixels: hues.length,
      redFraction: hues.filter(h => h >= -10 && h <= 15).length / hues.length },
    sealVisibleWidth: finish.sealWidth, sealBox: finish.sealWidth,
    sealOverlap: { facePixels: byWord.reduce((sum, w) => sum + w.facePixels, 0),
      changedFacePixels: byWord.reduce((sum, w) => sum + w.changedFacePixels, 0), byWord,
      method: "blade/thunder/jade opaque glyph interior comparison with/without seal; margin 1 px" } };
}
