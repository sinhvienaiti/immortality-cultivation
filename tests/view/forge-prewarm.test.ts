import * as THREE from "three";
import { expect, it, vi } from "vitest";
import type { FrameInfo } from "../../src/app/contracts";
import type { World } from "../../src/content/types";
import { beginSceneWarmup, warmSkill } from "../../src/view/prewarm";
import type { Renderer3D } from "../../src/view/renderer";
import { MirrorView } from "../../src/view/skills/forge/mirror-view";
import { RefractPass as WallPass } from "../../src/view/skills/forge/light-sword-kit";
import { Inflow, RefractPass } from "../../src/view/skills/forge/sword-guard-v17-kit";
import type { SkillViewHost } from "../../src/view/skills/skill-views";

function fixture() {
  const camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene();
  const previous = new THREE.WebGLRenderTarget(), readBuffer = previous.clone(), writeBuffer = previous.clone();
  const group = new THREE.Group(), pass = new RefractPass(camera), wall = new WallPass(camera);
  group.visible = false;
  const flow = new Inflow(group, pass.scene);
  let target: THREE.WebGLRenderTarget | null = previous;
  const calls: { object: THREE.Object3D; camera: THREE.Camera; scene?: THREE.Scene; target: THREE.WebGLRenderTarget | null }[] = [];
  const renderer = {
    getRenderTarget: () => target,
    setRenderTarget: (next: THREE.WebGLRenderTarget | null) => { target = next; },
    compileAsync: vi.fn(async (object: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene) => {
      calls.push({ object, camera, scene, target });
      return object;
    }),
    render: vi.fn(),
  };
  const stage = { renderer, bloom: { enabled: true }, composer: { passes: [pass, wall], readBuffer, writeBuffer } };
  const view = { scene, camera, stage } as unknown as Renderer3D;
  return { group, view, stage, pass, wall, flow, calls, previous, renderer };
}

it("links mounted forge passes once on their own targets and restores the target before yielding", async () => {
  const { view, group, stage, pass, wall, renderer, previous, calls, flow } = fixture();
  const next = new THREE.WebGLRenderTarget();
  renderer.render.mockImplementation((object: THREE.Scene) => {
    if (object !== pass.scene) return;
    expect(renderer.getRenderTarget()).toBe(pass.target);
    expect(flow.warp.visible).toBe(true);
    expect(flow.warp.geometry.instanceCount).toBe(1);
  });
  const ready = warmSkill(view, group, [pass, wall, pass, new RefractPass(view.camera)]);
  expect(renderer.getRenderTarget()).toBe(previous);
  renderer.setRenderTarget(next);
  await ready;
  expect(renderer.getRenderTarget()).toBe(next);
  expect(calls).toHaveLength(5);
  expect(calls[0]!.target).toBe(stage.composer.readBuffer);
  expect(calls[0]!.scene).toBe(view.scene);
  for (const p of [pass, wall]) {
    const warp = calls.find(c => c.object === p.scene)!;
    expect(warp.target).toBe(p.target);
    expect(warp.camera).toBe(p.camera);
    expect(warp.scene).toBeUndefined();
    expect(calls.find(c => (c.object as THREE.Mesh).material === p.material)!.target).toBe(stage.composer.writeBuffer);
    expect(p.enabled).toBe(false);
  }
  expect(renderer.render).toHaveBeenCalledTimes(2);
  expect(flow.warp.visible).toBe(false);
  expect(flow.warp.geometry.instanceCount).toBe(0);
  expect(group.visible).toBe(false);
});

it("restores hidden pools and the caller's target on failure, and skips the chain on Low", async () => {
  const { view, group, stage, pass, renderer, previous, flow, calls } = fixture();
  renderer.render.mockImplementation(() => { throw Error("draw failed"); });
  await expect(warmSkill(view, group, [pass])).rejects.toThrow("draw failed");
  expect(renderer.getRenderTarget()).toBe(previous);
  expect(flow.warp.visible).toBe(false);
  expect(flow.warp.geometry.instanceCount).toBe(0);
  stage.bloom.enabled = false;
  calls.length = 0;
  await warmSkill(view, group, [pass]);
  expect(calls).toHaveLength(1);
  expect(calls[0]!.target).toBeNull();
});

it("warms the skinned copies and their warp on the first frame with a rig, before a cast", () => {
  const body = new THREE.Group(), layer = new THREE.Group(), warm = vi.fn(async () => {}), mount = vi.fn(), unmount = vi.fn();
  const host = { seat: 0, camera: new THREE.PerspectiveCamera(), layer, hero: () => body, reduced: () => false,
    stage: { mount, unmount, dim: { drop() {} } }, warm } as unknown as SkillViewHost;
  const mirror = new MirrorView(host), frame = () => mirror.frame({} as World, {} as FrameInfo);
  frame();
  expect(warm).not.toHaveBeenCalled();
  const hero = new THREE.SkinnedMesh();
  hero.bind(new THREE.Skeleton([new THREE.Bone()]));
  hero.boundingSphere = new THREE.Sphere(new THREE.Vector3(.1, 1, 0), 1.5);
  body.add(hero);
  frame(); frame();
  expect(mount).toHaveBeenCalledOnce();
  expect(warm).toHaveBeenCalledExactlyOnceWith(layer.getObjectByName("mirror-selves"), [], mount.mock.calls[0]![0]);
  expect(layer.getObjectByName("mirror-bodies")!.children[0]).toBeInstanceOf(THREE.SkinnedMesh);
  for (const copy of layer.getObjectByName("mirror-bodies")!.children as THREE.SkinnedMesh[]) {
    expect(copy.boundingSphere).toEqual(hero.boundingSphere);
    expect(copy.boundingSphere).not.toBe(hero.boundingSphere);
  }
  expect(mirror.live).toBe(false);
  mirror.dispose();
  expect(unmount).toHaveBeenCalledExactlyOnceWith(mount.mock.calls[0]![0]);
});

it.each([["mirror-selves", false], ["taotie-films", true]] as const)("draws hidden %s together and restores shared geometry", async (name, bossOnly) => {
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  try {
    const { view, group, stage, renderer, flow } = fixture();
    stage.composer.passes.length = 0;
    // Two meshes sharing the same empty instance pool.
    group.name = name;
    group.add(new THREE.Mesh(flow.mesh.geometry, flow.mesh.material));
    view.scene.add(group);
    Object.assign(renderer, {
      initTexture: vi.fn(), compile: vi.fn(), extensions: { has: () => true }, properties: { get: () => ({}) },
      getContext: () => ({ finish() {} }),
    });
    Object.setPrototypeOf(renderer, THREE.WebGLRenderer.prototype);
    renderer.render.mockImplementation((scene: THREE.Scene) => {
      expect(scene).not.toBe(view.scene);
      expect(group.visible).toBe(false);
      const copies = scene.getObjectByName(group.name)!.children;
      expect(copies.filter(c => c.visible && c.layers.test(view.camera.layers))).toHaveLength(2);
      expect(flow.mesh.geometry.instanceCount).toBe(1);
    });
    await beginSceneWarmup(view, bossOnly)!();
    expect(renderer.render).toHaveBeenCalledOnce();
    expect(flow.mesh.geometry.instanceCount).toBe(0);
    expect(flow.mesh.visible).toBe(false);
  } finally { vi.unstubAllGlobals(); }
});
