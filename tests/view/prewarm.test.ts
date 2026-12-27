import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import type { Renderer3D } from "../../src/view/renderer";
import { beginSceneWarmup } from "../../src/view/prewarm";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function fixture() {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  vi.stubGlobal("HTMLImageElement", class {});
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const texture = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  const material = new THREE.MeshBasicMaterial({ map: texture });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, 2);
  mesh.count = 0; mesh.visible = false; scene.add(mesh);
  const target = new THREE.WebGLRenderTarget(20, 10, { type: THREE.HalfFloatType, samples: 4 });
  const gl = Object.assign(Object.create(THREE.WebGLRenderer.prototype) as THREE.WebGLRenderer, {
    extensions: { has: vi.fn(() => true) },
    initTexture: vi.fn(), compile: vi.fn(), compileAsync: vi.fn(async (object: THREE.Object3D, _camera: THREE.Camera) => object), render: vi.fn(),
    getRenderTarget: vi.fn(() => target), setRenderTarget: vi.fn(), getContext: vi.fn(() => ({ finish: vi.fn() })),
    properties: { get: vi.fn(() => ({ currentProgram: { getUniforms: vi.fn() } })) },
  });
  const view = { scene, camera, stage: { renderer: gl, composer: { readBuffer: target, passes: [] } } } as unknown as Renderer3D;
  return { view, gl, mesh, texture, target };
}

it("waits for chained image requests and warms hidden geometry without changing the live scene", async () => {
  const { view, gl, mesh, texture, target } = fixture();
  const manager = THREE.DefaultLoadingManager, start = manager.itemStart, end = manager.itemEnd;
  vi.useFakeTimers();
  const warm = beginSceneWarmup(view)!;
  manager.itemStart("xa29-model");
  const ready = warm();
  // Advance the animation frames explicitly while the first request is pending.
  await vi.advanceTimersByTimeAsync(8);
  expect(gl.compileAsync).not.toHaveBeenCalled();
  manager.itemStart("xa29-image"); manager.itemEnd("xa29-model"); manager.itemEnd("xa29-image");
  await vi.runAllTimersAsync();
  await ready;
  vi.useRealTimers();
  expect(gl.initTexture).toHaveBeenCalledExactlyOnceWith(texture);
  const snapshot = vi.mocked(gl.compileAsync).mock.calls[0]![0];
  const hidden = snapshot.children[0] as THREE.InstancedMesh;
  expect(hidden.visible).toBe(true); expect(hidden.count).toBe(1);
  expect(hidden.geometry).toBe(mesh.geometry); expect(hidden.material).toBe(mesh.material);
  expect(mesh.visible).toBe(false); expect(mesh.count).toBe(0);
  const warmTarget = vi.mocked(gl.setRenderTarget).mock.calls[0]![0]!;
  expect(warmTarget.texture.type).toBe(THREE.HalfFloatType); expect(warmTarget.samples).toBe(4);
  expect([warmTarget.width, warmTarget.height]).toEqual([20, 10]);
  expect([target.width, target.height]).toEqual([20, 10]);
  expect(gl.setRenderTarget).toHaveBeenLastCalledWith(target);
  expect(manager.itemStart).toBe(start); expect(manager.itemEnd).toBe(end);
});

it("without bloom (Low) compiles for the canvas: its colour space and tone mapping, not the composer's linear target", async () => {
  const { view, gl } = fixture();
  Object.assign(view.stage, { bloom: { enabled: false } });
  Object.assign(gl, { outputColorSpace: THREE.SRGBColorSpace, getDrawingBufferSize: (v: THREE.Vector2) => v.set(20, 10), getContext: vi.fn(() => ({ finish: vi.fn(), getContextAttributes: () => ({ antialias: true }) })) });
  await beginSceneWarmup(view)!();
  const target = vi.mocked(gl.setRenderTarget).mock.calls[0]![0]! as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean };
  // three.js reads this flag for the program key; null would do too, but would draw the snapshot on the visible canvas.
  expect(target.isXRRenderTarget).toBe(true); expect(target.texture.colorSpace).toBe(THREE.SRGBColorSpace);
  expect([target.width, target.height]).toEqual([20, 10]);
});

