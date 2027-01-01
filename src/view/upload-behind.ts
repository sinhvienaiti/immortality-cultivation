import { sizePicture, releasePicture } from "./texture-budget";
import * as THREE from "three";
import { backstage, type Backstage } from "./backstage";
import { decodeBehind, decodesBehind } from "./boss-load";

/** Bytes handed to the GPU in one step. */
const STEP = 512 * 1024;
type Mip = { data: ArrayBufferView; width: number; height: number };

/** Formats with 4 × 4 blocks, whose block rows can be sent one after the other. */
const BLOCKS = new Set<number>([THREE.RGBA_ASTC_4x4_Format, THREE.RGBA_BPTC_Format, THREE.RGBA_ETC2_EAC_Format, THREE.RGB_ETC2_Format, THREE.RGB_ETC1_Format,
  THREE.RGB_S3TC_DXT1_Format, THREE.RGBA_S3TC_DXT1_Format, THREE.RGBA_S3TC_DXT3_Format, THREE.RGBA_S3TC_DXT5_Format]);

const isElement = (image: unknown): image is HTMLImageElement =>
  typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
const isBitmap = (image: unknown): image is ImageBitmap => typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap;

/**
 * An <img> uploaded as it is makes Chrome decode it again, unmultiplied, on the main thread (18 ms for a 3072² atlas).
 * The same file decoded into a bitmap off the thread gives the same bytes, in the row order WebGL asked for.
 */
async function decodeAside(image: HTMLImageElement, flipY: boolean): Promise<ImageBitmap | null> {
  if (!decodesBehind()) return null;
  try {
    const bitmap = await decodeBehind(image.currentSrc || image.src, flipY);
    if (bitmap.width === image.naturalWidth && bitmap.height === image.naturalHeight) return bitmap;
    bitmap.close();
  } catch { /* A revoked blob or a lost connection: the element still holds its pixels. */ }
  return null;
}

/** Copies the pixels of a texture whose storage three has just made, a few rows a step. */
export function* fillTexture(gl: THREE.WebGLRenderer, texture: THREE.Texture, share: Backstage, bitmap?: ImageBitmap): Generator<"frame" | void, void, undefined> {
  const context = gl.getContext() as WebGL2RenderingContext, utils = new THREE.WebGLUtils(context, gl.extensions);
  const format = utils.convert(texture.format, texture.colorSpace)!, kind = context.TEXTURE_2D;
  const handle = (gl.properties.get(texture) as { __webglTexture: WebGLTexture }).__webglTexture;
  if ((texture as THREE.CompressedTexture).isCompressedTexture) {
    let step = 0;
    for (const [level, { data, width, height }] of (texture.mipmaps as unknown as Mip[]).entries()) {
      const rows = Math.ceil(height / 4), rowBytes = data.byteLength / rows, bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      for (let row = 0; row < rows;) {
        if (step >= STEP) { step = 0; yield; }
        while (!share.canSend) yield "frame";
        const count = Math.min(rows - row, Math.max(1, Math.floor((STEP - step) / rowBytes)));
        gl.state.bindTexture(kind, handle);
        context.compressedTexSubImage2D(kind, level, 0, row * 4, width, Math.min(count * 4, height - row * 4), format, bytes.subarray(row * rowBytes, (row + count) * rowBytes));
        gl.state.unbindTexture();
        step += count * rowBytes; row += count; share.send(count * rowBytes);
      }
    }
    return;
  }
  const image = (bitmap ?? texture.image) as (ImageBitmap | { data: Uint8Array }) & { width: number; height: number }, { width, height } = image;
  const type = utils.convert(texture.type)!, texel = texture.format === THREE.RGFormat ? 2 : texture.format === THREE.RedFormat ? 1 : 4, rowBytes = width * texel;
  const rows = Math.max(1, Math.floor(STEP / rowBytes));
  for (let y = 0; y < height; y += rows) {
    if (y) yield;
    while (!share.canSend) yield "frame";
    const count = Math.min(rows, height - y);
    gl.state.bindTexture(kind, handle);
    // uploadTexture's own settings. (copyTextureToTexture asks the GPU for five of them back: 3 to 12 ms a call.)
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
    context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    context.pixelStorei(context.UNPACK_ALIGNMENT, texture.unpackAlignment);
    context.pixelStorei(context.UNPACK_COLORSPACE_CONVERSION_WEBGL, context.NONE);
    if ("data" in image) context.texSubImage2D(kind, 0, 0, y, width, count, format, type, image.data.subarray(y * rowBytes, (y + count) * rowBytes));
    else {
      context.pixelStorei(context.UNPACK_ROW_LENGTH, width); context.pixelStorei(context.UNPACK_SKIP_ROWS, y);
      context.texSubImage2D(kind, 0, 0, y, width, count, format, type, image);
      context.pixelStorei(context.UNPACK_ROW_LENGTH, 0); context.pixelStorei(context.UNPACK_SKIP_ROWS, 0);
    }
    // The chain is built once, from the whole picture.
    if (texture.generateMipmaps && y + count === height) context.generateMipmap(kind);
    gl.state.unbindTexture();
    share.send(count * rowBytes);
  }
}

