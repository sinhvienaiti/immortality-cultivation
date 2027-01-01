import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { selectLevels, recoverable, releasePicture, restorePictures, textureLimit } from "../../src/view/texture-budget";
import { waveModels } from "../../src/view/actors";
import { THANH_THACH_AI } from "../../src/content/data/stage-m0a";
import { wantedSkills } from "../../src/app/battle-skills";
import type { World } from "../../src/content/types";

it("keeps mip levels and dimensions together without invalidating a high sampler", () => {
  const levels = [2048, 1024, 512, 256].map(width => ({ width, height: width / 2, data: new Uint8Array(4) }));
  const high = new THREE.CompressedTexture(levels, 2048, 1024);
  const low = high.clone();
  selectLevels(low, 512);
  expect(low.image).toEqual({ width: 512, height: 256 });
  expect(low.mipmaps).toEqual(levels.slice(2));
  expect(high.mipmaps).toHaveLength(4);
  expect(high.image.width).toBe(2048);
  for (const atlas of [true, false]) {
    expect(textureLimit("medium", atlas)).toBe(2 * textureLimit("low", atlas));
    expect(textureLimit("high", atlas)).toBeGreaterThan(textureLimit("medium", atlas));
    expect(textureLimit("ultra", atlas)).toBe(Infinity);
  }
});

it("releases only completed uploads, restores in place, forgets disposed pictures", async () => {
  const make = () => new THREE.DataTexture(new Uint8Array([19]), 1, 1, THREE.RedFormat);
  const read = vi.fn(async () => make());
  const t = recoverable(make(), read);
  t.needsUpdate = true;
  const props = { __version: 0, __webglTexture: {} };
  const gl = {
    properties: { get: () => props }, getContext: () => ({ isContextLost: () => false }),
    initTexture(map: THREE.Texture) { expect(map.image.data[0]).toBe(19); props.__version = map.version; },
  } as unknown as THREE.WebGLRenderer;
  releasePicture(t, gl);
  expect(t.image.data).toBeTruthy();
  props.__version = t.version;
  releasePicture(t, gl);
  expect(t.image.data).toBeUndefined();
  await restorePictures(gl);
  expect(t.image.data).toBeUndefined();
  expect(read).toHaveBeenCalledOnce();
  t.dispose();
  expect(restorePictures(gl)).toBeUndefined();
});

it("includes exactly the first two scheduled groups of species in opening prep", () => {
  const stage = THANH_THACH_AI;
  expect(waveModels(stage, 1)).toEqual(new Set(stage.waves.slice(0, 2).flatMap(w => w.groups.map(g => g.species))));
});

it("loads the dev shortcut only on demand unless already worn", () => {
  const w = { header: { testSkill: "nhu-lai" }, seats: [], skills: {} } as unknown as World;
  expect(wantedSkills(w).has("nhu-lai")).toBe(false);
  expect(wantedSkills(w, true).has("nhu-lai")).toBe(true);
});

it("does not upload a stopped match or a stale restore after another graphics loss", async () => {
  const make = () => new THREE.DataTexture(new Uint8Array([7]), 1, 1, THREE.RedFormat);
  const jobs: Array<(copy: THREE.Texture) => void> = [];
  const texture = recoverable(make(), () => new Promise(resolve => jobs.push(resolve)));
  const props = { __version: texture.version, __webglTexture: {} };
  const upload = vi.fn();
  const gl = { properties: { get: () => props }, getContext: () => ({ isContextLost: () => false }), initTexture: upload } as unknown as THREE.WebGLRenderer;
  releasePicture(texture, gl);
  const stale = restorePictures(gl);
  const latest = restorePictures(gl);
  jobs[0]!(make());
  await stale;
  expect(upload).not.toHaveBeenCalled();
  texture.dispose();
  jobs[1]!(make());
  await latest;
  expect(upload).not.toHaveBeenCalled();
  expect(restorePictures(gl)).toBeUndefined();
});

it("sends only the selected UASTC levels to Basis without changing the source", async () => {
  const { mipInput } = await import("../../src/view/basis-pool");
  const source = new ArrayBuffer(412);
  const d = new DataView(source);
  const put = (at: number, n: number) => d.setUint32(at, n, true);
  [0x58544bab, 0xbb303220, 0x0a1a0a0d, 0, 1, 32, 16, 0, 0, 1, 3, 2, 152, 44, 196, 12].forEach((n, i) => put(i * 4, n));
  d.setUint8(164, 166);
  for (const [i, offset, bytes] of [[0, 284, 128], [1, 220, 64], [2, 208, 12]] as const) {
    put(80 + 24 * i, offset); put(88 + 24 * i, bytes);
    new Uint8Array(source, offset, bytes).fill(i + 1);
  }
  const result = mipInput(source, 16);
  const read = (at: number) => new DataView(result).getUint32(at, true);
  expect([20, 24, 40, 80, 104].map(read)).toEqual([16, 8, 2, 220, 208]);
  expect(result.byteLength).toBe(284);
  expect(result.slice(208)).toEqual(source.slice(208, 284));
  expect(d.getUint32(20, true)).toBe(32);
  expect(mipInput(source, Infinity)).toBe(source);
  expect(mipInput(source, 32)).toBe(source);
  put(104, 999);
  expect(mipInput(source, 16)).toBe(source);
});

it("preserves the near wall of Heaven Bell on High only", async () => {
  const { setTextureTier, sizePicture, textureTier } = await import("../../src/view/texture-budget");
  const tier = textureTier();
  class Picture { width = 2560; height = 1408; }
  const resize = vi.fn(async () => new Picture());
  vi.stubGlobal("ImageBitmap", Picture);
  vi.stubGlobal("createImageBitmap", resize);
  try {
    for (const q of ["high", "medium"] as const) {
      setTextureTier(q);
      for (const part of ["closed-a", "closed-b", "closed-c", "marks", "smoke"]) {
        const t = new THREE.Texture();
        t.image = new Picture();
        t.name = "/fx/forge/vfx/heaven-bell/bell-" + part + ".png";
        resize.mockClear();
        await sizePicture(t);
        expect(resize).toHaveBeenCalledTimes(q === "high" && part !== "smoke" ? 0 : 1);
      }
    }
  } finally {
    setTextureTier(tier);
    vi.unstubAllGlobals();
  }
});

it("keeps both Buddha Palm close-ups at native resolution on High", async () => {
  const { keepOriginal } = await import("../../src/view/texture-budget");
  for (const image of ["palm9/hand8.png", "palm26/hand26.png"]) {
    const path = "/assets/immortality-cultivation/vfx/buddha/" + image;
    expect(keepOriginal("high", path)).toBe(true);
    expect(keepOriginal("medium", path)).toBe(false);
    expect(keepOriginal("low", path)).toBe(false);
  }
  expect(keepOriginal("high", "/vfx/buddha/palm9/sea8.png")).toBe(false);
});
