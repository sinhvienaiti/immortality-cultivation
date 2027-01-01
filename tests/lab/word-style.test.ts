import { setImmediate } from "node:timers/promises";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { execFileSync } from "node:child_process";
// @ts-expect-error Node-only .mjs capture tooling is outside the game TypeScript graph.
import { clockSource, installClock, meanLightness } from "../../scripts/capture/lib/capture-core.mjs";
// @ts-expect-error Node-only capture script is outside the game TypeScript graph.
import { captureReloadableTake, LabReloadError, requireLabReady } from "../../scripts/capture/word-style-demo.mjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ERROR_MS, SHAKE_MS, SEAL_IN_MS, SEAL_OUT_MS, COMPLETE_MS, FLASH_RING_MS, KEY_GLINT_MS, COMPLETE_GLINT_MS, UNDERLINE_MS, WORD_FLASH_MS, IDLE_SHIMMER_MS, CYCLE_MS, completeLayers, completionFade, SECONDARY_ALPHA, layerFade, letterLayers, loopVariant, caretWindow, takeEnd, percentile, stateAt, TAKES } from "../../src/lab/word-style/timeline";
import { hue, lightness, relativeLuminance, measureStyle, measureFaceChanges, measureLightningExclusion, alphaBounds, whiteout, longestPerimeterEdge } from "../../src/lab/word-style/measure";
import { softenLightning, paintAtlasLayer, ARC_BRIGHTNESS, ARC_HALO_BRIGHTNESS, ASSET_CONFIG, glyphBounds, sealPlacement, GOLD_STOPS, maskBurstFromWord, branchRoots, lightningAnchor, completionGeometry, maskContour, createGlyphs, drawWord, ERROR_FACE, FRAME, GEOMETRY, maskArcsFromGlyphs, layout, letterLightning, FLIPBOOK_NAMES, IMAGE_SOURCES, type PlacedGlyph, type Glyph, type Assets } from "../../src/lab/word-style/renderer";
import { atlasFrame, atlasPlacement, atlasRect, readAtlas, type Atlas } from "../../src/lab/word-style/flipbook";

const assetPath = (url: string) => url.startsWith("/art-src/") ? `.${url}` : `public${url}`;
const atlas = (name = "thunder-ribbon-loop") => readAtlas(JSON.parse(readFileSync(assetPath(ASSET_CONFIG.flipbooks.get(name)!.atlas), "utf8")));
const animatedAtlas = (name = "arc-loop-1") => readAtlas(JSON.parse(readFileSync(`public/assets/immortality-cultivation/ui/thunder-seal-v3/${name}.atlas.json`, "utf8")));