/** The element as three would have sent it, when its file could not be read again. */
function sendElement(gl: THREE.WebGLRenderer, texture: THREE.Texture, image: HTMLImageElement): void {
  const context = gl.getContext() as WebGL2RenderingContext, utils = new THREE.WebGLUtils(context, gl.extensions);
  gl.state.bindTexture(context.TEXTURE_2D, (gl.properties.get(texture) as { __webglTexture: WebGLTexture }).__webglTexture);
  context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, texture.flipY);
  context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  context.pixelStorei(context.UNPACK_ALIGNMENT, texture.unpackAlignment);
  context.pixelStorei(context.UNPACK_COLORSPACE_CONVERSION_WEBGL, context.NONE);
  context.texSubImage2D(context.TEXTURE_2D, 0, 0, 0, utils.convert(texture.format, texture.colorSpace)!, utils.convert(texture.type)!, image);
  if (texture.generateMipmaps) context.generateMipmap(context.TEXTURE_2D);
  gl.state.unbindTexture();
}

interface Held { __version?: number }
/** What each source held when it was sent whole. A clone marks its shared source as changed though the picture is the same. */
const onGpu = new WeakMap<THREE.Source, unknown>();
const pixels = (texture: THREE.Texture): unknown => texture.mipmaps?.[0] ?? texture.image;
/** True when three can make this texture's storage first, and the pixels can be sent in pieces after it. */
function splits(gl: THREE.WebGLRenderer, texture: THREE.Texture): boolean {
  const image = texture.image as { width?: number; height?: number; data?: ArrayBufferView | null } | undefined;
  const { width = 0, height = 0 } = image ?? {};
  if (!width || !height || width * height < 256 * 256 || Math.max(width, height) > gl.capabilities.maxTextureSize) return false;
  if (!texture.source.dataReady || texture.isRenderTargetTexture || texture.premultiplyAlpha) return false;
  // Three asks the browser for a colour conversion only between unlike primaries.
  if (texture.colorSpace !== THREE.NoColorSpace && texture.colorSpace !== THREE.SRGBColorSpace && texture.colorSpace !== THREE.LinearSRGBColorSpace) return false;
  // Pixels changed since they were uploaded: three replaces them whole, in the storage they have.
  const sent = (gl.properties.get(texture.source) as Held).__version;
  if (sent !== undefined && sent !== texture.source.version && onGpu.get(texture.source) !== pixels(texture)) return false;
  if ((texture as THREE.CompressedTexture).isCompressedTexture) {
    const mips = texture.mipmaps as unknown as Mip[];
    return BLOCKS.has(texture.format) && !(texture as { isCompressedArrayTexture?: boolean }).isCompressedArrayTexture &&
      mips.length > 0 && mips.every(mip => mip.data && mip.data.byteLength % Math.ceil(mip.height / 4) === 0);
  }
  if (texture.type !== THREE.UnsignedByteType || texture.mipmaps?.length) return false;
  if ((texture as THREE.DataTexture).isDataTexture) return !!image?.data && !texture.flipY && (texture.format === THREE.RGBAFormat || texture.format === THREE.RGFormat || texture.format === THREE.RedFormat);
  return texture.format === THREE.RGBAFormat && (isBitmap(image) || isElement(image));
}

/** Uploads one texture behind the live game. The pixels, sampler and later updates are the ones initTexture would leave. */
export async function uploadBehind(gl: THREE.WebGLRenderer, texture: THREE.Texture, share: Backstage = backstage, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted || !texture.image) return;
  await sizePicture(texture);
  if (signal?.aborted) return;
  const held = gl.properties?.get(texture) as { __webglTexture?: WebGLTexture; __version?: number } | undefined;
  if (held?.__webglTexture && held.__version === texture.version) return;
  const image: unknown = texture.image;
  const made = await share.run(() => {
    if (signal?.aborted) return;
    if (!gl.info || !gl.properties || !splits(gl, texture)) { gl.initTexture(texture); return "whole"; }
    const before = gl.info.memory.textures;
    texture.source.dataReady = false;
    try { gl.initTexture(texture); } finally { texture.source.dataReady = true; }
    return gl.info.memory.textures > before ? "empty" : "shared";
  });
  if (!made) return;
  if (made === "empty") {
    // Three already marked the sampler and Source current during the
    // allocation. Invalidate both if a partial upload is interrupted.
    let complete = false;
    try {
      if (signal?.aborted) return;
      const bitmap = isElement(image) ? await decodeAside(image, texture.flipY) : null;
      try {
        if (isElement(image) && !bitmap) await share.run(() => { if (!signal?.aborted) sendElement(gl, texture, image); });
        else await share.steps((function* () {
          const rows = fillTexture(gl, texture, share, bitmap ?? undefined);
          while (!signal?.aborted) {
            const step = rows.next();
            if (step.done) return;
            yield step.value;
          }
        })());
        complete = !signal?.aborted;
      } finally { bitmap?.close(); }
    } finally { if (!complete) texture.needsUpdate = true; }
  }
  if (!signal?.aborted) releasePicture(texture, gl);
  if (!signal?.aborted && !(texture as THREE.DataTexture).isDataTexture) onGpu.set(texture.source, pixels(texture));
}

/** Uploads a set; the next pictures decode while the first ones are sent. */
export async function uploadAllBehind(gl: THREE.WebGLRenderer, textures: Iterable<THREE.Texture>, share: Backstage = backstage, signal?: AbortSignal): Promise<void> {
  const rest = [...new Set(textures)];
  await Promise.all(Array.from({ length: 3 }, async () => { for (let next = rest.shift(); next && !signal?.aborted; next = rest.shift()) await uploadBehind(gl, next, share, signal); }));
}
