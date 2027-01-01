import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { textureTranscoder } from "../../src/kit/three/model-loader";
import { filmPicture } from "../../src/view/film-pictures";
import { transferFile } from "../../src/view/shared-files";
import { loadArt, loadArtHandle, loadBlade } from "../../src/view/ktx2-assets";

vi.mock("../../src/kit/three/model-loader", () => ({ textureTranscoder: vi.fn() }));
const url = "/assets/immortality-cultivation/beasts/kings/xiangliu/lava-pit.png";
function mockLoader(enabled = true) {
  const loadAsync = vi.fn(async (_path: string) => {
    const texture = new THREE.CompressedTexture();
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    return texture;
  });
  const workerConfig = { astcSupported: enabled, bptcSupported: false, etc2Supported: false, dxtSupported: false };
  vi.mocked(textureTranscoder).mockResolvedValue({ workerConfig, loadAsync } as unknown as Awaited<ReturnType<typeof textureTranscoder>>);
  return loadAsync;
}
function png(flipY = true) {
  const t = new THREE.Texture();
  t.flipY = flipY;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
afterEach(() => { vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("skips the unpublished Buddha Palm rock sidecar only in releases", async () => {
  const base = "/assets/immortality-cultivation/";
  const rock = "third-party/ambientcg/Rock030/Rock030_2K-JPG_Color.jpg";
  const film = base + "vfx/buddha/art-src/" + rock;
  const floor = base + "vfx/buddha/palm19/floor19.jpg";
  const load = mockLoader();
  const raw = vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockImplementation(async path =>
    new THREE.Texture({ src: transferFile(path) } as HTMLImageElement));
  try {
    vi.stubGlobal("__IC_RELEASE__", true);
    const t = await filmPicture(film, true);
    expect(load).not.toHaveBeenCalled();
    expect(t.image.src).toBe(base + "fx/" + rock);
    expect(t.flipY).toBe(true);
    await filmPicture(floor, true);
    expect(load).toHaveBeenCalledExactlyOnceWith(floor.replace(".jpg", ".uastc.ktx2"));

    vi.stubGlobal("__IC_RELEASE__", false);
    await filmPicture(film, true);
    expect(load).toHaveBeenLastCalledWith(film.replace(".jpg", ".uastc.ktx2"));
    expect(raw).toHaveBeenCalledOnce();
  } finally { raw.mockRestore(); }
});

it.each([true, false])("preserves image sampler and flipY=%s when loading Basis", async flipY => {
  const load = mockLoader(), original = vi.fn(async () => png(flipY));
  const t = await loadArt(url, original, flipY);
  expect(load).toHaveBeenCalledWith(url.replace(".png", ".uastc.ktx2"));
  expect(original).not.toHaveBeenCalled();
  const ref = png(flipY);
  for (const key of ["colorSpace", "flipY", "wrapS", "wrapT", "magFilter", "minFilter", "anisotropy", "repeat", "offset"] as const)
    expect(t[key]).toEqual(ref[key]);
});

it.each(["unsupported", "ktx2=0", "unlisted", "missing", "transcode"])("uses the original on %s", async reason => {
  const load = mockLoader(reason !== "unsupported"), t = png();
  const original = vi.fn(async () => t);
  const path = reason === "unlisted" ? "/other.png" : url;
  if (reason === "ktx2=0") vi.stubGlobal("location", { search: "?ktx2=0" });
  const fails = reason === "missing" || reason === "transcode";
  if (fails) load.mockRejectedValueOnce(new Error(reason));
  expect(await loadArt(path, original, true)).toBe(t);
  expect(original).toHaveBeenCalledWith(path);
  expect(load).toHaveBeenCalledTimes(fails ? 1 : 0);
});

it("retries the embedded GLB if the sidecar cannot be loaded", async () => {
  mockLoader();
  const path = "/assets/immortality-cultivation/hero/sword-fx-medium.glb";
  const load = vi.fn<Parameters<typeof loadBlade>[1]>().mockRejectedValueOnce(new Error("missing"));
  await loadBlade(path, load);
  expect(load.mock.calls).toEqual([[path.replace(".glb", ".uastc.glb")], [path]]);
});

it("keeps original blade luminance even without a CanvasImageSource", async () => {
  mockLoader();
  const model = new THREE.Group(), m = new THREE.MeshStandardMaterial();
  m.map = new THREE.CompressedTexture();
  m.normalMap = new THREE.CompressedTexture();
  m.metalnessMap = m.roughnessMap = new THREE.CompressedTexture();
  model.add(new THREE.Mesh(new THREE.BufferGeometry(),m));
  const load = vi.fn<Parameters<typeof loadBlade>[1]>().mockResolvedValue({scene:model} as Awaited<ReturnType<typeof loadBlade>>);
  const path = "/assets/immortality-cultivation/fx/forge/swords/c003.glb";
  await loadBlade(path, load);
  expect(load).toHaveBeenCalledWith(path.replace(".glb", ".uastc.glb"));
  expect(m.map.userData.bladeTones).toEqual([0.028991186547107816,0.5333947554655267]);
});

it("retries an original GLB when one compressed map failed silently", async () => {
  mockLoader();
  const model = new THREE.Group(), m = new THREE.MeshStandardMaterial();
  m.map = new THREE.CompressedTexture();
  model.add(new THREE.Mesh(new THREE.BufferGeometry(),m));
  const load = vi.fn<Parameters<typeof loadBlade>[1]>().mockResolvedValue({scene:model} as Awaited<ReturnType<typeof loadBlade>>);
  const path = "/assets/immortality-cultivation/hero/sword.glb";
  await loadBlade(path, load);
  expect(load.mock.calls).toEqual([[path.replace(".glb", ".uastc.glb")], [path]]);
});

function pendingArt(read: ReturnType<typeof mockLoader>) {
  let release!: (texture: THREE.CompressedTexture) => void, finish!: () => void;
  const pixels = new Promise<THREE.CompressedTexture>(resolve => { release = resolve; });
  const done = new Promise<void>(resolve => { finish = resolve; });
  read.mockReturnValueOnce(pixels);
  const ready = vi.fn(finish), failed = vi.fn(finish);
  const target = loadArtHandle(url, ready, failed);
  const src = new THREE.CompressedTexture(), disposed = vi.spyOn(src, "dispose");
  return { target, ready, failed, src, disposed, async complete() {
    release(src);
    await done;
    // itemEnd runs in finally after the callback.
    await Promise.resolve();
  } };
}

it.each(["old first", "new first", "two cancelled", "same match"])("pairs each pending art request with its own end: %s", async order => {
  const manager = THREE.DefaultLoadingManager;
  const start = vi.spyOn(manager, "itemStart"), end = vi.spyOn(manager, "itemEnd");
  const read = mockLoader();
  try {
    const old = pendingArt(read);
    if (order !== "same match") old.target.dispose();
    const other = order === "two cancelled" ? pendingArt(read) : undefined;
    other?.target.dispose();
    const live = pendingArt(read);
    const requests = other ? [old, other, live] : [old, live];
    const first = order === "new first" ? live : old;
    await first.complete();
    const early = end.mock.calls.map(([key]) => key);
    const sequence = [first, ...requests.filter(r => r !== first)];
    for (const r of sequence.slice(1)) await r.complete();
    expect(start).toHaveBeenCalledTimes(requests.length);
    const keys = new Map(requests.map((r, i) => [r, start.mock.calls[i]![0]]));
    expect(new Set(keys.values()).size).toBe(requests.length);
    expect(early).toEqual([keys.get(first)]);
    expect(end.mock.calls).toEqual(sequence.map(r => [keys.get(r)]));
    expect(read.mock.calls).toEqual(requests.map(() => [url.replace(".png", ".uastc.ktx2")]));
    for (const r of requests) {
      const cancelled = r !== live && order !== "same match";
      expect(r.target.name).toBe(url);
      expect(r.target.version).toBe(cancelled ? 0 : 1);
      expect(r.target.source === r.src.source).toBe(!cancelled);
      expect(r.disposed).toHaveBeenCalledOnce();
      expect(r.ready).toHaveBeenCalledTimes(cancelled ? 0 : 1);
      expect(r.failed).toHaveBeenCalledTimes(cancelled ? 1 : 0);
      if (!cancelled) r.target.dispose();
    }
  } finally { vi.restoreAllMocks(); }
});

it.each([true, false])("ends the same art request after decode failure, original succeeds=%s", async succeeds => {
  const manager = THREE.DefaultLoadingManager;
  const start = vi.spyOn(manager, "itemStart"), end = vi.spyOn(manager, "itemEnd"), error = vi.spyOn(manager, "itemError");
  mockLoader().mockRejectedValueOnce(Error("decode"));
  const raw = vi.spyOn(THREE.TextureLoader.prototype, "loadAsync");
  const src = png(), disposed = vi.spyOn(src, "dispose");
  if (succeeds) raw.mockResolvedValueOnce(src);
  else raw.mockRejectedValueOnce(Error("missing"));
  try {
    const ready = vi.fn(), failed = vi.fn();
    let target!: THREE.Texture;
    await new Promise<void>(done => {
      target = loadArtHandle(url, () => { ready(); done(); }, () => { failed(); done(); });
    });
    await Promise.resolve();
    expect(raw).toHaveBeenCalledExactlyOnceWith(url);
    expect(start).toHaveBeenCalledOnce();
    expect(end.mock.calls).toEqual(start.mock.calls);
    expect(error.mock.calls).toEqual(succeeds ? [] : [[url]]);
    expect(ready).toHaveBeenCalledTimes(succeeds ? 1 : 0);
    expect(failed).toHaveBeenCalledTimes(succeeds ? 0 : 1);
    expect(target.version).toBe(succeeds ? 1 : 0);
    expect(disposed).toHaveBeenCalledTimes(succeeds ? 1 : 0);
    target.dispose();
  } finally { vi.restoreAllMocks(); }
});
