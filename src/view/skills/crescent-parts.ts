// Source: games/.wt-ic-lab-all/src/view/skills/element-clips.ts (23/11/2026; only the approved barrage dependencies).
import * as THREE from "three";
import type { FlipbookMeta, FlipbookPool } from "./flipbook";
import type { ElementRamp } from "./element-kit";
import type { TrailMatter } from "./crescent-trail";

type CrescentMeta = FlipbookMeta & { readonly holdEnd?: number };
const SYM_RATE = 3;
const SYM_WINDOW = 8;
/** Game pools have no sweep card; a held crescent keeps its whole-image alpha. */
export function heldCrescent(_pool: FlipbookPool, alpha: number, out = { alpha: 0, turn: 0 }): { alpha: number; turn: number } {
  out.alpha = alpha;
  out.turn = 0;
  return out;
}

export function layFlat(pool: FlipbookPool): void {
  const material = pool.mesh.material;
  material.customProgramCacheKey = () => "element-ground-card";
  material.onBeforeCompile = (shader) => {
    const start = shader.vertexShader.indexOf("  vec4 view = modelViewMatrix * vec4(iPos, 1.0);");
    if (start < 0) throw new Error("[element-clips] ground-card vertex anchor missing");
    shader.vertexShader = shader.vertexShader.slice(0, start) + `
  vec2 axis = length(iDir.xz) > 1e-5 ? normalize(iDir.xz) : vec2(1.0, 0.0);
  float c = cos(iData.y), s = sin(iData.y);
  axis = vec2(axis.x * c - axis.y * s, axis.x * s + axis.y * c);
  float spanX = iLift.y > 0.0 ? iLift.y : iData.x * uAspect;
  vec2 corner = axis * (uv.x - uPivot.x) * spanX + vec2(-axis.y, axis.x) * (uv.y - uPivot.y) * iData.x;
  vWorld = (modelMatrix * vec4(iPos + vec3(corner.x, 0.0, corner.y), 1.0)).xyz;
  vec4 view = viewMatrix * vec4(vWorld, 1.0);
  gl_Position = projectionMatrix * view;
  if (iLift.x != 0.0) {
    vec4 moved = projectionMatrix * vec4(view.xy, view.z + iLift.x, 1.0);
    gl_Position.z = moved.z / moved.w * gl_Position.w;
  }
}`;
  };
}

export function crescentMatter(meta: CrescentMeta, texture: THREE.Texture, r: ElementRamp): TrailMatter {
  const video = meta.frames > 1 && meta.id.endsWith("-crescent-sym");
  const window = video ? SYM_WINDOW + 1 : Math.max(2, Math.min(meta.frames, (meta.holdEnd ?? meta.frames - 1) + 1));
  return { map: texture, cols: meta.cols, rows: meta.rows, frames: meta.frames, fps: meta.fps * (video ? SYM_RATE : 1), window, band: arcBand(texture, meta),
    colours: "clip", core: r.core, edge: r.edge, body: r.body, blend: "add" };
}

/** The band of a crescent whose arc cannot be measured (tests): the lower middle of its cell. */
const LOWER_MIDDLE = [0.35, 0.65, 0.18, 0.42] as const;

/**
 * Where a crescent's arc crosses its cell's middle, on its first frame (uv from the cell's bottom left: x0, x1 along,
 * y0, y1 across): the run of rows of the middle fifth's columns brighter than 0.3 of the brightest, padded by a
 * quarter. A bowl's is near its bottom, Earth's dome near its top.
 */
/** True for an image the 2D canvas can draw (not a KTX2 CompressedTexture's mip record). */
function isDrawable(img: unknown): img is CanvasImageSource {
  return (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) || (typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement)
    || (typeof HTMLCanvasElement !== "undefined" && img instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== "undefined" && img instanceof OffscreenCanvas);
}

function arcBand(texture: THREE.Texture, meta: FlipbookMeta): readonly [number, number, number, number] {
  const img = texture.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
  if (typeof document === "undefined" || img === undefined || !((img.width ?? 0) > 0) || !((img.height ?? 0) > 0)) return LOWER_MIDDLE;
  // A KTX2 atlas (CompressedTexture) has no drawable image: drawImage threw and the deferred clip failed to load (km, 20/11).
  if (!isDrawable(img)) return LOWER_MIDDLE;
  const w = 128;
  const h = 72;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (ctx === null) return LOWER_MIDDLE;
  const cw = img.width! / meta.cols;
  const ch = img.height! / meta.rows;
  ctx.drawImage(img, (meta.start % meta.cols) * cw, Math.floor(meta.start / meta.cols) * ch, cw, ch, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const row = new Float32Array(h);
  let top = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = Math.round(w * 0.4); x < Math.round(w * 0.6); x += 1) {
      const o = (y * w + x) * 4;
      row[y] = row[y]! + Math.max(data[o]!, data[o + 1]!, data[o + 2]!);
    }
    if (row[y]! > row[top]!) top = y;
  }
  if (row[top]! <= 0) return LOWER_MIDDLE;
  let lo = top;
  let hi = top;
  while (lo > 0 && row[lo - 1]! > 0.3 * row[top]!) lo -= 1;
  while (hi < h - 1 && row[hi + 1]! > 0.3 * row[top]!) hi += 1;
  const pad = (hi - lo + 1) * 0.25;
  return [0.35, 0.65, 1 - Math.min(1, (hi + 1 + pad) / h), 1 - Math.max(0, (lo - pad) / h)];
}