it("prepares phase-culled materials and restores their live visibility", async () => {
  const { view, gl, mesh } = fixture();
  const material = mesh.material as THREE.Material;
  material.visible = false;
  vi.mocked(gl.extensions.has).mockReturnValue(false);
  vi.mocked(gl.compile).mockImplementation(object => {
    expect(((object as THREE.Mesh).material as THREE.Material).visible).toBe(true);
    return new Set();
  });
  vi.mocked(gl.render).mockImplementation(scene => {
    expect(((scene.children[0] as THREE.Mesh).material as THREE.Material).visible).toBe(true);
  });
  await beginSceneWarmup(view)!();
  expect(material.visible).toBe(false);
});

it("draws empty instance pools offscreen without changing their live buffers or draw range", async () => {
  const { view, gl } = fixture();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.instanceCount = 0; geometry.setDrawRange(0, 0);
  view.scene.add(new THREE.Mesh(geometry, new THREE.ShaderMaterial()));
  let draws = 0, disposed = 0;
  geometry.addEventListener("dispose", () => disposed++);
  vi.mocked(gl.render).mockImplementation(object => {
    const warmed = (object.children[1] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
    expect(warmed).toBe(geometry);
    if (object.children[1]!.layers.mask !== 0) {
      expect(warmed.instanceCount).toBe(1); expect(warmed.drawRange.count).toBe(Infinity);
    } else {
      expect(warmed.instanceCount).toBe(0); expect(warmed.drawRange.count).toBe(0);
    }
    draws++;
  });
  await beginSceneWarmup(view)!();
  const scene = vi.mocked(gl.compileAsync).mock.calls[0]![0];
  const warmed = (scene.children[1] as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
  expect(warmed).toBe(geometry); expect(draws).toBe(2); expect(disposed).toBe(0);
  expect(geometry.instanceCount).toBe(0); expect(geometry.drawRange.count).toBe(0);
});

it("uploads original instance buffers and detaches them before clone disposal", async () => {
  const { view, gl, mesh } = fixture();
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(6), 3);
  const matrix = mesh.instanceMatrix, color = mesh.instanceColor;
  const cloneMatrix = vi.spyOn(matrix, "clone"), cloneColor = vi.spyOn(color, "clone");
  let deletedMatrix: THREE.InstancedBufferAttribute | undefined;
  vi.mocked(gl.render).mockImplementation(object => {
    const copy = object.children[0] as THREE.InstancedMesh;
    expect(copy.instanceMatrix).toBe(matrix); expect(copy.instanceColor).toBe(color);
    copy.addEventListener("dispose", () => { deletedMatrix = copy.instanceMatrix; });
  });
  await beginSceneWarmup(view)!();
  expect(deletedMatrix).toBeDefined(); expect(deletedMatrix).not.toBe(matrix);
  expect(mesh.instanceMatrix).toBe(matrix); expect(mesh.instanceColor).toBe(color);
  expect(mesh.count).toBe(0);
  expect(cloneMatrix).not.toHaveBeenCalled(); expect(cloneColor).not.toHaveBeenCalled();
});

it("submits one drawable at a time with the scene lighting and preserves the live layers", async () => {
  const { view, gl, mesh } = fixture();
  const child = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial());
  mesh.add(child);
  const light = new THREE.PointLight(); view.scene.add(light);
  vi.mocked(gl.extensions.has).mockReturnValue(false);
  vi.mocked(gl.compile).mockImplementation((object, camera, lighting) => {
    expect(object.children).toEqual([]); expect(camera).toBe(view.camera);
    expect(lighting!.children[1]).toBeInstanceOf(THREE.PointLight);
    return new Set();
  });
  vi.mocked(gl.render).mockImplementation(scene => {
    const shown: THREE.Object3D[] = [];
    scene.traverse((object: THREE.Object3D) => { if ((object as THREE.Mesh).material && object.layers.test(view.camera.layers)) shown.push(object); });
    expect(shown).toHaveLength(1);
    expect(mesh.layers.mask).toBe(1); expect(child.layers.mask).toBe(1);
  });
  await beginSceneWarmup(view)!();
  expect(gl.compile).toHaveBeenCalledTimes(2); expect(gl.render).toHaveBeenCalledTimes(2);
  expect(mesh.children).toEqual([child]); expect(mesh.visible).toBe(false);
});

it("restores an empty pool after a failed GPU draw", async () => {
  const { view, gl } = fixture();
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.instanceCount = 0; geometry.setDrawRange(3, 0);
  view.scene.add(new THREE.Mesh(geometry, new THREE.ShaderMaterial()));
  vi.mocked(gl.render).mockImplementation(() => { throw new Error("draw failed"); });
  await expect(beginSceneWarmup(view)!()).rejects.toThrow("draw failed");
  expect(geometry.instanceCount).toBe(0); expect(geometry.drawRange).toEqual({ start: 3, count: 0 });
});

