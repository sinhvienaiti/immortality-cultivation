import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { beginSceneWarmup } from "../../src/view/prewarm";
import { createSkillStage } from "../../src/view/skill-stage";
import { createRenderer } from "../../src/view/renderer";
import { Generations } from "./lifecycle/generations";

afterEach(() => vi.unstubAllGlobals());

const cases: [number, boolean][] = [[0, false], [1, false], [2, false], [1, true]];
it.each(cases)("retires buffers after %i restores (warm copy only: %s)", async (losses, warmOnly) => {
  vi.stubGlobal("HTMLCanvasElement", Generations);
  vi.stubGlobal("self", { cancelAnimationFrame() {} });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queueMicrotask(() => cb(0)));
  const canvas = new Generations(), life = new AbortController();
  const view = createRenderer(canvas as unknown as HTMLCanvasElement, "high");
  const stage = createSkillStage(view);
  const { renderer, composer } = view.stage;
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial(), 1);
  mesh.frustumCulled = false;
  mesh.setColorAt(0, new T.Color());
  const other = vi.fn();
  mesh.addEventListener("dispose", other);
  view.scene.add(mesh);
  const draw = () => {
    for (const target of [composer.renderTarget1, composer.renderTarget2]) renderer.setRenderTarget(target);
    renderer.render(mesh, view.camera);
    renderer.setRenderTarget(null);
    view.stage.render(1 / 60);
  };
  try {
    await beginSceneWarmup(view, false, undefined, life.signal)!();
    // A detached pool can leave only the snapshot with an upload.
    if (warmOnly) mesh.removeFromParent();
    else draw();
    for (let i = 0; i < losses; i++) {
      canvas.recover();
      if (!warmOnly) draw();
    }
    expect(other).not.toHaveBeenCalled();
    canvas.phase = "abort";
    life.abort();
    canvas.phase = "owner";
    mesh.dispose();
    if (warmOnly) { mesh.geometry.dispose(); mesh.material.dispose(); }
    expect(other).toHaveBeenCalledOnce();
  } finally {
    canvas.phase = "close";
    stage.dispose();
    view.dispose();
  }
  const all = [...canvas.handles.values()];
  for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
    const uploads = all.filter(h => h.data === attribute.array);
    expect(uploads).toHaveLength(warmOnly ? 1 : losses + 1);
    expect.soft(uploads.map(h => h.drops.map(d => d.phase))).toEqual([
      ...Array(losses).fill([]), ...(warmOnly ? [] : [[losses ? "owner" : "abort"]]),
    ]);
  }
  expect.soft(all.flatMap(h => h.drops.filter(d => d.lost || d.epoch !== h.born).map(d => [h.kind, d.phase]))).toEqual([]);
  // WebGLState also owns four internal default textures per context.
  const current = all.filter(h => h.born === losses && h.kind !== "Texture");
  expect(current.every(h => h.drops.length === 1)).toBe(true);
  expect(all.filter(h => h.born === losses && h.kind === "Texture" && !h.drops.length)).toHaveLength(4);
  expect(renderer.info.memory).toEqual({ geometries: 0, textures: 0 });
});

it("forgets private targets across resize and repeated restores without disposing their owner", () => {
  vi.stubGlobal("HTMLCanvasElement", Generations);
  vi.stubGlobal("self", { cancelAnimationFrame() {} });
  const canvas = new Generations();
  const view = createRenderer(canvas as unknown as HTMLCanvasElement, "high");
  const gl = view.stage.renderer;
  const live = new T.WebGLRenderTarget(8, 8);
  const mask = new T.WebGLRenderTarget(8, 8);
  const owner = vi.fn();
  live.addEventListener("dispose", owner);
  try {
    for (let i = 0; i < 3; i++) {
      gl.initRenderTarget(mask);
      for (let n = 0; n < 3; n++) gl.setRenderTarget(live);
      gl.setRenderTarget(null);
      if (i === 0) {
        live.setSize(16, 16);
        gl.setRenderTarget(live);
        gl.setRenderTarget(null);
      }
      if (i < 2) canvas.recover();
    }
    expect(owner).toHaveBeenCalledOnce(); // resize only
  } finally {
    live.dispose();
    mask.dispose();
    view.dispose();
  }
  expect(owner).toHaveBeenCalledTimes(2);
  const all = [...canvas.handles.values()];
  expect(all.flatMap(h => h.drops.filter(d => d.lost || d.epoch !== h.born))).toEqual([]);
  const last = all.filter(h => h.born === canvas.epoch && h.kind === "Framebuffer");
  expect(last.filter(h => h.drops.length === 1).length).toBeGreaterThanOrEqual(2);
  expect(all.every(h => h.drops.length <= 1)).toBe(true);
  expect(gl.info.memory.textures).toBe(0);
});
