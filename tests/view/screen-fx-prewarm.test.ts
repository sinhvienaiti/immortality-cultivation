import * as THREE from "three";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { describe, expect, it, vi } from "vitest";
import { ScreenFx, type ScreenFxHost } from "../../src/view/screen-fx";

function fixture(drawMask = true) {
  const passes: Pass[] = [new OutputPass()];
  let mask: THREE.WebGLRenderTarget | null = null;
  const h = {
    composer: {
      passes,
      insertPass: (pass: Pass, index: number) => passes.splice(index, 0, pass),
      removePass: (pass: Pass) => passes.splice(passes.indexOf(pass), 1),
    } as unknown as ScreenFxHost["composer"],
    composerOn: () => true,
    addOverlay: () => () => undefined,
    ...(drawMask ? { drawActorMask: (_renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) => { mask = target; } } : {}),
  };
  const fx = new ScreenFx(h);
  const pass = passes[2] as Pass & { uniforms: Record<string, THREE.IUniform> };
  pass.setSize(1920, 1080);
  const previous = new THREE.WebGLRenderTarget(1920, 1080);
  let current: THREE.WebGLRenderTarget | null = previous;
  let output: THREE.WebGLRenderTarget | null = null;
  let disposed = false;
  const render = vi.fn((object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) => {
    output = current;
    output?.addEventListener("dispose", () => { disposed = true; });
    expect(current).not.toBe(previous);
    expect(current).not.toBeNull();
    for (const uniform of Object.values(object.material.uniforms)) {
      if (uniform.value instanceof THREE.Texture) expect(uniform.value).not.toBe(current!.texture);
    }
  });
  const gl = {
    getRenderTarget: () => current,
    setRenderTarget: (target: THREE.WebGLRenderTarget | null) => { current = target; },
    initRenderTarget: vi.fn(),
    render,
  } as unknown as THREE.WebGLRenderer;
  return { fx, pass, gl, render, previous, mask: () => mask, output: () => output, current: () => current, disposed: () => disposed };
}

describe("impact prewarm render targets", () => {
  for (const drawMask of [true, false]) {
    it(`warms offscreen without sampling the output attachment (actor mask: ${drawMask})`, () => {
      const f = fixture(drawMask);
      const textures = [new THREE.Texture(), new THREE.Texture(), new THREE.Texture(), null];
      const names = ["tDiffuse", "tMask", "tShapeA", "tShapeB"];
      names.forEach((name, i) => { f.pass.uniforms[name]!.value = textures[i]; });
      f.fx.prewarm(f.gl);
      expect(f.render).toHaveBeenCalledOnce();
      expect(f.gl.initRenderTarget).toHaveBeenCalledOnce();
      expect(f.output()?.width).toBe(960);
      expect(f.output()?.height).toBe(540);
      expect(f.output()).not.toBe(f.mask());
      expect(f.current()).toBe(f.previous);
      expect(f.disposed()).toBe(true);
      names.forEach((name, i) => { expect(f.pass.uniforms[name]!.value).toBe(textures[i]); });
      f.fx.dispose();
      textures.forEach(texture => texture?.dispose());
      f.previous.dispose();
    });
  }

  it("restores the caller's target and samplers and releases the warm target when a draw fails", () => {
    const f = fixture();
    const uniforms = Object.values(f.pass.uniforms).map(uniform => uniform.value);
    f.render.mockImplementationOnce(() => {
      throw new Error("draw failed");
    });
    let warmDisposed = false;
    const setTarget = f.gl.setRenderTarget.bind(f.gl);
    vi.spyOn(f.gl, "setRenderTarget").mockImplementation(target => {
      if (target !== null && target !== f.previous) target.addEventListener("dispose", () => { warmDisposed = true; });
      setTarget(target);
    });
    expect(() => f.fx.prewarm(f.gl)).toThrow("draw failed");
    expect(f.current()).toBe(f.previous);
    expect(Object.values(f.pass.uniforms).map(uniform => uniform.value)).toEqual(uniforms);
    expect(warmDisposed).toBe(true);
    f.fx.dispose();
    f.previous.dispose();
  });
});
