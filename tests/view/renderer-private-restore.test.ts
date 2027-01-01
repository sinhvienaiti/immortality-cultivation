import * as T from "three";
import { afterEach, expect, it, vi } from "vitest";
import { DamageAtlas } from "../../src/view/damage-atlas";
import { DamageRow } from "../../src/view/damage-numbers";
import { createRenderer } from "../../src/view/renderer";
import { recoverable, releasePicture, restorePictures } from "../../src/view/texture-budget";
import { Generations } from "./lifecycle/generations";

afterEach(() => vi.unstubAllGlobals());

function open() {
  vi.stubGlobal("HTMLCanvasElement", Generations);
  vi.stubGlobal("self", { cancelAnimationFrame() {} });
  const canvas = new Generations();
  const view = createRenderer(canvas as unknown as HTMLCanvasElement, "high");
  return { canvas, view, gl: view.stage.renderer };
}

function check(canvas: Generations) {
  const all = [...canvas.handles.values()];
  expect(all.flatMap(h => h.drops.filter(d => d.lost || d.epoch !== h.born).map(d => [h.kind, h.born, d.epoch]))).toEqual([]);
  expect(all.every(h => h.drops.length <= 1)).toBe(true);
  // Only WebGLState's four default textures survive the last generation.
  expect(all.filter(h => h.born === canvas.epoch && !h.drops.length).map(h => h.kind)).toEqual(Array(4).fill("Texture"));
}

it.each([0, 1, 2])("retires the atlas even when only warmed before %i restores", async losses => {
  const { canvas, view, gl } = open();
  vi.stubGlobal("Image", class { width = 1; height = 1; async decode() {} });
  const atlas = new DamageAtlas();
  const remove = view.addOverlay(atlas);
  try {
    canvas.phase = "overlay";
    await view.prewarmOverlays!();
    expect(gl.info.memory.textures).toBe(1);
    for (let i = 0; i < losses; i++) canvas.recover();
  } finally {
    remove();
    atlas.dispose();
    view.dispose();
  }
  const textures = [...canvas.handles.values()].filter(h => h.phase === "overlay" && h.kind === "Texture" && h.born === 0);
  expect(textures).toHaveLength(1);
  expect(textures[0]!.drops).toHaveLength(losses ? 0 : 1);
  check(canvas);
});

it("redraws the same damage overlay after two restores and retires the last upload", async () => {
  const { canvas, view, gl } = open();
  vi.stubGlobal("Image", class { width = 1; height = 1; async decode() {} });
  const driver = canvas.getContext();
  Object.assign(driver, {
    getProgramParameter: (_: unknown, key: number) => key === driver.LINK_STATUS ? true : key === driver.ACTIVE_UNIFORMS ? 1 : 0,
    getActiveUniform: () => ({ name: "atlas", type: 0x8b5e, size: 1 }),
  });
  const atlas = new DamageAtlas();
  const remove = view.addOverlay(atlas);
  const row = new DamageRow();
  row.label(7, true);
  row.alpha = 1;
  row.size = 4;
  atlas.small(row);
  try {
    await view.prewarmOverlays!();
    for (let epoch = 0; epoch <= 2; epoch++) {
      if (epoch) canvas.recover();
      const before = canvas.draws;
      atlas.draw(gl, 8, 8);
      expect(canvas.draws).toBe(before + 1);
      expect(gl.info.memory).toEqual({ textures: 1, geometries: 1 });
    }
  } finally {
    remove();
    atlas.dispose();
    view.dispose();
  }
  check(canvas);
});

it.each([0, 1, 2])("retires a private scene across %i restores and returns its last upload", losses => {
  const { canvas, gl, view } = open();
  const scene = new T.Scene();
  const mesh = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial());
  mesh.frustumCulled = false;
  scene.add(mesh);
  const owner = vi.fn();
  mesh.geometry.addEventListener("dispose", owner);
  try {
    for (let i = 0; i <= losses; i++) {
      if (i) canvas.recover();
      gl.render(scene, view.camera);
      expect(gl.info.memory.geometries).toBe(1);
    }
    expect(owner).not.toHaveBeenCalled();
  } finally {
    mesh.geometry.dispose();
    mesh.material.dispose();
    view.dispose();
  }
  expect(owner).toHaveBeenCalledOnce();
  check(canvas);
});

it("returns only the final restorePictures upload even without a scene", async () => {
  const { canvas, gl, view } = open();
  const load = async () => new T.DataTexture(new Uint8Array(4), 1, 1);
  const pic = recoverable(await load(), load);
  pic.needsUpdate = true;
  const uploads = [];
  try {
    gl.initTexture(pic);
    releasePicture(pic, gl);
    for (let i = 0; i <= 2; i++) {
      if (i) {
        canvas.recover();
        await restorePictures(gl);
      }
      const handle = (gl.properties.get(pic) as { __webglTexture: object }).__webglTexture;
      uploads.push(canvas.handles.get(handle)!);
    }
  } finally {
    pic.dispose();
    view.dispose();
  }
  expect(uploads.map(h => h.born)).toEqual([0, 1, 2]);
  expect(uploads.map(h => h.drops.map(d => d.epoch))).toEqual([[], [], [2]]);
  check(canvas);
});

it("forgets bone and onBeforeCompile samplers uploaded implicitly in a private draw", () => {
  const { canvas, view, gl } = open();
  // Report a bone sampler and a sampler array so Three uploads the maps itself.
  const driver = canvas.getContext();
  Object.assign(driver, {
    getProgramParameter: (_: unknown, key: number) => key === driver.LINK_STATUS ? true : key === driver.ACTIVE_UNIFORMS ? 2 : 0,
    getActiveUniform: (_: unknown, index: number) => index
      ? { name: "pictures[0]", type: 0x8b5e, size: 2 }
      : { name: "boneTexture", type: 0x8b5e, size: 1 },
  });
  const maps = [1, 2].map(() => new T.DataTexture(new Uint8Array(4), 1, 1));
  for (const t of maps) t.needsUpdate = true;
  const mesh = new T.SkinnedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial());
  mesh.geometry.setAttribute("skinIndex", new T.Uint16BufferAttribute(new Uint16Array(16), 4));
  mesh.geometry.setAttribute("skinWeight", new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  mesh.bind(new T.Skeleton([new T.Bone()]));
  mesh.material.onBeforeCompile = shader => { shader.uniforms.pictures = { value: maps }; };
  mesh.frustumCulled = false;
  try {
    gl.render(mesh, view.camera);
    expect(gl.info.memory.textures).toBe(3);
    canvas.recover();
  } finally {
    mesh.skeleton.dispose();
    for (const t of maps) t.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
    view.dispose();
  }
  check(canvas);
});
