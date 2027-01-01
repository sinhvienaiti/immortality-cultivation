import * as THREE from "three";
import { expect, it, vi } from "vitest";
import { BossArt } from "../../src/view/boss-art";
import { acquireSwordSigils, createFormation } from "../../src/view/fx/formation";

it.each([true, false])("releases private maps on boss death and keeps the survivor (first loader dies=%s)", async first => {
  const close = vi.fn();
  const load = vi.fn(async (url: string) => new THREE.Texture({ src: url, close } as unknown as ImageBitmap));
  const a = new BossArt(load, close), b = new BossArt(load, close);
  const [dead, alive] = first ? [a, b] : [b, a];
  const [x, y, privateMap] = await Promise.all([a.acquire("hit"), b.acquire("hit"), dead.acquire("private")]);
  expect(load).toHaveBeenCalledTimes(2);
  expect(x.source.uuid).toBe(y.source.uuid);
  x.wrapS = THREE.RepeatWrapping;
  expect(y.wrapS).toBe(THREE.ClampToEdgeWrapping);
  const privateDispose = vi.spyOn(privateMap, "dispose");
  const survivor = first ? y : x;
  const sharedDispose = vi.spyOn(survivor, "dispose");
  dead.dispose(); dead.dispose();
  await Promise.resolve();
  expect(privateDispose).toHaveBeenCalledOnce();
  expect(sharedDispose).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledExactlyOnceWith(privateMap.image);
  expect(await alive.acquire("hit")).toBe(survivor);
  alive.dispose();
  await Promise.resolve();
  expect(sharedDispose).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledTimes(2);
  const reload = await dead.acquire("hit");
  expect(reload.source.uuid).not.toBe(x.source.uuid);
  expect(reload.image.src).toBe(survivor.image.src);
  expect(reload.colorSpace).toBe(THREE.SRGBColorSpace);
  dead.dispose();
});

it("does not evict a successful retry when the failed owner leaves", async () => {
  const failed = new BossArt(async () => { throw Error("decode"); });
  await expect(failed.acquire("retry")).rejects.toThrow("decode");
  const next = new BossArt(async () => new THREE.Texture()), other = new BossArt();
  const texture = await next.acquire("retry");
  failed.dispose();
  expect((await other.acquire("retry")).source.uuid).toBe(texture.source.uuid);
  next.dispose(); other.dispose();
});

it("keeps all three sword sigils until both ground and caster leave", async () => {
  const loader = vi.spyOn(THREE.TextureLoader.prototype, "load").mockImplementation((url, done) => {
    const texture = new THREE.Texture(); texture.name = url;
    queueMicrotask(() => done?.(texture));
    return texture;
  });
  try {
    const caster = createFormation({ element: "sword", radiusM: 3 });
    const ground = acquireSwordSigils();
    await ground.ready;
    const maps = [ground.core, ground.blades, ground.arcs];
    const dispose = maps.map(t => vi.spyOn(t, "dispose"));
    for (const t of maps) expect([...caster.textures()].some(other => other.source.uuid === t.source.uuid)).toBe(true);
    caster.dispose();
    for (const spy of dispose) expect(spy).not.toHaveBeenCalled();
    ground.dispose(); ground.dispose();
    for (const spy of dispose) expect(spy).toHaveBeenCalledOnce();
    const reload = acquireSwordSigils();
    expect(reload.core.source.uuid).not.toBe(ground.core.source.uuid);
    expect(reload.core.name).toBe(ground.core.name);
    reload.dispose();
  } finally { loader.mockRestore(); }
});

it("xg54 lets the same boss retry a failed map and join the new owner", async () => {
  const load = vi.fn(async () => new THREE.Texture()).mockRejectedValueOnce(Error("offline"));
  const first = new BossArt(load), next = new BossArt(load);
  try {
    await expect(first.acquire("xg54-map")).rejects.toThrow("offline");
    const fresh = await next.acquire("xg54-map");
    const retry = await first.acquire("xg54-map");
    expect(retry.source).toBe(fresh.source);
    expect(load).toHaveBeenCalledTimes(2);
  } finally { first.dispose(); next.dispose(); }
});
