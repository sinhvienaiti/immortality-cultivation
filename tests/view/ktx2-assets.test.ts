import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { textureTranscoder } from "../../src/kit/three/model-loader";
import { loadArt, loadBlade } from "../../src/view/ktx2-assets";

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