it("prepares disabled post passes and separate screen overlays without enabling them", async () => {
  const { view, gl } = fixture();
  const material = new THREE.ShaderMaterial(), getUniforms = vi.fn();
  const pass = { material, enabled: false };
  view.stage.composer.passes.push(pass as never);
  gl.properties = { get: (m: unknown) => ({ currentProgram: { getUniforms: m === material ? getUniforms : vi.fn() } }) } as never;
  view.prewarmOverlays = vi.fn(async () => {});
  await beginSceneWarmup(view)!();
  expect(gl.compileAsync).toHaveBeenCalledTimes(3);
  expect(getUniforms).toHaveBeenCalledTimes(2);
  expect(pass.enabled).toBe(false);
  expect(view.prewarmOverlays).toHaveBeenCalledOnce();
});

it("warms the actual post pass with separate HDR buffers and restores its input and screen state", async () => {
  const { view, gl, target, texture } = fixture();
  const material = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: texture } } });
  const pass = { material, enabled: false, renderToScreen: true,
    render: vi.fn((_gl: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) => {
      expect(pass.renderToScreen).toBe(false);
      expect(write).not.toBe(read); expect(read).not.toBe(target);
      expect(read.texture.type).toBe(THREE.HalfFloatType); expect(write.samples).toBe(4);
      material.uniforms.tDiffuse!.value = read.texture;
    }) };
  view.stage.composer.passes.push(pass as never);
  await beginSceneWarmup(view)!();
  expect(pass.render).toHaveBeenCalledOnce(); expect(pass.enabled).toBe(false);
  expect(pass.renderToScreen).toBe(true); expect(material.uniforms.tDiffuse!.value).toBe(texture);
});

it("warms a hidden sprite outside the camera without changing its live visibility or culling", async () => {
  const { view, gl } = fixture();
  const sprite = new THREE.Sprite(); sprite.visible = false; sprite.position.x = 10000; view.scene.add(sprite);
  await beginSceneWarmup(view)!();
  const scene = vi.mocked(gl.compileAsync).mock.calls[0]![0];
  expect(scene.children[1]!.visible).toBe(true); expect(scene.children[1]!.frustumCulled).toBe(false);
  expect(sprite.visible).toBe(false); expect(sprite.frustumCulled).toBe(true);
});

it("restores loading hooks after overlapping restart preparation and a failed compile", async () => {
  const first = fixture(), next = fixture();
  vi.mocked(first.gl.compileAsync).mockRejectedValueOnce(new Error("compile failed"));
  const manager = THREE.DefaultLoadingManager, start = manager.itemStart;
  const a = beginSceneWarmup(first.view)!, b = beginSceneWarmup(next.view)!;
  const results = await Promise.allSettled([a(), b()]);
  expect(results.map(r => r.status)).toEqual(["rejected", "fulfilled"]);
  expect(manager.itemStart).toBe(start);
  expect(first.mesh.visible).toBe(false); expect(next.mesh.count).toBe(0);
});

it("prepares restored ward lighting offscreen without enabling the live lights", async () => {
  const { view, gl } = fixture();
  const warm = new THREE.PointLight(), teal = new THREE.PointLight();
  warm.name = "open-ward-warm"; teal.name = "open-ward-teal";
  warm.visible = teal.visible = false; view.scene.add(warm, teal);
  const variants: boolean[][] = [];
  vi.mocked(gl.render).mockImplementation(scene => {
    variants.push([scene.getObjectByName(warm.name)!.visible, scene.getObjectByName(teal.name)!.visible]);
    expect(warm.visible).toBe(false); expect(teal.visible).toBe(false);
  });
  await beginSceneWarmup(view)!();
  expect(variants).toEqual([[false, false], [true, true]]);
  expect(gl.compileAsync).toHaveBeenCalledTimes(2);
  expect(warm.visible).toBe(false); expect(teal.visible).toBe(false);
});

it("prepares hidden ward lighting when preparation precedes the first presenter update", async () => {
  const { view, gl } = fixture();
  const light = new THREE.PointLight(); light.name = "open-ward-warm"; view.scene.add(light);
  await beginSceneWarmup(view)!();
  expect(gl.compileAsync).toHaveBeenCalledTimes(2);
  expect(light.visible).toBe(true);
});

