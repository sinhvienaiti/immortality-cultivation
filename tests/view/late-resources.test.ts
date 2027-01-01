import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import * as models from "../../src/kit/three/model-loader";
import { releaseBladeMaterials, trackBlade } from "../../src/view/blade-cache";
import { disposeTree } from "../../src/view/dispose-tree";
import { loadArtHandle } from "../../src/view/ktx2-assets";
import { disposePrivate, forMatch, joinMatchResources, ownedElsewhere } from "../../src/view/match-resources";
import { warmTextures } from "../../src/view/warm-textures";
import { uploadAllBehind } from "../../src/view/upload-behind";
import { field } from "./lifecycle/field";

afterEach(() => vi.restoreAllMocks());

it("returns five cached blade maps once with no stage, even on repeated renderer cleanup", () => {
  const maps = Array.from({ length: 5 }, () => forMatch(new T.Texture()));
  const [map, normalMap, emissiveMap, roughnessMap, metalnessMap] = maps;
  const material = forMatch(new T.MeshStandardMaterial({ map, normalMap, emissiveMap, roughnessMap, metalnessMap }));
  trackBlade(material);
  const frees = maps.map(t => vi.spyOn(t, "dispose"));
  const external = ownedElsewhere(new T.Texture()), borrowed = vi.spyOn(external, "dispose");
  releaseBladeMaterials(); releaseBladeMaterials(); disposePrivate(external);
  for (const free of frees) expect(free).toHaveBeenCalledOnce();
  expect(borrowed).not.toHaveBeenCalled();
  expect(material.map).toBe(map);
  const first = joinMatchResources(), last = joinMatchResources();
  for (const t of maps) forMatch(t);
  first(); releaseBladeMaterials();
  for (const free of frees) expect(free).toHaveBeenCalledOnce();
  last(); last(); releaseBladeMaterials();
  for (const free of frees) expect(free).toHaveBeenCalledTimes(2);
  external.dispose();
});

it("counts onBeforeCompile-only samplers and returns them with their material", () => {
  const f = field(), t = new T.DataTexture(), m = new T.MeshStandardMaterial();
  const mesh = new T.Mesh(new T.BoxGeometry(), m);
  m.onBeforeCompile = shader => { shader.uniforms.added = { value: [t] }; };
  try {
    f.gl.compile(mesh, f.host.camera);
    expect(f.gpu.live.has(t)).toBe(true);
    disposeTree([mesh], [], f.stage.compiled);
    expect(f.gpu.live.has(t)).toBe(false);
    expect(f.gpu.programCount).toBe(0);
  } finally { f.dispose(); }
});

it("discards a late KTX2 sampler without updating the closed handle", async () => {
  const src = new T.CompressedTexture(), release = vi.spyOn(src, "dispose");
  const loader = { workerConfig: { astcSupported: true }, loadAsync: vi.fn(async () => src) };
  vi.spyOn(models, "textureTranscoder").mockResolvedValue(loader as unknown as Awaited<ReturnType<typeof models.textureTranscoder>>);
  const ready = vi.fn();
  let target!: T.Texture;
  await new Promise<void>(done => {
    target = loadArtHandle("/assets/immortality-cultivation/beasts/kings/xiangliu/lava-pit.png", () => { ready(); done(); }, done);
    target.dispose();
  });
  expect(loader.loadAsync).toHaveBeenCalledOnce();
  expect(release).toHaveBeenCalledOnce();
  expect(ready).not.toHaveBeenCalled();
  expect(target.version).toBe(0);
  expect(target.source).not.toBe(src.source);
});

it("cancels both queued GPU paths without cancelling a second user of the same texture", async () => {
  const t = new T.DataTexture(new Uint8Array(4), 1, 1);
  const initTexture = vi.fn(), gl = { initTexture } as unknown as T.WebGLRenderer;
  const controller = new AbortController();
  const early = warmTextures(gl, [t], undefined, controller.signal);
  const behind = uploadAllBehind(gl, [t], undefined, controller.signal);
  controller.abort();
  await Promise.all([early, behind]);
  expect(initTexture).not.toHaveBeenCalled();
  await warmTextures(gl, [t]);
  expect(initTexture).toHaveBeenCalledExactlyOnceWith(t);
  t.dispose();
});
