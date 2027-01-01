import * as T from "three";
import { expect, it, vi } from "vitest";
import { loadTaotieModel } from "../../src/view/taotie-boss";
import { gameImages } from "../../src/view/game-assets";
import { arena, fixtures } from "./lifecycle/exit";

fixtures();

it("detaches scene hooks and layers while a film card is still pending", async () => {
  const f = arena(), abort = new AbortController();
  const disc = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial());
  disc.name = "open-formation-disc";
  f.renderer.scene.add(disc);
  const before = f.counts(), hook = disc.onBeforeRender;
  let release!: () => void, started!: () => void;
  const hold = new Promise<void>(r => { release = r; });
  const seen = new Promise<void>(r => { started = r; });
  const image = gameImages.loadAsync;
  const spy = vi.spyOn(gameImages, "loadAsync").mockImplementation(async url => {
    if (f.layer.getObjectByName("taotie-films")) { started(); await hold; }
    return image(url);
  });
  const job = loadTaotieModel(f.renderer, () => false, abort.signal);
  try {
    await Promise.race([seen, job.then(() => { throw Error("missed film load"); })]);
    expect(f.counts().passes).toBeGreaterThan(before.passes);
    expect(disc.onBeforeRender).not.toBe(hook);
    abort.abort();
    const { objects, listeners, passes } = f.counts();
    expect({ objects, listeners, passes }).toEqual({ objects: before.objects, listeners: before.listeners, passes: before.passes });
    expect(disc.onBeforeRender).toBe(hook);
  } finally {
    release(); spy.mockRestore();
    (await job).dispose();
    disc.removeFromParent(); disc.geometry.dispose(); disc.material.dispose(); f.dispose();
  }
});

it("removes the hidden kit and devour layer when the first link fails", async () => {
  const f = arena(), before = f.counts();
  const compile = vi.spyOn(f.gl, "compile").mockImplementationOnce(() => { throw Error("link failed"); });
  try {
    await expect(loadTaotieModel(f.renderer)).rejects.toThrow("link failed");
    expect(f.counts().objects).toBe(before.objects);
  } finally { compile.mockRestore(); f.dispose(); }
});

it("never mounts an already cancelled boss on the next scene", async () => {
  const f = arena(), add = vi.spyOn(f.renderer.scene, "add");
  try {
    const model = await loadTaotieModel(f.renderer, () => false, AbortSignal.abort());
    model.dispose();
    expect(add.mock.calls.flat().map(o => o.name).filter(n => n.startsWith("taotie-"))).toEqual([]);
  } finally { add.mockRestore(); f.dispose(); }
});