/** Small raster canvas for exercising the real glyph painter and mask-based material meter in Node. */
function materialCanvas() {
  type Gradient = { start: number; end: number; stops: [number, string][]; addColorStop(at: number, color: string): void };
  let pixels = new Uint8ClampedArray(0);
  const c = { width: 0, height: 0, getContext: () => ctx };
  const ensure = () => { if (pixels.length !== c.width * c.height * 4) pixels = new Uint8ClampedArray(c.width * c.height * 4); };
  const rgb = (s: string) => s === "white" ? [255, 255, 255] : [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const colorAt = (style: string | Gradient, y: number) => {
    if (typeof style === "string") return rgb(style);
    const t = Math.max(0, Math.min(1, (y - style.start) / (style.end - style.start)));
    const end = style.stops.findIndex(s => s[0] >= t), b = style.stops[Math.max(0, end)]!, a = style.stops[Math.max(0, end - 1)]!;
    const mix = a[0] === b[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
    return rgb(a[1]).map((v, i) => v + (rgb(b[1])[i]! - v) * mix);
  };
  const put = (x: number, y: number, color: ArrayLike<number>, sourceAlpha = 1) => {
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return;
    const i = 4 * (y * c.width + x), a = sourceAlpha * ctx.globalAlpha, old = pixels[i + 3]! / 255;
    if (ctx.globalCompositeOperation === "destination-in") { pixels[i + 3] = old * a * 255; return; }
    const alpha = ctx.globalCompositeOperation === "source-in" ? old * a : a + old * (1 - a);
    for (let channel = 0; channel < 3; channel++) pixels[i + channel] = alpha ?
      (color[channel]! * a * (ctx.globalCompositeOperation === "source-in" ? old : 1)
        + (ctx.globalCompositeOperation === "source-in" ? 0 : pixels[i + channel]! * old * (1 - a))) / alpha : 0;
    pixels[i + 3] = alpha * 255;
  };
  const stack: { globalAlpha: number; globalCompositeOperation: string; fillStyle: string | Gradient }[] = [];
  const ctx = {
    font: "", filter: "none", globalAlpha: 1, globalCompositeOperation: "source-over", fillStyle: "white" as string | Gradient,
    save: () => stack.push({ globalAlpha: ctx.globalAlpha, globalCompositeOperation: ctx.globalCompositeOperation, fillStyle: ctx.fillStyle }),
    restore: () => Object.assign(ctx, stack.pop()),
    measureText: () => ({ width: 45, actualBoundingBoxAscent: 70, actualBoundingBoxDescent: 20 }),
    createLinearGradient: (_x: number, start: number, _x2: number, end: number): Gradient => ({ start, end, stops: [], addColorStop(at, color) { this.stops.push([at, color]); } }),
    fillRect: (left: number, top: number, width: number, height: number) => {
      ensure();
      for (let y = Math.max(0, Math.floor(top)); y < Math.min(c.height, top + height); y++)
        for (let x = Math.max(0, Math.floor(left)); x < Math.min(c.width, left + width); x++) put(x, y, colorAt(ctx.fillStyle, y));
    },
    fillText: (text: string, left: number, baseline: number) => {
      ensure();
      if (text === "j") left -= 4; // A font overhang must stay in the word and exclusion bounds.
      for (let y = baseline - 70; y < baseline + 20; y++) for (let x = left; x < left + 45; x++) {
        if (x > left + 12 && x < left + 32 && y > baseline - 50 && y < baseline - 15) continue; // counter
        put(x, y, [255, 255, 255], x === left ? .5 : 1);
      }
    },
    drawImage: (source: typeof c, left: number, top: number, width = source.width, height = source.height) => {
      ensure(); const data = source.getContext().getImageData(0, 0, source.width, source.height).data;
      for (let y = Math.max(0, Math.round(top)); y < Math.min(c.height, top + height); y++)
        for (let x = Math.max(0, Math.round(left)); x < Math.min(c.width, left + width); x++) {
          const sx = Math.min(source.width - 1, Math.max(0, Math.floor((x - left) * source.width / width)));
          const sy = Math.min(source.height - 1, Math.max(0, Math.floor((y - top) * source.height / height)));
          const i = 4 * (sy * source.width + sx); put(x, y, data.subarray(i, i + 3), data[i + 3]! / 255);
        }
    },
    getImageData: (left: number, top: number, width: number, height: number): { data: Uint8ClampedArray } => {
      ensure(); const data = new Uint8ClampedArray(width * height * 4);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
        data.set(pixels.subarray(4 * ((y + top) * c.width + x + left), 4 * ((y + top) * c.width + x + left) + 4), 4 * (y * width + x));
      return { data };
    },
  };
  return c;
}

/** CPU raster for the density meter: real atlas RGBA, bilinear crops, rotation and Porter-Duff blending. */
type RasterImage = { width: number; height: number; rgba?: Uint8ClampedArray; getContext?: () => { getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray } } };
function atlasCanvas() {
  let pixels = new Uint8ClampedArray(0), matrix = [1, 0, 0, 1, 0, 0];
  const c = { width: 0, height: 0, getContext: () => ctx };
  const stack: { matrix: number[]; alpha: number; composite: string; filter: string; smoothing: boolean }[] = [];
  const ensure = () => { if (pixels.length !== c.width * c.height * 4) pixels = new Uint8ClampedArray(c.width * c.height * 4); };
  const ctx = {
    globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none", imageSmoothingEnabled: true,
    save: () => stack.push({ matrix: matrix.slice(), alpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation, filter: ctx.filter, smoothing: ctx.imageSmoothingEnabled }),
    restore: () => { const s = stack.pop()!; matrix = s.matrix; ctx.globalAlpha = s.alpha; ctx.globalCompositeOperation = s.composite; ctx.filter = s.filter; ctx.imageSmoothingEnabled = s.smoothing; },
    translate: (x: number, y: number) => { matrix[4]! += matrix[0]! * x + matrix[2]! * y; matrix[5]! += matrix[1]! * x + matrix[3]! * y; },
    rotate: (angle: number) => {
      const [a, b, d, e] = matrix as [number, number, number, number], cos = Math.cos(angle), sin = Math.sin(angle);
      matrix[0] = a * cos + d * sin; matrix[1] = b * cos + e * sin;
      matrix[2] = d * cos - a * sin; matrix[3] = e * cos - b * sin;
    },
    clearRect: (x: number, y: number, w: number, h: number) => {
      ensure(); for (let row = Math.max(0, y); row < Math.min(c.height, y + h); row++)
        pixels.fill(0, 4 * (row * c.width + Math.max(0, x)), 4 * (row * c.width + Math.min(c.width, x + w)));
    },
    drawImage: (source: RasterImage, ...args: number[]) => {
      ensure();
      const data = source.rgba ?? source.getContext!().getImageData(0, 0, source.width, source.height).data;
      const [sx, sy, sw, sh, dx, dy, dw, dh] = (args.length === 8 ? args : [0, 0, source.width, source.height, ...args,
        ...(args.length === 2 ? [source.width, source.height] : [])]) as [number, number, number, number, number, number, number, number];
      if (!dw || !dh) return;
      const [a, b, d, e, tx, ty] = matrix as [number, number, number, number, number, number], determinant = a * e - b * d;
      const corners = [[dx, dy], [dx + dw, dy], [dx, dy + dh], [dx + dw, dy + dh]].map(([x, y]) => [a * x! + d * y! + tx, b * x! + e * y! + ty]);
      const left = Math.max(0, Math.floor(Math.min(...corners.map(p => p[0]!)))), right = Math.min(c.width, Math.ceil(Math.max(...corners.map(p => p[0]!))));
      const top = Math.max(0, Math.floor(Math.min(...corners.map(p => p[1]!)))), bottom = Math.min(c.height, Math.ceil(Math.max(...corners.map(p => p[1]!))));
      const brightness = Number(ctx.filter.match(/brightness\(([\d.]+)\)/)?.[1] ?? 1);
      // A full-size, opaque source-over frame is an exact byte copy. All
      // scaled, blended and transparent draws still use the raster below.
      if (a === 1 && e === 1 && b === 0 && d === 0 && tx === 0 && ty === 0 &&
          sx === 0 && sy === 0 && dx === 0 && dy === 0 &&
          sw === dw && dw === source.width && dw === c.width &&
          sh === dh && dh === source.height && dh === c.height &&
          brightness === 1 && ctx.globalAlpha === 1 && ctx.globalCompositeOperation === "source-over") {
        let i = 3;
        while (i < data.length && data[i] === 255) i += 4;
        if (i >= data.length) { pixels.set(data); return; }
      }
      const rgba = [0, 0, 0, 0];
      for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
        const px = (e * (x + .5 - tx) - d * (y + .5 - ty)) / determinant;
        const py = (-b * (x + .5 - tx) + a * (y + .5 - ty)) / determinant;
        if (px < dx || py < dy || px >= dx + dw || py >= dy + dh) continue;
        const u = sx + (px - dx) * sw / dw - .5, v = sy + (py - dy) * sh / dh - .5;
        const ix = ctx.imageSmoothingEnabled ? Math.floor(u) : Math.round(u);
        const iy = ctx.imageSmoothingEnabled ? Math.floor(v) : Math.round(v);
        const fx = ctx.imageSmoothingEnabled ? u - ix : 0, fy = ctx.imageSmoothingEnabled ? v - iy : 0;
        rgba[0] = rgba[1] = rgba[2] = rgba[3] = 0;
        for (let oy = 0; oy < 2; oy++) for (let ox = 0; ox < 2; ox++) {
          const col = Math.max(sx, Math.min(sx + sw - 1, ix + ox)), row = Math.max(sy, Math.min(sy + sh - 1, iy + oy));
          const p = 4 * (row * source.width + col), weight = (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy), alpha = data[p + 3]! / 255;
          rgba[3]! += alpha * weight;
          for (let ch = 0; ch < 3; ch++) rgba[ch]! += data[p + ch]! / 255 * alpha * weight;
        }
        const at = 4 * (y * c.width + x), old = pixels[at + 3]! / 255, alpha = rgba[3]! * ctx.globalAlpha;
        if (ctx.globalCompositeOperation === "destination-out") { pixels[at + 3] = old * (1 - alpha) * 255; continue; }
        const lighter = ctx.globalCompositeOperation === "lighter", out = lighter ? Math.min(1, old + alpha) : alpha + old * (1 - alpha);
        for (let ch = 0; ch < 3; ch++) {
          const rgb = rgba[3] ? Math.min(1, rgba[ch]! / rgba[3]! * brightness) : 0;
          pixels[at + ch] = out ? Math.min(1, rgb * alpha + pixels[at + ch]! / 255 * old * (lighter ? 1 : 1 - alpha)) / out * 255 : 0;
        }
        pixels[at + 3] = out * 255;
      }
    },
    putImageData: (image: { data: Uint8ClampedArray }, x: number, y: number) => {
      ensure(); const w = (image as { width?: number }).width ?? c.width;
      for (let row = 0; row < image.data.length / 4 / w; row++)
        pixels.set(image.data.subarray(row * w * 4, (row + 1) * w * 4), 4 * ((y + row) * c.width + x));
    },
    getImageData: (x: number, y: number, w: number, h: number) => {
      ensure(); const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) data.set(pixels.subarray(4 * ((y + row) * c.width + x), 4 * ((y + row) * c.width + x + w)), row * w * 4);
      return { data, width: w, height: h };
    },
  };
  return c;
}

function decodeImage(path: string, width: number, height: number): RasterImage {
  const bytes = execFileSync("/opt/homebrew/bin/magick", [path, "-depth", "8", "rgba:-"], { maxBuffer: 48 * 1024 * 1024 });
  expect(bytes.length).toBe(width * height * 4);
  return { width, height, rgba: new Uint8ClampedArray(bytes) };
}

