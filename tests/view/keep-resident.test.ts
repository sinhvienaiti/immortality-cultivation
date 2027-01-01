import * as THREE from "three";
import { afterEach, expect, it, vi } from "vitest";
import { keepResident } from "../../src/view/keep-resident";

afterEach(() => vi.unstubAllGlobals());

it("draws one hidden mesh offscreen with the live lights, restores every state, and stops once shown", () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const light = new THREE.DirectionalLight(); scene.add(light);
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const inner = new THREE.Group(); inner.visible = false; root.add(inner);
  const material = new THREE.MeshStandardMaterial(); material.visible = false;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material); inner.add(mesh);
  const hook = vi.fn(); scene.onBeforeRender = hook;
  const live = new THREE.WebGLRenderTarget(8, 4), previous = new THREE.WebGLRenderTarget(2, 2);
  const seen: unknown[] = [];
  const gl = {
    shadowMap: { autoUpdate: true },
    getRenderTarget: vi.fn(() => previous),
    setRenderTarget: vi.fn(),
    render: vi.fn((s: THREE.Scene, c: THREE.Camera) => {
      seen.push({ root: root.visible, inner: inner.visible, material: material.visible, mesh: mesh.layers.test(c.layers),
        light: light.layers.test(c.layers), hook: s.onBeforeRender === hook, shadows: gl.shadowMap.autoUpdate });
    }),
  } as unknown as THREE.WebGLRenderer;
  keepResident(gl, scene, camera, root, live, 2);
  frames.shift()!(0); // frame 1: skipped by stride
  expect(gl.render).not.toHaveBeenCalled();
  frames.shift()!(0); // frame 2: one offscreen draw
  expect(seen).toEqual([{ root: true, inner: true, material: true, mesh: true, light: true, hook: false, shadows: false }]);
  const target = (gl.setRenderTarget as ReturnType<typeof vi.fn>).mock.calls[0]![0] as THREE.WebGLRenderTarget;
  expect(target).not.toBe(live); expect(target.width).toBe(8);
  expect(gl.setRenderTarget).toHaveBeenLastCalledWith(previous);
  expect([root.visible, inner.visible, material.visible, gl.shadowMap.autoUpdate, scene.onBeforeRender]).toEqual([false, false, false, true, hook]);
  expect(camera.layers.mask).toBe(1);
  expect(light.layers.isEnabled(31) || mesh.layers.isEnabled(31)).toBe(false);
  root.visible = true;
  frames.shift()!(0);
  expect(frames).toHaveLength(0);
});

it("draws into a copy of the canvas where the scene goes straight to it, so the model keeps one set of programs", () => {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const scene = new THREE.Scene(), root = new THREE.Group(); root.visible = false; scene.add(root);
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));
  const targets: (THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean })[] = [];
  const gl = { shadowMap: {}, outputColorSpace: THREE.SRGBColorSpace, getDrawingBufferSize: (v: THREE.Vector2) => v.set(8, 4), getContextAttributes: () => ({ antialias: false }),
    getRenderTarget: () => null, setRenderTarget: (t: THREE.WebGLRenderTarget | null) => { if (t) targets.push(t); }, render: () => {} } as unknown as THREE.WebGLRenderer;
  let straight = true;
  const stop = keepResident(gl, scene, new THREE.PerspectiveCamera(), root, new THREE.WebGLRenderTarget(8, 4), 1, () => straight);
  frames.shift()!(0); frames.shift()!(0);
  expect(targets[0]).toBe(targets[1]); expect([targets[0]!.isXRRenderTarget, targets[0]!.texture.colorSpace, targets[0]!.width, targets[0]!.samples]).toEqual([true, THREE.SRGBColorSpace, 8, 0]);
  straight = false; frames.shift()!(0); // the player raised the quality
  expect(targets[2]!.isXRRenderTarget).toBeFalsy(); expect(targets[2]!.texture.colorSpace).toBe(THREE.NoColorSpace);
  stop();
});