it("keeps live state intact when preparing the second lighting variant fails", async () => {
  const { view, gl, mesh, target } = fixture();
  const light = new THREE.PointLight(); light.name = "open-ward-warm"; view.scene.add(light);
  vi.mocked(gl.compileAsync).mockResolvedValueOnce(view.scene).mockRejectedValueOnce(new Error("compile failed"));
  await expect(beginSceneWarmup(view)!()).rejects.toThrow("compile failed");
  expect(light.visible).toBe(true);
  expect(mesh.visible).toBe(false);
  expect(mesh.count).toBe(0);
  expect(gl.setRenderTarget).toHaveBeenLastCalledWith(target);
});

it("includes the hero presence rim when warming mixed initial light states", async () => {
  const { view, gl } = fixture();
  const ward = new THREE.PointLight(); ward.name = "open-ward-warm";
  const player = new THREE.Group(); player.name = "player";
  const presence = new THREE.Group(); presence.name = "fx-presence-kit"; presence.visible = false;
  const rim = new THREE.PointLight(); rim.name = "test-rim";
  presence.add(rim); player.add(presence); view.scene.add(ward, player);
  const variants: boolean[][] = [];
  vi.mocked(gl.render).mockImplementation(scene => {
    variants.push([scene.getObjectByName(ward.name)!.visible, scene.getObjectByName(rim.name)!.visible]);
  });
  await beginSceneWarmup(view)!();
  expect(variants).toEqual([[true, false], [false, false], [true, true]]);
  expect(ward.visible).toBe(true); expect(rim.visible).toBe(true); expect(presence.visible).toBe(false);
});

it.each([false, true])("restores boss surfaces after preparing the death fade (failure=%s)", async fail => {
  const { view, gl, mesh, target } = fixture();
  const boss = new THREE.Group(); boss.name = "boss-model-taotie"; boss.add(mesh); view.scene.add(boss);
  const material = mesh.material as THREE.MeshBasicMaterial;
  const variants: boolean[] = [];
  vi.mocked(gl.render).mockImplementation(() => {
    variants.push(material.transparent);
    if (fail && material.transparent) throw new Error("fade draw failed");
  });
  const ready = beginSceneWarmup(view)!();
  if (fail) await expect(ready).rejects.toThrow("fade draw failed"); else await ready;
  expect(variants).toEqual([false, true]);
  expect(material.transparent).toBe(false); expect(material.opacity).toBe(1);
  expect(mesh.visible).toBe(false); expect(mesh.count).toBe(0);
  expect(gl.setRenderTarget).toHaveBeenLastCalledWith(target);
});


it("prepares the screen color-space variant without drawing it and restores the target on failure", async () => {
  const { view, gl, target } = fixture();
  const material = new THREE.ShaderMaterial();
  view.stage.composer.passes.push({ material, enabled: false } as never);
  let current: THREE.WebGLRenderTarget | null = target;
  vi.mocked(gl.setRenderTarget).mockImplementation(value => { current = value; });
  const compiledTargets: (THREE.WebGLRenderTarget | null)[] = [];
  vi.mocked(gl.compileAsync).mockImplementation(async object => {
    if ((object as THREE.Mesh).material === material) {
      compiledTargets.push(current);
      if (current === null) throw new Error("screen compile failed");
    }
    return object;
  });
  vi.mocked(gl.render).mockImplementation(() => { expect(current).not.toBeNull(); });
  await expect(beginSceneWarmup(view)!()).rejects.toThrow("screen compile failed");
  expect(compiledTargets).toHaveLength(2);
  expect(compiledTargets[0]).toBeInstanceOf(THREE.WebGLRenderTarget);
  expect(compiledTargets[1]).toBeNull();
  expect(current).toBe(target);
});