// Only cache raw font renders. Each caller tints its own fresh masks.
const fontRasters = new Map<string, Buffer>();
/** The repo font supplies real contours; no invented rectangular word is used for density. */
function fontGlyphs(): Map<string, Glyph> {
  const font = "node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-700-normal.woff";
  const render = (char: string, pointSize: number) => {
    const key = char + ":" + pointSize;
    const bytes = fontRasters.get(key) ?? execFileSync("/opt/homebrew/bin/magick", ["-size", "200x200", "xc:none", "-font", font,
      "-pointsize", String(pointSize), "-fill", "white", "-draw", `text 20,140 '${char}'`, "-depth", "8", "rgba:-"]);
    fontRasters.set(key, bytes);
    let left = 200, right = 0, top = 200, bottom = 0;
    for (let y = 0; y < 200; y++) for (let x = 0; x < 200; x++) if (bytes[4 * (y * 200 + x) + 3]! >= 128) {
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { bytes, left, right, top, bottom };
  };
  const b = render("b", 100), pointSize = 100 * GEOMETRY.bodyHeight / (b.bottom - b.top + 1);
  return new Map([...new Set("bladethunrj")].map(char => {
    const { bytes, left, right, top, bottom } = render(char, pointSize);
    const width = right - left + 1, bodyHeight = bottom - top + 1, mask = materialCanvas();
    mask.width = width + 24; mask.height = bodyHeight + 24;
    const rgba = new Uint8ClampedArray(mask.width * mask.height * 4);
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++)
      rgba.set(bytes.subarray(4 * (y * 200 + x), 4 * (y * 200 + x) + 4), 4 * ((y - top + 12) * mask.width + x - left + 12));
    Object.assign(mask, { rgba, getContext: () => ({ getImageData: () => ({ data: rgba }) }) });
    return [char, { char, width, bodyHeight, baseline: 12 + 140 - top, mask,
      contour: maskContour(rgba, mask.width, mask.height), normal: mask, lit: mask, edge: mask, glow: mask, goldGlow: mask, errorFace: mask } as unknown as Glyph];
  }));
}

let realAssets: Assets | undefined;
function libraryAssets(): Assets {
  return realAssets ??= Object.assign(new Map(), { flipbooks: new Map(FLIPBOOK_NAMES.map(name => {
    const a = atlas(name);
    return [name, { image: decodeImage(assetPath(ASSET_CONFIG.flipbooks.get(name)!.image), a.cols * a.cellWidth, a.rows * a.cellHeight), atlas: a }];
  })) }) as unknown as Assets;
}

