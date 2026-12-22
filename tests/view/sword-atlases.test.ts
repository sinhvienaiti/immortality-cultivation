import { readFileSync } from "node:fs";
import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { SwordAtlases } from "../../src/view/skills/sword-atlases";

it("shares concurrent loads and releases only after the last effect", async () => {
  const loader = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((_url, done) => {
    const texture = new THREE.Texture();
    queueMicrotask(() => done?.(texture));
    return texture;
  });
  const a = new SwordAtlases(), b = new SwordAtlases();
  try {
    const [x, y] = await Promise.all([a.acquire("atlas").ready, b.acquire("atlas").ready]);
    expect(x.source.uuid).toBe(y.source.uuid);
    expect(a.acquire("atlas").texture).toBe(y);
    expect(loader).toHaveBeenCalledTimes(1);
    const dispose = vi.spyOn(x, "dispose");
    a.dispose(); a.dispose();
    expect(dispose).not.toHaveBeenCalled();
    b.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect((await a.acquire("atlas").ready).source.uuid).not.toBe(x.source.uuid);
  } finally {
    a.dispose(); b.dispose(); loader.mockRestore();
  }
});

it("keeps the aliased VFX art byte-identical", () => {
  const png = (path: string) => readFileSync("public/assets/immortality-cultivation/fx/" + path + ".png");
  for (const [a, b] of [
    ["xiangliu/wood-ult/leaf", "xiangliu/wood-ult/sprout-leaf"],
    ["sword/impact/shockring-round", "sword/mass/lab/vfx/metal-components/shockring.v1-try1-round"],
    ["sword/impact/metal-crack-radial", "sword/mass/lab/vfx/metal-ult/impact-crack-b"],
  ] as const) expect(png(a).equals(png(b))).toBe(true);
});
