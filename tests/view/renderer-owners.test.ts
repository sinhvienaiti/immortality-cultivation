import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { createRenderer } from "../../src/view/renderer";
import { createSkillStage } from "../../src/view/skill-stage";
import { forMatch } from "../../src/view/match-resources";
import { RefractPass, Streak } from "../../src/view/skills/forge/light-sword-kit";
import { SwordAtlases } from "../../src/view/skills/sword-atlases";
import { Canvas } from "./lifecycle/canvas";

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it.each([0, 1])("returns only renderer %i's shared handles and leaves the peer warm", async first => {
  vi.stubGlobal("HTMLCanvasElement", Canvas);
  vi.stubGlobal("self", { cancelAnimationFrame() {} });
  vi.spyOn(T.TextureLoader.prototype, "load").mockImplementation((_url, done) => {
    const t = new T.DataTexture(new Uint8Array(4), 1, 1);
    t.needsUpdate = true;
    queueMicrotask(() => done?.(t as never));
    return t as never;
  });
  const t = new T.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  const material = new T.MeshBasicMaterial({ map: t });
  const unrelated = vi.fn();
  material.addEventListener("dispose", unrelated);
  const open = async () => {
    const view = createRenderer(new Canvas() as unknown as HTMLCanvasElement, "high");
    const stage = createSkillStage(view), gl = view.stage.renderer;
    forMatch(t); forMatch(material);
    const atlas = new SwordAtlases(), card = await atlas.acquire("card").ready;
    const pass = new RefractPass(view.camera);
    stage.mount(pass);
    const streak = new Streak(new T.Group(), pass.scene, "wake", 1);
    const shape = streak.warp!.geometry;
    const mesh = new T.Mesh(shape, material);
    mesh.frustumCulled = false;
    const draw = () => {
      gl.compile(mesh, view.camera);
      gl.initTexture(t); gl.initTexture(card);
      gl.render(mesh, view.camera);
      view.stage.bloom.fsQuad.material = material;
      view.stage.bloom.fsQuad.render(gl);
    };
    draw();
    return { gl, card, shape, draw, close() {
      atlas.dispose(); streak.mesh.material.dispose(); streak.warp!.material.dispose();
      pass.target.dispose(); pass.material.dispose();
      stage.dispose(); view.dispose(); view.dispose();
    } };
  };
  const pair = [await open(), await open()];
  const gone = pair[first]!, live = pair[1 - first]!;
  const before = { ...live.gl.info.memory };
  expect(before).toEqual({ textures: 2, geometries: 2 });
  expect(gone.shape === live.shape && gone.card === live.card).toBe(true);
  const program = live.gl.properties.get(material);
  const map = live.gl.properties.get(t), card = live.gl.properties.get(live.card);
  try {
    gone.close();
    expect.soft(gone.gl.info.memory).toEqual({ textures: 0, geometries: 0 });
    expect.soft(gone.gl.info.programs).toHaveLength(0);
    expect.soft(live.gl.info.memory).toEqual(before);
    expect.soft(unrelated).not.toHaveBeenCalled();
    live.draw();
    expect(live.gl.properties.get(material)).toBe(program);
    expect(live.gl.properties.get(t)).toBe(map);
    expect(live.gl.properties.get(live.card)).toBe(card);
    expect(live.gl.info.memory).toEqual(before);
  } finally { live.close(); }
  expect(unrelated).toHaveBeenCalledOnce();
  expect(live.gl.info.memory).toEqual({ textures: 0, geometries: 0 });
});