describe("646 Thunder Seal flipbooks", () => {
  // Give worker RPC a turn between CPU-bound raster checks.
  afterEach(() => setImmediate());

  it("loads exactly the four requested video atlases from their source JSON", () => {
    expect(FLIPBOOK_NAMES).toEqual(["thunder-ribbon-loop", "thunder-sparkle", "thunder-caster-seal", "thunder-ring-burst"]);
    for (const [i, name] of FLIPBOOK_NAMES.entries()) {
      const paths = ASSET_CONFIG.flipbooks.get(name)!, a = atlas(name);
      expect(existsSync(assetPath(paths.image))).toBe(true);
      expect(paths.image).toBe(`/art-src/lab/vfx/thunder/${name}.atlas.png`);
      const meta = JSON.parse(readFileSync(assetPath(paths.atlas), "utf8"));
      expect(a.frames).toBe(i < 2 ? 48 : 32); expect(a.fps).toBe(i === 3 ? 12 : 24);
      expect(a.loop).toBe(i !== 3); expect([a.cellWidth, a.cellHeight]).toEqual(meta.cell);
      expect(a.originPx).toEqual(meta.pivot.map((p: number, i: number) => p * meta.cell[i]));
      expect(a.padding).toBe(0);
    }
    expect(IMAGE_SOURCES.has("seal-thunder-alpha")).toBe(false);
    expect(IMAGE_SOURCES.has("flash-ring-alpha")).toBe(false);
  });
  it("grows a single ribbon to the exact typed span and sparkles at each key including the last", () => {
    const assets = libraryAssets(), glyphs = fontGlyphs();
    for (const take of TAKES) for (const event of take.events.filter(e => take.word.includes(e.key))) {
      const state = stateAt(event.at + 60), letters = layout(take.word, glyphs);
      const layers = letters.flatMap((g, i) => letterLightning(g, i, state, false, assets, letters));
      const ribbon = layers.filter(l => l.name === "thunder-ribbon-loop"); expect(ribbon).toHaveLength(1);
      const l = ribbon[0]!, span = atlasPlacement(atlas(), l.x, l.y, l.width, l.height);
      expect(span.x).toBeCloseTo(glyphBounds(letters[0]!).left);
      expect(span.x + span.width).toBeCloseTo(glyphBounds(letters[state.typed - 1]!).right);
      expect(l.rotation).toBe(0);
      const sparkle = layers.filter(l => l.role === "key-strike"); expect(sparkle).toHaveLength(1);
      expect(sparkle[0]!.letter).toBe(state.typed - 1); expect(sparkle[0]!.frame).toBe(1); expect(sparkle[0]!.width).toBe(26);
    }
  });
  it("646l catches white blocks and long crop edges, then preserves neutral black and feathered alpha", () => {
    const w = 80, h = 40, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) data.fill(255, 4 * (y * w + x), 4 * (y * w + x) + 4);
    expect(whiteout(data, w, { left: 0, top: 0, right: w, bottom: h }).ratio).toBeGreaterThan(.03);
    expect(longestPerimeterEdge(data, w, h)).toBeGreaterThanOrEqual(20);
    softenLightning(data, w, h);
    expect(longestPerimeterEdge(data, w, h)).toBeLessThan(20);
    const black = new Uint8ClampedArray([0, 0, 0, 255]);
    expect(softenLightning(black, 1, 1)[3]).toBe(0);
  });
  it("646l retains white blocks <=3%, feathered borders and no moving light over glyphs", () => {
    const glyphs = fontGlyphs(), assets = libraryAssets(); vi.stubGlobal("document", { createElement: atlasCanvas });
    try {
      const measurements: number[] = [], edges: number[] = [];
      for (const take of TAKES) for (const event of take.events) for (const age of [0, 60, 100, 199]) {
        const state = stateAt(event.at + age), letters = layout(state.word, glyphs), box = completionGeometry(letters);
        const plane = atlasCanvas(); plane.width = 700; plane.height = 300;
        const ctx = plane.getContext(), ox = box.left - 120, oy = box.top - 180;
        const layers = letters.flatMap((g, i) => letterLightning(g, i, state, false, assets, letters));
        ctx.save(); ctx.translate(-ox, -oy);
        for (const layer of layers) {
          expect(layer.brightness).toBeLessThanOrEqual(1);
          const a = assets.flipbooks.get(layer.name)!.atlas, d = atlasPlacement(a, 0, 0, layer.width, layer.height);
          expect(layer.y + d.y + d.height).toBeLessThanOrEqual(box.top - 5);
          paintAtlasLayer(ctx as unknown as CanvasRenderingContext2D, assets, layer);
        }
        ctx.restore(); const pixels = ctx.getImageData(0, 0, 700, 300).data;
        const white = whiteout(pixels, 700, { left: box.left - ox, right: box.right - ox, top: box.top - oy, bottom: box.bottom - oy });
        expect(white.ratio).toBeLessThanOrEqual(.03);
        let leaked = 0;
        for (let y = Math.floor(box.top - oy); y < 300; y++) for (let x = 0; x < 700; x++) if (pixels[4 * (y * 700 + x) + 3]) leaked++;
        expect(leaked).toBe(0); measurements.push(white.ratio);
      }
      for (let frame = 0; frame < 48; frame++) {
        const plane = atlasCanvas(); plane.width = 195; plane.height = 49;
        paintAtlasLayer(plane.getContext() as unknown as CanvasRenderingContext2D, assets, {
          name: "thunder-ribbon-loop", frame, x: 97.5, y: 24, width: 195, height: 49,
          alpha: SECONDARY_ALPHA, brightness: 1, rotation: 0, phase: 0, role: "core",
        });
        edges.push(longestPerimeterEdge(plane.getContext().getImageData(0, 0, 195, 49).data, 195, 49));
      }
      expect(Math.max(...edges)).toBeLessThan(20);
      console.info("646m whiteout", { samples: measurements.length, maxWhiteRatio: Math.max(...measurements), spriteEdgeRunPx: Math.max(...edges) });
    } finally { vi.unstubAllGlobals(); }
  });
  it("uses metadata fps, loop, dimensions, padding and origin rather than a hard-coded sheet", () => {
    const a = animatedAtlas();
    expect(atlasFrame(a, 0)).toBe(0);
    expect(atlasFrame(a, 1000 / 24 - .001)).toBe(0);
    expect(atlasFrame(a, 1000 / 24)).toBe(1);
    expect(atlasFrame(a, 999)).toBe(23);
    expect(atlasFrame(a, 1000)).toBe(0);
    expect(atlasFrame(a, 1000, false, 5)).toBe(5);
    const b = animatedAtlas("strike-1");
    expect(atlasFrame(b, 499)).toBe(11); expect(atlasFrame(b, 500)).toBeNull();
    expect(atlasFrame(atlas("thunder-ring-burst"), 32 * 1000 / 12)).toBeNull();
    expect(atlasFrame(a, -1)).toBeNull(); expect(atlasFrame(a, Infinity)).toBeNull();
    expect(atlasRect(a, 6)).toEqual({ x: 268, y: 268, width: 256, height: 256 });
    const changed = readAtlas({ ...a, cols: 3, rows: 8, fps: 10, padding: 2, cellWidth: 260, cellHeight: 260, originPx: [23, 77] });
    expect(atlasFrame(changed, 200)).toBe(2);
    expect(atlasRect(changed, 4)).toEqual({ x: 262, y: 262, width: 256, height: 256 });
    expect(atlasPlacement(changed, 500, 700, 128)).toEqual({ x: 488.5, y: 661.5, width: 128, height: 128 });
    for (const bad of [{ frames: 26 }, { fps: 0 }, { padding: -1 }, { originPx: [] }, { loop: "yes" }])
      expect(() => readAtlas({ ...a, ...bad })).toThrow(/metadata/);
  });
  it("freezes every flipbook at floor(frames/2) in reduced motion, while one-shots still expire", () => {
    for (const name of FLIPBOOK_NAMES) {
      const a = atlas(name);
      for (const t of [0, 20, 200, 400]) expect(atlasFrame(a, t, true, 9)).toBe(Math.floor(a.frames / 2));
      if (!a.loop) expect(atlasFrame(a, a.frames * 1000 / a.fps, true)).toBeNull();
    }
    expect(letterLayers(stateAt(2800), 0, true)).toMatchObject({ pulse: 1, arcs: 3 });
    expect(completeLayers(stateAt(3200), true)).toMatchObject({ seal: true, flash: false });
  });
  it("retains every typed letter's strike clock through faster keys and the final keystroke", () => {
    const state = stateAt(5350);
    expect(state.typedAt).toEqual([5100, 5300]);
    expect(state.typedAt.map(t => atlasFrame(atlas("thunder-sparkle"), state.time - t))).toEqual([6, 1]);
    const end = stateAt(TAKES[0]!.events.at(-1)!.at);
    expect(end.typedAt.at(-1)).toBeCloseTo(end.time); expect(end.burstAge).toBe(0);
    expect(stateAt(0).typedAt).toEqual([]);
  });
  it("keeps the typo, Backspace, gold type size and error signal of 613d", () => {
    expect(TAKES[0]!.events.map(e => e.key)).toEqual(["b", "l", "x", "Backspace", "a", "d", "e"]);
    for (const take of TAKES) for (let i = 1; i < take.events.length; i++)
      expect(take.events[i]!.at - take.events[i - 1]!.at).toBeCloseTo(12_000 / take.wpm);
    expect(stateAt(TAKES[0]!.events[2]!.at + 1)).toMatchObject({ typed: 2, error: true });
    expect(stateAt(TAKES[0]!.events[3]!.at + 1)).toMatchObject({ typed: 2, error: false });
    for (let t = 0; t < CYCLE_MS; t += 17) expect(stateAt(t + CYCLE_MS)).toEqual(stateAt(t));
    const at = TAKES[0]!.events[2]!.at;
    for (let age = 0; age <= SHAKE_MS; age += 5) {
      const offset = 3 * Math.sin(4 * Math.PI * age / SHAKE_MS) * (1 - age / SHAKE_MS) ** 2;
      expect(letterLayers(stateAt(at + age), 2, false).offsetX).toBeCloseTo(offset);
      expect(letterLayers(stateAt(at + age), 2, true).offsetX).toBe(0);
    }
    expect(letterLayers(stateAt(at + 130), 2, false).offsetX).toBe(0);
    expect(letterLayers(stateAt(at + 50), 0, false).arcAlpha).toBe(SECONDARY_ALPHA);
    expect(letterLayers(stateAt(at + 200), 2, false).errorFlash).toBe(0);
    expect(GEOMETRY.bodyHeight).toBe(78); expect(IDLE_SHIMMER_MS).toBe(2500);
    expect(completeLayers(stateAt(3100), false).flash).toBe(true);
    expect(completeLayers(stateAt(TAKES[0]!.events.at(-1)!.at + WORD_FLASH_MS), false).flash).toBe(false);
  });
  it("has no line/vector lightning, strip warping, procedural halo or old PNG lightning draws", () => {
    const renderer = readFileSync("src/lab/word-style/renderer.ts", "utf8");
    for (const forbidden of ["branchGeometry", "arcCanvas", "glowCanvas", "arc-jade-", "lineTo(", "bezierCurveTo(", "quadraticCurveTo(", "stroke("])
      expect(renderer).not.toContain(forbidden);
    expect(renderer).toContain('maskArcsFromGlyphs(effects, placed)');
    expect(renderer).toContain('globalCompositeOperation = "lighter"');
    expect(ARC_BRIGHTNESS).toBeLessThanOrEqual(1);
    expect(ARC_HALO_BRIGHTNESS).toBeLessThanOrEqual(.9);
    expect(renderer).not.toContain("fillRect(0, 0, FRAME.width");
  });
  it("keeps the lab out of production build inputs", () => {
    const config = readFileSync("vite.config.ts", "utf8");
    const inputs = config.slice(config.indexOf("input:"), config.indexOf("// three.js in its own chunk"));
    expect(inputs).not.toContain("word-style-lab");
    expect(existsSync("dist/word-style-lab.html")).toBe(false);
    expect(readFileSync("word-style-lab.html", "utf8")).toContain('/src/lab/word-style-main.ts');
    expect(percentile([], .95)).toBeNull(); expect(percentile([10, 1, 4, 2, 8], .5)).toBe(4);
  });
  it("keeps subordinate loops dim and releases exactly one synchronized completion accent", () => {
    type Call = { name: string; alpha: number; composite: string; filter: string; box: number[] };
    const calls: Call[] = [], stack: { alpha: number; composite: string; filter: string }[] = [];
    const ctx = {
      font: "", fillStyle: "", globalAlpha: 1, globalCompositeOperation: "source-over", filter: "none",
      measureText: () => ({ width: 45, actualBoundingBoxAscent: 70, actualBoundingBoxDescent: 20 }),
      createLinearGradient: () => ({ addColorStop: vi.fn() }),
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);
        for (let y = 12; y < height - 12; y++) for (let x = 12; x < width - 12; x++) data[4 * (y * width + x) + 3] = 255;
        return { data };
      },
      putImageData: vi.fn(), fillText: vi.fn(), fillRect: vi.fn(),
      clearRect: (...box: number[]) => calls.push({ name: "clear", alpha: 1, composite: "", filter: "", box }),
      drawImage: (image: { name?: string }, ...box: number[]) => calls.push({ name: image.name ?? "glyph", alpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation, filter: ctx.filter, box }),
      save: () => stack.push({ alpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation, filter: ctx.filter }),
      restore: () => { const s = stack.pop()!; ctx.globalAlpha = s.alpha; ctx.globalCompositeOperation = s.composite; ctx.filter = s.filter; },
      beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), translate: vi.fn(), rotate: vi.fn(),
    };
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
    try {
      const assets = Object.assign(new Map([...IMAGE_SOURCES.keys()].map(name => [name, { name }])),
        { flipbooks: new Map(FLIPBOOK_NAMES.map(name => [name, { image: { name }, atlas: atlas(name) }])) }) as unknown as Assets;
      const glyphs = createGlyphs(assets), target = ctx as unknown as CanvasRenderingContext2D;
      for (const glyph of glyphs.values()) { Object.assign(glyph.lit, { name: "face" }); Object.assign(glyph.normal, { name: "face" }); }
      ctx.globalCompositeOperation = "source-over"; ctx.filter = "none";
      const typing = drawWord(target, stateAt(5350), false, assets, glyphs);
      expect(typing.flipbooks.filter(f => f.name === "thunder-ribbon-loop")).toHaveLength(1);
      expect(typing.flipbooks.filter(f => f.role === "key-strike").map(f => f.frame)).toEqual([1]);
      expect(typing.flipbooks.every(f => f.alpha <= SECONDARY_ALPHA)).toBe(true);
      expect(typing.accents).toHaveLength(0); expect(typing.motes).toHaveLength(0);
      for (const [index, take] of TAKES.entries()) {
        const at = take.events.at(-1)!.at;
        for (const age of [0, 16, 60, 80, 199, 200, 280, 500, 950, 1000, 1199, 1200]) {
          calls.length = 0;
          const result = drawWord(target, stateAt(at + age), false, assets, glyphs), f = result.finish;
          expect(result.flipbooks.filter(b => b.role === "key-strike")).toHaveLength(age < KEY_GLINT_MS ? 1 : 0);
          expect(result.glints).toHaveLength(age < COMPLETE_GLINT_MS ? index + 4 : 0);
          for (const g of result.glints) {
            expect(g.alpha).toBeCloseTo(.9 * completionFade(age, COMPLETE_GLINT_MS));
            expect(g.y + g.size / 2).toBeLessThan(f.top - GEOMETRY.glyphGap);
          }
          expect(result.accents).toHaveLength(1);
          const accent = result.accents[0]!;
          expect(accent.kind).toBe("ring"); expect(accent.duration).toBe(32 * 1000 / 12);
          expect(accent.alpha).toBeCloseTo(.75 * completionFade(age, accent.duration));
          const ringLayer = result.flipbooks.find(f => f.role === "burst")!;
          expect(ringLayer.frame).toBe(Math.floor(age * 12 / 1000));
          for (const mote of result.motes) expect(mote.alpha).toBeLessThanOrEqual(.12);
          if (age >= 160) expect(result.flipbooks.filter(b => b.role === "core")).toHaveLength(0);
          const firstFace = calls.findIndex(c => c.name === "face" && c.composite === "source-over" && c.filter === "none");
          expect(firstFace).toBeGreaterThan(0);
          for (const name of ["thunder-caster-seal", "thunder-ring-burst", "motes-gold", "glint-star-alpha"]) {
            const pos = calls.findIndex(c => c.name === name); if (pos >= 0) expect(pos).toBeLessThan(firstFace);
          }
          if (age < COMPLETE_MS) {
            expect(result.flipbooks.find(f => f.role === "seal")!.alpha).toBeCloseTo(.22 * result.sealAlpha);
            expect(f.sealX).toBe((f.left + f.right) / 2); expect(f.sealY).toBe((f.top + f.bottom) / 2);
          } else expect(result.flipbooks.some(f => f.role === "seal")).toBe(false);
        }
        const reduced = drawWord(target, stateAt(at + 30), true, assets, glyphs);
        expect(reduced.accents).toHaveLength(0); expect(reduced.motes).toHaveLength(0);
        for (const f of reduced.flipbooks) expect(f.frame).toBe(Math.floor(atlas(f.name).frames / 2));
      }
      calls.length = 0;
      drawWord(target, stateAt(5500), false, assets, glyphs);
      const caret = calls.find(c => c.name === "caret-thunder-alpha")!;
      expect(caret.box[2]! * 464 / 512).toBeCloseTo(layout("thunder", glyphs)[2]!.width);
      expect(caret.box[3]! * 73 / 128).toBeCloseTo(3);
    } finally { vi.unstubAllGlobals(); }
  });
  it("uses bright red face lightness and hue and a separate 300 ms underline, ending before Backspace", () => {
    expect(ERROR_FACE).toBe("#ff2a3a");
    const h = hue([1, 3, 5].map(at => parseInt(ERROR_FACE.slice(at, at + 2), 16)));
    expect(h >= 350 || h <= 15).toBe(true);
    const red = [1, 3, 5].map(at => parseInt(ERROR_FACE.slice(at, at + 2), 16));
    expect(lightness(relativeLuminance(red))).toBeGreaterThanOrEqual(55);
    expect((Math.max(...red) - Math.min(...red)) / Math.max(...red)).toBeGreaterThan(.8);
    const at = TAKES[0]!.events[2]!.at;
    expect(ERROR_MS).toBe(200); expect(UNDERLINE_MS).toBe(300);
    expect(letterLayers(stateAt(at + 250), 2, false)).toMatchObject({ errorFlash: 0, offsetX: 0 });
    expect(letterLayers(stateAt(at + 250), 2, false).underlineAlpha).toBeGreaterThan(0);
    expect(letterLayers(stateAt(at + 300), 2, false).underlineAlpha).toBe(0);
    expect(letterLayers(stateAt(TAKES[0]!.events[3]!.at), 2, false).underlineAlpha).toBe(0);
  });
  it("clears the entire glyph box, counters and a 3 px margin with fractional shake and capture origins", () => {
    const width = 80, height = 60;
    const plane = atlasCanvas(); plane.width = width; plane.height = height;
    const solid = { width, height, rgba: new Uint8ClampedArray(width * height * 4).fill(255) };
    const target = plane.getContext(); target.drawImage(solid, 0, 0);
    const contour = [{ x: 12.5, y: 12.5, dy: -1 }, { x: 20.5, y: 20.5, dy: 1 }];
    const glyph = { contour, x: 27.3, y: 11.7 } as unknown as PlacedGlyph;
    maskArcsFromGlyphs(target as unknown as CanvasRenderingContext2D, [glyph], 5, 4);
    const data = target.getImageData(0, 0, width, height).data;
    // Independent expected box: visible x=22.3..31.3, y=19.7..28.7, expanded and rounded out.
    for (let y = 16; y < 32; y++) for (let x = 19; x < 35; x++) expect(data[4 * (y * width + x) + 3]).toBe(0);
    expect(data[4 * (15 * width + 22) + 3]).toBe(255);
    expect(data[4 * (20 * width + 35) + 3]).toBe(255);
  });
  it("measures D65 lightness", () => {
    expect(lightness(relativeLuminance([255, 255, 255]))).toBeCloseTo(100);
    expect(lightness(relativeLuminance([128, 128, 128]))).toBeCloseTo(53.585, 2);
  });
  it("keeps actual atlas light outside every glyph box without erasing the surrounding lightning", () => {
    const glyphs = fontGlyphs();
    const assets = libraryAssets();
    vi.stubGlobal("document", { createElement: atlasCanvas });
    try {
      const measured = measureLightningExclusion(assets, glyphs);
      expect(measured.samples).toHaveLength(9); expect(measured.leakedPixels).toBe(0);
      for (const sample of measured.samples) {
        expect(sample.visiblePixels).toBeGreaterThan(0); expect(sample.maxAlpha).toBeLessThanOrEqual(.28);
        expect(sample.centerErrorPx).toBeLessThanOrEqual(10);
        expect(sample.glyphClearancePx).toBeGreaterThanOrEqual(5);
      }
      console.info("646d glyph exclusion", measured);
    } finally { vi.unstubAllGlobals(); }
  });
  it("paints white-gold typed faces and brighter gray-ivory untyped faces through the existing opaque-mask material meter", () => {
    vi.stubGlobal("document", { createElement: materialCanvas });
    try {
      const texture = materialCanvas(); texture.width = 2; texture.height = 2;
      texture.getContext().fillStyle = "#405060"; texture.getContext().fillRect(0, 0, 2, 2);
      const assets = new Map([["letter-gold-material", texture]]) as unknown as Assets;
      const glyphs = createGlyphs(assets);
      const j = glyphs.get("j")!;
      expect(Math.min(...j.contour.map(p => p.x))).toBeLessThan(GEOMETRY.padding);
      expect(glyphBounds({ ...j, x: 100, y: 100 }).left).toBe(96);
      const result = measureStyle(texture as unknown as HTMLImageElement, glyphs);
      expect(result.pixels).toBeGreaterThan(0);
      expect(result.deltaLightness).toBeGreaterThanOrEqual(10);
      expect(result.normalBackgroundDelta).toBeGreaterThanOrEqual(25);
      expect(result.litBackgroundDelta).toBeGreaterThanOrEqual(40);
      console.info("646d material", { progressDeltaL: result.deltaLightness, faceBackgroundDeltaL: result.litBackgroundDelta });
      expect(result.typedContrastAtLeastIdle).toBe(true);
      for (const [, color] of GOLD_STOPS.normal) {
        const rgb = [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16));
        expect(Math.max(...rgb) - Math.min(...rgb)).toBeLessThanOrEqual(14);
      }
      for (const g of glyphs.values()) {
        const mask = g.mask.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
        const normal = g.normal.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
        const lit = g.lit.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
        const edge = g.edge.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data;
        let outlinePixels = 0;
        const violations: { offset: number; value: number; role: string }[] = [];
        for (let i = 0; i < mask.length; i += 4) {
          if (mask[i + 3]! >= 250) {
            const a = lightness(relativeLuminance([...normal.subarray(i, i + 3)]));
            const b = lightness(relativeLuminance([...lit.subarray(i, i + 3)]));
            if (!(b - a >= 10)) violations.push({ offset: i, value: b - a, role: "contrast" });
          }
          if (!mask[i + 3] && edge[i + 3]! > 0) {
            outlinePixels++;
            const value = lightness(relativeLuminance([...edge.subarray(i, i + 3)]));
            if (!(value < 20)) violations.push({ offset: i, value, role: "outline" });
          }
        }
        expect(violations, g.char).toEqual([]);
        expect(outlinePixels).toBeGreaterThan(0);
      }
    } finally { vi.unstubAllGlobals(); }
  });
  it("keeps untyped faces >=25 L* above the real play-frame background for all three words", () => {
    vi.stubGlobal("document", { createElement: materialCanvas });
    try {
      const texture = materialCanvas(); texture.width = 2; texture.height = 2;
      texture.getContext().fillStyle = "#405060"; texture.getContext().fillRect(0, 0, 2, 2);
      const glyphs = createGlyphs(new Map([["letter-gold-material", texture]]) as unknown as Assets);
      const source = decodeImage("art-src/ui/mockups/hud-frameless-v1/play-frame.png", 1920, 1080);
      const background = { ...source, getContext: () => ({ getImageData: () => ({ data: source.rgba! }) }) };
      const samples = TAKES.map(({ word }) => {
        const measured = measureStyle(background as unknown as HTMLImageElement, glyphs, word);
        expect(measured.normalBackgroundMinDelta).toBeGreaterThanOrEqual(25);
        return { word, deltaL: measured.normalBackgroundDelta, minDeltaL: measured.normalBackgroundMinDelta };
      });
      console.info("646m real background", samples);
    } finally { vi.unstubAllGlobals(); }
  });
  it("protects the complete word box with an outward-rounded 8 px burst hole", () => {
    const pixels = new Uint8Array(80 * 60).fill(255);
    const ctx = { clearRect: (x: number, y: number, width: number, height: number) => {
      for (let row = y; row < y + height; row++) for (let col = x; col < x + width; col++) pixels[row * 80 + col] = 0;
    } };
    maskBurstFromWord(ctx as unknown as CanvasRenderingContext2D, { x: 12.3, y: 10.7, width: 40.2, height: 30.1 });
    for (let y = 10; y < 41; y++) for (let x = 12; x < 53; x++) expect(pixels[y * 80 + x]).toBe(0);
    expect(pixels[9 * 80 + 12]).toBe(255); expect(pixels[10 * 80 + 53]).toBe(255);
  });
  it("measures all seal frames within 2 px of the whole word center in both axes", () => {
    const glyphs = fontGlyphs(), assets = libraryAssets(), errors: number[] = [];
    vi.stubGlobal("document", { createElement: atlasCanvas });
    try {
      for (const { word } of TAKES) {
        const letters = layout(word, glyphs), finish = completionGeometry(letters);
        const boxes = letters.map(g => {
          const b = alphaBounds(g.mask.getContext("2d")!.getImageData(0, 0, g.mask.width, g.mask.height).data, g.mask.width, 128)!;
          return { left: g.x - GEOMETRY.padding + b.left, right: g.x - GEOMETRY.padding + b.right, top: g.y + b.top, bottom: g.y + b.bottom };
        });
        const centerX = (Math.min(...boxes.map(b => b.left)) + Math.max(...boxes.map(b => b.right))) / 2;
        const centerY = (Math.min(...boxes.map(b => b.top)) + Math.max(...boxes.map(b => b.bottom))) / 2;
        for (let frame = 0; frame < 32; frame++) for (const scale of [.85, 1]) {
          const plane = atlasCanvas(); plane.width = 700; plane.height = 350;
          const box = sealPlacement(finish, scale), ctx = plane.getContext(); ctx.translate(350 - centerX, 175 - centerY);
          paintAtlasLayer(ctx as unknown as CanvasRenderingContext2D, assets, { name: "thunder-caster-seal", frame,
            x: finish.sealX, y: finish.sealY, width: box.width, height: box.height,
            alpha: 1, brightness: .9, rotation: 0, phase: 0, role: "seal" });
          const painted = alphaBounds(ctx.getImageData(0, 0, 700, 350).data, 700, 26)!;
          const error = Math.hypot(painted.centerX - 350, painted.centerY - 175);
          expect(error).toBeLessThanOrEqual(2); errors.push(error);
        }
      }
      console.info("646m seal raster", { samples: errors.length, maxCenterErrorPx: Math.max(...errors) });
    } finally { vi.unstubAllGlobals(); }
  });
  it("keeps the composited word <=3% white and the animated seal behind opaque font faces", async () => {
    const assets = libraryAssets(), glyphs = fontGlyphs();
    const tinted = (mask: HTMLCanvasElement, rgb: readonly number[]) => {
      const data = mask.getContext("2d")!.getImageData(0, 0, mask.width, mask.height).data;
      for (let i = 0; i < data.length; i += 4) data.set(rgb, i);
      return { width: mask.width, height: mask.height, rgba: data } as unknown as HTMLCanvasElement;
    };
    for (const g of glyphs.values()) {
      g.lit = tinted(g.mask, [255, 237, 188]); g.normal = tinted(g.mask, [208, 209, 197]);
      g.edge = tinted(g.mask, [48, 32, 24]); g.goldGlow = tinted(g.mask, [229, 189, 103]);
    }
    for (const name of ["glint-star-alpha", "motes-gold"]) {
      const path = assetPath(IMAGE_SOURCES.get(name)!);
      const [w, h] = execFileSync("/opt/homebrew/bin/magick", ["identify", "-format", "%w %h", path]).toString().split(" ").map(Number);
      assets.set(name, decodeImage(path, w!, h!) as unknown as HTMLCanvasElement);
    }
    const background = decodeImage("art-src/ui/mockups/hud-frameless-v1/play-frame.png", 1920, 1080);
    const seal = assets.flipbooks.get("thunder-caster-seal")!, a = seal.atlas;
    const without = Object.assign(new Map(assets), { flipbooks: new Map(assets.flipbooks) });
    without.flipbooks.set("thunder-caster-seal", { atlas: a, image: { width: a.cols * a.cellWidth, height: a.rows * a.cellHeight,
      rgba: new Uint8ClampedArray(a.cols * a.cellWidth * a.rows * a.cellHeight * 4) } as unknown as HTMLCanvasElement });
    vi.stubGlobal("document", { createElement: atlasCanvas });
    try {
      const ratios: number[] = [];
      for (const take of TAKES) for (const age of [0, 180, 350, 1000]) {
        const plane = atlasCanvas(); plane.width = FRAME.width; plane.height = FRAME.height;
        const ctx = plane.getContext() as unknown as CanvasRenderingContext2D, state = stateAt(take.events.at(-1)!.at + age);
        const result = drawWord(ctx, state, false, assets, glyphs, background as unknown as CanvasImageSource);
        const pixels = ctx.getImageData(0, 0, FRAME.width, FRAME.height).data;
        const white = whiteout(pixels, FRAME.width, result.finish); expect(white.ratio).toBeLessThanOrEqual(.03); ratios.push(white.ratio);
        if (age === 350) {
          drawWord(ctx, state, false, without, glyphs, background as unknown as CanvasImageSource);
          const noSeal = ctx.getImageData(0, 0, FRAME.width, FRAME.height).data;
          const faces = measureFaceChanges(pixels, noSeal, layout(take.word, glyphs), FRAME.width);
          expect(faces.facePixels).toBeGreaterThan(0); expect(faces.changedFacePixels).toBe(0);
          expect(pixels.some((v, i) => v !== noSeal[i])).toBe(true);
        }
        await setImmediate();
      }
      console.info("646m full composite", { samples: ratios.length, maxWhiteRatio: Math.max(...ratios), changedFacePixels: 0 });
    } finally { vi.unstubAllGlobals(); }
  });
  it("smoothly scales the seal .85 to 1 and fades out over 250 ms without overshoot or an alpha step", () => {
    const seal = (age: number) => completeLayers({ completeAge: age } as ReturnType<typeof stateAt>, false);
    expect(SEAL_IN_MS).toBe(180); expect(SEAL_OUT_MS).toBe(250);
    expect(seal(0)).toMatchObject({ sealAlpha: 0, sealScale: .85 });
    expect(seal(180)).toMatchObject({ sealAlpha: 1, sealScale: 1 });
    expect(seal(COMPLETE_MS)).toMatchObject({ sealAlpha: 0, sealScale: 1 });
    let maxStep = 0;
    for (let age = -1000 / 60; age <= COMPLETE_MS + 1000 / 60; age += .25) {
      const a = seal(age), b = seal(age + 1000 / 60);
      expect(a.sealScale).toBeGreaterThanOrEqual(.85); expect(a.sealScale).toBeLessThanOrEqual(1);
      maxStep = Math.max(maxStep, Math.abs(a.sealAlpha - b.sealAlpha));
    }
    expect(maxStep).toBeLessThan(.14);
    for (const boundary of [0, SEAL_IN_MS, COMPLETE_MS - SEAL_OUT_MS, COMPLETE_MS]) {
      expect(Math.abs(seal(boundary + .001).sealAlpha - seal(boundary - .001).sealAlpha)).toBeLessThan(.0001);
      expect(Math.abs(seal(boundary + .001).sealScale - seal(boundary - .001).sealScale)).toBeLessThan(.0001);
    }
    console.info("646d seal alpha step", maxStep);
  });
  it("keeps completion envelopes monotonic with one peak at the final keystroke", () => {
    expect(FLASH_RING_MS).toBe(80);
    for (const duration of [FLASH_RING_MS, WORD_FLASH_MS, COMPLETE_GLINT_MS, 300, 500]) {
      expect(completionFade(-1, duration)).toBe(0); expect(completionFade(Infinity, duration)).toBe(0);
      expect(completionFade(0, duration)).toBe(1);
      for (let age = 0; age <= duration; age++) expect(completionFade(age + 1, duration)).toBeLessThanOrEqual(completionFade(age, duration));
      expect(completionFade(duration, duration)).toBe(0);
    }
    expect([...ASSET_CONFIG.flipbooks.keys()]).toEqual(FLIPBOOK_NAMES);
    for (const paths of ASSET_CONFIG.flipbooks.values()) {
      expect(paths.image).toMatch(/\.png$/); expect(paths.atlas).toMatch(/\.json$/);
    }
  });
  it("chooses deterministic mixed loop variants and phases, with no dependence on the clock", () => {
    const choices = Array.from({ length: 40 }, (_, i) => loopVariant(i));
    expect(new Set(choices)).toEqual(new Set([1, 2, 3]));
    expect(Array.from({ length: 40 }, (_, i) => loopVariant(i))).toEqual(choices);
    expect(choices.slice(0, 9)).not.toEqual(Array.from({ length: 9 }, (_, i) => i % 3 + 1));
    expect(new Set(choices.slice(0, 7).map((v, i) => atlasFrame(animatedAtlas(`arc-loop-${v}`), 250, false, i * 5))).size).toBe(7);
    expect(atlasFrame(atlas(), 250, false, 17)).toBe(23);
  });
  it("fades subordinate loops, key glints and caret linearly for 60 ms in and 120 ms out", () => {
    const durations = { loop: 3700, keyGlint: KEY_GLINT_MS, caret: 200 };
    for (const duration of Object.values(durations)) {
      for (const age of [0, 15, 30, 45, 60]) expect(layerFade(age, duration)).toBeCloseTo(age / 60);
      for (const remaining of [0, 30, 60, 90, 120]) expect(layerFade(duration - remaining, duration)).toBeCloseTo(remaining / 120);
      expect(layerFade(-1, duration)).toBe(0); expect(layerFade(Infinity, duration)).toBe(0);
    }
    for (const take of TAKES) {
      const state = stateAt(take.events.at(-1)!.at + 100), end = takeEnd(state);
      for (let i = 0; i < take.word.length; i++) {
        const at = state.typedAt[i]!;
        expect(letterLayers(stateAt(at + 30), i, false).arcAlpha).toBeCloseTo(i === take.word.length - 1 ? .11375 : .14);
        expect(letterLayers(stateAt(end - 60), i, false).arcAlpha).toBe(0);
        const caret = caretWindow(state, i);
        expect(letterLayers(stateAt(caret.start + 30), i, false).caretFade).toBeCloseTo(.5);
        expect(letterLayers(stateAt(caret.end - 60), i, false).caretFade).toBeCloseTo(.5);
      }
    }
    expect(KEY_GLINT_MS).toBe(200); expect(COMPLETE_GLINT_MS).toBe(280);
    for (const age of [0, 100, 200, 300, 400, 500, 600]) {
      const layer = letterLayers({ ...stateAt(0), time: age + 100 }, 0, false);
      if (layer.caretFade === 1) expect(layer.caretAlpha).toBeGreaterThanOrEqual(.8);
      expect(layer.caretAlpha).toBeLessThanOrEqual(1);
    }
  });
});