it("xa141 compiles every hidden boss material and draws it before the loading fence", async () => {
  const { view, gl } = fixture();
  const root = new THREE.Group(); root.name = "boss-model-xiangliu"; root.visible = false;
  const materials = [new THREE.MeshStandardMaterial(), new THREE.MeshBasicMaterial(),
    new THREE.ShaderMaterial(), new THREE.ShaderMaterial({ transparent: true })];
  const geometry = new THREE.PlaneGeometry();
  geometry.clearGroups(); geometry.addGroup(0, 3, 0); geometry.addGroup(3, 3, 1);
  root.add(new THREE.Mesh(geometry, materials.slice(0, 2)));
  const hidden = new THREE.Group(); hidden.visible = false;
  for (const material of materials.slice(2)) {
    material.visible = false;
    hidden.add(new THREE.Mesh(new THREE.PlaneGeometry(), material));
  }
  root.add(hidden); view.scene.add(root);
  const compiled = new Set<THREE.Material>(), drawn = new Set<THREE.Material>();
  let completeBossDraw = false;
  vi.mocked(gl.extensions.has).mockReturnValue(false);
  vi.mocked(gl.compile).mockImplementation(object => {
    const material = (object as THREE.Mesh).material;
    for (const m of Array.isArray(material) ? material : [material]) compiled.add(m);
    return new Set();
  });
  vi.mocked(gl.render).mockImplementation((scene, camera) => {
    const inDraw = new Set<THREE.Material>();
    scene.traverseVisible((object: THREE.Object3D) => {
      if (!(object instanceof THREE.Mesh) || !object.layers.test(camera.layers)) return;
      for (const m of Array.isArray(object.material) ? object.material : [object.material]) if (m.visible) { drawn.add(m); inDraw.add(m); }
    });
    if (materials.every(material => inDraw.has(material))) completeBossDraw = true;
  });
  const finish = vi.fn(() => {
    for (const material of materials) { expect(compiled.has(material)).toBe(true); expect(drawn.has(material)).toBe(true); }
  });
  vi.mocked(gl.getContext).mockReturnValue({ finish });
  await beginSceneWarmup(view)!();
  expect(finish).toHaveBeenCalledOnce();
  expect(completeBossDraw).toBe(true);
  expect(root.visible).toBe(false); expect(hidden.visible).toBe(false);
  for (const m of materials.slice(2)) expect(m.visible).toBe(false);
});


it("xa141 resolves every linked material program, including non-current lighting variants", async () => {
  const { view, gl } = fixture();
  const programs = Array.from({ length: 4 }, () => ({ getUniforms: vi.fn() }));
  vi.mocked(gl.properties.get).mockImplementation(() => ({
    currentProgram: programs[3]!, programs: new Map(programs.map((program, i) => [String(i), program])),
  }));
  await beginSceneWarmup(view)!();
  for (const program of programs) expect(program.getUniforms).toHaveBeenCalled();
});

it.each(["no extension", "no compileAsync"])("warms each group in order before ready (%s)", async mode => {
  const { view, gl, mesh, texture } = fixture();
  if (mode === "no extension") vi.mocked(gl.extensions.has).mockReturnValue(false);
  else Object.defineProperty(gl, "compileAsync", { value: undefined });
  const second = texture.clone();
  const mat = new THREE.MeshBasicMaterial({ map: second, alphaMap: texture });
  view.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(), mat));
  const compiled: THREE.Material[] = [];
  vi.mocked(gl.compile).mockImplementation(object => {
    compiled.push((object as THREE.Mesh).material as THREE.Material);
    return new Set();
  });
  let release!: () => void;
  const last = new Promise<void>(resolve => { release = resolve; });
  let entered!: () => void;
  const pending = new Promise<void>(resolve => { entered = resolve; });
  view.prewarmOverlays = () => { entered(); return last; };
  let ready = false;
  const done = beginSceneWarmup(view)!().then(() => { ready = true; });
  await pending;
  expect(ready).toBe(false);
  expect(vi.mocked(gl.initTexture).mock.calls.map(([t]) => t)).toEqual([texture, second]);
  expect(compiled).toEqual([mesh.material, mat]);
  release();
  await done;
  expect(ready).toBe(true);
});

it("does not retain retired skill surfaces or their warp targets in a boss warm-up", async () => {
  const { view, mesh, gl, target } = fixture();
  const original = mesh.material, boss = new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
  boss.name = "boss-model-taotie";
  view.scene.add(boss);
  const pass = { scene: new THREE.Scene(), camera: view.camera, material: new THREE.ShaderMaterial(), target, render: vi.fn() };
  view.stage.composer.passes.push(pass as unknown as typeof view.stage.composer.passes[number]);
  await beginSceneWarmup(view, true)!();
  // Only the boss's own surfaces are linked and drawn, solid and faded; the copy holds nothing of the retired skill.
  expect(gl.compileAsync).not.toHaveBeenCalled();
  expect(vi.mocked(gl.compile).mock.calls.map(([object]) => (object as THREE.Mesh).material)).toEqual([boss.material, boss.material]);
  const copy = vi.mocked(gl.compile).mock.calls[0]![2]!;
  expect((copy as THREE.Scene).children.map((child: THREE.Object3D) => child.name)).toEqual(["boss-model-taotie"]);
  expect(gl.render).toHaveBeenCalledTimes(2);
  expect(boss.material.transparent).toBe(false);
  expect(mesh.material).toBe(original);
  expect(pass.render).not.toHaveBeenCalled();
});
