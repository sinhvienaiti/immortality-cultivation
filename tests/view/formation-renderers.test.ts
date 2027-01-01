import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { HeroFormations } from "../../src/view/skills/hero-formations";
import { restorePictures } from "../../src/view/texture-budget";
import { loadPixels } from "../../src/view/asset-cache";
import { warmTextures } from "../../src/view/warm-textures";

class Bitmap {
  width = 512;
  height = 512;
  close = vi.fn();
}

function images() {
  const decoded: Bitmap[] = [];
  vi.stubGlobal("ImageBitmap", Bitmap);
  vi.stubGlobal("createImageBitmap", async () => {
    const image = new Bitmap();
    decoded.push(image);
    return image;
  });
  vi.stubGlobal("fetch", async () => ({ ok: true, blob: async () => new Blob(), json: async () => ({}) }));
  vi.spyOn(THREE.ImageLoader.prototype, "loadAsync").mockResolvedValue({} as HTMLImageElement);
  vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockImplementation(async () => new THREE.Texture());
  return decoded;
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function renderer() {
  const sent: THREE.Texture[] = [];
  const properties = new Map<THREE.Texture, { __version: number; __webglTexture: object }>();
  const gl = {
    properties, getContext: () => ({ isContextLost: () => false }),
    initTexture(t: THREE.Texture) {
      if (properties.get(t)?.__version === t.version) return;
      expect(t.image, t.name).toBeInstanceOf(Bitmap);
      expect(t.image.close).not.toHaveBeenCalled();
      sent.push(t);
      properties.set(t, { __version: t.version, __webglTexture: {} });
    },
  } as unknown as THREE.WebGLRenderer;
  return { gl, sent, properties };
}

it.each([false, true])("uploads both Classic images once per renderer (overlapping decode: %s)", async overlap => {
  const decoded = images();
  const a = renderer(), b = renderer();
  const first = new HeroFormations(new THREE.Group(), false);
  let second = overlap ? new HeroFormations(new THREE.Group(), false) : undefined;
  try {
    await first.preload(a.gl);
    expect(a.sent).toHaveLength(2);
    for (const bitmap of decoded) expect(bitmap.close).toHaveBeenCalledTimes(overlap ? 0 : 1);
    second ??= new HeroFormations(new THREE.Group(), false);
    await second.preload(b.gl);
    expect(b.sent.map(t => t.name)).toEqual(a.sent.map(t => t.name));
    expect(decoded).toHaveLength(overlap ? 2 : 4);
    for (const bitmap of decoded) expect(bitmap.close).toHaveBeenCalledOnce();
    first.dispose();
    await second.preload(b.gl);
    expect(b.sent).toHaveLength(2);
    b.properties.clear();
    await restorePictures(b.gl);
    expect(b.sent.slice(2)).toEqual(b.sent.slice(0, 2));
  } finally { first.dispose(); second?.dispose(); }
});

it("restores only the lost renderer, even for concurrent restores of two private samplers", async () => {
  const decoded = images();
  const a = renderer(), b = renderer();
  const load = () => new Promise<THREE.Texture>((resolve, reject) => {
    const map = loadPixels("shared.png", () => resolve(map), reject);
  });
  const [x, y] = await Promise.all([load(), load()]);
  try {
    expect(x.image).toBe(y.image);
    expect(x.source).not.toBe(y.source);
    await warmTextures(a.gl, [x]);
    expect(decoded[0]!.close).not.toHaveBeenCalled();
    await warmTextures(b.gl, [y]);
    expect(decoded[0]!.close).toHaveBeenCalledOnce();
    a.properties.clear();
    await restorePictures(a.gl);
    expect(a.sent.map(t => t.uuid)).toEqual([x.uuid, x.uuid]);
    expect(b.properties.get(y)?.__version).toBe(y.version);
    a.properties.clear(); b.properties.clear();
    await Promise.all([restorePictures(a.gl), restorePictures(b.gl)]);
    expect(a.sent.map(t => t.uuid)).toEqual([x.uuid, x.uuid, x.uuid]);
    expect(b.sent.map(t => t.uuid)).toEqual([y.uuid, y.uuid]);
    for (const bitmap of decoded) expect(bitmap.close).toHaveBeenCalledOnce();
  } finally { x.dispose(); y.dispose(); }
  expect(restorePictures(a.gl)).toBeUndefined();
  expect(restorePictures(b.gl)).toBeUndefined();
});