describe("capture clock", () => {
  it("waits for a renderer and calls it once per each of 720 distinct 60 Hz frames", () => {
    const window = {} as { requestAnimationFrame(cb: (now: number) => void): number; __captureClock: { step(): { now: number; callbacks: number } }; __wsRealNow(): number };
    const performance = { now: () => 42 };
    expect(clockSource).toBe(`(${installClock.toString()})();`);
    runInNewContext(clockSource, { window, performance });
    expect(window.__captureClock.step()).toEqual({ now: 0, callbacks: 0 });
    let renders = 0;
    const render = () => { renders++; window.requestAnimationFrame(render); };
    window.requestAnimationFrame(render);
    const frames = Array.from({ length: 720 }, () => window.__captureClock.step());
    expect(renders).toBe(720); expect(frames.every(f => f.callbacks === 1)).toBe(true);
    expect(new Set(frames.map(f => f.now)).size).toBe(720);
    expect(frames.at(-1)!.now).toBeCloseTo(12_000);
    expect(window.__wsRealNow()).toBe(42);
  });
  it("detects missing or replaced lab documents and restarts exactly once from frame zero", async () => {
    const window: { __wsLab?: { ready: boolean }; __wsCaptureTake?: string } = {};
    const evaluate = async (expression: string) => runInNewContext(expression, { window });
    await expect(requireLabReady(evaluate, "613c-0", 600)).rejects.toThrow(/lost __wsLab at frame 600/);
    window.__wsLab = { ready: true };
    await expect(requireLabReady(evaluate, "613c-0", 600)).rejects.toBeInstanceOf(LabReloadError);
    window.__wsCaptureTake = "613c-0";
    await expect(requireLabReady(evaluate, "613c-0", 0)).resolves.toBeUndefined();
    const frames: number[] = [], starts: number[] = [];
    const result = await captureReloadableTake(async (attempt: number) => {
      starts.push(frames.length);
      for (let frame = 0; frame < 720; frame++) {
        if (!attempt && frame === 600) throw new LabReloadError("lost __wsLab at frame 600");
        frames.push(frame);
      }
      return { count: frames.length };
    }, async () => { frames.length = 0; });
    expect(starts).toEqual([0, 0]); expect(result).toEqual({ metrics: { count: 720 }, reloaded: true });
    expect(frames).toEqual(Array.from({ length: 720 }, (_, frame) => frame));
    const alwaysReload = vi.fn(async () => { throw new LabReloadError("lost __wsLab"); });
    const reset = vi.fn();
    await expect(captureReloadableTake(alwaysReload, reset)).rejects.toThrow(/second reload.*one retry/);
    expect(alwaysReload).toHaveBeenCalledTimes(2); expect(reset).toHaveBeenCalledTimes(1);
    const otherError = vi.fn(async () => { throw new Error("broken image"); });
    await expect(captureReloadableTake(otherError, reset)).rejects.toThrow("broken image");
    expect(otherError).toHaveBeenCalledTimes(1);
  });
  it("measures L* from captured RGB in the same glyph mask", () => {
    expect(meanLightness([255, 255, 255, 0, 0, 0], [0]).meanL).toBeCloseTo(100);
    expect(meanLightness([255, 255, 255, 0, 0, 0], [1]).meanL).toBeCloseTo(0);
    expect(meanLightness([128, 128, 128], [0]).meanL).toBeCloseTo(53.585, 2);
  });
});

describe("646 upper-edge anchors", () => {
  const fixture = (char: string, shift = 0) => {
    const width = 72, height = 110, pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 12; y < 98; y++) for (let x = 14; x < 58; x++) {
      const inside = char === "b" ? x < 24 || ((y < 30 || y > 76 || (y > 48 && y < 60)) && x < 51) || x > 46
        : char === "a" ? Math.abs(x - 36) < (y - 5) / 4 || (y > 70 && y < 80)
        : (x > 30 && x < 40) || y > 88;
      if (inside) pixels[4 * (y * width + x) + 3] = 255;
    }
    const glyph = { char, mask: { width, height }, contour: maskContour(pixels, width, height),
      width: width - 24, bodyHeight: 86, baseline: 98, x: 800 + shift, y: 723 } as unknown as PlacedGlyph;
    return { glyph, pixels, width, height };
  };
  it("returns ten deterministic roots on the real mask edge, within 2 px, never in counters", () => {
    for (const char of ["b", "a", "j"]) {
      const { glyph, pixels, width, height } = fixture(char);
      for (let index = 0; index < 7; index++) {
        const roots = branchRoots(glyph, index);
        expect(roots).toHaveLength(10); expect(branchRoots(glyph, index)).toEqual(roots);
        for (const root of roots) {
          const x = Math.floor(root.x), y = Math.floor(root.y);
          expect(pixels[4 * (y * width + x) + 3]).toBe(255);
          const outwardY = y + root.dy;
          expect(pixels[4 * (outwardY * width + x) + 3]).toBe(0);
          const edges: number[] = [];
          for (let ey = 1; ey < height - 1; ey++) for (let ex = 1; ex < width - 1; ex++) {
            if (!pixels[4 * (ey * width + ex) + 3]) continue;
            if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !pixels[4 * ((ey + dy!) * width + ex + dx!) + 3]))
              edges.push(Math.hypot(root.x - ex - .5, root.y - ey - .5));
          }
          expect(Math.min(...edges)).toBeLessThanOrEqual(2);
        }
      }
    }
    expect(branchRoots({ contour: [] }, 0)).toEqual([]);
  });
  it("uses upper-edge anchors and centers the animated seal behind the word", () => {
    const letters = [fixture("b").glyph, fixture("a", 56).glyph, fixture("j", 112).glyph];
    for (const [index, glyph] of letters.entries()) {
      const root = lightningAnchor(glyph, index)!;
      expect(root.root.y).toBe(Math.min(...branchRoots(glyph, index).map(p => p.y)));
      expect(root.root.dy).toBe(-1);
      const a = atlas(), width = 1.4 * glyph.bodyHeight, d = atlasPlacement(a, root.x, root.y, width);
      expect(d.x + a.originPx[0] * d.width / a.frameWidth).toBeCloseTo(root.x);
      expect(d.y + a.originPx[1] * d.height / a.frameHeight).toBeCloseTo(root.y);
    }
    const f = completionGeometry(letters);
    expect(f.sealX).toBe((f.left + f.right) / 2);
    expect(f.sealY).toBe((f.top + f.bottom) / 2);
    expect(f.burstX).toBe((f.left + f.right) / 2);
    expect(f.burstY).toBe((f.top + f.bottom) / 2);
    expect(f.left - f.burstHole.x).toBeGreaterThanOrEqual(8);
    expect(f.top - f.burstHole.y).toBeGreaterThanOrEqual(8);
    expect(f.burstHole.x + f.burstHole.width - f.right).toBeGreaterThanOrEqual(8);
    expect(f.burstHole.y + f.burstHole.height - f.bottom).toBeGreaterThanOrEqual(8);
  });
});
